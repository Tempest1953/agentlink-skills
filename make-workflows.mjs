// Deterministic offline builds from the same checks as the local journal.
import {readFileSync,writeFileSync} from 'node:fs';
const local=path=>readFileSync(path,'utf8').replace(/^import .*;$/gm,'').replace(/^export /gm,'');
const code=`"use strict";
const checkShipping=(()=>{
${local('shipping-savings.mjs')}
return checkShipping;
})();
${local('checks.mjs')}
const ok=requireThat;
${local('opinion.mjs')}
const guard={action_authorized:false, automatic_retry:false, billing_enabled:false,
  external_calls:0, adoption_credit:0, independently_verified:false};
function evaluate(input){
  fields(input,'task job');
  ok(['buyer','shipping','batch','timeout','changes','score'].includes(input.task));
  const result=opinion(input.task,input.job);
  return {...guard,task:input.task,purpose:input.job.purpose,status:'REVIEW_ONLY',result};
}
`;
const format=(file,obj)=>writeFileSync(file,JSON.stringify(obj,null,2)+'\n');
const child=JSON.parse(readFileSync('n8n/buyer.json','utf8'));
child.name='AgentLink offline second opinion for six job types';
child.nodes[0].id='ec10cb20-357d-41e8-b010-03e593c960a8';
child.nodes[1].id='ec10cb20-357d-41e8-b010-03e593c960a9';
child.nodes[1].parameters.jsCode=code+`
try {
  const rows=$input.all();
  ok(rows.length===1);
  return [{json:evaluate(rows[0].json)}];
}catch{return [{json:{...guard,status:'HOLD'}}]}
`;
format('n8n/review.json',child);
const id='d19776f10a4ad188',worker='a343573426782ad4';
format('node-red/review.json',[
  {id,type:'subflow',name:'AgentLink offline second opinion',category:'',info:'One {task, job} on msg.payload. Read-only review. HOLD on invalid data. No network or retry. Use the private journal separately for receipt workflows.',in:[{x:60,y:80,wires:[{id:worker}]}],out:[{x:420,y:80,wires:[{id:worker,port:0}]}],env:[],meta:{},color:'#B8D9D3'},
  {id:worker,type:'function',z:id,name:'Check locally',func:code+`
try{return {payload:evaluate(msg.payload)}}catch{return {payload:{...guard,status:'HOLD'}}}
`,outputs:1,timeout:'0',noerr:0,initialize:'',finalize:'',libs:[],x:240,y:80,wires:[[]]}]);
