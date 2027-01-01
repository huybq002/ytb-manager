export type Channel={id:string;title:string;platform:string;external_id:string;project_id?:string;avatar_url?:string;status:string;last_synced_at?:string;next_sync_at?:string;last_error?:string};
export type Project={id:string;name:string};
export type Metric={channel_id:string;entity:string;entity_id:string;date:string;metric:string;value:number;kind:string;source:string;unit:string;dimension:string;currency:string};
export type Content={id:string;channel_id:string;external_id:string;title:string;url?:string;thumbnail_url?:string;published_at?:string;duration_seconds?:number};
export type Job={id:string;channel_id:string;status:string;error?:string;created_at:string;started_at?:string;available_at?:string;finished_at?:string;pages_completed?:number;failure_count?:number;can_resume?:boolean};
export type Asset={id:string;name:string;provider:string;size_bytes:number;status:string;mime_type:string};
export type Cost={id:string;date:string;amount:number;currency:string;note?:string;project_id?:string;channel_id?:string};
export type Usage={database_bytes:number;media:Record<string,number>;operations:Record<string,number>;r2_enabled:boolean;github?:{owner_used:number;global_used:number;owner_limit:number;global_limit:number}};
export const names:Record<string,string>={youtube:"YouTube",tiktok:"TikTok",facebook:"Facebook"};
export const label:Record<string,string>={viewer_percent:"Tỷ lệ khán giả",following:"Đang theo dõi",views:"Lượt xem",followers:"Người theo dõi",likes:"Lượt thích",comments:"Bình luận",shares:"Chia sẻ",watch_minutes:"Phút xem",avg_watch_seconds:"Thời lượng xem TB (giây)",avg_watch_percent:"Tỷ lệ xem TB",impressions:"Lượt hiển thị",ctr:"CTR",estimated_revenue:"Doanh thu ước tính",reach:"Reach",followers_gained:"Theo dõi mới",followers_lost:"Bỏ theo dõi",engaged_views:"Lượt xem có tương tác",content_count:"Nội dung",audience_watch_ratio:"Retention",relative_retention:"Retention tương đối",completion_rate:"Tỷ lệ xem hết",avg_watch_milliseconds:"Thời lượng xem TB (ms)",cpm:"CPM",rpm:"RPM"};
export const fmt=(n:number|undefined,compact=false)=>n===undefined?"—":new Intl.NumberFormat("vi-VN",{notation:compact?"compact":"standard",maximumFractionDigits:2}).format(n);
export const date=(s?:string)=>s?new Date(s).toLocaleString("vi-VN",{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"}):"Chưa có";
export const safeURL=(s?:string)=>{try{const u=new URL(s||"");return u.protocol==="https:"?u.href:undefined;}catch{return undefined;}};
export const searchMatch=(q:string,...fields:(string|undefined)[])=>fields.join(" ").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().includes(q.trim().normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase());
export const hasAlert=(c:Channel)=>c.status!=="connected"||!!c.last_error||!c.last_synced_at||Date.now()-Date.parse(c.last_synced_at)>2*86400000;
export const latestMetric=(rows:Metric[],channelId:string,metric:string)=>rows.filter(r=>r.channel_id===channelId&&r.metric===metric&&r.kind==="snapshot"&&r.entity==="channel"&&!r.dimension).sort((a,b)=>b.date.localeCompare(a.date)||a.source.localeCompare(b.source))[0];
/** One series per actual channel and source. Never sum across sources or platforms. */
export function chartSeries(rows:Metric[],channels:Channel[],metric:string,limit=4,kind:"daily"|"snapshot"="daily"){
 const grouped=new Map<string,{key:string,name:string,source:string,platform:string,unit:string,currency:string,points:Map<string,number>}>();
 for(const row of rows){
  if(row.kind!==kind||row.entity!=="channel"||row.metric!==metric||row.dimension||!Number.isFinite(row.value))continue;
  const c=channels.find(x=>x.id===row.channel_id);if(!c)continue;
  const key=[c.id,row.source,row.unit,row.currency].join(":");
  let s=grouped.get(key);if(!s){s={key,name:c.title,source:row.source,platform:c.platform,unit:row.unit,currency:row.currency,points:new Map()};grouped.set(key,s);}
  s.points.set(row.date,row.value);
 }
 // Avoid sharing an axis between mismatched units or currencies.
 const list=[...grouped.values()].sort((a,b)=>b.points.size-a.points.size||a.name.localeCompare(b.name));
 const first=list[0];if(!first)return [];
 return list.filter(s=>s.unit===first.unit&&s.currency===first.currency).slice(0,limit);
}
