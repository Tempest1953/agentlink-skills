// Operator-owned offline journal. Separate stores for examples, history and jobs.
import {DatabaseSync} from 'node:sqlite';
import {closeSync,openSync,lstatSync} from 'node:fs';
import {createHmac,randomBytes} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {requireThat as ok} from './checks.mjs';
import {parse} from './run.mjs';
import {fields,opinion} from './opinion.mjs';

const safe={action_authorized:false,automatic_retry:false,billing_enabled:false,
  external_calls:0,adoption_credit:0,independently_verified:false};
const validNonce=x=>typeof x==='string' && /^[a-f0-9]{32}$/.test(x);
const purposes=['job','replay','example'];
const sorted=x=>Array.isArray(x)?x.map(sorted):x && typeof x==='object'?
  Object.fromEntries(Object.keys(x).sort().map(k=>[k,sorted(x[k])])):x;

export function init(file,purpose){
  ok(purposes.includes(purpose));
  closeSync(openSync(file,'wx',0o600));
  const db=new DatabaseSync(file);
  try{
    db.exec(`PRAGMA synchronous=FULL;
      CREATE TABLE local(id INTEGER PRIMARY KEY CHECK(id=1),secret BLOB NOT NULL,purpose TEXT NOT NULL);
      CREATE TABLE reviews(id TEXT PRIMARY KEY, task TEXT NOT NULL, scope TEXT NOT NULL,
        revision INTEGER NOT NULL, snapshot TEXT NOT NULL, ticket TEXT UNIQUE NOT NULL,
        receipt TEXT NOT NULL, proof TEXT UNIQUE, outcome TEXT, delta INTEGER);
      CREATE TABLE scored(id TEXT PRIMARY KEY);`);
    db.prepare('INSERT INTO local VALUES(1,?,?)').run(randomBytes(32),purpose);
  }finally{db.close()}
}

function review(db,mac,purpose,task,env){
  fields(env,'job_nonce revision job');
  const {job_nonce,revision,job}=env;
  ok(validNonce(job_nonce) && Number.isSafeInteger(revision) && revision>0 && job.purpose===purpose);
  const result=opinion(task,job);
  const id=mac(['job',job_nonce]);
  const scope=mac([task,job.currency,job.item,job.condition,job.min_warranty_months,
    job.items,job.deadline,job.required,job.before,job.expected]);
  const {as_of,...facts}=job;
  if(task==='buyer')facts.offers=[...job.offers].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  const snapshot=mac([id,facts]);
  const old=db.prepare('SELECT * FROM reviews WHERE id=?').get(id);
  if(old){
    ok(scope===old.scope && revision>=old.revision);
    if(old.snapshot===snapshot){
      if(!old.outcome)db.prepare('UPDATE reviews SET revision=? WHERE id=?').run(revision,id);
      return {status:'DUPLICATE'};
    }
    ok(!old.outcome && revision>old.revision && task!=='score');
  }else ok(revision===1);
  const prior=old?JSON.parse(old.receipt):null;
  const r={task,finding:result.status};
  if(task==='buyer'||task==='shipping'){
    r.currency=job.currency;
    const buyer=task==='buyer';
    // Keep the first documented reference. A change to the reference invalidates
    // the invoice comparison until the operator can reconcile it outside this tool.
    const reference=buyer?result.lowest_complete_total_minor:result.reference_minor??null;
    r.reference_minor=prior?prior.reference_minor:reference;
    const usable=buyer?job.offers.some(o=>o.in_stock===true &&
      o.warranty_months>=job.min_warranty_months && o.delivery_minor!==null && o.fees_minor!==null &&
      o.price_minor+o.delivery_minor+o.fees_minor===r.reference_minor):reference===r.reference_minor;
    const comparable=usable && r.reference_minor!==null && (buyer?result.status==='MATCH':
      ['CANDIDATE','NO_IMPROVEMENT'].includes(result.status));
    r.quoted_difference_minor=comparable?(buyer?r.reference_minor-reference:result.saving_minor):null;
    r.missing_information_seen=!!prior?.missing_information_seen || result.status==='CHECK_REQUIRED';
  }
  if(task==='batch'||task==='changes'){
    r.current_issues=result.issues.length;
    r.drift_seen=!!prior?.drift_seen || result.status==='DRIFT';
    r.missing_information_seen=!!prior?.missing_information_seen ||
      result.issues.some(i=>['MISSING','MISSING_RECORD'].includes(i.code));
  }
  if(task==='timeout'){
    // A contradictory history remains unresolved even if a later message omits it.
    r.applied_seen=!!prior?.applied_seen || (job.same_operation && job.applied_receipt);
    r.absence_seen=!!prior?.absence_seen || (job.same_operation && job.final_nonapplication_receipt);
    r.unknown_seen=!!prior?.unknown_seen || result.status==='OUTCOME_UNKNOWN';
    if(prior?.finding==='EVIDENCE_CONFLICT'||(r.applied_seen && r.absence_seen)){
      result.status=r.finding='EVIDENCE_CONFLICT';
    }
  }
  if(task==='score'){
    const add=db.prepare('INSERT INTO scored VALUES(?)');
    for(const x of job.settled)add.run(mac(['forecast',x.id]));
    r.n=result.sample_size;
    r.brier=result.mean_brier;
    r.candidate_brier=result.paired_candidate_brier??null;
  }
  const ticket=mac(['ticket',id,revision,snapshot,r]);
  db.prepare(`INSERT INTO reviews (id,task,scope,revision,snapshot,ticket,receipt) VALUES(?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET revision=excluded.revision,snapshot=excluded.snapshot,
    ticket=excluded.ticket,receipt=excluded.receipt`).run(id,task,scope,revision,snapshot,ticket,JSON.stringify(r));
  return {status:old?'EVIDENCE_UPDATE':'FIRST_SNAPSHOT',result,receipt:r,ticket};
}

