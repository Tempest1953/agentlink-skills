// Operator-owned event adapter. No timers, callbacks to users or automatic retries.
// Node 22.13+ with built-in SQLite. One local file in a private directory.
import { DatabaseSync } from 'node:sqlite';
import { openSync, closeSync, lstatSync } from 'node:fs';
import { createHmac, randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { prepare, finish, requireThat as check } from './checks.mjs';
import { parse } from './run.mjs';

const routes = new Map([
  ['buyer', ['quotes','goods_price','same_item_offers','quotes.received','check_buyer_offers']],
  ['batch', ['work','compare_rows','tables_common_key','batch.reconciliation_needed','verify_batch_handoff']]
]);
const expires = '2027-01-16T08:00:00.000Z';
const stop = {action_authorized:false, automatic_retry:false, payment_authorized:false};
const safe = {version:'alb/0.1',mode:'DISCOVERY_ONLY',mcp_tool:'agentlink_beacon',
  operator_opt_in_required:true,price_usd:0,adoption_credit:0,expires_at:expires,
  authorizes_actions:false,executes_tools:false,sends_messages:false,billing_enabled:false,
  automatic_retry:false,task_completed:false,compliance_certified:false,
  remaining_questions:0,decision:'SUGGESTION'};
const inWindow = () => Date.now() >= Date.parse('2026-12-16T00:00:00Z') && Date.now() < Date.parse(expires);

async function limited(source, max) {
  let length=0;
  const chunks=[];
  for await (const chunk of source) {
    length+=chunk.byteLength;
    check(length<=max);
    chunks.push(chunk);
  }
  return parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
}

// Every outbound byte is determined by the selected operator mode. Never read
// a URL, network permission or tool name from an event or discovery response.
async function confirm(task,send) {
  check(inWindow() && routes.has(task));
  const [topic,goal,evidence,event,tool]=routes.get(task);
  const url='https://agentlink.agenttrustgate.com/v1/beacon?'+new URLSearchParams({topic,goal,evidence});
  const r=await send(url,{method:'GET',headers:{Accept:'application/json'},redirect:'error',
    credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(8000)});
  check(r.status===200 && !r.redirected && r.url===url &&
    /^application\/json(?:\s*;|$)/i.test(r.headers.get('content-type')||''));
  const data=await limited(r.body,16384);
  check(inWindow() && !Object.hasOwn(data,'question'));
  for(const [k,v] of Object.entries({...safe,topic,goal,evidence,event,tool}))
    check(Object.hasOwn(data,k) && data[k]===v);
}

export function initialise(file) {
  closeSync(openSync(file,'wx',0o600));
  const db=new DatabaseSync(file);
  try {
    db.exec(`PRAGMA synchronous=FULL;
      CREATE TABLE local_key (id INTEGER PRIMARY KEY CHECK(id=1), secret BLOB NOT NULL);
      CREATE TABLE events (id TEXT PRIMARY KEY, scope TEXT NOT NULL, rev INTEGER NOT NULL,
        snapshot TEXT NOT NULL, state TEXT NOT NULL CHECK(state IN ('pending','done','held')));`);
    db.prepare('INSERT INTO local_key VALUES(1,?)').run(randomBytes(32));
  } finally { db.close(); }
}
function canonical(v) {
  if(Array.isArray(v))return v.map(canonical);
  return v && typeof v==='object' ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])) : v;
}
function snapshot(job) {
  // A changed read time alone is not new evidence. Recheck freshness first.
  const {as_of,...facts}=job;
  if(facts.offers)facts.offers=[...facts.offers].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  return canonical(facts);
}
function fresh(job) {
  if(job.purpose!=='job'||!job.offers)return;
  const now=Date.now(),asOf=Date.parse(job.as_of);
  check(asOf<=now && now-asOf<=60000);
  check(job.offers.every(o=>now-Date.parse(o.observed_at)<=job.max_age_minutes*60000));
}
function claim(db,id,scope,rev,hash) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const row=db.prepare('SELECT * FROM events WHERE id=?').get(id);
    if(row) {
      check(row.state==='done' && row.scope===scope && rev>=row.rev);
      check(rev!==row.rev || row.snapshot===hash);
      if(hash===row.snapshot) {
        db.prepare('UPDATE events SET rev=? WHERE id=?').run(rev,id);
        db.exec('COMMIT');
        return 'DUPLICATE';
      }
      db.prepare("UPDATE events SET rev=?, snapshot=?, state='pending' WHERE id=?").run(rev,hash,id);
    } else {
      check(rev===1);
      db.prepare("INSERT INTO events VALUES(?,?,?,?,'pending')").run(id,scope,rev,hash);
    }
    db.exec('COMMIT');
    return row?'EVIDENCE_UPDATE':'FIRST_SNAPSHOT';
  } catch(error) { db.exec('ROLLBACK'); throw error; }
}

// Bind task and beacon to trusted local configuration, outside the envelope.
// A held or unfinished record needs reconciliation. It is never auto-cleared.
export async function review(file,task,envelope,{beacon=false,send=globalThis.fetch}={}) {
  check(['buyer','batch','score'].includes(task) && typeof beacon==='boolean' && (!beacon||routes.has(task)));
  check(envelope && Object.keys(envelope).sort().join(' ')==='job job_nonce revision');
  const {job_nonce,revision,job}=envelope;
  check(typeof job_nonce==='string' && /^[a-f0-9]{32}$/.test(job_nonce) && Number.isSafeInteger(revision) && revision>=1);
  const prepared=prepare(task,job);
  fresh(job);
  const live=beacon && job.purpose==='job';
  if(live) {
    check(inWindow());
    if(task==='buyer')check(job.offers.length>=2);
    if(task==='batch')check(job.received.length>0);
  }
  check(lstatSync(file).isFile());
  const db=new DatabaseSync(file);
  try {
    db.exec('PRAGMA synchronous=FULL; PRAGMA trusted_schema=OFF;');
    const key=db.prepare('SELECT secret FROM local_key WHERE id=1').get().secret;
    check(key.byteLength===32);
    const mac=value=>createHmac('sha256',key).update(JSON.stringify(value)).digest('hex');
    const id=mac(['job',job_nonce]);
    const scope=mac([task,job.purpose,beacon,job.item,job.currency,job.condition]);
    const mark=claim(db,id,scope,revision,mac([id,snapshot(job)]));
    if(mark==='DUPLICATE')return {...stop,status:mark,discovery_calls:0,external_calls:0};
    const end=db.prepare("UPDATE events SET state=? WHERE id=? AND rev=? AND state='pending'");
    try {
      if(live)await confirm(task,send);
      fresh(job);
      const result=finish(prepared);
      check(end.run('done',id,revision).changes===1);
      return {...result,...stop,status:mark,discovery_calls:Number(live),external_calls:Number(live)};
    } catch(error) {
      end.run('held',id,revision);
      throw error;
    }
  } finally { db.close(); }
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try {
    const [task,file,flag,...rest]=process.argv.slice(2);
    check(file && rest.length===0 && (flag===undefined || flag==='--beacon'));
    if(task==='init'){
      check(!flag);
      initialise(file);
      console.log(JSON.stringify({...stop,status:'INITIALISED'}));
    } else {
      const event=await limited(process.stdin,262144);
      console.log(JSON.stringify(await review(file,task,event,{beacon:flag==='--beacon'})));
    }
  } catch {
    console.log(JSON.stringify({...stop,status:'HOLD'}));
    process.exitCode=2;
  }
}
