import type {Metric} from './model.ts';
/** Side-by-side original observations only, matched by date, scope, metric, source, unit and currency. */
export function compareVideoMetrics(a:Metric[],b:Metric[],channel:string,ids:[string,string],day:string,kind:'daily'|'snapshot'){
 if(!channel||!ids[0]||!ids[1]||ids[0]===ids[1])return [];
 const map=new Map<string,{key:string;metric:string;source:string;unit:string;currency:string;values:[Metric|null,Metric|null];conflicts:[boolean,boolean]}>();
 [a,b].forEach((list,i)=>{const side=i as 0|1;for(const row of list){if(row.channel_id!==channel||row.entity!=='content'||row.entity_id!==ids[side]||row.date!==day||row.kind!==kind||row.dimension||!Number.isFinite(row.value))continue;const key=JSON.stringify([row.metric,row.source,row.unit,row.currency]);let g=map.get(key);if(!g){g={key,metric:row.metric,source:row.source,unit:row.unit,currency:row.currency,values:[null,null],conflicts:[false,false]};map.set(key,g);}if(g.conflicts[side])continue;const prev=g.values[side];if(prev&&prev.value!==row.value){g.conflicts[side]=true;g.values[side]=null;}else g.values[side]=row;}});
 return [...map.values()].sort((x,y)=>x.metric.localeCompare(y.metric)||x.source.localeCompare(y.source)||x.unit.localeCompare(y.unit)||x.currency.localeCompare(y.currency));
}
