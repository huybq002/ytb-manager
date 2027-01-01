import {ApiError,Db,eq,jsonFetch} from "../core/db.ts";
import {unseal} from "../core/crypto.ts";
import {reserve} from "../core/quota.ts";
import {type Channel,type Env,type Tokens} from "../core/types.ts";
import {refresh} from "../platforms/connect.ts";
import {parseDuration} from "../../lib/outliers.ts";
import {isUuid,validDate} from "./reports.ts";
import {reachReport} from "./reach-report.ts";

type Raw=Record<string,any>;
const videoId=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9_-]{11}$/.test(v);
const channelId=(v:unknown):v is string=>typeof v==="string"&&/^UC[A-Za-z0-9_-]{22}$/.test(v);
const count=(v:unknown)=>typeof v==="string"&&/^\d+$/.test(v)&&Number.isSafeInteger(Number(v))?Number(v):typeof v==="number"&&Number.isSafeInteger(v)&&v>=0?v:null;
const text=(v:unknown,max:number)=>typeof v==="string"?v.slice(0,max):"";
const utcDay=(days:number)=>new Date(Date.now()-days*86400000).toISOString().slice(0,10);
export type PublicVideo={id:string;title:string;channel_title:string;channel_id:string;published_at:string;duration_seconds:number|null;views:number|null;likes:number|null;comments:number|null;url:string;thumbnail_url:string|null};
export type PublicChannel={id:string;title:string;subscribers:number|null;views:number|null;videos:number|null;url:string};
export type SearchTerm={term:string;views:number|null;watch_minutes:number|null};
export type RetentionPoint={position:number;audience_watch_ratio:number|null;relative_retention:number|null};
export function publicVideos(rows:Raw[]):PublicVideo[]{
 return rows.filter(v=>videoId(v.id)&&v.status?.privacyStatus==="public"&&v.snippet).map(v=>{
  const thumb=v.snippet.thumbnails?.medium?.url;
  let thumbnail_url:null|string=null;
  try{const u=new URL(thumb);if(u.protocol==="https:"&&["i.ytimg.com","img.youtube.com"].includes(u.hostname))thumbnail_url=u.href;}catch{}
  return {id:v.id,title:text(v.snippet.title,200),channel_title:text(v.snippet.channelTitle,200),channel_id:channelId(v.snippet.channelId)?v.snippet.channelId:"",published_at:text(v.snippet.publishedAt,40),duration_seconds:typeof v.contentDetails?.duration==="string"&&/^P(?:\d+D)?T/.test(v.contentDetails.duration)?parseDuration(v.contentDetails.duration):null,views:count(v.statistics?.viewCount),likes:count(v.statistics?.likeCount),comments:count(v.statistics?.commentCount),url:"https://www.youtube.com/watch?v="+v.id,thumbnail_url};
 });
}
export function channelLookup(input:unknown):Record<string,string>{
 if(typeof input!=="string"||input.length>250)throw new ApiError(400,"Nhập ID hoặc @handle YouTube");
 let value=input.trim();
 if(value.startsWith("https://")){
  let u:URL;try{u=new URL(value)}catch{throw new ApiError(400,"URL kênh không hợp lệ")}
  if(!["youtube.com","www.youtube.com","m.youtube.com"].includes(u.hostname)||u.username||u.password||u.port)throw new ApiError(400,"Chỉ chấp nhận URL kênh YouTube");
  const m=u.pathname.match(/^\/(?:channel\/(UC[A-Za-z0-9_-]{22})|(@[^/]+))\/?$/);
  if(!m)throw new ApiError(400,"Dùng URL /channel/ID hoặc /@handle");
  try{value=decodeURIComponent(m[1]||m[2])}catch{throw new ApiError(400,"Handle không hợp lệ")}
 }
 if(channelId(value))return {id:value};
 if(/^@[\p{L}\p{N}_.\-]{3,30}$/u.test(value))return {forHandle:value};
 throw new ApiError(400,"Dùng ID kênh hoặc @handle YouTube");
}
export function discoveryInput(b:Raw){
 if(typeof b.q!=="string"||!b.q.trim()||b.q.trim().length>120||/[\x00-\x1f]/.test(b.q))throw new ApiError(400,"Nhập từ khóa 1–120 ký tự");
 const days=b.days??30,order=b.order??"relevance",duration=b.duration??"any";
 if(![7,30,90].includes(days)||!["relevance","date","viewCount"].includes(order)||!["any","short","medium","long"].includes(duration))throw new ApiError(400,"Bộ lọc không hợp lệ");
 return {q:b.q.trim(),days,order,duration};
}
export function analyticsInput(b:Raw){
 const from=b.from??utcDay(30),to=b.to??utcDay(1);
 if(!validDate(from)||!validDate(to)||from>to||to>utcDay(1)||Date.parse(to)-Date.parse(from)>30*86400000)throw new ApiError(400,"Chọn tối đa 31 ngày, kết thúc trước hôm nay UTC");
 if(b.video!==undefined&&b.video!==""&&!videoId(b.video))throw new ApiError(400,"Video ID không hợp lệ");
 return {from:String(from),to:String(to),video:b.video?String(b.video):""};
}
const finite=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)&&v>=0?v:null;
function rows(data:Raw){
 const keys=(Array.isArray(data.columnHeaders)?data.columnHeaders:[]).map((x:Raw)=>x.name);
 return (Array.isArray(data.rows)?data.rows:[]).filter(Array.isArray).map((r:unknown[])=>Object.fromEntries(keys.map((k:string,i:number)=>[k,r[i]])));
}
export function searchTerms(data:Raw):SearchTerm[]{
 return rows(data).slice(0,25).filter((r:Raw)=>typeof r.insightTrafficSourceDetail==="string"&&r.insightTrafficSourceDetail.trim()).map((r:Raw)=>({term:r.insightTrafficSourceDetail,views:count(r.views),watch_minutes:finite(r.estimatedMinutesWatched)}));
}
export function retentionPoints(data:Raw):RetentionPoint[]{
 return rows(data).slice(0,100).filter((r:Raw)=>typeof r.elapsedVideoTimeRatio==="number"&&r.elapsedVideoTimeRatio>=0&&r.elapsedVideoTimeRatio<=1).map((r:Raw)=>({position:r.elapsedVideoTimeRatio,audience_watch_ratio:finite(r.audienceWatchRatio),relative_retention:finite(r.relativeRetentionPerformance)})).sort((a:RetentionPoint,b:RetentionPoint)=>a.position-b.position);
}
async function access(db:Db,env:Env,owner:string,id:unknown){
 if(!isUuid(id))throw new ApiError(400,"Chọn kênh YouTube đã kết nối");
 const [c]=await db.list<Channel>("channels",{id:eq(id),owner_id:eq(owner),platform:eq("youtube"),status:eq("connected"),select:"id,owner_id,platform,external_id,title,status,scopes,token_cipher",limit:"1"});
 if(!c||!c.token_cipher)throw new ApiError(404,"Không tìm thấy kênh YouTube được cấp quyền");
 return {c,token:async()=>{try{return (await refresh(env,"youtube",await unseal<Tokens>(env,c.token_cipher,owner+":youtube:"+c.external_id))).access}catch(e){if(e instanceof ApiError&&e.status===401)throw new ApiError(409,"Cần kết nối lại YouTube");throw e}}};
}
export async function creatorResearch(db:Db,env:Env,owner:string,r:Request,mode:string){
 if(r.method!=="POST"||!["discover","channel","search-terms","retention-live","metadata","reach","reach-enable"].includes(mode))throw new ApiError(404,"Endpoint not found");
 let b:Raw;try{
  const reader=r.body?.getReader();if(!reader)throw new ApiError(400,"Dữ liệu không hợp lệ");
  let size=0,payload="";const decoder=new TextDecoder("utf-8",{fatal:true});
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>8192){await reader.cancel();throw new ApiError(413,"Yêu cầu vượt 8 KiB");}payload+=decoder.decode(value,{stream:true});}payload+=decoder.decode();}finally{reader.releaseLock();}
  b=JSON.parse(payload);
 }catch(e){throw e instanceof ApiError?e:new ApiError(400,"Dữ liệu không hợp lệ")}
 if(!b||typeof b!=="object"||Array.isArray(b))throw new ApiError(400,"Dữ liệu không hợp lệ");
 const discovery=mode==="discover"?discoveryInput(b):null,lookup=mode==="channel"?channelLookup(b.lookup):null,analytics=mode==="search-terms"||mode==="retention-live"?analyticsInput(b):null;
 if(mode==="reach-enable"&&b.confirm!==true)throw new ApiError(400,"Xác nhận bật báo cáo YouTube");
 if(mode==="reach"&&b.video&& !videoId(b.video))throw new ApiError(400,"Video ID không hợp lệ");
 if(mode==="metadata"&&!videoId(b.video))throw new ApiError(400,"Video ID không hợp lệ");
 const {c,token}=await access(db,env,owner,b.channel_id);
 if(mode==="retention-live"&&!analytics?.video)throw new ApiError(400,"Chọn video thuộc kênh");
 const selectedVideo=mode==="metadata"||mode==="reach"?b.video:analytics?.video;
 if(selectedVideo&&!(await db.list("contents",{channel_id:eq(c.id),external_id:eq(selectedVideo),select:"id",limit:"1"})).length)throw new ApiError(404,"Video không thuộc kênh đã chọn");
 // Explicit user action only, separate per-owner cap; no public data stored or background polling.
 if(!await db.rpc<boolean>("reserve_budget",{p_key:"creator_read:"+owner,p_amount:1,p_limit:20}))throw new ApiError(429,"Đã đạt 20 lượt nghiên cứu/ngày");
 if(discovery&&!await db.rpc<boolean>("reserve_budget",{p_key:"creator_search",p_amount:1,p_limit:40}))throw new ApiError(429,"Đã đạt ngân sách khám phá video trong ngày");
 const reachMode=mode==="reach"||mode==="reach-enable";
 const accessToken=await token().catch(e=>{if(reachMode&&!(e instanceof ApiError&&e.status===409))throw new ApiError(502,"Reporting API · OAuth: không làm mới được phiên Google; kiểm tra kết nối YouTube.");throw e}),headers={authorization:"Bearer "+accessToken};
 if(mode==="reach"||mode==="reach-enable"){if(!c.scopes?.some(s=>s.endsWith("/yt-analytics.readonly")))throw new ApiError(403,"Kênh cần quyền YouTube Analytics chỉ đọc");return reachReport(db,accessToken,c.external_id,mode,mode==="reach"?b.video||undefined:undefined);}
 async function get(path:string,params:Record<string,string>,budget:"youtube_data"|"youtube_search"|"youtube_analytics"){
  await reserve(db,budget);
  try{return await jsonFetch<Raw>("https://www.googleapis.com/youtube/v3/"+path+"?"+new URLSearchParams(params),{headers});}
  catch(e){if(e instanceof ApiError&&e.status===401)throw new ApiError(409,"Cần kết nối lại YouTube");throw e;}
 }
 async function videos(ids:unknown[]){
  const clean=[...new Set(ids.filter(videoId))].slice(0,20);if(!clean.length)return [];
  const d=await get("videos",{part:"snippet,statistics,contentDetails,status",id:clean.join(",")},"youtube_data");
  const map=new Map(publicVideos(d.items||[]).map(v=>[v.id,v]));
  return clean.flatMap(id=>map.has(id)?[map.get(id)!]:[]);
 }
 if(mode==="metadata"){
  const d=await get("videos",{part:"snippet",id:b.video},"youtube_data"),v=d.items?.[0];
  if(!v||v.id!==b.video||v.snippet?.channelId!==c.external_id)throw new ApiError(404,"Video không thuộc kênh được cấp quyền");
  return {title:text(v.snippet.title,200),description:text(v.snippet.description,5000),tags:(Array.isArray(v.snippet.tags)?v.snippet.tags:[]).filter((t:unknown)=>typeof t==="string").slice(0,100).join(", ").slice(0,1500),source:"YouTube Data API",as_of:new Date().toISOString()};
 }
 if(discovery){
  const d=await get("search",{part:"snippet",type:"video",q:discovery.q,maxResults:"20",order:discovery.order,publishedAfter:new Date(Date.now()-discovery.days*86400000).toISOString(),videoDuration:discovery.duration},"youtube_search");
  return {items:await videos((d.items||[]).map((v:Raw)=>v.id?.videoId)),source:"YouTube Data API",as_of:new Date().toISOString(),notice:"Tối đa 20 kết quả; thứ tự của API. Không phải lượng tìm kiếm, bảng xếp hạng toàn nền tảng hay điểm Outlier."};
 }
 if(lookup){
  const d=await get("channels",{part:"snippet,statistics,contentDetails",...lookup},"youtube_data"),v=d.items?.[0];
  if(!v||!channelId(v.id))throw new ApiError(404,"Không tìm thấy kênh công khai");
  const channel:PublicChannel={id:v.id,title:text(v.snippet?.title,200),subscribers:v.statistics?.hiddenSubscriberCount?null:count(v.statistics?.subscriberCount),views:count(v.statistics?.viewCount),videos:count(v.statistics?.videoCount),url:"https://www.youtube.com/channel/"+v.id};
  const playlist=v.contentDetails?.relatedPlaylists?.uploads;
  const d2=typeof playlist==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(playlist)?await get("playlistItems",{part:"contentDetails",playlistId:playlist,maxResults:"10"},"youtube_data"):{items:[]};
  return {channel,items:await videos((d2.items||[]).map((x:Raw)=>x.contentDetails?.videoId)),source:"YouTube Data API",as_of:new Date().toISOString(),notice:"Số liệu công khai tại thời điểm tra cứu, không phải dữ liệu Analytics riêng của đối thủ. Tối đa 10 video công khai gần đây."};
 }
 if(!analytics||!c.scopes?.some(s=>s.endsWith("/yt-analytics.readonly")))throw new ApiError(403,"Kênh cần quyền YouTube Analytics chỉ đọc");
 await reserve(db,"youtube_analytics");
 const term=mode==="search-terms";
 const filters=term?["insightTrafficSourceType==YT_SEARCH",...(analytics.video?["video=="+analytics.video]:[])].join(";"):"video=="+analytics.video;
 const params={ids:"channel=="+c.external_id,startDate:analytics.from,endDate:analytics.to,dimensions:term?"insightTrafficSourceDetail":"elapsedVideoTimeRatio",metrics:term?"views,estimatedMinutesWatched":"audienceWatchRatio,relativeRetentionPerformance",filters,...(term?{sort:"-views",maxResults:"25"}:{})};
 let d:Raw;
 try{d=await jsonFetch<Raw>("https://youtubeanalytics.googleapis.com/v2/reports?"+new URLSearchParams(params),{headers});}
 catch(e){if(e instanceof ApiError&&e.status===401)throw new ApiError(409,"Cần kết nối lại YouTube");throw e;}
 return {items:term?searchTerms(d):retentionPoints(d),source:"YouTube Analytics API",from:analytics.from,to:analytics.to,as_of:new Date().toISOString(),notice:term?"Tối đa 25 cụm truy vấn đưa người xem tới kênh/video sở hữu. Có thể thiếu do ngưỡng riêng tư, không phải search volume toàn YouTube.":"Tỷ lệ gốc của YouTube theo vị trí phát; có thể vượt 1 khi xem lại. Không có dữ liệu không phải 0."};
}
