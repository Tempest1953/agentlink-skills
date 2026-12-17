// Local checks only. No files, credentials, remote tools or model calls.
import {prepare,requireThat as ok} from './checks.mjs';
import {checkShipping} from './shipping-savings.mjs';

export const fields=(o,names)=>{
  const ks=names.split(' ');
  ok(o && typeof o==='object' && !Array.isArray(o) &&
    Object.keys(o).length===ks.length && ks.every(k=>Object.hasOwn(o,k)));
};
function changes(job){
  fields(job,'purpose required before after');
  const {required,before,after}=job;
  const key=k=>typeof k==='string' && /^[a-zA-Z][a-zA-Z0-9_.-]{0,47}$/.test(k);
  ok(Array.isArray(required) && required.length>0 && required.length<=64 &&
    required.every(key) && new Set(required).size===required.length);
  for(const row of [before,after]){
    ok(row && typeof row==='object' && !Array.isArray(row) && Object.keys(row).length<=64);
    for(const [k,v] of Object.entries(row))ok(key(k) && (v===null || typeof v==='boolean' ||
      Number.isSafeInteger(v) || (typeof v==='string' && v.length>0 && v.length<=256)));
  }
  const issues=[];
  required.forEach((k,i)=>{
    ok(Object.hasOwn(before,k) && before[k]!==null);
    const code=(!Object.hasOwn(after,k)||after[k]===null)?'MISSING':
      typeof before[k]!==typeof after[k]?'TYPE_CHANGED':before[k]!==after[k]?'VALUE_CHANGED':null;
    if(code)issues.push({position:i+1,code});
  });
  return {status:issues.length?'DRIFT':'MATCH_ON_SELECTED_FIELDS',issues};
}
function timeout(job){
  fields(job,'purpose same_operation applied_receipt final_nonapplication_receipt');
  const {same_operation:s,applied_receipt:a,final_nonapplication_receipt:b}=job;
  ok([s,a,b].every(x=>typeof x==='boolean'));
  const status=!s || (a && b)?'EVIDENCE_CONFLICT':a?'ALREADY_APPLIED':b?'REVIEW_FINAL_ABSENCE':'OUTCOME_UNKNOWN';
  return {status,block_resubmission:true,retry_authorized:false};
}
export function asScore(job){
  if(!Object.hasOwn(job,'recorded_before_outcomes'))return {base:job};
  fields(job,'purpose recorded_before_outcomes settled');
  ok(job.recorded_before_outcomes===true && Array.isArray(job.settled) && job.settled.length<=200);
  const base={purpose:job.purpose,settled:[]}, trial={purpose:job.purpose,settled:[]};
  for(const row of job.settled){
    fields(row,'id p_up outcome candidate');
    const {candidate,...original}=row;
    base.settled.push(original);
    trial.settled.push({...original,p_up:candidate});
  }
  return {base,trial};
}
export function opinion(task,job){
  ok(['job','replay','example'].includes(job?.purpose));
  if(task==='timeout')return timeout(job);
  if(task==='changes')return changes(job);
  if(task==='shipping'){
    const result=checkShipping(job);
    ok(result.status!=='INVALID_INPUT');
    if(result.status==='CANDIDATE' && job.purpose==='job')ok(Date.now()/1000<result.recheck_before);
    return result;
  }
  if(task==='score'){
    const {base,trial}=asScore(job);
    const d=prepare('score',base).decision;
    if(!trial)return d;
    const second=prepare('score',trial).decision;
    return {...d,paired_candidate_brier:second.mean_brier,
      paired_error_reduction:d.mean_brier-second.mean_brier,timing:'CALLER_ATTESTED'};
  }
  ok(task==='buyer' || task==='batch');
  const result=prepare(task,job).decision;
  if(task==='buyer' && job.purpose==='job'){
    const now=Date.now(), age=now-Date.parse(job.as_of);
    ok(age>=0 && age<=60000 && job.offers.every(o=>now-Date.parse(o.observed_at)<=job.max_age_minutes*60000));
  }
  return result;
}
