import { ApiError,Db,eq } from "../core/db.ts";
import { platforms } from "../core/types.ts";
import { isUuid } from "./reports.ts";
const kinds=["competitor","content","topic"];
const domains:Record<string,string[]>={youtube:["youtube.com","youtu.be"],tiktok:["tiktok.com"],facebook:["facebook.com","fb.watch"]};
export function researchFields(b:Record<string,unknown>){
 if(!b||typeof b!=="object"||Array.isArray(b))throw new ApiError(400,"Thông tin nghiên cứu không hợp lệ");
 const str=(x:unknown,max:number,required=false)=>{
  if(x===undefined&&!required)return "";
  if(typeof x!=="string"||x.trim().length>max||(required&&!x.trim()))throw new ApiError(400,"Thông tin nghiên cứu không hợp lệ");
  return x.trim();
 };
 const platform=str(b.platform,20,true),kind=str(b.kind,20,true);
 if(!platforms.includes(platform as typeof platforms[number])||!kinds.includes(kind))throw new ApiError(400,"Nền tảng hoặc loại nghiên cứu không hợp lệ");
 const url=str(b.url,1000);
 if(url){let u:URL;try{u=new URL(url);}catch{throw new ApiError(400,"URL không hợp lệ");}
  if(u.protocol!=="https:"||u.username||u.password||u.port||!domains[platform].some(h=>u.hostname===h||u.hostname.endsWith("."+h)))throw new ApiError(400,"Chỉ chấp nhận liên kết HTTPS đúng nền tảng");
 }
 return {platform,kind,title:str(b.title,160,true),topic:str(b.topic,120),url:url||null,note:str(b.note,2000)};
}
export async function research(db:Db,owner:string,r:Request,id?:string,action?:string){
 const own={owner_id:eq(owner)};
 const fields="id,platform,kind,title,topic,url,note,last_reviewed_at,created_at";
 if(r.method==="GET"&&!id){const q=new URL(r.url).searchParams;const page=Number(q.get("page")||0);if(!Number.isInteger(page)||page<0||page>1000)throw new ApiError(400,"Trang không hợp lệ");
  const p=q.get("platform"),kind=q.get("kind");if(p&&p!=="all"&&!platforms.includes(p as typeof platforms[number]))throw new ApiError(400,"Nền tảng không hợp lệ");
  if(kind&&kind!=="all"&&!kinds.includes(kind))throw new ApiError(400,"Loại không hợp lệ");
  const items=await db.list("research_items",{...own,select:fields,order:"created_at.desc,id",limit:"101",offset:String(page*100),...(p&&p!=="all"?{platform:eq(p)}:{}),...(kind&&kind!=="all"?{kind:eq(kind)}:{})});
  return {items:items.slice(0,100),hasMore:items.length>100};
 }
 if(r.method==="POST"&&!id){const usage=await db.rpc<{database_bytes:number}>("resource_usage");if(usage.database_bytes>425000000)throw new ApiError(429,"Database budget reached");
  const b=researchFields(await r.json());await db.insert("research_items",{...b,owner_id:owner});return {ok:true};
 }
 if(!isUuid(id))throw new ApiError(400,"ID không hợp lệ");
 if(r.method==="DELETE"){await db.remove("research_items",{...own,id:eq(id)});return {ok:true};}
 if(r.method==="PATCH"){const b=action==="review"?{last_reviewed_at:new Date().toISOString()}:researchFields(await r.json());
  if(!(await db.patch("research_items",{...own,id:eq(id)},b)).length)throw new ApiError(404,"Không tìm thấy mục");
  return {ok:true};
 }
 throw new ApiError(404,"Endpoint not found");
}
