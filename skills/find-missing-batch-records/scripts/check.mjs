// Standalone AgentLink verify_batch_handoff. Local JSON input and output only.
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
  const {decision}= batch(job);
  console.log(JSON.stringify({version:1,tool:"verify_batch_handoff",purpose:job.purpose,check:"LOCAL_ONLY",external_calls:0,action_authorized:false,result:decision}));
} catch(error) {
  const code=/^[A-Z_]{3,35}$/.test(error?.message)?error.message:"INVALID_INPUT";
  console.error(JSON.stringify({status:"UNVERIFIED",action_authorized:false,code}));
  process.exitCode=2;
}
