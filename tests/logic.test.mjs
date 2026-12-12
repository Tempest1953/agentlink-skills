import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { run, parse, endpoint } from '../run.mjs';
import { prepare, finish, tools } from '../checks.mjs';
const sample = task=>JSON.parse(readFileSync(new URL('../samples/'+task+'.json',import.meta.url)));
const job = task=>({...sample(task),purpose:'job'});
const check=(t,j)=>finish(prepare(t,j)).result;
test('equal row counts with duplicate and omission',()=>{
  const d=check('batch',sample('batch'));
  assert.deepEqual(d,{status:'DRIFT',counts:{baseline:3,candidate:3,matched:1},
    issues:[{row:'r2',code:'CANDIDATE_DUPLICATE_ID'},{row:'r3',code:'MISSING_RECORD'}]});
});
test('order, strict types, additional and absent rows',()=>{
  const j=job('batch');
  j.received=[...j.expected].reverse();
  assert.equal(check('batch',j).status,'MATCH');
  j.received=[{id:'A',value:'1'},{id:'Z',value:1}];
  assert.deepEqual(check('batch',j).issues.map(x=>x.code),['FIELDS_CHANGED','MISSING_RECORD','MISSING_RECORD','UNEXPECTED_RECORD']);
  j.received=[]; assert.equal(check('batch',j).issues.length,3);
  j.expected.push(j.expected[0]); assert.throws(()=>check('batch',j));
});
test('aliases and values remain local',()=>{
  const p=prepare('batch',{purpose:'job',expected:[{id:'ALPHA',value:'SENSITIVE'}],received:[]});
  assert.doesNotMatch(JSON.stringify(p),/ALPHA|SENSITIVE/);
  assert.doesNotMatch(JSON.stringify(prepare('buyer',job('buyer'))),/example-laptop/);
});
test('incomplete cheaper quote remains a contender, then wins on evidence',()=>{
  const j=job('buyer'), r=check('buyer',j);
  assert.equal(r.status,'CHECK_REQUIRED');
  assert.deepEqual(r.checks,[{id:'q3',missing:['warranty']}]);
  assert.equal(r.lowest_complete_total_minor,76900);
  j.offers[2].warranty_months=24;
  assert.equal(check('buyer',j).lowest_complete_total_minor,73900);
  assert.equal(check('buyer',j).authorizes_purchase,false);
});
test('ties, shortages, missing fees and all excluded',()=>{
  const j=job('buyer'); j.offers[0].delivery_minor=2000;
  assert.deepEqual(check('buyer',j).lowest_complete_quote_ids,['q1','q2']);
  j.offers[2].fees_minor=null;
  assert.deepEqual(check('buyer',j).checks[0].missing,['warranty','tax_and_other_fees']);
  for (const o of j.offers) o.in_stock=false;
  assert.equal(check('buyer',j).status,'NO_MATCH');
});
test('stale, invalid or future times and mixed goods rejected',()=>{
  for(const patch of [{currency:'USD'},{item:'other'},{observed_at:'2026-12-12T06:59:59Z'},
    {observed_at:'2026-12-12T08:00:01Z'},{observed_at:'2026-02-30T00:00:00Z'}, {price_minor:-1}]) {
    const j=job('buyer'); Object.assign(j.offers[0],patch);assert.throws(()=>check('buyer',j));
  }
});
test('score, endpoint probabilities and null forecasts',()=>{
  const j=job('score'); const d=check('score',j);
  assert.ok(Math.abs(d.mean_brier-.12)<1e-12);
  assert.equal(d.baseline_brier,.25);assert.equal(d.candidate,null);
  j.settled=[{id:'a',p_up:1,outcome:0},{id:'b',p_up:0,outcome:1}];
  assert.equal(check('score',j).mean_brier,1);
  for(const patch of [{id:'b'},{outcome:null},{outcome:2},{p_up:NaN},{p_up:2},{next_p_up:.7}]) {
    const k=structuredClone(j);Object.assign(k.settled[0],patch);assert.throws(()=>check('score',k));
  }
});
test('unknown options, duplicate JSON keys and bounds rejected',()=>{
  assert.throws(()=>parse('{"a":1,"\\u0061":2}'));
  assert.throws(()=>prepare('batch',{...job('batch'),token:'not-used'}));
  assert.throws(()=>prepare('score',{...job('score'),settled:Array(201).fill({})}));
  assert.throws(()=>prepare('constructor',job('score')));
});
test('default, replay, examples and clean batches do not call out',async()=>{
  let calls=0;const send=()=>{calls++};
  for(const task of Object.keys(tools)) {
    await run(task,job(task),{send});
    for(const purpose of ['example','replay'])await run(task,{...job(task),purpose},{crossCheck:true,send});
  }
  const b=job('batch');b.received=b.expected;await run('batch',b,{crossCheck:true,send});
  assert.equal(calls,0);
});
test('one bounded request, never pay or follow redirects, fail closed',async()=>{
  const j=job('buyer'),expected=prepare('buyer',j).answer;
  for (const failure of [()=>Response.json({},{status:402}),()=>Response.json({},{status:503}),
    ()=>Response.json({...expected,authorizes_purchase:true}),()=>Response.json({...expected,checks:[]}),
    ()=>Response.json({...expected,lowest_complete_total_minor:0}),
    ()=>new Response(JSON.stringify(expected)),()=>Response.json({message:'x'.repeat(140000)}),
    ()=>{throw Error('timeout')}]) {
    let calls=0;
    await assert.rejects(run('buyer',j,{crossCheck:true,send:(url,opts)=>{
      calls++;assert.equal(url,endpoint+'/v1/check-buyer-offers');
      assert.equal(opts.redirect,'error'); assert.equal(opts.credentials,'omit');
      return failure();
    }}));
    assert.equal(calls,1);
  }
});
test('offline n8n files contain just a caller trigger and the tested local code',()=>{
  const core=readFileSync(new URL('../checks.mjs',import.meta.url),'utf8').replace(/^export /gm,'');
  for (const task of Object.keys(tools)) {
    const workflow=JSON.parse(readFileSync(new URL('../n8n/'+task+'.json',import.meta.url)));
    assert.equal(workflow.active,false);
    assert.deepEqual(workflow.nodes.map(n=>n.type),['n8n-nodes-base.executeWorkflowTrigger','n8n-nodes-base.code']);
    const source=workflow.nodes[1].parameters.jsCode;
    assert.ok(source.startsWith(core));
    const evaluate = new Function('$input',source);
    for (const j of [sample(task),job(task)]) {
      const result=evaluate({all:()=>[{json:j}]});
      assert.deepEqual(result,[{json:finish(prepare(task,j))}]);
    }
    assert.throws(()=>evaluate({all:()=>[{json:job(task)},{json:job(task)}]}));
  }
});
test('directory points to real fixtures and fixed targets',async()=>{
  const entries=JSON.parse(readFileSync(new URL('../workflows.json',import.meta.url))).workflows;
  assert.deepEqual(entries.map(x=>x.task).sort(),Object.keys(tools).sort());
  for(const e of entries){
    assert.deepEqual([e.tool,e.path],tools[e.task]);
    assert.equal(e.argv.join(' '),'node run.mjs '+e.task);
    assert.equal(JSON.parse(readFileSync(new URL('../'+e.n8n,import.meta.url))).active,false);
    assert.equal((await run(e.task,JSON.parse(readFileSync(new URL('../'+e.input,import.meta.url))))).external_calls,0);
  }
});
test('bounded, credential-free positive calls and malformed scores',async()=>{
  for(const task of Object.keys(tools)){
    const j=job(task),p=prepare(task,j);
    let calls=0;
    const r=await run(task,j,{crossCheck:true,send:async(url,opts)=>{
      calls++;
      assert.equal(url,endpoint+tools[task][1]);
      assert.equal(opts.redirect,'error');assert.equal(opts.credentials,'omit');
      assert.deepEqual(JSON.parse(opts.body),p.request);
      assert.deepEqual(Object.keys(opts.headers).sort(),['Accept','Content-Type']);
      return Response.json(task==='score'?{...p.answer,scope:'Descriptive scores cover only the settled past cases.'}:p.answer);
    }});
    assert.equal(calls,1);assert.equal(r.action_authorized,false);assert.equal(r.check,'AGREED');
  }
  const s=job('score'),p=prepare('score',s);
  assert.throws(()=>finish(p,{...p.answer,scope:'orders'}));
  assert.throws(()=>finish(p,{...p.answer,scope:'Descriptive scores cover only the settled past cases.',mean_brier:0.333}));
});
