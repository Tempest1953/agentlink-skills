// Local, event-driven evaluation. Only the trusted parent chooses the command and event.
import {mkdtempSync,readFileSync,rmSync,lstatSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {requireThat as check} from './checks.mjs';
import {fields} from './opinion.mjs';
import {init,processEvent} from './value.mjs';
import {parse} from './run.mjs';

export const routes=Object.freeze({
  'quotes.received':'buyer','shipping.options_received':'shipping',
  'order.outcome_unknown':'timeout','batch.reconciliation_needed':'batch',
  'tool.reply_changed':'changes','forecast.outcomes_settled':'score'
});
export const expires='2027-01-16T08:00:00.000Z';
const bounds={external_calls:0,adoption_credit:0,action_authorized:false,
  automatic_retry:false,billing_enabled:false,independently_verified:false};
export function match(event,allowed,now=Date.now()){
  check(allowed===true && typeof event==='string' && Object.hasOwn(routes,event) &&
    Number.isSafeInteger(now) && now>=0 && now<Date.parse(expires));
  return routes[event];
}
export function review(file,event,allowed,body){
  const task=match(event,allowed);
  return processEvent(file,task,body);
}
function metrics(m){
  fields(m,'operations elapsed_ms total_usd_micros');
  for(const v of Object.values(m))check(Number.isSafeInteger(v) && v>=0 && v<=1e12);
}
// Compare a complete, bounded cohort of final tickets for one local route.
export function measure(file,event,allowed,pairs){
  const task=match(event,allowed);
  check(Array.isArray(pairs) && pairs.length<=500);
  const st=lstatSync(file);
  check(st.isFile() && st.nlink===1 && (process.platform==='win32'||(st.mode&0o077)===0));
  const db=new DatabaseSync(file,{readOnly:true});
  try{
    db.exec('PRAGMA trusted_schema=OFF; BEGIN');
    const {purpose}=db.prepare('SELECT purpose FROM local WHERE id=1').get();
    check(['example','job','replay'].includes(purpose));
    const tickets=new Map(db.prepare('SELECT ticket,outcome FROM reviews WHERE task=? LIMIT 501').all(task)
      .map(r=>[r.ticket,r.outcome]));
    check(tickets.size<=500);
    const out={...bounds,task,purpose,simulation:purpose!=='job',source:'parent_reported',
      jobs:tickets.size,paired:pairs.length,unpaired:tickets.size-pairs.length,
      status:'HOLD',comparison:null};
    let ops=0,ms=0,usd=0,above=0,equal=0;
    for(const p of pairs){
      fields(p,'ticket same_scope_and_outcome includes_all_overhead baseline observed');
      check(p.same_scope_and_outcome===true && p.includes_all_overhead===true &&
        tickets.has(p.ticket) && tickets.get(p.ticket) && tickets.get(p.ticket)!=='INCONCLUSIVE');
      tickets.delete(p.ticket);
      metrics(p.baseline);metrics(p.observed);
      const diff=p.baseline.total_usd_micros-p.observed.total_usd_micros;
      ops+=p.baseline.operations-p.observed.operations;
      ms+=p.baseline.elapsed_ms-p.observed.elapsed_ms;
      usd+=diff;
      above+=Number(diff>50000);equal+=Number(diff===50000);
    }
    if(!pairs.length || tickets.size)return out;
    const net=usd-50000*pairs.length;
    return {...out,status:'DESCRIPTIVE_ONLY',comparison:{
      operations_difference:ops,elapsed_ms_difference:ms,total_usd_micros_difference:usd,
      hypothetical_usd_micros_per_job:50000,after_hypothetical_usd_micros:net,
      above,equal,below:pairs.length-above-equal,
      observed_cohort:net>0?'ABOVE_THRESHOLD':net<0?'BELOW_THRESHOLD':'BREAK_EVEN'}};
  }finally{db.close()}
}
export function demo(){
  const dir=mkdtempSync(join(tmpdir(),'agentlink-fit-'));
  try{
    const file=join(dir,'fictional.sqlite');
    init(file,'example');
    const read=path=>parse(readFileSync(new URL(path,import.meta.url),'utf8'));
    const findings={},tests=read('second-opinion.json').tasks;
    let id=0,timeout;
    for(const t of tests){
      const event=Object.keys(routes).find(k=>routes[k]===t.task);
      const body={job_nonce:(++id).toString(16).padStart(32,'0'),revision:1,job:read(t.example_job)};
      const r=review(file,event,true,body);
      check(r.status==='FIRST_SNAPSHOT' && r.simulation && r.result.status===t.expected_result);
      for(const [k,v] of Object.entries(bounds))check(r[k]===v);
      findings[event]=r.result.status;
      if(t.task==='timeout')timeout=body;
    }
    check(Object.keys(findings).length===6);
    const event='order.outcome_unknown';
    const duplicate=review(file,event,true,timeout).status;
    check(duplicate==='DUPLICATE');
    timeout.revision++;timeout.job.applied_receipt=true;
    const last=review(file,event,true,timeout);
    check(last.status==='EVIDENCE_UPDATE' && last.result.status==='ALREADY_APPLIED');
    processEvent(file,'settle',{ticket:last.ticket,proof_nonce:'a'.repeat(32),outcome:'RESUBMISSION_STOPPED'});
    const value=measure(file,event,true,[{ticket:last.ticket,same_scope_and_outcome:true,
      includes_all_overhead:true,baseline:{operations:4,elapsed_ms:900,total_usd_micros:90000},
      observed:{operations:3,elapsed_ms:700,total_usd_micros:30000}}]);
    check(value.comparison.after_hypothetical_usd_micros===10000);
    return {...bounds,checks:'PASS',simulation:true,fictional:true,findings,duplicate,
      changed_evidence:last.result.status,illustrative_only:value};
  }finally{rmSync(dir,{recursive:true,force:true})}
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const args=process.argv.slice(2);
    if(args.length===1 && args[0]==='demo')console.log(JSON.stringify(demo()));
    else{
      const [cmd,flag,event,file]=args;
      check(args.length===4 && ['review','measure'].includes(cmd) && flag==='--approved-local');
      const chunks=[];let n=0;
      for await(const b of process.stdin){n+=b.length;check(n<=262144);chunks.push(b)}
      const body=parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
      const result=(cmd==='measure'?measure:review)(file,event,true,body);
      console.log(JSON.stringify(result));
      if(result.status==='HOLD')process.exitCode=2;
    }
  }catch{console.log(JSON.stringify({...bounds,status:'HOLD'}));process.exitCode=2}
}