// Only the trusted outcome handler supplies this input. A random local reference
// binds the report to one independent record without storing that record.
function settle(db,mac,body){
  const {ticket,proof_nonce,outcome}=body;
  fields(body,'ticket proof_nonce outcome'+(outcome==='INVOICE'?' currency paid_minor same_scope_all_costs':''));
  ok(typeof ticket==='string' && /^[a-f0-9]{64}$/.test(ticket) && validNonce(proof_nonce));
  const row=db.prepare('SELECT * FROM reviews WHERE ticket=?').get(ticket);
  ok(row && !row.outcome);
  const r=JSON.parse(row.receipt);
  let delta=null;
  if(outcome==='INVOICE'){
    ok(['shipping','buyer'].includes(r.task) && r.quoted_difference_minor!==null &&
      body.same_scope_all_costs===true && body.currency===r.currency &&
      Number.isSafeInteger(body.paid_minor) && body.paid_minor>=0 && body.paid_minor<=10000000000);
    delta=r.reference_minor-body.paid_minor;
  }else if(outcome==='RESUBMISSION_STOPPED'){
    ok(r.task==='timeout' && r.finding==='ALREADY_APPLIED');
  }else if(outcome==='RECOVERED'){
    ok((r.task==='timeout' && r.unknown_seen && r.finding==='ALREADY_APPLIED') ||
      (r.drift_seen && r.current_issues===0));
  }else if(outcome==='ERROR_CONFIRMED')ok(r.drift_seen);
  else if(outcome==='GAP_CONFIRMED')ok(r.missing_information_seen);
  else if(outcome==='PAIRED_SCORE')ok(r.task==='score' && Number.isFinite(r.candidate_brier));
  else ok(['NO_BENEFIT','INCONCLUSIVE'].includes(outcome));
  ok(db.prepare('UPDATE reviews SET proof=?,outcome=?,delta=? WHERE ticket=? AND outcome IS NULL')
    .run(mac(['proof',proof_nonce]),outcome,delta,ticket).changes===1);
  return {status:'OPERATOR_REPORTED',receipt:r,outcome,invoice_difference_minor:delta};
}

function summary(db){
  const byTask={},reported={},amounts={};
  let n=0,sum=0,paired=0,base=0,trial=0;
  for(const row of db.prepare('SELECT receipt,outcome,delta FROM reviews').iterate()){
    const r=JSON.parse(row.receipt);
    byTask[r.task]=(byTask[r.task]??0)+1;
    if(row.outcome)reported[row.outcome]=(reported[row.outcome]??0)+1;
    if(row.delta!==null){
      const a=amounts[r.currency]??={invoices:0,net_difference_minor:0};
      a.invoices++;
      a.net_difference_minor+=row.delta;
      ok(Number.isSafeInteger(a.net_difference_minor));
    }
    if(r.task==='score'){
      n+=r.n; sum+=r.n*r.brier;
      if(r.candidate_brier!==null){
        paired+=r.n; base+=r.n*r.brier; trial+=r.n*r.candidate_brier;
      }
    }
  }
  return {status:'LOCAL_SUMMARY',distinct_local_reviews:byTask,operator_reports:reported,
    reported_invoice_comparisons:amounts,descriptive_only:{settled:n,mean_brier:n?sum/n:null,
      paired,paired_error_reduction:paired?(base-trial)/paired:null}};
}

export function processEvent(file,command,body){
  const stat=lstatSync(file);
  ok(stat.isFile() && stat.nlink===1 && (process.platform==='win32'||(stat.mode&0o077)===0));
  const db=new DatabaseSync(file);
  try{
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA synchronous=FULL; BEGIN IMMEDIATE');
    const {secret,purpose}=db.prepare('SELECT secret,purpose FROM local WHERE id=1').get();
    ok(secret.byteLength===32 && purposes.includes(purpose));
    const mac=x=>createHmac('sha256',secret).update(JSON.stringify(sorted(x))).digest('hex');
    const data=command==='summary'?summary(db):command==='settle'?settle(db,mac,body):
      review(db,mac,purpose,command,body);
    db.exec('COMMIT');
    return {...safe,purpose,simulation:purpose!=='job',...data};
  }finally{db.close()} // Closing with an outstanding transaction rolls back.
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const [command,file,mode,...rest]=process.argv.slice(2);
    ok(file && !rest.length && (command==='init'||mode===undefined));
    if(command==='init'){
      init(file,mode);
      console.log(JSON.stringify({...safe,status:'INITIALISED',purpose:mode}));
    }else{
      let body;
      if(command!=='summary'){
        const parts=[];let n=0;
        for await(const b of process.stdin){n+=b.length;ok(n<=262144);parts.push(b)}
        body=parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(parts)));
      }
      console.log(JSON.stringify(processEvent(file,command,body)));
    }
  }catch{
    console.log(JSON.stringify({...safe,status:'HOLD'}));
    process.exitCode=2;
  }
}
