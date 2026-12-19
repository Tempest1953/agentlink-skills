import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {init,processEvent} from '../value.mjs';
import {demo,match,review,measure,expires} from '../agent-fit.mjs';
const event='order.outcome_unknown';
test('six fictional checks, duplicate and changed evidence',()=>{
  const r=demo();
  assert.equal(Object.keys(r.findings).length,6);
  assert.equal(r.changed_evidence,'ALREADY_APPLIED');
  assert.equal(r.duplicate,'DUPLICATE');
  assert.equal(r.adoption_credit,0);
  assert.equal(r.external_calls,0);
});
test('fixed event, permission and expiry',()=>{
  for(const e of ['toString','__proto__','order',null,[event]])assert.throws(()=>match(e,true));
  assert.throws(()=>match(event,false));
  assert.throws(()=>match(event,true,Date.parse(expires)));
  assert.equal(match(event,true,Date.parse(expires)-1),'timeout');
  for(const [args,input] of [[['review',event,'fake'],'{}'],[['review','--approved-local',event,'fake'],'{"x":1,"x":1}']]){
    const r=spawnSync(process.execPath,['agent-fit.mjs',...args],{input});
    assert.equal(r.status,2);
    assert.equal(JSON.parse(r.stdout).status,'HOLD');
  }
});
test('private outcomes only, full cohort, losses and ties retained',t=>{
  const dir=mkdtempSync(join(tmpdir(),'agentlink-test-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const file=join(dir,'file');
  init(file,'example');
  const evaluate=p=>measure(file,event,true,p);
  assert.equal(evaluate([]).status,'HOLD');
  const bucket=[],job=JSON.parse(readFileSync('samples/timeout.json'));
  const values=n=>({operations:1,elapsed_ms:12,total_usd_micros:n});
  for(const [i,cost] of [0,50000,170000].entries()){
    const env={job_nonce:String(i).repeat(32),revision:1,job};
    const r=review(file,event,true,env);
    assert.throws(()=>review(file,event,true,{...env,revision:0}));
    const pair={ticket:r.ticket,same_scope_and_outcome:true,includes_all_overhead:true,
      baseline:values(100000),observed:values(cost)};
    assert.throws(()=>evaluate([pair]));
    processEvent(file,'settle',{ticket:r.ticket,proof_nonce:String(i+4).repeat(32),outcome:'NO_BENEFIT'});
    bucket.push(pair);
    if(i===1)assert.equal(evaluate(bucket.slice(1)).comparison,null);
  }
  const c=evaluate(bucket).comparison;
  assert.deepEqual([c.above,c.equal,c.below,c.after_hypothetical_usd_micros],[1,1,1,-70000]);
  assert.equal(evaluate(bucket.slice(0,2)).status,'HOLD');
  assert.throws(()=>evaluate([bucket[0],bucket[0]]));
  for(const bad of [{ticket:'unknown'},{same_scope_and_outcome:false},{includes_all_overhead:false},
    {observed:values(-1)},{observed:values(1.2)},{observed:values(1e15)},{observed:{}}]){
    assert.throws(()=>evaluate([{...bucket[0],...bad}]));
  }
});
