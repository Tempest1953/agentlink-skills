// Standalone AgentLink check_forecast_calibration. Local JSON input and output only.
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
  const {decision}= score(job);
  console.log(JSON.stringify({version:1,tool:"check_forecast_calibration",purpose:job.purpose,check:"LOCAL_ONLY",external_calls:0,action_authorized:false,result:decision}));
} catch(error) {
  const code=/^[A-Z_]{3,35}$/.test(error?.message)?error.message:"INVALID_INPUT";
  console.error(JSON.stringify({status:"UNVERIFIED",action_authorized:false,code}));
  process.exitCode=2;
}
