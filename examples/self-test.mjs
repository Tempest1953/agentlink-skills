// Run from a trusted checkout. Temporary synthetic store, removed on exit.
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {init,processEvent} from '../value.mjs';
const sample=name=>JSON.parse(readFileSync(new URL('../samples/'+name+'.json',import.meta.url)));
const dir=mkdtempSync(join(tmpdir(),'agentlink-example-'));
try{
  const db=join(dir,'example.sqlite');
  init(db,'example');
  const event=(n,job,revision=1)=>({job_nonce:n.toString(16).padStart(32,'0'),revision,job});
  const check=(task,input,expected)=>{
    const r=processEvent(db,task,input);
    assert.ok(r.simulation && !r.action_authorized && !r.automatic_retry &&
      !r.billing_enabled && r.external_calls===0 && r.adoption_credit===0);
    assert.equal(r.result?.status??r.status,expected);
    return r;
  };
  const q=sample('buyer');
  const first=check('buyer',event(1,q),'CHECK_REQUIRED');
  assert.equal(first.receipt.reference_minor,76900);
  check('buyer',event(1,q),'DUPLICATE');
  q.offers[2].warranty_months=24;
  const updated=check('buyer',event(1,q,2),'MATCH');
  assert.equal(updated.receipt.quoted_difference_minor,3000);
  check('settle',{ticket:updated.ticket,proof_nonce:'a'.repeat(32),outcome:'INVOICE',
    currency:'GBP',paid_minor:74500,same_scope_all_costs:true},'OPERATOR_REPORTED');
  const batch=check('batch',event(2,sample('batch')),'DRIFT');
  assert.equal(batch.receipt.current_issues,2);
  const shipping=check('shipping',event(3,sample('shipping')),'CANDIDATE');
  assert.equal(shipping.receipt.quoted_difference_minor,786);
  const timeout=check('timeout',event(4,sample('timeout')),'OUTCOME_UNKNOWN');
  assert.equal(timeout.result.block_resubmission,true);
  const fields=check('changes',event(5,sample('changes')),'DRIFT');
  assert.equal(fields.receipt.current_issues,3);
  const paired=check('score',event(6,sample('paired')),'DESCRIPTIVE_ONLY');
  assert.ok(Math.abs(paired.receipt.brier-0.12)<1e-12);
  assert.ok(Math.abs(paired.receipt.candidate_brier-0.14/3)<1e-12);
  const data=check('summary',undefined,'LOCAL_SUMMARY');
  assert.deepEqual(data.reported_invoice_comparisons,{GBP:{invoices:1,net_difference_minor:2400}});
  assert.deepEqual(data.distinct_local_reviews,{buyer:1,batch:1,shipping:1,timeout:1,changes:1,score:1});
  console.log(JSON.stringify({...data,checks:'PASS',fictional:true,
    initial_quote_difference_gbp_minor:3000,unsettled_shipping_offer_usd_minor:786}));
}finally{rmSync(dir,{recursive:true,force:true})}
