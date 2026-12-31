import {ApiError,Db,jsonFetch} from "../core/db.ts";
import {reserve} from "../core/quota.ts";
const typeId="channel_reach_basic_a1";
const base="https://youtubereporting.googleapis.com/v1/";
const reportId=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(v);
type Raw=Record<string,any>;
import {parseReachCsv as parseCsv} from "../core/reach-csv.ts";
export type {ReachRow} from "../core/reach-csv.ts";
export function parseReachCsv(csv:string,channel:string,video?:string){
 try{return parseCsv(csv,channel,video)}catch(e){throw new ApiError(502,e instanceof Error?e.message:"CSV không hợp lệ")}
}
export function safeReportUrl(value:unknown){
 if(typeof value!=="string")throw new ApiError(502,"Báo cáo chưa có URL tải");
 let url:URL;try{url=new URL(value)}catch{throw new ApiError(502,"URL báo cáo không hợp lệ")}
 if(url.protocol!=="https:"||url.hostname!=="youtubereporting.googleapis.com"||url.port||url.username||url.password||!url.pathname.startsWith("/v1/media/"))throw new ApiError(502,"URL báo cáo ngoài endpoint cho phép");
 url.searchParams.set("alt","media");return url.href;
}
// Never expose provider payloads, redirect locations, tokens, or exception text.
function providerFailure(stage:string,status?:number):ApiError{
 const prefix="Reporting API · "+stage+": ";
 if(status===401)return new ApiError(409,prefix+"phiên OAuth hết hạn; kết nối lại YouTube.");
 if(status===403)return new ApiError(403,prefix+"Google từ chối quyền; kiểm tra Reporting API đã bật trong đúng project OAuth và quyền Analytics.");
 if(status===429)return new ApiError(429,prefix+"Google giới hạn quota; thử lại sau.");
 if(status===404)return new ApiError(409,prefix+"job hoặc file không còn tồn tại; đọc danh sách mới.");
 return new ApiError(502,prefix+(status?"Google trả HTTP "+status+".":"Kết nối hoặc dữ liệu phản hồi không hợp lệ.")+" Có thể đọc CSV chính thức tại đây.");
}
async function boundedText(db:Db,url:string,headers:Record<string,string>){
 let r:Response;
 for(let i=0;;i++){
  try{r=await fetch(url,{headers,redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(20000)});}
  catch{throw providerFailure("tải CSV");}
  if(r.status<300||r.status>=400)break;
  const location=r.headers.get("location");
  if(i>=1||!location)throw new ApiError(502,"Reporting API · tải CSV: chuyển hướng không hợp lệ.");
  try{url=safeReportUrl(new URL(location,url).href)}catch{throw new ApiError(502,"Reporting API · tải CSV: Google chuyển hướng ngoài endpoint cho phép; dùng CSV chính thức tại đây.")}
  await reserve(db,"youtube_analytics");
 }
 if(!r.ok)throw providerFailure("tải CSV",r.status);
 if(!r.body)throw new ApiError(502,"Reporting API · tải CSV: không có nội dung.");
 const reader=r.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});let total=0,text="";
 try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>256*1024){await reader.cancel();throw new ApiError(413,"Báo cáo vượt 256 KiB; dùng CSV được phép tại đây.");}text+=decoder.decode(value,{stream:true});}return text+decoder.decode();}
 catch(e){if(e instanceof ApiError)throw e;throw providerFailure("đọc CSV");}
 finally{reader.releaseLock()}
}
export async function reachReport(db:Db,accessToken:string,channel:string,mode:"reach"|"reach-enable",video?:string){
 const headers={authorization:"Bearer "+accessToken};
 async function get(path:string,params:Record<string,string>={},body?:object){
  await reserve(db,"youtube_analytics");try{const data=await jsonFetch<Raw>(base+path+"?"+new URLSearchParams(params),{redirect:"error",headers:{...headers,...(body?{"content-type":"application/json"}:{})},...(body?{method:"POST",body:JSON.stringify(body)}:{})});if(!data||typeof data!=="object"||Array.isArray(data))throw new Error("Invalid response");return data;}
  catch(e){throw providerFailure(path==="jobs"?(body?"tạo job":"danh sách job"):path==="reportTypes"?"loại báo cáo":"danh sách file",e instanceof ApiError?e.status:undefined);}
 }
 let list:Raw={},job:Raw|undefined,token="";
 for(let i=0;i<3;i++){list=await get("jobs",{pageSize:"50",...(token?{pageToken:token}:{})});job=(Array.isArray(list.jobs)?list.jobs:[]).find((j:Raw)=>j&&j.reportTypeId===typeId&&reportId(j.id)&&(!j.expireTime||Date.parse(j.expireTime)>Date.now()));if(job||!list.nextPageToken)break;token=String(list.nextPageToken);}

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
 let reports:Raw={},all:Raw[]=[],pageToken="";
 const from=new Date(Date.now()-30*86400000).toISOString();
 for(let i=0;i<3;i++){reports=await get("jobs/"+encodeURIComponent(job.id)+"/reports",{pageSize:"20",startTimeAtOrAfter:from,...(pageToken?{pageToken}:{})});all.push(...(Array.isArray(reports.reports)?reports.reports:[]));if(!reports.nextPageToken)break;pageToken=String(reports.nextPageToken);}
 const latest=all.filter((x:Raw)=>x&&reportId(x.id)&&typeof x.startTime==="string"&&typeof x.endTime==="string"&&Number.isFinite(Date.parse(x.startTime))&&Number.isFinite(Date.parse(x.endTime))).sort((a:Raw,b:Raw)=>Date.parse(b.endTime)-Date.parse(a.endTime)||Date.parse(b.createTime||"")-Date.parse(a.createTime||""))[0];
 if(!latest&&reports.nextPageToken)throw new ApiError(409,"Danh sách file vượt giới hạn; không thể xác nhận báo cáo mới nhất.");
 if(!latest)return {...common,status:"pending",items:[],notice:"Chưa có báo cáo trong 30 ngày gần đây. Không suy ra impressions/CTR bằng 0."};
 const url=safeReportUrl(latest.downloadUrl);await reserve(db,"youtube_analytics");
 const parsed=parseReachCsv(await boundedText(db,url,headers),channel,video);
 return {...common,status:"ready",...parsed,from:latest.startTime,to:latest.endTime,notice:"Ngày theo báo cáo gốc; CTR giữ nguyên giá trị CSV (không chuyển đổi hoặc cộng các tỷ lệ). Tối đa 200 dòng từ báo cáo mới nhất trong tối đa 60 file được liệt kê."};
}
