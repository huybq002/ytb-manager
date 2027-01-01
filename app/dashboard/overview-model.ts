import {hasAlert,type Channel,type Content,type Job,type Metric} from "./model.ts";
export type Point=[string,number];
export type OverviewSeries={metric:string;kind:"daily"|"snapshot";source:string;unit:string;points:Point[]};
export type TopVideos={date:string;source:string;observed:number;items:{id:string;title:string;value:number}[]};
export type M01Channel=Channel & {published_count:number;series:OverviewSeries[];top:TopVideos|null};
export type M01Summary={total:number;connected:number;published:number;activeJobs:number;platforms:Record<string,{total:number;connected:number}>;recentJobs:{id:string;title:string;status:string;created_at:string}[];alerts:{id:string;title:string}[];items:M01Channel[]};
export const pageSize=10;
export const dayMs=86400000;
export const shift=(d:string,delta:number)=>new Date(Date.parse(d)+delta*dayMs).toISOString().slice(0,10);
export const rangeDays=(from:string,to:string)=>Math.round((Date.parse(to)-Date.parse(from))/dayMs)+1;
export const dailyMetrics=["views","watch_minutes","followers_gained"] as const;
export function compareSeries(series:OverviewSeries|undefined,from:string,to:string){
 const days=rangeDays(from,to),current=new Map<string,number>(),previous=new Map<string,number>();
 for(const [d,v] of series?.points??[]){
  if(!Number.isFinite(v)||v<0)continue;
  if(d>=from&&d<=to)current.set(d,v);
  else if(d>=shift(from,-days)&&d<from)previous.set(shift(d,days),v);
 }
 const sum=(values:Iterable<number>)=>[...values].reduce((a,b)=>a+b,0);
 const paired=[...current.keys()].filter(d=>previous.has(d));
 const pairedCurrent=sum(paired.map(d=>current.get(d)!)),pairedPrevious=sum(paired.map(d=>previous.get(d)!));
 return {days,current,previous,coverage:current.size,priorCoverage:previous.size,pairedDays:paired.length,observed:current.size?sum(current.values()):null,
 pairedCurrent,pairedPrevious,change:paired.length>=3&&pairedPrevious>0?(pairedCurrent-pairedPrevious)/pairedPrevious*100:null};
}
export function recommendation(c:M01Channel,from:string,to:string){
 const x=compareSeries(c.series.find(s=>s.metric==="views"&&s.kind==="daily"),from,to);
 if(c.status==="reauth_required")return {text:"Cấp lại quyền để khôi phục dữ liệu",target:"channels"};
 if(x.coverage===0)return {text:"Chưa có lượt xem theo ngày; kiểm tra quyền hoặc nhập báo cáo",target:"analytics"};
 if(x.change!==null&&x.change>=20)return {text:"Lượt xem tăng trong các ngày đối chiếu — kiểm tra nội dung đóng góp",target:"content"};
 if(x.change!==null&&x.change<=-20)return {text:"Lượt xem giảm trong các ngày đối chiếu — kiểm tra nguồn truy cập và SEO",target:"assistant"};
 if(x.coverage<x.days)return {text:"Chưa đủ ngày báo cáo; kiểm tra độ phủ trước khi kết luận",target:"analytics"};
 return {text:"Theo dõi thêm xu hướng và thử nghiệm SEO",target:"assistant"};
}
export function demoSummary(channels:Channel[],metrics:Metric[],contents:Content[],jobs:Job[],from:string,to:string,page:number):M01Summary{
 const days=rangeDays(from,to),prior=shift(from,-days),ids=new Set(channels.map(c=>c.id));
 const inPeriod=(v:Content)=>!!v.published_at&&v.published_at.slice(0,10)>=from&&v.published_at.slice(0,10)<=to;
 return {total:channels.length,connected:channels.filter(c=>c.status==="connected").length,published:contents.filter(v=>ids.has(v.channel_id)&&inPeriod(v)).length,
 activeJobs:jobs.filter(j=>ids.has(j.channel_id)&&["queued","running"].includes(j.status)).length,
 platforms:Object.fromEntries(["youtube","tiktok","facebook"].map(p=>[p,{total:channels.filter(c=>c.platform===p).length,connected:channels.filter(c=>c.platform===p&&c.status==="connected").length}])),
 recentJobs:jobs.filter(j=>ids.has(j.channel_id)).sort((a,b)=>b.created_at.localeCompare(a.created_at)).slice(0,4).map(j=>({id:j.id,title:channels.find(c=>c.id===j.channel_id)!.title,status:j.status,created_at:j.created_at})),
 alerts:channels.filter(hasAlert).slice(0,3).map(c=>({id:c.id,title:c.title})),
 items:[...channels].sort((a,b)=>a.title.localeCompare(b.title)||a.id.localeCompare(b.id)).slice(page*pageSize,(page+1)*pageSize).map(c=>{
  const series:OverviewSeries[]=[];
  for(const [kind,keys] of [["daily",dailyMetrics],["snapshot",["views","followers"]]] as const){
   for(const metric of keys){
    const rows=metrics.filter(m=>m.channel_id===c.id&&m.entity==="channel"&&m.kind===kind&&m.metric===metric&&m.dimension===""&&m.currency===""&&m.date>= (kind==="daily"?prior:from)&&m.date<=to).sort((a,b)=>a.date.localeCompare(b.date));
    const source=rows.find(m=>m.date>=from)?.source;
    if(source){const selected=rows.filter(m=>m.source===source);series.push({kind,metric,source,unit:selected[0].unit,points:(kind==="snapshot"?selected.slice(-1):selected).map(m=>[m.date,m.value])});}
   }
  }
  const videos=contents.filter(v=>v.channel_id===c.id),obs=metrics.filter(m=>m.channel_id===c.id&&m.entity==="content"&&m.metric==="views"&&m.kind==="snapshot"&&m.date>=from&&m.date<=to).sort((a,b)=>b.date.localeCompare(a.date));
  const first=obs[0],same=obs.filter(m=>m.date===first?.date&&m.source===first?.source).flatMap(m=>{const v=videos.find(v=>v.external_id===m.entity_id);return v?[{id:v.id,title:v.title,value:m.value}]:[];}).sort((a,b)=>b.value-a.value);
  return {...c,published_count:videos.filter(inPeriod).length,series,top:first?{date:first.date,source:first.source,observed:same.length,items:same.slice(0,3)}:null};
 })};
}
