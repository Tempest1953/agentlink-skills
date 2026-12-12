import fs from 'node:fs';
import assert from 'node:assert/strict';
import {run} from '../run.mjs';
const log=fs.readFileSync(process.argv[2],'utf8');
const start=log.search(/^\{\r?$/m), stop=log.lastIndexOf('\n}');
if(start<0 || stop<0) throw Error('Missing n8n report');
const data=JSON.parse(log.slice(start,stop+2));
assert.ok(!data.data.resultData.error);
for(const task of ['buyer','batch','score']){
  const rows=data.data.resultData.runData['Check '+task];
  const sample=JSON.parse(fs.readFileSync('samples/'+task+'.json','utf8'));
  const reference=await run(task,sample);
  assert.deepEqual(rows[0].data.main[0][0].json,reference);
  console.log('PASS n8n',task,reference.result.status);
}
