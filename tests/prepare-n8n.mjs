// Temporary isolated CLI database only. Give the caller and sub-workflows test IDs.
import fs from 'node:fs';
import assert from 'node:assert/strict';
const tasks=['buyer','batch','score'];
const flows=[], nodes=[], connections={};
function add(name,type,typeVersion,parameters) {
  const previous=nodes.at(-1);
  nodes.push({id:'fe867981-b2dc-425c-aa89-51e791186a8'+nodes.length,name,
    type:'n8n-nodes-base.'+type,typeVersion,position:[nodes.length*260,0],parameters});
  if (previous) connections[previous.name]={main:[[{node:name,type:'main',index:0}]]};
}
add('Start','manualTrigger',1,{});
for (const task of tasks) {
  const w=JSON.parse(fs.readFileSync('n8n/'+task+'.json','utf8'));
  assert.equal(w.active,false);
  const sample=JSON.parse(fs.readFileSync('samples/'+task+'.json','utf8'));
  w.id='ALfixture000000'+tasks.indexOf(task);
  flows.push(w);
  add('Load '+task,'code',2,{jsCode:'return [{json:'+JSON.stringify(sample)+'}];'});
  add('Check '+task,'executeWorkflow',1.3,{source:'database',workflowId:{__rl:true,mode:'id',value:w.id},
    mode:'once',options:{waitForSubWorkflow:true}});
}
flows.push({name:'Offline check examples',id:'ALexample0000000',nodes,connections,active:false,settings:{executionOrder:'v1'}});
process.stdout.write(JSON.stringify(flows));
