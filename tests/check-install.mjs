// Run from the distribution root. The argument is a separate installer output directory.
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {run} from '../run.mjs';
for (const {task,skill,input} of JSON.parse(fs.readFileSync('workflows.json')).workflows) {
  const root=path.resolve(process.argv[2] || 'skills',skill);
  const content=fs.readFileSync(path.join(root,'SKILL.md'),'utf8');
  assert.ok(content.startsWith('---\nname: '+skill+'\ndescription: '));
  assert.ok(content.includes('assets/example.json') && content.includes('scripts/check.mjs'));
  const demo=JSON.parse(fs.readFileSync(path.join(root,'assets/example.json')));
  assert.deepEqual(demo,JSON.parse(fs.readFileSync(input)));
  function invoke(job) {
    return spawnSync(process.execPath,['scripts/check.mjs'],{cwd:root,input:JSON.stringify(job),encoding:'utf8',timeout:4000});
  }
  const changed=structuredClone(demo);
  if(task==='buyer')changed.offers[2].warranty_months=24;
  if(task==='batch')changed.received=changed.expected;
  if(task==='score')changed.settled[1].outcome=1;
  for(const example of [demo,changed]){
    const r=invoke(example);
    assert.equal(r.status,0,r.stderr);
    assert.deepEqual(JSON.parse(r.stdout),await run(task,example));
  }
  const rejected=invoke({...demo,extra:true});
  assert.equal(rejected.status,2); assert.equal(JSON.parse(rejected.stderr).status,'UNVERIFIED');
  console.log('PASS standalone '+skill+' example, new evidence and invalid input');
}
