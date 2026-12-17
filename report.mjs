// Standalone, optional reporter. No imports from this file in any checker.
// Send only after a separate operator decision outside the incoming job.
import {DatabaseSync} from 'node:sqlite';
import {createHmac} from 'node:crypto';
import {lstatSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {parse} from './run.mjs';
import {requireThat as ok} from './checks.mjs';
import {fields} from './opinion.mjs';

const target='https://agentlink.agenttrustgate.com/v1/workflow-report';
const open=()=>Date.now()>=Date.parse('2026-12-17T00:00:00Z') && Date.now()<Date.parse('2027-01-16T08:00:00Z');
const policy={billing_enabled:false,automatic_retry:false,action_authorized:false,adoption_credit:0,independently_verified:false};
const map={ERROR_CONFIRMED:'error',GAP_CONFIRMED:'missing',RECOVERED:'corrected',
  RESUBMISSION_STOPPED:'resubmission_stopped',NO_BENEFIT:'no_benefit',INCONCLUSIVE:'inconclusive'};
const difference=(x,stem)=>stem+(x>0?'lower':x<0?'higher':'equal');
function durationOf(input){
  if(input===null)return 'unknown';
  fields(input,'usual_ms actual_ms');
  ok([input.usual_ms,input.actual_ms].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=86400000));
  return input.actual_ms<input.usual_ms?'less':input.actual_ms>input.usual_ms?'more':'equal';
}
function fromJournal(file,input){
  fields(input,'ticket duration');
  ok(typeof input.ticket==='string' && /^[a-f0-9]{64}$/.test(input.ticket));
  const stat=lstatSync(file);
  ok(stat.isFile() && stat.nlink===1 && (process.platform==='win32'||(stat.mode&0o077)===0));
  const db=new DatabaseSync(file,{readOnly:true});
  try{
    db.exec('PRAGMA trusted_schema=OFF; BEGIN');
    const {secret,purpose}=db.prepare('SELECT secret,purpose FROM local WHERE id=1').get();
    ok(secret.byteLength===32 && purpose==='job');
    const row=db.prepare('SELECT rowid AS n,task,receipt,outcome,delta FROM reviews WHERE ticket=? AND proof IS NOT NULL').get(input.ticket);
    ok(row && row.outcome && ['buyer','shipping','timeout','batch','changes','score'].includes(row.task));
    const r=parse(row.receipt);
    ok(r.task===row.task);
    let result;
    if(row.outcome==='INVOICE'){
      ok(['buyer','shipping'].includes(row.task) && Number.isSafeInteger(row.delta));
      result=difference(row.delta,'bill_');
    }else if(row.outcome==='PAIRED_SCORE'){
      ok(row.task==='score' && Number.isFinite(r.brier) && Number.isFinite(r.candidate_brier));
      const diff=r.brier-r.candidate_brier;
      result=difference(Math.abs(diff)<1e-12?0:diff,'error_');
    }else{
      ok(Object.hasOwn(map,row.outcome));
      result=map[row.outcome];
    }
    const prior=db.prepare('SELECT 1 FROM reviews WHERE task=? AND rowid<? AND outcome IS NOT NULL LIMIT 1').get(row.task,row.n);
    const once=createHmac('sha256',secret).update('survey/v1/'+input.ticket).digest('hex');
    return {task:row.task,result,duration:durationOf(input.duration),occasion:prior?'prior_local_result':'single',once};
  }finally{db.close()}
}
async function read(stream,limit){
  const parts=[];let n=0;
  for await(const b of stream){n+=b.length;ok(n<=limit);parts.push(b)}
  return parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(parts)));
}
export async function report(file,input,{externalJob=false,consent=false,send=globalThis.fetch}={}){
  const body=fromJournal(file,input);
  const {once,...categories}=body;
  if(consent===false && externalJob===false)return {...policy,status:'PREVIEW_ONLY',categories,one_time_tag:true};
  ok(consent===true && externalJob===true && open() && JSON.stringify(body).length<=256);
  const r=await send(target,{method:'POST',headers:{'Content-Type':'application/json','X-AgentLink-Voluntary':'external-job'},
    credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(8000),body:JSON.stringify(body)});
  ok(open() && r.status===200 && !r.redirected && r.url===target && /^application\/json(?:;|$)/i.test(r.headers.get('content-type')||''));
  const d=await read(r.body,1024);
  fields(d,'status independently_verified adoption_credit billing_enabled automatic_retry action_authorized');
  ok(d.status==='REPORTED' && Object.keys(policy).every(k=>d[k]===policy[k]));
  return {...policy,status:'REPORTED'};
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const [file,flag,...rest]=process.argv.slice(2);
    ok(file && !rest.length && (flag===undefined || flag==='--consent-external-job-once'));
    const opts=flag?{externalJob:true,consent:true}:{};
    console.log(JSON.stringify(await report(file,await read(process.stdin,1024),opts)));
  }catch{
    console.log(JSON.stringify({...policy,status:'HOLD'}));process.exitCode=2;
  }
}
