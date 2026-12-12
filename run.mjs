// Node 22+. Authority to use the network belongs to the invoking program.
import {prepare,finish,requireThat,tools} from './checks.mjs';
import {pathToFileURL} from 'node:url';
export const endpoint='https://agentlink.agenttrustgate.com';
async function readLimited(stream,limit) {
  const chunks=[];
  let n=0;
  for await(const bytes of stream) {
    n+=bytes.length;
    requireThat(n<=limit,'TOO_LARGE');
    chunks.push(bytes);
  }
  return new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks));
}
// JSON.parse accepts duplicate properties. Reject them, including escaped equivalents.
export function parse(text) {
  const doc=JSON.parse(text), stack=[];
  for(const match of text.matchAll(/"(?:[^"\\]|\\.)*"|[{}\[\]]/g)) {
    const token=match[0];
    if(token==='{'||token==='[') {
      requireThat(stack.length<12,'EXCESS_DEPTH');
      stack.push(new Set());
    } else if(token==='}' || token===']') stack.pop();
    else if(/^\s*:/.test(text.slice(match.index+token.length))) {
      const key=JSON.parse(token),keys=stack.at(-1);
      requireThat(!keys.has(key),'REPEATED_FIELD'); keys.add(key);
    }
  }
  return doc;
}
export async function run(task,job,{crossCheck=false,send=globalThis.fetch}={}) {
  const p=prepare(task,job);
  if(crossCheck!==true || !p.eligible) return finish(p);
  const body=JSON.stringify(p.request);
  requireThat(Buffer.byteLength(body)<=65536,'TOO_LARGE');
  const url=endpoint+tools[task][1];
  const resp=await send(url,{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},
    body,signal:AbortSignal.timeout(8000),credentials:'omit',redirect:'error',cache:'no-store'});
  requireThat(resp.status===200 && !resp.redirected && (!resp.url || resp.url===url)
    && /^application\/json(?:\s*;|$)/i.test(resp.headers.get('content-type')||''),'SERVICE_UNAVAILABLE');
  const reply=parse(await readLimited(resp.body,131072));
  return finish(p,reply);
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try {
    const [task,flag,...rest]=process.argv.slice(2);
    requireThat(!rest.length && (flag===undefined || flag==='--cross-check-nonsensitive'),'INVALID_OPTIONS');
    const job=parse(await readLimited(process.stdin,262144));
    const data=await run(task,job,{crossCheck:flag==='--cross-check-nonsensitive'});
    process.stdout.write(JSON.stringify(data)+'\n');
  } catch(e) {
    const code=/^[A-Z_]{3,35}$/.test(e?.message)?e.message:'INVALID_OR_UNAVAILABLE';
    process.stderr.write(JSON.stringify({status:'UNVERIFIED',action_authorized:false,code})+'\n');
    process.exitCode=2;
  }
}
