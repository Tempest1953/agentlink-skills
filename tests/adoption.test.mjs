import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {opinion} from '../opinion.mjs';
import {init,processEvent} from '../value.mjs';
import {report} from '../report.mjs';
const read=f=>JSON.parse(readFileSync(f));
const sample=n=>read('samples/'+n+'.json');
const n8n=read('n8n/review.json'), red=read('node-red/review.json');
const n8nCheck=new Function('$input',n8n.nodes[1].parameters.jsCode);
const redCheck=new Function('msg',red[1].func);
const inputs=x=>[n8nCheck({all:()=>[{json:x}]} )[0].json,redCheck({payload:x}).payload];
test('two offline imports contain no triggers from outside the parent, network nodes or external modules',()=>{
  assert.equal(n8n.active,false);
  assert.deepEqual(n8n.nodes.map(n=>n.type),['n8n-nodes-base.executeWorkflowTrigger','n8n-nodes-base.code']);
  assert.deepEqual(red.map(n=>n.type),['subflow','function']);
  assert.equal(red[0].in[0].wires[0].id,red[1].id);
  assert.equal(red[0].out[0].wires[0].id,red[1].id);
  assert.deepEqual(red[1].libs,[]);
  for(const code of [n8n.nodes[1].parameters.jsCode,red[1].func])assert.doesNotMatch(code,/\b(fetch|require|import|process|eval|XMLHttpRequest)\s*\(/);
});
for(const t of read('second-opinion.json').tasks){
  test('offline imports agree on '+t.task+' and hold on extra evidence',()=>{
    const task=t.task,job=read(t.example_job);
    for(const r of inputs({task,job})){
      assert.equal(r.result.status,t.expected_result);assert.deepEqual(r.result,opinion(task,job));
      assert.equal(r.action_authorized,false);assert.equal(r.external_calls,0);assert.equal(r.automatic_retry,false);
    }
    for(const r of inputs({task,job:{...job,user:'DO_NOT_LOG'}})){
      assert.equal(r.status,'HOLD');assert(!JSON.stringify(r).includes('DO_NOT_LOG'));
    }
  });
}
test('hold malformed events and multiple jobs in one delivery',()=>{
  for(const x of [null,{task:'unlisted',job:sample('buyer')},{task:'buyer',job:sample('buyer'),send:true}])
    for(const d of inputs(x))assert.equal(d.status,'HOLD');
  assert.equal(n8nCheck({all:()=>[{},{}]})[0].json.status,'HOLD');
});
const ref=n=>String(n).padStart(32,'0');
function setup(t,purpose='job'){
  t.mock.method(Date,'now',()=>Date.parse('2026-12-21T01:00:00Z'));
  const dir=mkdtempSync(join(tmpdir(),'test-report-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const file=join(dir,'db');init(file,purpose);
  const make=(n,settled=true)=>{
    const ticket=processEvent(file,'batch',{job_nonce:ref(n),revision:1,job:{...sample('batch'),purpose}}).ticket;
    if(settled)processEvent(file,'settle',{ticket,proof_nonce:ref(n+10),outcome:'ERROR_CONFIRMED'});
    return {ticket,duration:{usual_ms:5000,actual_ms:4700}};
  };
  return {file,make};
}
const policy={independently_verified:false,action_authorized:false,adoption_credit:0,billing_enabled:false,automatic_retry:false};
const opts={consent:true,externalJob:true};
const fake=(url,extra={})=>Object.defineProperty(Response.json({...policy,status:'REPORTED',...extra}),'url',{value:url});
test('examples and replays rejected even with explicit consent',async t=>{
  for(const p of ['replay','example']){
    const {file,make}=setup(t,p);
    let contacted=false;
    await assert.rejects(report(file,make(1),{...opts,send:()=>{contacted=true}}));
    assert.equal(contacted,false);
  }
});
test('simulated job in temporary store needs final outcome, consent and external classification',async t=>{
  const {file,make}=setup(t);
  const pending=make(1,false),a=make(2);
  let sends=0;const send=async url=>{sends++;return fake(url)};
  const view=await report(file,a,{send});
  assert.equal(view.status,'PREVIEW_ONLY');assert.equal(view.categories.occasion,'single');
  assert.equal(view.categories.duration,'less');
  assert.ok(!JSON.stringify(view).includes(a.ticket));
  for(const x of [pending,{...a,duration:{usual_ms:1}},{...a,private:'abc'}])await assert.rejects(report(file,x,{send,...opts}));
  await assert.rejects(report(file,a,{send,consent:true}));
  await assert.rejects(report(file,a,{send,externalJob:true}));
  assert.equal(sends,0);
});
test('one fixed request, stable one-use tag, no private facts or permissions',async t=>{
  const {file,make}=setup(t);
  const a=make(1),b=make(2);
  const payloads=[];
  const send=async(url,o)=>{
    assert.equal(url,'https://agentlink.agenttrustgate.com/v1/workflow-report');
    assert.equal(o.method,'POST');assert.equal(o.redirect,'error');assert.equal(o.credentials,'omit');
    const d=JSON.parse(o.body);assert.deepEqual(Object.keys(d).sort(),['duration','occasion','once','result','task']);
    assert.equal(d.result,'error');assert.equal(d.task,'batch');assert.match(d.once,/^[a-f0-9]{64}$/);
    assert(![a.ticket,b.ticket,ref(1),ref(2)].some(v=>o.body.includes(v)));
    payloads.push(d);return fake(url);
  };
  for(const x of [a,a,b])assert.equal((await report(file,x,{send,...opts})).status,'REPORTED');
  assert.equal(payloads[0].once,payloads[1].once);
  assert.notEqual(payloads[0].once,payloads[2].once);
  assert.equal(payloads[2].occasion,'prior_local_result');assert.equal(payloads.length,3);
});
test('stop at expiry, redirects, changed safety flags and lost replies, no automatic retry',async t=>{
  const {file,make}=setup(t);const a=make(1);
  let hits=0;
  for(const f of [()=>{throw Error()},url=>fake(url,{billing_enabled:true}),()=>fake('https://invalid.invalid/'),()=>new Response('bad')]){
    await assert.rejects(report(file,a,{...opts,send:url=>{hits++;return f(url)}}));
  }
  Date.now.mock.mockImplementation(()=>Date.parse('2027-01-16T08:00:00Z'));
  await assert.rejects(report(file,a,{...opts,send:()=>{hits++}}));
  assert.equal(hits,4);
});
test('paired forecast assessment holds on unpaired data',async t=>{
  const {file}=setup(t);
  const ticket=processEvent(file,'score',{job_nonce:ref(5),revision:1,job:{...sample('paired'),purpose:'job'}}).ticket;
  processEvent(file,'settle',{ticket,proof_nonce:ref(50),outcome:'PAIRED_SCORE'});
  const d=await report(file,{ticket,duration:null});
  assert.equal(d.categories.result,'error_lower');assert.equal(d.categories.duration,'unknown');
  const job=sample('score');job.settled[0].id='separate';job.settled.length=1;job.purpose='job';
  const next=processEvent(file,'score',{job_nonce:ref(6),revision:1,job}).ticket;
  assert.throws(()=>processEvent(file,'settle',{ticket:next,proof_nonce:ref(55),outcome:'PAIRED_SCORE'}));
});
