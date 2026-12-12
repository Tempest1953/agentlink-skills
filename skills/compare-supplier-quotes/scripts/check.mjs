// Standalone AgentLink check_buyer_offers. Local JSON input and output only.
function requireThat(value, code = 'INPUT_REJECTED') {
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
async function readLimited(stream,limit) {
  const chunks=[];
  let n=0;
  for await(const bytes of stream) {
    n+=bytes.length;
    requireThat(n<=limit,'TOO_LARGE');
    chunks.push(bytes);
  }
  return new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks));
}
// JSON.parse accepts duplicate properties. Reject them, including escaped equivalents.
function parse(text) {
  const doc=JSON.parse(text), stack=[];
  for(const match of text.matchAll(/"(?:[^"\\]|\\.)*"|[{}\[\]]/g)) {
    const token=match[0];
    if(token==='{'||token==='[') {
      requireThat(stack.length<12,'EXCESS_DEPTH');
      stack.push(new Set());
    } else if(token==='}' || token===']') stack.pop();
    else if(/^\s*:/.test(text.slice(match.index+token.length))) {
      const key=JSON.parse(token),keys=stack.at(-1);
      requireThat(!keys.has(key),'REPEATED_FIELD'); keys.add(key);
    }
  }
  return doc;
}
try {
  requireThat(process.argv.length===2);
  const job=parse(await readLimited(process.stdin,262144));
  requireThat(["example","replay","job"].includes(job?.purpose));
  const {decision}= buyer(job);
  console.log(JSON.stringify({version:1,tool:"check_buyer_offers",purpose:job.purpose,check:"LOCAL_ONLY",external_calls:0,action_authorized:false,result:decision}));
} catch(error) {
  const code=/^[A-Z_]{3,35}$/.test(error?.message)?error.message:"INVALID_INPUT";
  console.error(JSON.stringify({status:"UNVERIFIED",action_authorized:false,code}));
  process.exitCode=2;
}
