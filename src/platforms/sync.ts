import { Db, jsonFetch, ApiError } from "../core/db.ts";
import { metric, defined, day, type Channel, type Content, type Env, type Metric, type SyncResult } from "../core/types.ts";
import { reserve } from "../core/quota.ts";
import { parseDuration } from "../../lib/outliers.ts";
type Raw=Record<string,any>;
const mapStats=(entity:Metric["entity"],id:string,stats:Raw,map:Record<string,string>,source:string)=>defined(Object.entries(map).map(([k,n])=>metric(entity,id,n,stats?.[k],source)));
const bearer=(access:string)=>({authorization:"Bearer "+access});
const ytMap={viewCount:"views",subscriberCount:"followers",videoCount:"content_count",likeCount:"likes",commentCount:"comments"};
const ttMap={view_count:"views",follower_count:"followers",following_count:"following",video_count:"content_count",likes_count:"likes",like_count:"likes",comment_count:"comments",share_count:"shares"};
const analyticsMap:Record<string,string>={views:"views",engagedViews:"engaged_views",estimatedMinutesWatched:"watch_minutes",averageViewDuration:"avg_watch_seconds",averageViewPercentage:"avg_watch_percent",likes:"likes",comments:"comments",shares:"shares",subscribersGained:"followers_gained",subscribersLost:"followers_lost",estimatedRevenue:"estimated_revenue",estimatedAdRevenue:"estimated_ad_revenue",cpm:"cpm",playbackBasedCpm:"playback_cpm",audienceWatchRatio:"audience_watch_ratio",relativeRetentionPerformance:"relative_retention",viewerPercentage:"viewer_percent"};
const unit=(key:string)=>key.includes("Minutes")?"minutes":key.includes("Duration")?"seconds":key.includes("Percentage")?"percent":key.includes("Ratio")||key==="relativeRetentionPerformance"?"ratio":key.includes("Revenue")||key.toLowerCase().includes("cpm")?"currency":"count";
function yesterday(){return new Date(Date.now()-86400000).toISOString().slice(0,10);}
function daysAgo(n:number){return new Date(Date.now()-n*86400000).toISOString().slice(0,10);}
async function youtube(db:Db,env:Env,c:Channel,access:string,cursor?:string):Promise<SyncResult>{
 const out:SyncResult={contents:[],metrics:[],warnings:[]};
 const get=async(path:string,params:Record<string,string>)=>{await reserve(db,"youtube_data");return jsonFetch<Raw>("https://www.googleapis.com/youtube/v3/"+path+"?"+new URLSearchParams(params),{headers:bearer(access)});};
 const ch=(await get("channels",{part:"snippet,statistics,contentDetails",id:c.external_id})).items?.[0];
 if(!ch) throw new ApiError(404,"Channel no longer available");
 out.metrics.push(...mapStats("channel",c.external_id,ch.statistics,ytMap,"youtube.data").filter(m=>m.metric!=="followers"||!ch.statistics?.hiddenSubscriberCount));
 const list=await get("playlistItems",{part:"contentDetails",playlistId:ch.contentDetails.relatedPlaylists.uploads,maxResults:"50",...(cursor?{pageToken:cursor}:{})});
 out.nextCursor=list.nextPageToken;
 const ids=(list.items||[]).map((v:Raw)=>v.contentDetails.videoId);
 if(ids.length){
  const videos=await get("videos",{part:"snippet,statistics,contentDetails",id:ids.join(",")});
  for(const v of videos.items||[]){
   out.contents.push({external_id:v.id,title:v.snippet.title,url:"https://www.youtube.com/watch?v="+v.id,thumbnail_url:v.snippet.thumbnails?.medium?.url,published_at:v.snippet.publishedAt,duration_seconds:parseDuration(v.contentDetails.duration),format:"video"});
   out.metrics.push(...mapStats("content",v.id,v.statistics,ytMap,"youtube.data"));
  }
 }
 let analyticsPaused=false;
 async function report(params:Record<string,string>,entity:Metric["entity"],dateFallback:string,dimension?:string) {
  if(analyticsPaused)return;
  try {
   await reserve(db,"youtube_analytics");
   const data=await jsonFetch<Raw>("https://youtubeanalytics.googleapis.com/v2/reports?"+new URLSearchParams({ids:"channel=="+c.external_id,startDate:daysAgo(30),endDate:yesterday(),...params}),{headers:bearer(access)});
   const headers=(data.columnHeaders||[]).map((h:Raw)=>h.name);
   for(const row of data.rows||[]){
    const values=Object.fromEntries(headers.map((key:string,i:number)=>[key,row[i]]));
    const id=entity==="content"?(values.video||params.filters?.split("==")[1]):c.external_id;
    if(!id) continue;
    for(const [api,key] of Object.entries(analyticsMap)){
     const m=metric(entity,id,key,values[api],"youtube.analytics",{date:values.day||dateFallback,kind:dimension?"window":"daily",unit:unit(api),dimension:dimension?dimension.split(",").map(k=>k+":"+values[k]).join("|")+"|window_start:"+(params.startDate||daysAgo(30)):"",currency:unit(api)==="currency"?"USD":""});
     if(m) out.metrics.push(m);
    }
   }
  } catch(e) {const status=e instanceof ApiError?e.status:"network";if(status===401||status===429)analyticsPaused=true;out.warnings.push("YouTube Analytics "+(status===401?"cần cấp lại quyền":status===429?"đạt giới hạn, giữ số liệu Data API":"báo cáo không khả dụng ("+status+")"));}
 }
 if(!cursor) {
  await report({dimensions:"day",metrics:"views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,likes,comments,shares,subscribersGained,subscribersLost"},"channel",yesterday());
  await report({dimensions:"day",metrics:"engagedViews"},"channel",yesterday());
  await report({dimensions:"video",metrics:"views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,likes,comments,shares",startDate:yesterday(),maxResults:"200",sort:"-views"},"content",yesterday());
  await report({dimensions:"country",metrics:"views,estimatedMinutesWatched",sort:"-views",maxResults:"25"},"channel",yesterday(),"country");
  await report({dimensions:"deviceType",metrics:"views,estimatedMinutesWatched"},"channel",yesterday(),"deviceType");
  await report({dimensions:"insightTrafficSourceType",metrics:"views,estimatedMinutesWatched",sort:"-views",maxResults:"25"},"channel",yesterday(),"insightTrafficSourceType");
  await report({dimensions:"ageGroup,gender",metrics:"viewerPercentage"},"channel",yesterday(),"ageGroup,gender");
  if(env.ENABLE_YOUTUBE_REVENUE==="true"&&c.scopes.some(s=>s.includes("monetary"))) await report({dimensions:"day",metrics:"estimatedRevenue,estimatedAdRevenue,cpm,playbackBasedCpm",currency:"USD"},"channel",yesterday());
  // Bounded retention requests for newly listed videos. Source date is the end of the report window, not playback date.
  for(const v of out.contents.slice(0,2)) await report({dimensions:"elapsedVideoTimeRatio",metrics:"audienceWatchRatio,relativeRetentionPerformance",filters:"video=="+v.external_id},"content",yesterday(),"elapsedVideoTimeRatio");
 }
 return out;
}
async function tiktok(db:Db,c:Channel,access:string,cursor?:string):Promise<SyncResult>{
 const out:SyncResult={contents:[],metrics:[],warnings:[]};
 const get=async(path:string,init:RequestInit={})=>{
  await reserve(db,"tiktok");
  const response=await fetch("https://open.tiktokapis.com/v2/"+path,{...init,headers:{...bearer(access),...init.headers},cache:"no-store",signal:AbortSignal.timeout(20000)});
  const body=await response.json().catch(()=>({})) as Raw;
  const code=body.error?.code;
  if(code==="access_token_invalid")throw new ApiError(401,"Cần cấp lại quyền TikTok");
  if(code==="rate_limit_exceeded"||response.status===429)throw new ApiError(429,"TikTok đạt giới hạn API");
  if(["scope_not_authorized","scope_permission_missed"].includes(code))throw new ApiError(403,"Thiếu quyền TikTok");
  if(!response.ok||code&&code!=="ok")throw new ApiError(response.ok?502:response.status,"TikTok API không khả dụng ("+response.status+")");
  return body;
 };
 const hasStats=c.scopes.includes("user.info.stats");
 const basic="user/info/?fields=open_id,display_name,avatar_url";
 let user:Raw;
 try{user=await get(basic+(hasStats?",follower_count,following_count,likes_count,video_count":""));}
 catch(e){if(!(e instanceof ApiError)||e.status!==403||!hasStats)throw e;out.warnings.push("TikTok thiếu quyền user.info.stats");user=await get(basic);}
 if(!hasStats)out.warnings.push("TikTok thiếu quyền user.info.stats");
 if(!user.data?.user||user.data.user.open_id&&user.data.user.open_id!==c.external_id)throw new ApiError(403,"TikTok user info không khớp kênh");
 out.metrics.push(...mapStats("channel",c.external_id,user.data.user,ttMap,"tiktok.display"));
 if(!c.scopes.includes("video.list")){out.warnings.push("TikTok thiếu quyền video.list");return out;}
 let d:Raw;
 try{d=await get("video/list/?fields=id,title,video_description,create_time,cover_image_url,share_url,duration,view_count,like_count,comment_count,share_count",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({max_count:20,...(cursor?{cursor:Number(cursor)}:{})})});}
 catch(e){if(e instanceof ApiError&&e.status===403){out.warnings.push("TikTok thiếu quyền video.list");return out;}throw e;}
 if(!Array.isArray(d.data?.videos))throw new ApiError(502,"TikTok video.list không trả danh sách hợp lệ");
 for(const v of d.data?.videos||[]) {
  out.contents.push({external_id:v.id,title:v.title||v.video_description||"TikTok",url:v.share_url,thumbnail_url:v.cover_image_url,published_at:v.create_time?new Date(v.create_time*1000).toISOString():undefined,duration_seconds:v.duration,format:"video"});
  out.metrics.push(...mapStats("content",v.id,v,ttMap,"tiktok.display"));
 }
 if(d.data?.has_more){if(d.data.cursor!=null&&Number.isSafeInteger(Number(d.data.cursor)))out.nextCursor=String(d.data.cursor);else out.warnings.push("TikTok báo còn video nhưng không trả cursor hợp lệ");}
 return out;
}
async function facebook(db:Db,env:Env,c:Channel,access:string,cursor?:string):Promise<SyncResult>{
 const out:SyncResult={contents:[],metrics:[],warnings:[]};
 const base="https://graph.facebook.com/"+(env.META_GRAPH_VERSION||"v25.0")+"/";
 async function get(path:string,params:Record<string,string>){await reserve(db,"facebook");return jsonFetch<Raw>(base+path+"?"+new URLSearchParams(params),{headers:bearer(access)});}
 const page=await get(c.external_id,{fields:"id,name,followers_count,fan_count"});
 out.metrics.push(...mapStats("channel",c.external_id,page,{followers_count:"followers",fan_count:"page_likes"},"facebook.graph"));
 const list=await get(c.external_id+"/videos",{fields:"id,title,description,created_time,permalink_url,length,picture",limit:"25",...(cursor?{after:cursor}:{})});
 for(const v of list.data||[]){
  out.contents.push({external_id:v.id,title:v.title||v.description||"Facebook video",url:v.permalink_url,thumbnail_url:v.picture,published_at:v.created_time,duration_seconds:v.length?Math.round(v.length):undefined,format:"video"});
 }
 if(list.paging?.next) out.nextCursor=list.paging?.cursors?.after;
 // Query separately so unsupported metrics do not discard all available data.
 for(const v of out.contents.slice(0,5)){
  for(const [name,key,u] of [["total_video_views","views","count"],["total_video_view_total_time","watch_milliseconds","milliseconds"],["total_video_avg_time_watched","avg_watch_milliseconds","milliseconds"]]){
   try{const d=await get(v.external_id+"/video_insights",{metric:name});const m=metric("content",v.external_id,key,d.data?.[0]?.values?.[0]?.value,"facebook.video_insights",{unit:u});if(m) out.metrics.push(m);}
   catch(e){if(e instanceof ApiError&&(e.status===401||e.status===429))throw e;out.warnings.push("Facebook "+name+" unavailable");}
  }
 }
 return out;
}
export function fetchPlatform(db:Db,env:Env,c:Channel,access:string,cursor?:string) {
 if(c.platform==="youtube")return youtube(db,env,c,access,cursor);
 if(c.platform==="tiktok")return tiktok(db,c,access,cursor);
 return facebook(db,env,c,access,cursor);
}
