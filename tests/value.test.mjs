import {readFileSync,mkdtempSync,rmSync,symlinkSync,chmodSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import test from 'node:test';
import assert from 'node:assert/strict';
import {init,processEvent} from '../value.mjs';
import {opinion} from '../opinion.mjs';
const sample=n=>JSON.parse(readFileSync(new URL('../samples/'+n+'.json',import.meta.url)));
const key=i=>i.toString(16).padStart(32,'0');
const event=(job,i=1,revision=1)=>({job,job_nonce:key(i),revision});
const bill=(ticket,extra={})=>({ticket,proof_nonce:key(99),outcome:'INVOICE',currency:'GBP',
  paid_minor:74500,same_scope_all_costs:true,...extra});
function setup(t,purpose='example'){
  const dir=mkdtempSync(join(tmpdir(),'value-check-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const file=join(dir,'ledger.sqlite'); init(file,purpose);
  return {file,run:(command,body)=>processEvent(file,command,body)};
}
test('same job across restarts, receipt rebound on new evidence, one invoice only',t=>{
  const {run}=setup(t);
  const q=sample('buyer');
  const first=run('buyer',event(q));
  assert.throws(()=>run('settle',bill(first.ticket)));
  q.offers.reverse();
  q.as_of='2026-12-12T08:00:01Z';
  assert.equal(run('buyer',event(q)).status,'DUPLICATE');
  q.offers[0].warranty_months=24;
  assert.throws(()=>run('buyer',event(q)));
  const next=run('buyer',event(q,1,2));
  assert.equal(next.receipt.quoted_difference_minor,3000);
  assert.ok(next.receipt.missing_information_seen);
  assert.throws(()=>run('settle',bill(first.ticket)));
  for(const patch of [{currency:'EUR'},{same_scope_all_costs:false},{paid_minor:-1},
    {paid_minor:1.5},{id:'private'},{proof_nonce:'x'}])assert.throws(()=>run('settle',bill(next.ticket,patch)));
  assert.equal(run('settle',bill(next.ticket)).invoice_difference_minor,2400);
  assert.throws(()=>run('settle',bill(next.ticket)));
  q.offers[0].price_minor++;
  assert.throws(()=>run('buyer',event(q,1,3)));
  const newJob=run('buyer',event(q,2));
  assert.throws(()=>run('settle',bill(newJob.ticket)));
  assert.equal(run('summary').distinct_local_reviews.buyer,2);
});
test('separate currencies and negative comparisons, free alternative sets the baseline',t=>{
  const {run}=setup(t);
  for(const [i,currency,paid] of [[1,'USD',970],[2,'GBP',900],[3,'GBP',1020]]){
    const s=sample('shipping');
    s.free_plan={...s.current,postage:950};s.currency=currency;
    const r=run('shipping',event(s,i));
    assert.equal(r.receipt.quoted_difference_minor,164);
    run('settle',bill(r.ticket,{proof_nonce:key(50+i),currency,paid_minor:paid}));
  }
  assert.deepEqual(run('summary').reported_invoice_comparisons,
    {USD:{invoices:1,net_difference_minor:-20},GBP:{invoices:2,net_difference_minor:-20}});
});
test('incomplete, expired and changed shipping evidence cannot create a payment comparison',t=>{
  const {run}=setup(t);
  const s=sample('shipping');
  run('shipping',event(s));
  s.current.postage=3000;
  const changed=run('shipping',event(s,1,2));
  assert.equal(changed.receipt.quoted_difference_minor,null);
  assert.throws(()=>run('settle',bill(changed.ticket,{currency:'USD'})));
  for(const patch of [{other:null},{expires_at:s.as_of},{limit_g:100}]){
    const j=sample('shipping');Object.assign(j.options[0],patch);
    assert.equal(opinion('shipping',j).status,'CHECK_REQUIRED');
  }
});
test('uncertain writes always stop, contradictions persist across revisions',t=>{
  const {run}=setup(t); const j=sample('timeout');
  const a=run('timeout',event(j));assert.ok(a.result.block_resubmission);
  assert.throws(()=>run('settle',{ticket:a.ticket,proof_nonce:key(4),outcome:'RESUBMISSION_STOPPED'}));
  j.final_nonapplication_receipt=true;
  assert.equal(run('timeout',event(j,1,2)).result.status,'REVIEW_FINAL_ABSENCE');
  j.applied_receipt=true;j.final_nonapplication_receipt=false;
  const c=run('timeout',event(j,1,3));assert.equal(c.result.status,'EVIDENCE_CONFLICT');
  assert.ok(!c.result.retry_authorized);
  assert.throws(()=>run('settle',{ticket:c.ticket,proof_nonce:key(4),outcome:'RECOVERED'}));
  const b=run('timeout',event(j,2));assert.equal(b.result.status,'ALREADY_APPLIED');
  assert.equal(run('settle',{ticket:b.ticket,proof_nonce:key(5),outcome:'RESUBMISSION_STOPPED'}).independently_verified,false);
  assert.equal(opinion('timeout',{...j,same_operation:false}).status,'EVIDENCE_CONFLICT');
});
test('flat field rules expose positions only, no values, no unsupported comparison',t=>{
  const {run,file}=setup(t); const d=sample('changes');
  d.before.result='SENSITIVE_TEXT'; d.after.result='OTHER_TEXT';
  const r=run('changes',event(d));
  assert.deepEqual(r.result.issues.map(i=>i.code),['VALUE_CHANGED','TYPE_CHANGED','MISSING']);
  assert.ok(!JSON.stringify(r).includes('SENSITIVE_TEXT') && !readFileSync(file).includes('SENSITIVE_TEXT'));
  for(const patch of [{before:{}},{required:[]},{required:['count','count']},{after:{count:{x:1}}}]){
    assert.throws(()=>opinion('changes',{...d,...patch}));
  }
  assert.throws(()=>run('changes',event({...d,required:['count']},1,2)));
  d.after=d.before;
  const b=run('changes',event(d,1,2));
  assert.equal(b.receipt.drift_seen,true);
  run('settle',{ticket:b.ticket,outcome:'RECOVERED',proof_nonce:key(46)});
  assert.deepEqual(run('summary').operator_reports,{RECOVERED:1});
});
test('batch drift can clear, duplicate and missing rows never prompt replay',t=>{
  const {run}=setup(t); const j=sample('batch');
  const a=run('batch',event(j));
  assert.equal(a.receipt.current_issues,2);assert.equal(a.automatic_retry,false);
  assert.throws(()=>run('settle',{ticket:a.ticket,proof_nonce:key(2),outcome:'RECOVERED'}));
  j.received=j.expected;
  const b=run('batch',event(j,1,2));assert.equal(b.receipt.current_issues,0);
  assert.ok(b.receipt.missing_information_seen);
  assert.throws(()=>run('batch',event(j,1,1)));
  assert.equal(run('settle',{ticket:b.ticket,proof_nonce:key(2),outcome:'NO_BENEFIT'}).invoice_difference_minor,null);
});
test('no hindsight edits, cross-job overlap rolls back, correct weighted paired denominator',t=>{
  const {run}=setup(t);const j=sample('paired');
  const first=run('score',event(j));assert.equal(first.result.status,'DESCRIPTIVE_ONLY');
  assert.equal(run('score',event(j)).status,'DUPLICATE');
  j.settled[0].candidate=0;
  assert.throws(()=>run('score',event(j,1,2)));
  j.settled[0].id='unique';assert.throws(()=>run('score',event(j,2)));
  j.settled=j.settled.slice(0,1);run('score',event(j,2));
  const single=sample('score');single.settled=[{id:'other',p_up:0,outcome:1}];
  run('score',event(single,3));
  const x=run('summary').descriptive_only;
  assert.equal(x.settled,5);assert.equal(x.paired,4);
  assert.ok(Math.abs(x.mean_brier-0.28)<1e-12 && Math.abs(x.paired_error_reduction+0.185)<1e-12);
  assert.throws(()=>opinion('score',{...j,recorded_before_outcomes:false}));
  j.settled[0].candidate=2;assert.throws(()=>opinion('score',j));
});
test('jobs isolated from simulations and unrelated scopes, protected store',t=>{
  const {file,run}=setup(t,'job');
  assert.throws(()=>init(file,'job'));
  for(const purpose of ['example','replay'])assert.throws(()=>run('batch',event({...sample('batch'),purpose})));
  const j={...sample('batch'),purpose:'job'};
  assert.throws(()=>run('batch',event(j,1,2)));
  assert.throws(()=>run('batch',{...event(j),extra:true}));
  assert.throws(()=>run('batch',event({...j,remote:true})));
  assert.throws(()=>run('buyer',event({...sample('buyer'),purpose:'job',as_of:'2000-01-01T00:00:00Z'})));
  assert.deepEqual(run('summary').distinct_local_reviews,{});
  if(process.platform!=='win32'){
    symlinkSync(file,file+'.link');
    assert.throws(()=>processEvent(file+'.link','summary'));
    chmodSync(file,0o644);assert.throws(()=>run('summary'));
  }
});
test('CLI rejects malformed, duplicate keys, oversized JSON and network flags privately',t=>{
  const {file}=setup(t);
  for(const [s,args] of [['{"x":"SECRET","x":0}',[]],['x'.repeat(262145),[]],['{}',['--beacon']]]){
    const p=spawnSync(process.execPath,['value.mjs','buyer',file,...args],{input:s,encoding:'utf8'});
    assert.equal(p.status,2); assert.equal(JSON.parse(p.stdout).status,'HOLD');assert.doesNotMatch(p.stdout+p.stderr,/SECRET/);
  }
});
test('all six machine guide cases reach the documented outcome, no network required',t=>{
  const manifest=JSON.parse(readFileSync('second-opinion.json'));
  assert.equal(new Set(manifest.tasks.map(x=>x.task)).size,6);
  const {run}=setup(t);
  for(const [i,task] of manifest.tasks.entries()){
    assert.deepEqual(Object.keys(task.phrases),['en','fr','es','ja','pt-BR','de','it','zh-Hans','ko','hi']);
    const input=JSON.parse(readFileSync(task.example_job));
    const r=run(task.task,event(input,i+1));
    assert.equal(r.result.status,task.expected_result);
    assert.equal(r.external_calls,0);assert.equal(r.adoption_credit,0);
    assert.equal(r.action_authorized,false);assert.equal(r.billing_enabled,false);
  }
});
