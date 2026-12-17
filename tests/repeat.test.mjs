import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {initialise, review} from '../repeat.mjs';

const read=file=>JSON.parse(readFileSync(new URL('../'+file,import.meta.url)));
const event=(task='buyer',n=1)=>({job_nonce:String(n).padStart(32,'0'),revision:1,job:read('samples/'+task+'.json')});
function fixture(t) {
  const dir=mkdtempSync(join(tmpdir(),'al-review-'));
  t.after(()=>rmSync(dir,{force:true,recursive:true}));
  const file=join(dir,'events.sqlite');
  initialise(file);
  return file;
}
function live(task='buyer',n=1){
  const e=event(task,n);
  e.job.purpose='job';
  if(task==='buyer'){
    e.job.as_of=new Date().toISOString().replace(/\.\d{3}Z$/,'Z');
    for(const offer of e.job.offers)offer.observed_at=e.job.as_of;
  }
  return e;
}
const policy=read('workflows.json').optional_beacon;
const response={version:'alb/0.1',mode:'DISCOVERY_ONLY',operator_opt_in_required:true,
  expires_at:policy.expires_at,authorizes_actions:false,executes_tools:false,sends_messages:false,
  billing_enabled:false,automatic_retry:false,task_completed:false,compliance_certified:false,
  price_usd:0,adoption_credit:0,decision:'SUGGESTION',mcp_tool:'agentlink_beacon',
  remaining_questions:0,topic:'quotes',goal:'goods_price',evidence:'same_item_offers',
  event:'quotes.received',tool:'check_buyer_offers'};
