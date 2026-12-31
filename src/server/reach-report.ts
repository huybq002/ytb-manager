import {ApiError,Db,jsonFetch} from "../core/db.ts";
import {reserve} from "../core/quota.ts";
const typeId="channel_reach_basic_a1";
const base="https://youtubereporting.googleapis.com/v1/";
const reportId=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(v);
type Raw=Record<string,any>;
export type ReachRow={date:string;video_id:string;impressions:number|null;ctr:number|null};
const number=(v:string|undefined)=>v!==undefined&&v.trim()!==""&&/^\d+(?:\.\d+)?$/.test(v.trim())&&Number.isFinite(Number(v))?Number(v):null;
// Exact header mapping; quotes are decoded, not interpreted as formulas. No raw CSV is persisted.
function csvRow(line:string){
 const out:string[]=[];let value="",quoted=false;
 for(let i=0;i<line.length;i++){const c=line[i];
  if(c==='"'){if(quoted&&line[i+1]==='"'){value+='"';i++;}else quoted=!quoted;}
  else if(c===","&&!quoted){out.push(value);value="";}else value+=c;
 }
 if(quoted)throw new ApiError(502,"Reporting CSV không hợp lệ");
 out.push(value);return out;
}
export function parseReachCsv(csv:string,channel:string,video?:string){
 const lines=csv.replace(/^\uFEFF/,"").split(/\r?\n/);const header=csvRow(lines.shift()||"");
 const fields=["date","channel_id","video_id","video_thumbnail_impressions","video_thumbnail_impressions_ctr"];
 if(fields.some(f=>!header.includes(f)))throw new ApiError(502,"Báo cáo không có cột reach chính thức");
 const indices=fields.map(f=>header.indexOf(f));const items:ReachRow[]=[];let truncated=false;
 for(const line of lines){if(!line.trim())continue;const r=csvRow(line),[date,c,v,impressions,ctr]=indices.map(i=>r[i]);
  if(c!==channel||!v||!/^[A-Za-z0-9_-]{11}$/.test(v)||video&&v!==video)continue;
  if(!/^\d{8}$|^\d{4}-\d{2}-\d{2}$/.test(date||""))continue;
  if(items.length>=200){truncated=true;break;}
  items.push({date:date.length===8?date.slice(0,4)+"-"+date.slice(4,6)+"-"+date.slice(6):date,video_id:v,impressions:number(impressions),ctr:number(ctr)});
 }
 return {items,truncated};
}
export function safeReportUrl(value:unknown){
 if(typeof value!=="string")throw new ApiError(502,"Báo cáo chưa có URL tải");
 let url:URL;try{url=new URL(value)}catch{throw new ApiError(502,"URL báo cáo không hợp lệ")}
 if(url.protocol!=="https:"||url.hostname!=="youtubereporting.googleapis.com"||url.port||url.username||url.password||!url.pathname.startsWith("/v1/media/"))throw new ApiError(502,"URL báo cáo ngoài endpoint cho phép");
 return url.href;
}
async function boundedText(url:string,headers:Record<string,string>){
 const r=await fetch(url,{headers,redirect:"error",cache:"no-store",signal:AbortSignal.timeout(20000)});
 if(!r.ok)throw new ApiError(r.status===401?409:r.status,"Reporting download returned "+r.status);
 if(!r.body)throw new ApiError(502,"Báo cáo trống");
 const reader=r.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});let total=0,text="";
 try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>256*1024){await reader.cancel();throw new ApiError(413,"Báo cáo vượt 256 KiB; dùng CSV được phép trong Nhập & xuất dữ liệu.");}text+=decoder.decode(value,{stream:true});}return text+decoder.decode();}
 finally{reader.releaseLock()}
}
export async function reachReport(db:Db,accessToken:string,channel:string,mode:"reach"|"reach-enable",video?:string){
 const headers={authorization:"Bearer "+accessToken};
 async function get(path:string,params:Record<string,string>={},body?:object){
  await reserve(db,"youtube_analytics");try{return await jsonFetch<Raw>(base+path+"?"+new URLSearchParams(params),{headers:{...headers,...(body?{"content-type":"application/json"}:{})},...(body?{method:"POST",body:JSON.stringify(body)}:{})});}
  catch(e){if(e instanceof ApiError&&e.status===401)throw new ApiError(409,"Cần kết nối lại YouTube");throw e;}
 }
 const list=await get("jobs",{pageSize:"50"});
 const job=(list.jobs||[]).find((j:Raw)=>j.reportTypeId===typeId&&reportId(j.id)&&(!j.expireTime||Date.parse(j.expireTime)>Date.now()));
 const common={source:"YouTube Reporting API",as_of:new Date().toISOString()};
 if(!job){
  if(list.nextPageToken)throw new ApiError(409,"Danh sách job quá lớn; kiểm tra job reach trên Google trước khi tiếp tục.");
  if(mode==="reach")return {...common,status:"not_configured",items:[],notice:"Chưa tạo job reach. Bật báo cáo nếu bạn muốn YouTube tạo file mỗi ngày."};
  // Explicit UI confirmation only, not part of cron or MCP. Verify the token's current channel.
  await reserve(db,"youtube_data");const self=await jsonFetch<Raw>("https://www.googleapis.com/youtube/v3/channels?part=id&mine=true",{headers});
  if(self.items?.length!==1||self.items[0].id!==channel)throw new ApiError(409,"Token không xác định duy nhất kênh đã chọn");
  const types=await get("reportTypes",{pageSize:"100"});
  if(!(types.reportTypes||[]).some((x:Raw)=>x.id===typeId&&!x.deprecateTime))throw new ApiError(403,"Reach report type chưa được cung cấp cho kênh/API");
  await get("jobs",{}, {reportTypeId:typeId,name:"YTB Manager Reach"});
  return {...common,status:"pending",items:[],notice:"Đã yêu cầu tạo báo cáo. YouTube thường cung cấp báo cáo đầu tiên trong 24 giờ."};
 }
 if(mode==="reach-enable")return {...common,status:"configured",items:[],notice:"Job reach đã có, không tạo trùng. Bấm Đọc báo cáo mới nhất."};
 const reports=await get("jobs/"+encodeURIComponent(job.id)+"/reports",{pageSize:"20",startTimeAtOrAfter:new Date(Date.now()-30*86400000).toISOString()});
 const latest=(reports.reports||[]).filter((x:Raw)=>reportId(x.id)&&typeof x.startTime==="string"&&typeof x.endTime==="string"&&Number.isFinite(Date.parse(x.startTime))&&Number.isFinite(Date.parse(x.endTime))).sort((a:Raw,b:Raw)=>Date.parse(b.endTime)-Date.parse(a.endTime)||Date.parse(b.createTime||"")-Date.parse(a.createTime||""))[0];
 if(!latest)return {...common,status:"pending",items:[],notice:"Chưa có báo cáo trong 30 ngày gần đây. Không suy ra impressions/CTR bằng 0."};
 const url=safeReportUrl(latest.downloadUrl);await reserve(db,"youtube_analytics");
 const parsed=parseReachCsv(await boundedText(url,headers),channel,video);
 return {...common,status:"ready",...parsed,from:latest.startTime,to:latest.endTime,notice:"Ngày theo báo cáo gốc; CTR giữ nguyên giá trị CSV (không chuyển đổi hoặc cộng các tỷ lệ). Tối đa 200 dòng từ báo cáo mới nhất trong trang 20 báo cáo."};
}
