// Used by the optional Python MCP adapter. This process has no network operation.
import {prepare,finish,tools,requireThat} from './checks.mjs';
import {parse} from './run.mjs';
try {
  const buffers=[];
  let bytes=0;
  for await (const part of process.stdin) {
    bytes+=part.length; requireThat(bytes<=400000); buffers.push(part);
  }
  const data=parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(buffers)));
  const p=prepare(process.argv[2],data.job);
  let value;
  if(Object.hasOwn(data,'reply')) value=finish(p,data.reply);
  else if (!p.eligible) value={skip:finish(p)};
  else value={name:tools[p.task][0],arguments:p.request};
  console.log(JSON.stringify(value));
} catch {
  process.stderr.write('UNVERIFIED\n'); process.exitCode=2;
}
