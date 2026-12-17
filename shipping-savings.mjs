// AgentLink Shipping Savings Check, v1. Same deterministic calculation on the host and offline.
// Single layer, integer millimetres, grams, UTC seconds, one currency in minor units.
const integer=(minimum=0,maximum=1_000_000_000)=>({type:'integer',minimum,maximum});
const bool={type:'boolean'};
const record=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const list=(items,minItems,maxItems)=>({type:'array',items,minItems,maxItems});
const optional=schema=>({anyOf:[schema,{type:'null'}]});
const time=integer(1,4102444800), size=integer(1,10000), grams=integer(1,1000000);
const item=record({length_mm:size,width_mm:size,height_mm:size,weight_g:grams,turn:bool});
const price={
  quoted_at:time,expires_at:time,arrives_by:time,eligible:bool,
  postage:optional(integer()),surcharges:optional(integer()),packing:optional(integer()),other:optional(integer())
};
const existing=record({...price,parcels:integer(1,100)});
const alternative=record({...price,inside_length_mm:size,inside_width_mm:size,inside_height_mm:size,
  tare_g:integer(0,1000000),limit_g:grams});
export const shippingTool={
  name:'check_shipping_savings',
  description:'Can I avoid a second parcel or an expensive shipping label? Compare supplied all-in quotes for a single layer of padded rectangular items. Check weights, delivery deadline, surcharges and a free alternative. Anonymous non-sensitive inputs only. No carrier lookup or label purchase. https://agentlink.agenttrustgate.com/shipping.md',
  inputSchema:record({
    purpose:{type:'string',enum:['example','replay','job']},
    currency:{type:'string',enum:['USD','GBP','EUR','CAD','AUD','NZD','JPY','INR','BRL','CHF','CNY','HKD','SGD','MXN','ZAR','KRW','SEK','NOK','DKK','PLN','AED','SAR']},
    as_of:time,deadline:time,same_shipment:bool,can_combine:bool,
    items:list(item,1,8),current:existing,free_plan:optional(existing),options:list(alternative,1,5)
  }),
  annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false}
};
function matches(v,s){
  if(s.anyOf)return s.anyOf.some(t=>matches(v,t));
  if(s.enum)return s.enum.includes(v);
  if(s.type==='null')return v===null;
  if(s.type==='integer')return Number.isSafeInteger(v)&&v>=s.minimum&&v<=s.maximum;
  if(s.type==='array')return Array.isArray(v)&&v.length>=s.minItems&&v.length<=s.maxItems&&v.every(q=>matches(q,s.items));
  if(s.type==='object')return v!==null&&typeof v==='object'&&!Array.isArray(v)&&
    Object.keys(v).length===s.required.length&&s.required.every(k=>Object.hasOwn(v,k)&&matches(v[k],s.properties[k]));
  return typeof v===s.type;
}
function overlaps(a,b){
  return a.x < b.x+b.l && b.x < a.x+a.l && a.y < b.y+b.w && b.y < a.y+a.w;
}
// A compact packing has coordinates formed by sums of other item edges.
// Keep the most useful positions first and cap the work per quoted carton.
function positions(ids,rotations,skip,axis,limit){
  const possible=new Set([0]);
  for(const i of ids){
    if(i===skip)continue;
    const prior=[...possible];
    for(const pair of rotations[i])for(const n of prior){
      if(n+pair[axis]<limit)possible.add(n+pair[axis]);
      if(possible.size>=48)break;
    }
    if(possible.size>=48)break;
  }
  return [...possible].sort((a,b)=>a-b);
}
function fit(items,box){
  const L=box.inside_length_mm,W=box.inside_width_mm;
  if(items.some(i=>i.height_mm>box.inside_height_mm))return 'HEIGHT';
  if(items.reduce((n,i)=>n+i.length_mm*i.width_mm,0)>L*W)return 'AREA';
  const ids=items.map((_,i)=>i).sort((a,b)=>items[b].length_mm*items[b].width_mm-items[a].length_mm*items[a].width_mm);
  const rotations=items.map(({length_mm:l,width_mm:w,turn})=>
    (turn&&l!==w?[[l,w],[w,l]]:[[l,w]]).filter(([a,b])=>a<=L&&b<=W));
  if(rotations.some(r=>!r.length))return 'FOOTPRINT';
  const coord=ids.map(i=>[positions(ids,rotations,i,0,L),positions(ids,rotations,i,1,W)]);
  const placed=[];
  let budget=40000;
  function visit(k){
    if(k===ids.length)return true;
    const i=ids[k], [xs,ys]=coord[k];
    for(const [l,w] of rotations[i]){
      const maxX=k===0?(L-l)/2:L-l, maxY=k===0?(W-w)/2:W-w;
      for(const y of ys){
        if(y>maxY)break;
        for(let j=0;j<xs.length;j++){
          const x=xs[j];
          if(x>maxX)break;
          if(--budget<0)return false;
          let blocked=false;
          for(const q of placed){
            if(x<q.x+q.l&&q.x<x+l&&y<q.y+q.w&&q.y<y+w){
              // No other start inside this obstruction can fit in this row.
              while(j+1<xs.length&&xs[j+1]<q.x+q.l)j++;
              blocked=true;break;
            }
          }
          if(blocked)continue;
          placed.push({i,x,y,l,w});
          if(visit(k+1))return true;
          placed.pop();
          if(budget<0)return false;
        }
      }
    }
    return false;
  }
  if(!visit(0))return budget<0?'SEARCH_LIMIT':'NO_LAYOUT_FOUND';
  return placed;
}
export function verifyLayout(items,box,layout){
  if(!Array.isArray(layout)||layout.length!==items.length||new Set(layout.map(p=>p.i)).size!==items.length)return false;
  if(items.reduce((n,i)=>n+i.weight_g,box.tare_g)>box.limit_g)return false;
  return layout.every((p,k)=>{
    const a=items[p.i];
    return a&&[p.i,p.x,p.y,p.l,p.w].every(Number.isSafeInteger)&&p.x>=0&&p.y>=0&&
      p.x+p.l<=box.inside_length_mm&&p.y+p.w<=box.inside_width_mm&&a.height_mm<=box.inside_height_mm&&
      ((a.length_mm===p.l&&a.width_mm===p.w)||(a.turn&&a.width_mm===p.l&&a.length_mm===p.w))&&
      layout.slice(0,k).every(q=>!overlaps(p,q));
  });
}
function checkPrice(q,at,deadline){
  if(!q.eligible)return 'INELIGIBLE';
  if(q.quoted_at>at||q.expires_at<=at||q.arrives_by<=at||at-q.quoted_at>900)return 'REFRESH_QUOTE';
  if(q.arrives_by>deadline)return 'LATE';
  if([q.postage,q.surcharges,q.packing,q.other].includes(null))return 'INCOMPLETE_COST';
  return q.postage+q.surcharges+q.packing+q.other;
}
const staticFields={version:1,billing_enabled:false,fee_minor:0,action_authorized:false,realized_saving_verified:false};
export function checkShipping(input){
  if(!matches(input,shippingTool.inputSchema))return {...staticFields,status:'INVALID_INPUT'};
  const {purpose,currency,deadline,as_of,items,current,free_plan,options}=input;
  const at=purpose==='job'?Math.floor(Date.now()/1000):as_of;
  const base={...staticFields,purpose,currency,simulation:purpose!=='job'};
  const stop=reason=>({...base,status:'CHECK_REQUIRED',reason});
  if(!input.same_shipment||!input.can_combine)return stop('CONFIRM_SCOPE');
  if(as_of>at||at-as_of>300||deadline<=at)return stop('CHECK_TIME');
  const now=checkPrice(current,at,deadline);
  if(typeof now!=='number')return stop('CURRENT_'+now);
  const free=free_plan===null?null:checkPrice(free_plan,at,deadline);
  if(typeof free==='string')return stop('FREE_'+free);
  const reference=Math.min(now,free??now);
  const result={...base,current_minor:now,free_minor:free,reference_minor:reference,options:[]};
  let best=null;
  for(const [index,box] of options.entries()){
    const total=checkPrice(box,at,deadline);
    const gross=items.reduce((n,i)=>n+i.weight_g,box.tare_g);
    const layout=typeof total!=='number'?total:gross>box.limit_g?'OVERWEIGHT':fit(items,box);
    if(typeof layout==='string'){
      result.options.push({index,reason:layout});
      continue;
    }
    if(!verifyLayout(items,box,layout))return stop('LAYOUT_UNVERIFIED');
    result.options.push({index,total_minor:total});
    if(!best||total<best.total_minor)best={index,total_minor:total,gross_g:gross,layout_mm:layout};
  }
  const incomplete=result.options.some(x=>['INCOMPLETE_COST','REFRESH_QUOTE','SEARCH_LIMIT','NO_LAYOUT_FOUND'].includes(x.reason));
  if(!best)return {...result,status:'CHECK_REQUIRED',reason:'NO_VERIFIED_OPTION'};
  if(best.total_minor>=reference)return {...result,status:incomplete?'CHECK_REQUIRED':'NO_IMPROVEMENT',saving_minor:0};
  return {...result,status:'CANDIDATE',candidate:best,saving_minor:reference-best.total_minor,
    advantage_vs_free_minor:free===null?null:free-best.total_minor,
    recheck_before:Math.min(...[current,free_plan,options[best.index]].filter(Boolean).map(q=>Math.min(q.expires_at,q.quoted_at+901,q.arrives_by))),
    next:'VERIFY_FIT_RATES_AND_TERMS_LOCALLY'};
}
