import { ApiError, Db } from "../core/db.ts";
import { day, platforms } from "../core/types.ts";
export const isUuid=(s:unknown):s is string=>typeof s==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
export function validDate(x:unknown):x is string{
 return typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x&&x<=day();
}
function selection(q:URLSearchParams,key:string){
 const value=q.get(key);if(!value||value==="all")return null;
 if(!isUuid(value))throw new ApiError(400,"Bộ lọc ID không hợp lệ");return value;
}
function scalar(q:URLSearchParams,key:string,max=100){
 const value=q.get(key)?.trim();if(!value||value==="all")return null;
 if(value.length>max)throw new ApiError(400,"Bộ lọc quá dài");return value;
}
export function reportFilters(q:URLSearchParams,owner:string){
 const to=q.get("to")||day();if(!validDate(to))throw new ApiError(400,"Ngày kết thúc không hợp lệ");
 const from=q.get("from")||new Date(Date.parse(to)-29*86400000).toISOString().slice(0,10);
 if(!validDate(from)||!validDate(to)||from>to||Date.parse(to)-Date.parse(from)>365*86400000)throw new ApiError(400,"Khoảng ngày không hợp lệ (tối đa 366 ngày)");
 const platform=scalar(q,"platform");if(platform&&!platforms.includes(platform as typeof platforms[number]))throw new ApiError(400,"Nền tảng không hợp lệ");
 return {p_owner:owner,p_from:from,p_to:to,p_platform:platform,p_project:selection(q,"project"),p_channel:selection(q,"channel"),p_source:scalar(q,"source")};
}
export async function report(db:Db,owner:string,resource:string,q:URLSearchParams){
 const filters=reportFilters(q,owner);
 if(resource==="overview-summary"){
  const page=Number(q.get("page")||"0");
  if(!Number.isInteger(page)||page<0||page>1000)throw new ApiError(400,"Trang không hợp lệ");
  const {p_source:_,...scope}=filters;
  return db.rpc("report_overview_m01",{...scope,p_page:page});
 }
 const metric=scalar(q,"metric"),kind=scalar(q,"kind"),entity=scalar(q,"entity")||"channel";
 if(metric&&!/^[a-z][a-z0-9_]{0,79}$/.test(metric))throw new ApiError(400,"Chỉ số không hợp lệ");
 if(resource==="overview"){if(kind&&!["daily","snapshot"].includes(kind))throw new ApiError(400,"Loại biểu đồ không hợp lệ");return db.rpc("report_overview",{...filters,p_metric:metric||"views",p_kind:kind||"daily"});}
 const page=Number(q.get("page")||"0");
 if(!Number.isInteger(page)||page<0||page>1000)throw new ApiError(400,"Trang không hợp lệ");
 if(kind&&!["daily","snapshot","window"].includes(kind))throw new ApiError(400,"Phạm vi chỉ số không hợp lệ");
 if(!["channel","content"].includes(entity))throw new ApiError(400,"Đối tượng không hợp lệ");
 return db.rpc("report_rows",{...filters,p_resource:resource,p_page:page,p_metric:metric,p_kind:kind,p_query:scalar(q,"q",180),p_entity:entity,p_entity_id:scalar(q,"external_id",200),p_revenue:q.get("revenue")==="true"});
}
