import {requestManualSync,type SyncQueue} from "../core/sync-queue.ts";
import {GITHUB_LIMITS} from "../core/quota.ts";
import {githubApi} from "./github.ts";
import {productionApi} from "./production.ts";
import { Db, ApiError, eq } from "../core/db.ts";
import { type Env, type Platform, platforms, type Channel, day } from "../core/types.ts";
import { seal,digest } from "../core/crypto.ts";
import { authorize,exchange } from "../platforms/connect.ts";
import { assertOrigin,session,login,logout } from "./auth.ts";
import { uploadMedia,removeMedia } from "./media.ts";
import { report,validDate } from "./reports.ts";
import { research } from "./research.ts";
import {creatorResearch} from "./creator-research.ts";
import { assistant } from "./assistant.ts";
import {issueKey,listKeys,deleteKey} from "./mcp-keys.ts";
import {listGrants,revokeGrant} from "./mcp-oauth.ts";
const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{"cache-control":"no-store"}});
const uuid=(s:unknown):s is string=>typeof s==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const selectChannel="id,platform,external_id,title,avatar_url,project_id,scopes,status,next_sync_at,last_synced_at,last_error";
const isPlatform=(v:string):v is Platform=>platforms.includes(v as Platform);
const manualMetrics=new Set(["views","followers","likes","comments","shares","watch_minutes","avg_watch_seconds","avg_watch_percent","impressions","ctr","estimated_revenue","followers_gained","followers_lost","reach","saves","engaged_views","cpm","rpm","audience_watch_ratio","relative_retention","completion_rate","avg_watch_milliseconds"]);
const dateOk=validDate;
export async function handle(env:Env,r:Request,path:string[],syncQueue?:SyncQueue){
 const db=new Db(env);
 try {
  assertOrigin(env,r);
  const method=r.method, [resource,id,action]=path;
  if(resource==="auth"&&method==="POST"){
   if(id==="login")return await login(env,r);
   if(id==="refresh")return await login(env,r,true);
   if(id==="logout")return await logout(env,r);
  }
  const user=await session(env,r);const owner=user.id;
  const own={owner_id:eq(owner)};
  const ownedChannel=async(cid:unknown)=>{if(!uuid(cid))throw new ApiError(400,"Invalid channel ID");const [c]=await db.list<Channel>("channels",{...own,id:eq(cid),select:selectChannel});if(!c)throw new ApiError(404,"Kênh không tồn tại");return c;};
  const ownedProject=async(pid:unknown)=>{if(pid===null||pid===undefined||pid==="")return null;if(!uuid(pid))throw new ApiError(400,"Invalid project");if(!(await db.list("projects",{...own,id:eq(pid),select:"id"})).length)throw new ApiError(404,"Project not found");return pid;};
  if(resource==="auth"&&id==="me"&&method==="GET")return json({user});
  // Session-only management; MCP bearer credentials cannot access the dashboard API.
  if(resource==="mcp-grants"){
   if(method==="GET"&&!id)return json(await listGrants(db,owner));
   if(method==="DELETE"&&uuid(id)){await revokeGrant(db,owner,id);return json({ok:true});}
  }
  if(resource==="mcp-keys"){
   if(method==="GET"&&!id)return json(await listKeys(db,owner));
   if(method==="POST"&&!id){const b=await r.json();return json(await issueKey(db,owner,b?.label),201);}
   if(method==="DELETE"&&uuid(id)){await deleteKey(db,owner,id);return json({ok:true});}
  }

  if(resource==="github"){
   try{const value=await githubApi(db,env,owner,r,id,action);return value instanceof Response?value:json(value);}
   catch(e){
    // Browser OAuth callbacks return to the Sources page with a fixed, non-sensitive message.
    if(id==="callback"&&method==="GET"&&r.headers.get("sec-fetch-mode")==="navigate"){
     const redirect=new URL("/dashboard",env.APP_URL);redirect.searchParams.set("github_error",e instanceof ApiError&&e.status===429?"quota":"connect");return Response.redirect(redirect,303);
    }
    throw e;
   }
  }
  if(resource==="production"){const value=await productionApi(db,owner,r,id,action,path[3],env);return value instanceof Response?value:json(value);}
  if(resource==="assistant")return json(await assistant(db,owner,r,id,action));
  if(resource==="research"){
   if(id&&["discover","channel","search-terms","retention-live","metadata","reach","reach-enable"].includes(id)&&!action)return json(await creatorResearch(db,env,owner,r,id));
   return json(await research(db,owner,r,id,action));
  }
  if(["overview","overview-summary","metrics","contents"].includes(resource)&&method==="GET")return json(await report(db,owner,resource,new URL(r.url).searchParams));
  if(resource==="oauth"&&isPlatform(id)&&method==="GET"){
   if(action==="start"){
    const state=crypto.randomUUID()+crypto.randomUUID();
    const url=authorize(env,id,state);
    await db.insert("oauth_states",{state_hash:await digest(state),platform:id,owner_id:owner,expires_at:new Date(Date.now()+600000).toISOString()});
    return Response.redirect(url,302);
   }
   if(action==="callback"){
    const p=new URL(r.url).searchParams, state=p.get("state"),code=p.get("code");
    const redirect=new URL("/dashboard",env.APP_URL);
    try{
     if(!state||!code)throw new ApiError(400,"OAuth không được cấp quyền");
     if(!(await db.rpc<unknown[]>("consume_oauth",{p_hash:await digest(state),p_platform:id,p_owner:owner})).length)throw new ApiError(400,"OAuth state hết hạn hoặc không hợp lệ");
     const connected=await exchange(env,id,code);if(!connected.length)throw new ApiError(403,"Không tìm thấy kênh được cấp quyền");
     for(const c of connected){
      const context=owner+":"+id+":"+c.external_id;
      await db.insert("channels",{owner_id:owner,platform:id,external_id:c.external_id,title:c.title,avatar_url:c.avatar_url||null,scopes:c.scopes,token_cipher:await seal(env,c.tokens,context),token_expires_at:c.tokens.expiresAt||null,status:"connected",next_sync_at:new Date().toISOString(),last_error:null},"owner_id,platform,external_id");
     }
     redirect.searchParams.set("connected",id);
    }catch(e){redirect.searchParams.set("error",e instanceof ApiError?e.message:"Kết nối thất bại. Kiểm tra cấu hình OAuth.");}
    return Response.redirect(redirect,303);
   }
  }
  if(resource==="projects"){
   if(method==="GET")return json(await db.list("projects",{...own,select:"id,name,created_at",order:"created_at.desc"}));
   if(method==="POST"){const {name}=await r.json();if(typeof name!=="string"||!name.trim()||name.length>120)throw new ApiError(400,"Tên dự án không hợp lệ");return json((await db.insert("projects",{owner_id:owner,name:name.trim()}))[0],201);}
   if(method==="PATCH"&&uuid(id)){const b=await r.json();if(typeof b.name!=="string"||!b.name.trim()||b.name.trim().length>120)throw new ApiError(400,"Tên dự án không hợp lệ");const updated=await db.patch("projects",{...own,id:eq(id)},{name:b.name.trim()});if(!updated.length)throw new ApiError(404,"Không tìm thấy dự án");return json({ok:true});}
   if(method==="DELETE"&&uuid(id)){if(!(await db.list("projects",{...own,id:eq(id),select:"id"})).length)throw new ApiError(404,"Không tìm thấy dự án");await db.remove("projects",{...own,id:eq(id)});return json({ok:true});}
  }
  if(resource==="channels"){
   if(method==="GET"&&!id)return json(await db.list("channels",{...own,select:selectChannel,order:"title.asc",limit:"1000"}));
   if(method==="POST"&&id==="manual"){
    const b=await r.json();if(!isPlatform(b.platform)||typeof b.external_id!=="string"||!b.external_id.trim()||b.external_id.length>200||typeof b.title!=="string"||!b.title.trim()||b.title.length>200)throw new ApiError(400,"Thông tin kênh chưa hợp lệ");
    // Manual imports never overwrite existing OAuth connections.
    await db.insert("channels",{owner_id:owner,platform:b.platform,external_id:b.external_id.trim(),title:b.title.trim(),project_id:await ownedProject(b.project_id),status:"manual"});return json({ok:true},201);
   }
   if(id){const c=await ownedChannel(id);
    if(method==="POST"&&(action==="sync"||action==="resume")){if(c.status!=="connected")throw new ApiError(409,"Kết nối OAuth trước");return json(await requestManualSync(db,syncQueue,id,action),202);}
    if(method==="PATCH"){const b=await r.json();if(!Object.hasOwn(b,"project_id"))throw new ApiError(400,"Thiếu dự án");await db.patch("channels",{...own,id:eq(id)},{project_id:await ownedProject(b.project_id)});return json({ok:true});}
    if(method==="DELETE"){await db.remove("channels",{...own,id:eq(id)});return json({ok:true});}
   }
  }
  if(resource==="jobs"&&method==="GET"){
   const channels=await db.list<{id:string}>("channels",{...own,select:"id",limit:"1000"});
   const ids=channels.map(c=>c.id);if(!ids.length)return json([]);
   return json(await db.list("sync_jobs",{channel_id:"in.("+ids.join(",")+")",select:"id,channel_id,status,attempts,pages_completed,failure_count,cursor,created_at,started_at,available_at,finished_at,error",order:"created_at.desc",limit:"100"}).then(rows=>rows.map(({cursor,...job}:any)=>({...job,can_resume:!!cursor&&["partial","failed"].includes(job.status)}))));
  }
  if(resource==="imports"&&method==="POST"){
   const b=await r.json();const c=await ownedChannel(b.channel_id);
   if(!Array.isArray(b.rows)||b.rows.length<1||b.rows.length>500)throw new ApiError(400,"Mỗi lần nhập 1–500 dòng");
   const usage=await db.rpc<{database_bytes:number}>("resource_usage");if(usage.database_bytes>425000000)throw new ApiError(429,"Database budget reached");
   const rows=b.rows.map((row:any)=>{
    if(!row||typeof row!=="object"||!dateOk(row.date)||Date.parse(row.date)<Date.now()-366*86400000||!manualMetrics.has(row.metric)||typeof row.value!=="number"||!Number.isFinite(row.value)||row.value<0)throw new ApiError(400,"Dữ liệu CSV không hợp lệ");
    if(row.entity==="content"&&(typeof row.entity_id!=="string"||!row.entity_id||row.entity_id.length>200))throw new ApiError(400,"Thiếu external video ID");
    return {channel_id:c.id,entity:row.entity==="content"?"content":"channel",entity_id:row.entity==="content"?row.entity_id:c.external_id,date:row.date,metric:row.metric,value:row.value,kind:row.kind==="snapshot"?"snapshot":"daily",source:"manual.csv",unit:String(row.unit||"count").slice(0,40),dimension:String(row.dimension||"").slice(0,150),currency:String(row.currency||"").slice(0,8)};
   });
   await db.insert("metrics",rows,"channel_id,entity,entity_id,date,metric,kind,source,dimension,currency");return json({imported:rows.length});
  }
  if(resource==="costs"){
   if(method==="GET")return json(await db.list("production_costs",{...own,select:"*",order:"date.desc",limit:"250"}));
   if(method==="POST"){const b=await r.json();if(!dateOk(b.date)||typeof b.amount!=="number"||!Number.isFinite(b.amount)||b.amount<0||b.amount>1000000000||!["VND","USD","EUR"].includes(b.currency))throw new ApiError(400,"Chi phí không hợp lệ");return json((await db.insert("production_costs",{owner_id:owner,project_id:await ownedProject(b.project_id),channel_id:b.channel_id?(await ownedChannel(b.channel_id)).id:null,date:b.date,amount:b.amount,currency:b.currency,note:String(b.note||"").slice(0,300)}))[0],201);}
   if(method==="DELETE"&&uuid(id)){await db.remove("production_costs",{...own,id:eq(id)});return json({ok:true});}
  }
  if(resource==="media"){
   if(method==="GET")return json(await db.list("media_assets",{...own,select:"id,provider,name,size_bytes,mime_type,status,created_at",order:"created_at.desc",limit:"250"}));
   if(method==="POST"){
    const len=Number(r.headers.get("content-length"));if(!len||len>9*1024*1024)throw new ApiError(413,"Upload giới hạn 8 MiB; yêu cầu Content-Length");
    return json(await uploadMedia(env,db,owner,await r.formData()),201);
   }
   if(method==="DELETE"&&uuid(id)){await removeMedia(env,db,owner,id);return json({ok:true});}
  }
  if(resource==="usage"&&method==="GET"){
   const usage=await db.rpc<{operations?:Record<string,number>}>("resource_usage");
   // Only expose aggregate counters and the authenticated owner's GitHub usage.
   const counters=usage.operations||{};
   const operations=Object.fromEntries(Object.entries(counters).filter(([k])=>!k.includes(":")));
   return json({...usage,operations,github:{owner_used:counters["production_github:"+owner]||0,global_used:counters.production_github_global||0,owner_limit:GITHUB_LIMITS.owner,global_limit:GITHUB_LIMITS.global},r2_enabled:env.ENABLE_R2==="true"});
  }
  throw new ApiError(404,"Endpoint not found");
 }catch(e){const er=e instanceof ApiError?e:new ApiError(500,"Lỗi xử lý. Kiểm tra cấu hình và logs.");if(!(e instanceof ApiError)) console.error("API failure",e instanceof Error?e.name:"unknown");return json({error:er.message},er.status>=400&&er.status<=599?er.status:502);}
}
