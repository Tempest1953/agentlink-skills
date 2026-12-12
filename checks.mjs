// Portable, deterministic code. No imports, storage, callbacks or network access.
// The n8n generator embeds this same implementation in a Code node.
export const tools = {
  batch: ['verify_batch_handoff', '/v1/verify-batch-handoff'],
  buyer: ['check_buyer_offers', '/v1/check-buyer-offers'],
  score: ['check_forecast_calibration', '/v1/forecast-calibration']
};
export function requireThat(value, code = 'INPUT_REJECTED') {
  if (!value) throw Error(code);
}
function exact(obj, names) {
  const keys = names.split(' ');
  requireThat(obj && typeof obj === 'object' && !Array.isArray(obj) &&
    Object.keys(obj).length === keys.length && keys.every(k => Object.hasOwn(obj,k)), 'CHECK_FIELDS');
}
function list(xs, max, min = 1) {
  requireThat(Array.isArray(xs) && xs.length >= min && xs.length <= max, 'CHECK_COUNT');
}
function alias(s) {
  requireThat(typeof s === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,63}$/.test(s), 'CHECK_ALIAS');
}
function unique(rows) {
  const ids = rows.map(r => r.id);
  ids.forEach(alias);
  requireThat(new Set(ids).size === ids.length, 'DUPLICATE_ID');
}
function batch(job) {
  exact(job,'purpose expected received');
  list(job.expected,200);
  list(job.received,200,0);
  // Only equality is needed. Recode both keys and values inside this invocation.
  const ids = new Map(), values = new Map();
  function ordinal(map, value) {
    if (!map.has(value)) map.set(value, map.size+1);
    return map.get(value);
  }
  function encode(row) {
    exact(row,'id value');
    alias(row.id);
    const v = row.value;
    requireThat((typeof v === 'string' && v.length > 0 && v.length <= 256) ||
      Number.isSafeInteger(v) || typeof v === 'boolean', 'CHECK_VALUE');
    return {id: 'r'+ordinal(ids,row.id), v: ordinal(values,v)};
  }
  const baseline = job.expected.map(encode), candidate = job.received.map(encode);
  unique(job.expected);
  const expected = new Map(baseline.map(x=>[x.id,x.v]));
  const counts = {baseline:baseline.length,candidate:candidate.length,matched:0};
  const freq = new Map(), issues = [], retry_ids = [];
  for (const {id} of candidate) {
    freq.set(id,(freq.get(id)||0)+1);
    if (freq.get(id) === 2) issues.push({code:'CANDIDATE_DUPLICATE_ID',id});
  }
  for (const {id,v} of baseline) {
    if (freq.get(id)>1) continue;
    if (!freq.has(id)) issues.push({code:'MISSING_RECORD',id});
    else if (!candidate.some(x=>x.id===id && x.v===v)) issues.push({code:'FIELDS_CHANGED',id,fields:['v']});
    else {counts.matched++;continue;}
    retry_ids.push(id);
  }
  for (const id of freq.keys()) if (!expected.has(id)) issues.push({code:'UNEXPECTED_RECORD',id});
  const status = issues.length ? 'DRIFT' : 'MATCH';
  const request = {key_field:'id',compare_fields:['v'],baseline,candidate};
  const answer = {status,scope:'SUPPLIED_BATCH_RECORDS',counts,retry_ids,issues};
  // rN maps to the Nth distinct input ID in expected-then-received order.
  return {request,answer,decision:{status,counts,issues:issues.map(({id,code})=>({row:id,code}))},
    eligible:status==='DRIFT'};
}
function utc(s) {
  requireThat(typeof s === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString()===s.slice(0,-1)+'.000Z','CHECK_TIMESTAMP');
  return Date.parse(s);
}
function integer(x, max=1000000000) {
  requireThat(Number.isSafeInteger(x) && x>=0 && x<=max,'CHECK_RANGE');
}
function buyer(job) {
  exact(job,'purpose item currency condition as_of max_age_minutes min_warranty_months offers');
  list(job.offers,100);
  alias(job.item);
  requireThat(typeof job.currency==='string' && /^[A-Z]{3}$/.test(job.currency)
    && ['new','used','refurbished'].includes(job.condition),'CHECK_PRODUCT');
  const timestamp = utc(job.as_of);
  integer(job.max_age_minutes,10080);requireThat(job.max_age_minutes>=1);
  integer(job.min_warranty_months,1200); requireThat(job.min_warranty_months>=1);
  const complete=[], pending=[];
  const quotes = job.offers.map((o,i)=>{
    exact(o,'id item currency condition observed_at in_stock price_minor delivery_minor fees_minor warranty_months');
    requireThat(o.item===job.item && job.currency===o.currency && job.condition===o.condition,'NOT_COMPARABLE');
    integer(o.price_minor);
    for(const n of [o.delivery_minor,o.fees_minor]) if(n!==null) integer(n);
    if (o.warranty_months!==null) integer(o.warranty_months,1200);
    requireThat([true,false,null].includes(o.in_stock));
    const age=timestamp-utc(o.observed_at);
    const id='q'+(i+1), total=o.price_minor+(o.delivery_minor??0)+(o.fees_minor??0);
    const stale=age<0 || age>job.max_age_minutes*60000;
    // A stale or future observation cannot support an exclusion or a price.
    requireThat(!stale,'REFRESH_QUOTES');
    if(o.in_stock!==false && (o.warranty_months===null || o.warranty_months>=job.min_warranty_months)) {
      const missing=[];
      if(o.in_stock===null) missing.push('stock');
      if(o.warranty_months===null) missing.push('warranty');
      if(o.delivery_minor===null) missing.push('delivery_cost');
      if(o.fees_minor===null) missing.push('tax_and_other_fees');
      if(missing.length) pending.push({id,total,missing});
      else complete.push({id,total});
    }
    return {id,product_id:'item',seller:'withheld',source:'withheld',currency:job.currency,
      condition:job.condition,observed_at:o.observed_at,in_stock:o.in_stock,price_minor:o.price_minor,
      delivery_minor:o.delivery_minor,other_fees_minor:o.fees_minor,delivery_by:null,warranty_months:o.warranty_months};
  });
  unique(job.offers);
  const lowest=complete.length?Math.min(...complete.map(q=>q.total)):null;
  const best=complete.filter(q=>q.total===lowest).map(q=>q.id).sort();
  const checks=pending.filter(q=>lowest===null || q.total<=lowest).map(({id,missing})=>({id,missing}));
  const status=checks.length?'CHECK_REQUIRED':best.length?'MATCH':'NO_MATCH';
  const request={product_id:'item',currency:job.currency,condition:job.condition,as_of:job.as_of,
    max_quote_age_minutes:job.max_age_minutes,min_warranty_months:job.min_warranty_months,
    response_format:'compact',quotes};
  const answer={status,scope:'CALLER_SUPPLIED_QUOTES',currency:job.currency,authorizes_purchase:false,
    lowest_complete_total_minor:lowest,lowest_complete_quote_ids:best,response_format:'compact',checks};
  return {request,answer,decision:answer,eligible:true};
}
function score(job) {
  exact(job,'purpose settled');
  list(job.settled,200);
  const buckets=Array.from({length:10},()=>[]);
  let sum=0;
  const forecasts=job.settled.map((row,i)=>{
    exact(row,'id p_up outcome');
    const {p_up:p,outcome:y}=row;
    requireThat(Number.isFinite(p) && p>=0 && p<=1 && (y===0 || y===1),'CHECK_SETTLED_BINARY');
    let b=0; while(b<9 && p>=(b+1)/10) b++;
    buckets[b].push([p,y]);
    sum+=(p-y)*(p-y);
    return {id:'f'+(i+1),p_up:p,outcome:y};
  });
  unique(job.settled);
  const n=forecasts.length;
  const bins=buckets.flatMap((a,index)=>a.length?[{index,count:a.length,
    mean_p_up:a.reduce((s,[p])=>s+p,0)/a.length,observed_up_rate:a.reduce((s,[,y])=>s+y,0)/a.length}]:[]);
  const answer={sample_size:n,mean_brier:sum/n,baseline_brier:0.25,adjusted_mean_brier:null,
    bins,checkpoint:n<30?'BELOW_30':'REACHED_30',candidate:null};
  return {request:{forecasts},answer,decision:{status:'DESCRIPTIVE_ONLY',...answer},eligible:true};
}
export function prepare(task,job) {
  requireThat(Object.hasOwn(tools,task),'UNKNOWN_TASK');
  requireThat(['example','replay','job'].includes(job?.purpose),'CHECK_PURPOSE');
  const p=({batch,buyer,score})[task](job);
  return {...p,task,purpose:job.purpose,eligible:p.eligible && job.purpose==='job'};
}
function same(want, got) {
  if (want===got) return true;
  if (typeof want==='number') return Number.isFinite(got) && !Number.isInteger(want) && Math.abs(want-got)<1e-12;
  if (!want || typeof want!=='object' || !got || typeof got!=='object') return false;
  const keys=Object.keys(want);
  return Array.isArray(want)===Array.isArray(got) && keys.length===Object.keys(got).length &&
    keys.every(k=>Object.hasOwn(got,k) && same(want[k],got[k]));
}
export function finish(p,reply=undefined) {
  const checked=reply!==undefined;
  if(checked) {
    requireThat(p.eligible,'NO_EXTERNAL_CALL');
    if(p.task==='score') {
      requireThat(typeof reply?.scope==='string' && reply.scope.startsWith('Descriptive scores cover only the settled past cases'),'CHECK_SCOPE');
      const {scope,...rest}=reply;
      reply=rest;
    }
    requireThat(same(p.answer,reply),'DISAGREEMENT');
  }
  return {version:1,tool:tools[p.task][0],purpose:p.purpose,check:checked?'AGREED':'LOCAL_ONLY',
    external_calls:checked?1:0,action_authorized:false,result:p.decision};
}