function reply(url,changes={}){
  const res=Response.json({...response,...changes});
  Object.defineProperty(res,'url',{value:url});
  return res;
}
test('separate CLI invocations preserve a job across an update, duplicates and another job',t=>{
  const file=fixture(t), e=event();
  const call=(text,code=0)=>{
    const proc=spawnSync(process.execPath,['repeat.mjs','buyer',file],{input:text,encoding:'utf8'});
    assert.equal(proc.status,code);
    return JSON.parse(proc.stdout);
  };
  let r=call(JSON.stringify(e));
  assert.equal(r.status,'FIRST_SNAPSHOT');assert.equal(r.result.lowest_complete_total_minor,76900);
  assert.equal(r.result.checks[0].missing[0],'warranty');
  assert.equal(call(JSON.stringify(e)).status,'DUPLICATE');
  e.revision++;e.job.offers[2].warranty_months=24;
  r=call(JSON.stringify(e));assert.equal(r.status,'EVIDENCE_UPDATE');
  assert.equal(r.result.lowest_complete_total_minor,73900);assert.equal(r.action_authorized,false);
  e.revision++; e.job.offers.reverse();
  assert.equal(call(JSON.stringify(e)).status,'DUPLICATE');
  assert.equal(call(JSON.stringify(event()),2).status,'HOLD');
  assert.equal(call(JSON.stringify(event('buyer',2))).status,'FIRST_SNAPSHOT');
  assert.equal(call('{"job":{},"job":{}}',2).status,'HOLD');
  const bytes=readFileSync(file);
  for(const field of [e.job_nonce,e.job.item,e.job.as_of,'warranty','73900'])assert(!bytes.includes(field));
});
test('fixtures, replay and local-only workflows make no network requests',async t=>{
  const file=fixture(t);let calls=0;
  for(const [i,task] of ['buyer','batch','score'].entries()){
    for(const [j,purpose] of ['example','replay','job'].entries()){
      const e=live(task,i*10+j+1);e.job.purpose=purpose;
      const r=await review(file,task,e,{beacon:purpose!=='job'&&task!=='score',send:()=>{calls++}});
      assert.equal(r.external_calls,0);assert.equal(r.action_authorized,false);
    }
  }
  assert.equal(calls,0);assert.throws(()=>initialise(file));
  await assert.rejects(review(file+'-missing','buyer',event()));assert(!existsSync(file+'-missing'));
});
test('reject stale quotes, incomplete jobs, wrong modes and caller-supplied options',async t=>{
  const file=fixture(t);let calls=0;
  const opts={beacon:true,send:()=>{calls++}};
  const e=live(); e.job.offers.pop(); e.job.offers.pop();
  const old=event();old.job.purpose='job';
  for(const bad of [e,old,{...live(),revision:2},{...live(),url:'untrusted'},{...live(),beacon:true}]){
    await assert.rejects(review(file,'buyer',bad,opts));
  }
  await assert.rejects(review(file,'score',live('score'),opts));
  assert.equal(calls,0);
});
test('one approved discovery GET per changed snapshot, fixed data only',async t=>{
  const file=fixture(t),e=live();let count=0;
  const opts={beacon:true,send:async(url,options)=>{
    count++;
    assert.equal(url,'https://agentlink.agenttrustgate.com/v1/beacon?topic=quotes&goal=goods_price&evidence=same_item_offers');
    assert.equal(options.method,'GET');assert.equal(options.body,undefined);
    assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');
    assert.deepEqual(options.headers,{Accept:'application/json'});return reply(url);
  }};
  if(Date.now()>=Date.parse(policy.expires_at)){
    await assert.rejects(review(file,'buyer',e,opts));assert.equal(count,0);return;
  }
  let r=await review(file,'buyer',e,opts);
  assert.equal(r.check,'LOCAL_ONLY');assert.equal(r.discovery_calls,1);
  const redelivery=await review(file,'buyer',e,opts);assert.equal(redelivery.status,'DUPLICATE');
  e.job.offers[2].warranty_months=12;
  await assert.rejects(review(file,'buyer',e,opts));
  e.revision++;r=await review(file,'buyer',e,opts);assert.equal(r.status,'EVIDENCE_UPDATE');
  assert.equal(r.result.lowest_complete_total_minor,76900);assert.equal(count,2);
  const b=await review(file,'batch',live('batch',2),{beacon:true,send:async url=>{
    assert.equal(url,policy.url+'?topic=work&goal=compare_rows&evidence=tables_common_key');
    return reply(url,{topic:'work',goal:'compare_rows',evidence:'tables_common_key',event:'batch.reconciliation_needed',tool:'verify_batch_handoff'});
  }});
  assert.equal(b.result.status,'DRIFT');assert.equal(b.discovery_calls,1);
});
test('uncertain replies, wrong tool, expired policy and billing block further sends',async t=>{
  const file=fixture(t);
  const mocks=[u=>reply(u,{tool:'check_shipping_savings'}),u=>reply(u,{billing_enabled:true}),u=>reply(u,{decision:'HOLD'}),
   u=>reply(u,{expires_at:'2001-01-01'}),u=>reply(u,{authorizes_actions:true}),u=>reply(u,{topic:'work'}),
   u=>reply(u,{question:'another question'}),u=>reply(u,{event:'tool.reply_changed'}),u=>reply(u+'other'),
   u=>reply(u,{extra:'x'.repeat(17000)}),()=>new Response('no',{status:402}),()=>{throw Error('offline')}];
  for(const [i,mock] of mocks.entries()){
    const e=live('buyer',i+1);let n=0;const options={beacon:true,send:url=>{n++;return mock(url)}};
    await assert.rejects(review(file,'buyer',e,options));e.revision++;
    await assert.rejects(review(file,'buyer',e,options));
    await assert.rejects(review(file,'buyer',e));
    assert.equal(n,Date.now()<Date.parse(policy.expires_at)?1:0);
  }
});
test('pending state blocks concurrent sends and survives disconnection',async t=>{
  const file=fixture(t);const e=live();
  if(Date.now()>=Date.parse(policy.expires_at))return;
  let count=0;
  const opts={beacon:true,send:async url=>{
    count++; await assert.rejects(review(file,'buyer',e,{beacon:true,send:()=>{count++}}));return reply(url);
  }};
  await review(file,'buyer',e,opts);
  const db=new DatabaseSync(file);db.exec("UPDATE events SET state='pending'");db.close();
  await assert.rejects(review(file,'buyer',e,opts));assert.equal(count,1);
});
