// Three fictional supplier offers. No requests, payments or agent telemetry.
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomBytes} from 'node:crypto';
import {initialise,review} from '../repeat.mjs';

const dir=mkdtempSync(join(tmpdir(),'agentlink-quote-'));
try {
  const file=join(dir,'demo.sqlite');
  initialise(file);
  const job=JSON.parse(readFileSync(new URL('../samples/buyer.json',import.meta.url)));
  if(job.purpose!=='example')throw Error('EXAMPLE_ONLY');
  let job_nonce=randomBytes(16).toString('hex');
  const run=async revision=>{
    const result=await review(file,'buyer',{job_nonce,revision,job});
    console.log(JSON.stringify({purpose:'example',...result}));
  };
  await run(1);
  await run(1);
  job.offers[2].warranty_months=24;
  await run(2);
  job_nonce=randomBytes(16).toString('hex');
  job.offers[2].warranty_months=12;
  await run(1);
} finally { rmSync(dir,{recursive:true,force:true}); }
