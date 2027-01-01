import {ApiError,Db,eq} from "../core/db.ts";
import {intelligence,metadataWarnings} from "./seo-intelligence.ts";
import {isUuid,report,reportFilters,validDate} from "./reports.ts";

export type Observation={metric:string;value:number;date:string;source:string;kind:string;unit:string;currency:string};
export type Insight={id:string;title:string;platform:string;status:string;last_synced_at:string|null;last_error:string|null;content_count:number;observations:Observation[];observations_truncated:boolean};
export type Recommendation={priority:"high"|"normal";title:string;detail:string};
export type Video={id:string;channel_id:string;title:string;external_id:string;thumbnail_url?:string;published_at?:string};
export type Entry={id:string;kind:"report"|"calendar"|"kpi"|"keyword"|"experiment";channel_id:string|null;title:string;note:string;origin:"manual"|"assistant_rules"|"external_ai";scheduled_on:string|null;status:string;metric:string|null;metric_kind:string|null;metric_source:string|null;entity_id:string|null;before_on:string|null;after_on:string|null;created_at:string;updated_at:string};
const kinds=["report","calendar","kpi","keyword","experiment"];
const fields="id,kind,channel_id,title,note,origin,scheduled_on,status,metric,metric_kind,metric_source,entity_id,before_on,after_on,created_at,updated_at";
const pageNum=(q:URLSearchParams)=>{const page=Number(q.get("page")||0);if(!Number.isInteger(page)||page<0||page>1000)throw new ApiError(400,"Trang không hợp lệ");return page;};
const text=(v:unknown,max:number,required=false)=>{if(v===undefined&&!required)return "";if(typeof v!=="string"||v.trim().length>max||(required&&!v.trim()))throw new ApiError(400,"Thông tin không hợp lệ");return v.trim();};
export function calendarDate(v:unknown):v is string{return typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v&&v>="2000-01-01"&&v<="2100-12-31";}
export function channelRecommendations(c:Insight,now=Date.now()):Recommendation[]{
 const out:Recommendation[]=[];
 if(c.status!=="connected")out.push({priority:"high",title:"Xác minh nguồn dữ liệu",detail:c.status==="manual"?"Kênh nhập thủ công: cập nhật dữ liệu bằng CSV có quyền hoặc kết nối OAuth.":"Kiểm tra trạng thái kết nối trước khi đánh giá hiệu suất."});
 if(c.status==="connected"&&(!c.last_synced_at||now-Date.parse(c.last_synced_at)>2*86400000||c.last_error))out.push({priority:"high",title:"Kiểm tra đồng bộ",detail:"Dữ liệu có thể chưa cập nhật. Xem lịch sử đồng bộ và lỗi rồi thử lại nếu cần."});
 if(!c.observations.length)out.push({priority:"high",title:"Chưa có chỉ số trong kỳ",detail:"Không kết luận kênh kém hiệu quả; đồng bộ hoặc nhập báo cáo được phép."});
 if(!Number(c.content_count))out.push({priority:"normal",title:"Kiểm tra lịch xuất bản",detail:"Không tìm thấy nội dung đã lưu có ngày xuất bản trong kỳ; kiểm tra phạm vi dữ liệu và kế hoạch sản xuất."});
 if(c.observations.length)out.push({priority:"normal",title:"Đối chiếu dữ liệu nguồn",detail:"Xem chỉ số từng ngày hoặc snapshot riêng biệt; chọn một KPI cùng nguồn để theo dõi trước/sau."});
 out.push({priority:"normal",title:"Lập giả thuyết nội dung",detail:c.platform==="youtube"?"Kiểm tra title, thumbnail, CTR và retention trong Studio nếu được cấp.":"Kiểm tra hook, mô tả, phụ đề và số liệu xem thực tế ở ứng dụng nền tảng."});
 return out;
}
export function seoRecommendations(v:Video):Recommendation[]{
 const out:Recommendation[]=metadataWarnings(v);
 const title=(v.title||"").trim(),length=Array.from(title).length;
 if(!length)out.push({priority:"high",title:"Thiếu tiêu đề đã lưu",detail:"Kiểm tra metadata và lần đồng bộ; chưa đủ dữ liệu để đánh giá tiêu đề."});
 else {
  if(length<15)out.push({priority:"normal",title:"Tiêu đề ngắn",detail:"Kiểm tra xem người xem có hiểu rõ chủ đề/lợi ích không. Đây là gợi ý biên tập, không phải điểm xếp hạng."});
  if(length>80)out.push({priority:"normal",title:"Tiêu đề dài",detail:"Kiểm tra khả năng đọc khi hiển thị trên điện thoại; đặt thông tin quan trọng sớm."});
 }
 if(!v.thumbnail_url)out.push({priority:"normal",title:"Chưa có thumbnail trong dữ liệu",detail:"Kiểm tra ảnh bìa trên nền tảng; dữ liệu thiếu không có nghĩa video không có ảnh bìa."});
 out.push({priority:"normal",title:"Checklist SEO thủ công",detail:"Xác minh từ khóa đúng ý định, tiêu đề không gây hiểu lầm, mô tả/phụ đề và ảnh bìa. Mô tả, keyword volume và thứ hạng không được đồng bộ ở đây."});
 return out;
}
export function kpiPairs(rows:Observation[],before:string,after:string){
 const groups=new Map<string,{source:string;unit:string;currency:string;before:number|null;after:number|null}>();
 for(const m of rows){if(m.date!==before&&m.date!==after)continue;const key=JSON.stringify([m.source,m.unit,m.currency]);let g=groups.get(key);if(!g){g={source:m.source,unit:m.unit,currency:m.currency,before:null,after:null};groups.set(key,g);}if(m.date===before)g.before=m.value;else g.after=m.value;}
 return [...groups.values()];
}
async function ownedChannel(db:Db,owner:string,id:unknown){if(!isUuid(id))throw new ApiError(400,"Chọn kênh hợp lệ");const [c]=await db.list<{id:string;external_id:string}>("channels",{owner_id:eq(owner),id:eq(id),select:"id,external_id",limit:"1"});if(!c)throw new ApiError(404,"Không tìm thấy kênh");return c;}
export async function entryFields(db:Db,owner:string,b:Record<string,unknown>){
 if(!b||typeof b!=="object"||Array.isArray(b)||!kinds.includes(String(b.kind)))throw new ApiError(400,"Loại mục không hợp lệ");
 const kind=String(b.kind),title=text(b.title,160,true),note=text(b.note,kind==="report"?12000:2000);
 const origin=b.origin??"manual";if(!["manual","assistant_rules","external_ai"].includes(String(origin)))throw new ApiError(400,"Nguồn không hợp lệ");
 const status=b.status??"draft";if(!["draft","planned","in_progress","done"].includes(String(status)))throw new ApiError(400,"Trạng thái không hợp lệ");
 const c=b.channel_id?await ownedChannel(db,owner,b.channel_id):null;
 const payload={kind,title,note,origin,status,channel_id:c?.id??null,scheduled_on:null as string|null,metric:null as string|null,metric_source:null as string|null,metric_kind:null as string|null,entity_id:null as string|null,before_on:null as string|null,after_on:null as string|null};
 if(kind==="calendar"){if(!calendarDate(b.scheduled_on))throw new ApiError(400,"Ngày lịch không hợp lệ");payload.scheduled_on=b.scheduled_on;}
 if(kind==="keyword"&&!c)throw new ApiError(400,"Từ khóa cần kênh");
 if(kind==="kpi"||kind==="experiment"){
  if(!c||!calendarDate(b.before_on)||!calendarDate(b.after_on)||!validDate(b.before_on)||b.before_on>=b.after_on||Date.parse(b.after_on)-Date.parse(b.before_on)>365*86400000)throw new ApiError(400,"KPI cần kênh và hai ngày hợp lệ, cách nhau tối đa 365 ngày");
  const metric=text(b.metric,80,true),source=text(b.metric_source,100,true),metricKind=text(b.metric_kind,10,true);
  if(!/^[a-z][a-z0-9_]{0,79}$/.test(metric)||!/^[a-zA-Z0-9_.-]+$/.test(source)||!["daily","snapshot"].includes(metricKind))throw new ApiError(400,"Chỉ số hoặc nguồn không hợp lệ");
  const entity=text(b.entity_id,200);if(kind==="experiment"&&(!entity||!note))throw new ApiError(400,"Thử nghiệm cần video và ghi chú biến thể A/B");if(entity&&!(await db.list("contents",{channel_id:eq(c.id),external_id:eq(entity),select:"id",limit:"1"})).length)throw new ApiError(404,"Không tìm thấy video thuộc kênh");
  Object.assign(payload,{metric,metric_source:source,metric_kind:metricKind,entity_id:entity||null,before_on:b.before_on,after_on:b.after_on});
 }
 return {...payload,owner_id:owner,updated_at:new Date().toISOString()};
}
async function compare(db:Db,owner:string,item:Entry){
 const c=await ownedChannel(db,owner,item.channel_id);
 if(!item.before_on||!item.after_on||!item.metric||!item.metric_source||!item.metric_kind)throw new ApiError(400,"KPI chưa hợp lệ");
 const rows=await db.list<Observation>("metrics",{channel_id:eq(c.id),entity:eq(item.entity_id?"content":"channel"),entity_id:eq(item.entity_id||c.external_id),metric:eq(item.metric),source:eq(item.metric_source),kind:eq(item.metric_kind),dimension:"eq.",date:"in.("+item.before_on+","+item.after_on+")",select:"metric,value,date,source,kind,unit,currency",order:"date,unit,currency",limit:"101"});
 return {pairs:kpiPairs(rows.slice(0,100),item.before_on,item.after_on),truncated:rows.length>100,note:"So sánh hai ngày cùng nguồn, loại, đơn vị và tiền tệ. Thiếu dữ liệu không phải 0; không chứng minh quan hệ nhân quả."};
}
export async function assistant(db:Db,owner:string,r:Request,id?:string,action?:string){
 const q=new URL(r.url).searchParams,own={owner_id:eq(owner)},method=r.method;
 if(id&&["quality","catalog","retention","weekly","strategy"].includes(id)&&method==="GET"&&!action)return intelligence(db,owner,r,id);
 if(id==="insights"&&method==="GET"&&!action){
  const f=reportFilters(q,owner);if(Date.parse(f.p_to)-Date.parse(f.p_from)>30*86400000)throw new ApiError(400,"Phân tích tối đa 31 ngày mỗi lần");
  const data=await db.rpc<{items:Insight[];hasMore:boolean}>("assistant_channel_insights",{...f,p_page:pageNum(q)});
  return {...data,items:data.items.map(c=>{const {last_error,...safe}=c;return {...safe,recommendations:channelRecommendations(c)};}),from:f.p_from,to:f.p_to,mode:"rules",notice:"Chỉ số gần nhất trong kỳ theo từng nguồn/loại; không phải tổng kỳ. Không chấm điểm hoặc gọi AI trả phí."};
 }
 if(id==="seo"&&method==="GET"&&!action){
  const data=await report(db,owner,"contents",q) as {items:Video[];hasMore:boolean};
  return {...data,items:data.items.map(v=>({...v,recommendations:seoRecommendations(v)})),mode:"rules"};
 }
 if(id==="entries"&&method==="GET"&&!action){const kind=q.get("kind");if(!kind||!kinds.includes(kind))throw new ApiError(400,"Loại mục không hợp lệ");const page=pageNum(q);
  const channel=q.get("channel");if(channel&&!isUuid(channel))throw new ApiError(400,"Kênh không hợp lệ");
  const rows=await db.list<Entry>("assistant_entries",{...own,...(channel?{channel_id:eq(channel)}:{}),kind:eq(kind),select:fields,order:kind==="calendar"?"scheduled_on.asc,created_at.desc,id":"created_at.desc,id",limit:"51",offset:String(page*50),...(kind==="report"?{created_at:"gte."+new Date(Date.now()-30*86400000).toISOString()}:{})});
  return {items:rows.slice(0,50),hasMore:rows.length>50};
 }
 if(id==="entries"&&method==="POST"&&!action){
  const b=await entryFields(db,owner,await r.json());
  if((await db.rpc<{database_bytes:number}>("resource_usage")).database_bytes>425000000||!(await db.rpc<boolean>("reserve_budget",{p_key:"assistant_write:"+owner,p_amount:1,p_limit:100})))throw new ApiError(429,"Đã đạt giới hạn lưu trữ hoặc thao tác trong ngày");
  return (await db.insert<Entry>("assistant_entries",b))[0];
 }
 if(isUuid(id)){
  const [item]=await db.list<Entry>("assistant_entries",{...own,id:eq(id),select:fields,limit:"1"});if(!item)throw new ApiError(404,"Không tìm thấy mục");
  if(method==="GET"&&action==="compare"&&(item.kind==="kpi"||item.kind==="experiment"))return compare(db,owner,item);
  if(method==="DELETE"&&!action){await db.remove("assistant_entries",{...own,id:eq(id)});return {ok:true};}
  if(method==="PATCH"&&!action){
   const body=await r.json();if(!body||!["draft","planned","in_progress","done"].includes(body.status))throw new ApiError(400,"Trạng thái không hợp lệ");
   if((await db.rpc<{database_bytes:number}>("resource_usage")).database_bytes>425000000||!(await db.rpc<boolean>("reserve_budget",{p_key:"assistant_write:"+owner,p_amount:1,p_limit:100})))throw new ApiError(429,"Đã đạt giới hạn thao tác trong ngày");
   if(body.kind!==undefined&&body.kind!==item.kind)throw new ApiError(400,"Không thể thay loại mục");
   const update=body.kind===item.kind?await entryFields(db,owner,body):{status:body.status,updated_at:new Date().toISOString()};
   return (await db.patch<Entry>("assistant_entries",{...own,id:eq(id)},update))[0];
  }
 }
 throw new ApiError(404,"Endpoint not found");
}
