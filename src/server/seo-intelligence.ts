import {sourceName} from "../core/display.ts";
import {ApiError,Db,eq} from "../core/db.ts";
import {reportFilters} from "./reports.ts";
import type {Recommendation,Video} from "./assistant.ts";

export type Coverage={entity:string;metric:string;kind:string;source:string;unit:string;currency:string;dimension_group:string;rows:number;days:number;first_date:string;last_date:string};
export type Quality={channel:{id:string;title:string;platform:string;status:string;last_synced_at:string|null;has_error:boolean};catalog:{stored_count:number;undated_count:number;period_count:number;latest_published_at:string|null};coverage:Coverage[];coverage_truncated:boolean;counts:{date:string;source:string;unit:string;currency:string;value:number}[];counts_truncated:boolean;video_views:{source:string;date:string;unit:string;currency:string;observed:number;zero_count:number}[];video_views_truncated:boolean;job:{status:string;finished_at:string|null;pages_completed:number;failure_count:number}|null};
export type MetricRow={entity_id:string;date:string;metric:string;kind:string;source:string;unit:string;currency:string;dimension:string;value:number};
export function qualityWarnings(q:Quality,now=Date.now()):Recommendation[]{
 const alerts:Recommendation[]=[];
 const push=(title:string,detail:string,priority:Recommendation["priority"]="high")=>alerts.push({priority,title,detail});
 if(q.channel.status!=="connected")push("Kênh chưa kết nối","Kiểm tra quyền và dữ liệu nhập thủ công.");
 const synced=Date.parse(q.channel.last_synced_at||"");
 if(!Number.isFinite(synced)||now-synced>48*3600000)push("Đồng bộ chưa mới","Chưa đồng bộ hoặc quá 48 giờ; đối chiếu trước khi kết luận.");
 if(q.channel.has_error||q.job?.status==="failed"||q.job?.status==="partial")push("Đồng bộ lỗi hoặc chưa đầy đủ","Mở lịch sử đồng bộ; kiểm tra quyền và cursor, không tự coi thiếu là 0.");
 if(!q.coverage.length)push("Thiếu chỉ số trong kỳ","Không thể kết luận về hiệu suất khi chưa có quan sát.");
 if(q.catalog.undated_count)push("Video thiếu ngày xuất bản",q.catalog.undated_count+" mục không thể xếp vào kỳ báo cáo.");
 for(const c of q.counts)if(c.unit==="count"&&c.value!==q.catalog.stored_count){
  if(c.source==="youtube.data")push("Khác phạm vi số video", "YouTube công khai ("+c.date+"): "+c.value+"; thư viện đã lưu: "+q.catalog.stored_count+". YouTube chỉ đếm video công khai; thư viện có thể gồm video không công khai hoặc dữ liệu từ thời điểm khác. Đối chiếu theo trạng thái trong Studio, không xóa video hoặc sửa số tự động.",c.value>q.catalog.stored_count?"high":"normal");
  else push("Số video không khớp",sourceName(c.source)+" ("+c.date+"): "+c.value+"; thư viện đã lưu: "+q.catalog.stored_count+". Khác phạm vi/thời điểm hoặc chưa đồng bộ đủ; không sửa số tự động.");
 }
 for(const v of q.video_views){if(v.observed<q.catalog.stored_count)push("Snapshot video thiếu độ phủ",sourceName(v.source)+" ("+v.date+"): "+v.observed+"/"+q.catalog.stored_count+" video có quan sát. Video còn lại không phải 0.","normal");if(v.zero_count>0&&v.zero_count*2>=v.observed)push("Nhiều snapshot video bằng 0",sourceName(v.source)+" ("+v.date+"): "+v.zero_count+"/"+v.observed+" video có quan sát bằng 0. Đối chiếu Studio và trạng thái video, không suy diễn nguyên nhân.");}
 if(q.coverage_truncated||q.counts_truncated||q.video_views_truncated)push("Kết quả giới hạn","Thu hẹp khoảng ngày hoặc xem báo cáo gốc.");
 if(q.channel.platform==="tiktok")push("Đối chiếu TikTok Studio","Display API chỉ trả thống kê được cấp quyền. Kiểm tra đúng môi trường Sandbox/Production; không suy diễn các chỉ số chuyên sâu.","normal");
 return alerts;
}
export function metadataWarnings(v:Video):Recommendation[]{
 const result:Recommendation[]=[];const title=v.title||"";
 const tags=Array.from(title.matchAll(/#([\p{L}\p{N}_]+)/gu),x=>x[1].toLowerCase());
 const add=(title:string,detail:string,priority:Recommendation["priority"]="normal")=>result.push({priority,title,detail});
 if(/\{\{?\s*[\w.-]+\s*\}\}?|\$\{[^}]+\}|\b(?:TODO|TBD)\b|%[sd]/i.test(title))add("Placeholder chưa thay","Kiểm tra biến template trước khi xuất bản.","high");
 if(tags.length>5)add("Nhiều hashtag","Có "+tags.length+" hashtag trong tiêu đề; chọn 3–5 hashtag sát chủ đề.");
 if(new Set(tags).size<tags.length)add("Hashtag trùng","Loại bỏ hashtag trùng lặp.");
 if(tags.filter(t=>/^(fyp|foryou|viral|trend|xuhuong)/i.test(t)).length>=4)add("Hashtag chung lặp lại","Không coi viral/trending là từ khóa tối ưu; ưu tiên chủ đề thật.");
 if(/(?:_part[_ -]?|[a-z]+-[a-z]+-[a-z]+-[a-z]+)/i.test(title))add("Định dạng tên tự động","Kiểm tra cách viết tiếng Việt tự nhiên, tên series và số tập nhất quán.");
 return result;
}
export function catalogWarnings(v:Video):Recommendation[]{
 const out=metadataWarnings(v),length=Array.from((v.title||"").trim()).length;
 if(!length)out.push({priority:"high",title:"Thiếu tiêu đề",detail:"Kiểm tra lần đồng bộ và metadata."});
 else if(length<15||length>80)out.push({priority:"normal",title:length<15?"Tiêu đề ngắn":"Tiêu đề dài",detail:"Kiểm tra khả năng đọc và chủ đề rõ ràng, không phải điểm SEO."});
 if(!v.thumbnail_url)out.push({priority:"normal",title:"Chưa có ảnh bìa trong dữ liệu",detail:"Đối chiếu ảnh bìa thật trên nền tảng."});
 return out;
}
export function seriesGaps(titles:string[]):string[]{
 const groups=new Map<string,Set<number>>();
 for(const title of titles){const m=title.match(/^(.+?)[_ -]+(?:part|tập)[_ -]*(\d{1,3})(?:\b|_)/iu);if(!m)continue;const key=m[1].replace(/[_ -]+/g," ").trim().toLowerCase().slice(0,100);const n=Number(m[2]);if(!groups.has(key))groups.set(key,new Set());groups.get(key)!.add(n);}
 const result:string[]=[];
 for(const [key,nums] of groups){const sorted=[...nums].sort((a,b)=>a-b);if(sorted.length<3||sorted.at(-1)!-sorted[0]>100)continue;const missing=[];for(let i=sorted[0];i<=sorted.at(-1)!;i++)if(!nums.has(i))missing.push(i);if(missing.length)result.push(key+": "+missing.slice(0,10).join(", ")+(missing.length>10?"…":""));}
 return result.slice(0,5);
}
// Editorial suggestions attach evidence to raw observations; no inferred SEO ranking.
export function strategySuggestions(q:Quality,raw:MetricRow[],titles:string[]):Recommendation[]{
 const out:Recommendation[]=[];
 const daily=raw.filter(r=>r.metric==="avg_watch_percent"&&r.kind==="daily"&&r.dimension===""&&r.unit==="percent"&&r.source==="youtube.analytics").sort((a,b)=>b.date.localeCompare(a.date));
 if(daily[0]&&daily[0].value<25)out.push({priority:"high",title:"Thử cải thiện phần mở đầu",detail:"Quan sát "+daily[0].date+": "+daily[0].value+"% xem trung bình (YouTube · Phân tích, daily). Mốc 25% là giả thuyết biên tập, không phải chuẩn nền tảng. Thử hook ngắn và đo lại cùng nguồn."});
 const related=raw.filter(r=>r.metric==="views"&&r.kind==="window"&&r.source==="youtube.analytics"&&r.unit==="count"&&!r.currency&&r.dimension.startsWith("insightTrafficSourceType:RELATED_VIDEO|window_start:")).sort((a,b)=>b.date.localeCompare(a.date))[0];
 const search=related&&raw.find(r=>r.metric==="views"&&r.kind==="window"&&r.source===related.source&&r.date===related.date&&r.unit===related.unit&&r.currency===related.currency&&r.dimension===related.dimension.replace("RELATED_VIDEO","YT_SEARCH"));
 if(related&&search)out.push({priority:"normal",title:related.value>search.value?"Thử cụm video liên quan và SEO tìm kiếm":"Thử mở rộng nội dung tìm kiếm",detail:"Cùng cửa sổ "+related.dimension.split("window_start:")[1]+" — "+related.date+": Video đề xuất "+related.value+", Tìm kiếm YouTube "+search.value+" (lượt xem, "+sourceName(related.source)+"). Chọn chủ đề gần nội dung đã có; khác biệt không chứng minh nguyên nhân."});
 const bad=titles.filter(title=>metadataWarnings({title,id:"",channel_id:"",external_id:""}).length>0).length;
 if(bad)out.push({priority:"high",title:"Chuẩn hóa tiêu đề trước khi thử",detail:bad+"/"+titles.length+" tiêu đề trong mẫu catalog gần nhất có cảnh báo định dạng. Duyệt thủ công, không tự sửa nội dung."});
 const gaps=seriesGaps(titles);if(gaps.length)out.push({priority:"normal",title:"Mẫu series có khoảng trống số tập",detail:gaps.join("; ")+". Chỉ dựa trên mẫu tiêu đề; kiểm tra danh sách đầy đủ trước khi kết luận tập bị thiếu."});
 if(q.channel.platform==="tiktok")out.push({priority:"normal",title:"Thử series từng tập ngắn",detail:"Dùng chủ đề tự chọn, 35–60 giây, một clip mỗi ngày; đối chiếu diễn biến và completion trên Studio khi có. Display API chưa đủ để xác định giờ vàng."});
 if(q.channel.platform==="facebook")out.push({priority:"normal",title:"Thử mở đầu và phụ đề cho video Page",detail:"Đo reach, watch time và tương tác chỉ khi có dữ liệu cùng nguồn; không gộp với YouTube/TikTok."});
 if(!out.length)out.push({priority:"normal",title:"Tạo giả thuyết từ chủ đề đã có",detail:"Chưa có đủ tín hiệu phù hợp; chọn một chủ đề, lưu từ khóa và so sánh chỉ số sau mỗi lần thử."});
 return out;
}
export function weeklySummary(q:Quality,from:string,to:string,raw:MetricRow[],truncated:boolean){
 const lines=["# Báo cáo tuần — "+q.channel.title,from+" → "+to+" (UTC)","Catalog hiện tại: "+q.catalog.stored_count+"; nội dung có ngày trong kỳ: "+q.catalog.period_count+".","Đồng bộ: "+(q.channel.last_synced_at||"chưa có"),"## Chất lượng dữ liệu",...qualityWarnings(q).map(x=>"- "+x.title+": "+x.detail),"## Quan sát gốc (không cộng snapshot, không trộn nguồn)"];
 const groups=new Map<string,MetricRow>();
 for(const r of raw){if(r.dimension)continue;const key=JSON.stringify([r.metric,r.kind,r.source,r.unit,r.currency]);const old=groups.get(key);if(!old||r.date>old.date)groups.set(key,r);}
 for(const r of groups.values())lines.push("- "+r.metric+": "+r.value+" "+(r.currency||r.unit)+" | "+r.date+" | "+r.kind+" | "+r.source);
 if(!groups.size)lines.push("- Không có quan sát vô hướng trong kỳ.");
 lines.push("## Lượt xem daily theo ngày (không cộng snapshot)");
 const views=raw.filter(r=>r.metric==="views"&&r.kind==="daily"&&!r.dimension).sort((a,b)=>a.date.localeCompare(b.date));
 if(!views.length)lines.push("- Chưa có lượt xem daily.");
 for(const r of views.slice(0,50))lines.push("- "+r.date+": "+r.value+" "+r.unit+" · "+r.source+(r.currency?" · "+r.currency:""));
 if(views.length>50)lines.push("- Còn quan sát khác; xem bảng chỉ số.");

 lines.push("## Độ phủ",...q.coverage.filter(c=>c.entity==="channel").slice(0,30).map(c=>"- "+c.metric+" · "+c.source+" · "+c.kind+" · "+(c.dimension_group||"không chiều")+" · "+c.unit+(c.currency?" "+c.currency:"")+": "+c.days+" ngày có dữ liệu, "+c.rows+" hàng."));
 if(truncated||q.coverage_truncated||q.coverage.filter(c=>c.entity==="channel").length>30)lines.push("Lưu ý: báo cáo rút gọn, dùng bảng dữ liệu gốc để đọc toàn bộ.");
 lines.push("## Chất lượng dữ liệu",...qualityWarnings(q).map(r=>"- "+r.title+": "+r.detail));
 lines.push("## Hành động đề xuất","- Kiểm tra dữ liệu thiếu, sửa lỗi metadata, chọn một chủ đề để thử 7 ngày.","- So sánh cùng nguồn, loại, đơn vị, khoảng tuổi video; không suy diễn nguyên nhân.","- Dùng ChatGPT/Codex/Claude qua MCP chỉ đọc cho phân tích sâu; không tự đăng hoặc sửa video.");
 return lines.join("\n").slice(0,12000);
}
const metricFilter="in.(views,watch_minutes,avg_watch_seconds,avg_watch_percent,avg_watch_milliseconds,audience_watch_ratio,relative_retention,impressions,ctr,completion_rate,reach)";
export async function intelligence(db:Db,owner:string,r:Request,mode:string){
 const q=new URL(r.url).searchParams,filters=reportFilters(q,owner),cid=filters.p_channel;
 if(!cid)throw new ApiError(400,"Chọn một kênh");
 const [c]=await db.list<{id:string;external_id:string;platform:string}>("channels",{owner_id:eq(owner),id:eq(cid),select:"id,external_id,platform",limit:"1"});
 if(!c)throw new ApiError(404,"Không tìm thấy kênh");
 const from=filters.p_from,to=filters.p_to;
 if(Date.parse(to)-Date.parse(from)>30*86400000)throw new ApiError(400,"Tối đa 31 ngày");
 const page=Number(q.get("page")||0);
 if(!Number.isInteger(page)||page<0||page>1000)throw new ApiError(400,"Trang không hợp lệ");
 if(mode==="catalog"){
  // Entire catalog, including older/undated videos, independent of report dates.
  const rows=await db.list<Video>("contents",{channel_id:eq(cid),select:"id,channel_id,external_id,title,published_at,thumbnail_url,duration_seconds,format",order:"published_at.desc.nullslast,id",limit:"51",offset:String(page*50)});
  return {items:rows.slice(0,50).map(v=>({...v,recommendations:catalogWarnings(v)})),hasMore:rows.length>50};
 }
 if(mode==="retention"){
  const video=q.get("video");
  if(!video||video.length>200)throw new ApiError(400,"Chọn video");
  const [v]=await db.list<Video>("contents",{channel_id:eq(cid),external_id:eq(video),select:"id,title,external_id,channel_id",limit:"1"});
  if(!v)throw new ApiError(404,"Video không thuộc kênh");
  const rows=await db.list<MetricRow>("metrics",{channel_id:eq(cid),entity:"eq.content",entity_id:eq(v.external_id),metric:metricFilter,date:"gte."+from,and:"(date.lte."+to+")",select:"entity_id,date,metric,kind,source,unit,currency,dimension,value",order:"date.desc,metric,kind,source,dimension,currency",limit:"251",offset:String(page*250),...(filters.p_source?{source:eq(filters.p_source)}:{})});
  return {video:v,items:rows.slice(0,250),hasMore:rows.length>250,notice:"Chỉ các chỉ số đã lưu. Thiếu CTR, retention hoặc completion không phải 0. Không trộn cửa sổ, nguồn, đơn vị."};
 }
 if(mode==="quality"||mode==="weekly"||mode==="strategy"){
  if(mode==="weekly"&&Date.parse(to)-Date.parse(from)!==6*86400000)throw new ApiError(400,"Báo cáo tuần cần đúng 7 ngày");
  const quality=await db.rpc<Quality|null>("assistant_quality",{p_owner:owner,p_channel:cid,p_from:from,p_to:to});
  if(!quality)throw new ApiError(404,"Không tìm thấy kênh");
  if(mode==="quality")return {...quality,warnings:qualityWarnings(quality)};
  if(mode==="strategy"){
   const [raw,catalog]=await Promise.all([
    db.list<MetricRow>("metrics",{channel_id:eq(cid),entity:"eq.channel",entity_id:eq(c.external_id),metric:"in.(views,avg_watch_percent)",source:"eq.youtube.analytics",date:"gte."+from,and:"(date.lte."+to+")",select:"entity_id,date,metric,kind,source,unit,currency,dimension,value",order:"date.desc,metric,kind,dimension",limit:"501"}),
    db.list<{title:string}>("contents",{channel_id:eq(cid),select:"title",order:"published_at.desc.nullslast,id",limit:"51"})
   ]);
   return {recommendations:strategySuggestions(quality,raw.slice(0,500),catalog.slice(0,50).map(v=>v.title)),sample:Math.min(catalog.length,50),truncated:raw.length>500||catalog.length>50,notice:"Gợi ý theo quy tắc dựa trên dữ liệu đã lưu và tối đa 50 tiêu đề gần nhất, không gọi mô hình AI. Dùng MCP để phân tích sâu."};
  }
  const rows=await db.list<MetricRow>("metrics",{channel_id:eq(cid),entity:"eq.channel",entity_id:eq(c.external_id),dimension:"eq.",metric:"in.(views,followers,likes,comments,shares,watch_minutes,avg_watch_seconds,avg_watch_percent,impressions,ctr,reach,engaged_views,content_count)",date:"gte."+from,and:"(date.lte."+to+")",select:"entity_id,date,metric,kind,source,unit,currency,dimension,value",order:"date.desc,metric,kind,source,currency",limit:"501"});
  return {title:"Báo cáo tuần "+quality.channel.title+" "+to,note:weeklySummary(quality,from,to,rows.slice(0,500),rows.length>500),from,to};
 }
 throw new ApiError(404,"Endpoint not found");
}
