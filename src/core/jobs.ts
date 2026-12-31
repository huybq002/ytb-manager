import { Db, eq, ApiError } from "./db.ts";
import { unseal, seal } from "./crypto.ts";
import { refresh } from "../platforms/connect.ts";
import { fetchPlatform } from "../platforms/sync.ts";
import type { Channel, Env, Tokens } from "./types.ts";
type Job={id:string;channel_id:string;attempts:number;cursor?:string;pages_completed:number;failure_count:number;warnings:string[]};
export const PAGE_CAP=5;
export const PAGE_DELAY_SECONDS=30;
export function nextPage(job:Job,nextCursor:string|undefined,warnings:string[]){
 const pages=job.pages_completed+1;
 const repeated=!!nextCursor&&nextCursor===job.cursor;
 const cursor=repeated?null:nextCursor||null;
 const combined=[...new Set([...(job.warnings||[]),...warnings,...(repeated?["Provider returned repeated cursor"]:[]),...(cursor&&pages>=PAGE_CAP?["Page limit reached; resume to continue"]:[])])].slice(0,20);
 const queued=!!cursor&&pages<PAGE_CAP;
 return {pages_completed:pages,failure_count:0,cursor,warnings:combined,status:queued?"queued":combined.length?"partial":"done",error:combined.join("; ").slice(0,500)||null};
}
export function failurePlan(job:Job,status:number,now=Date.now()){
 const count=job.failure_count+1,permanent=status===401||status===404;
 const terminal=permanent||count>=3;
 const delay=status===429?86400000:Math.min(3600000,60000*2**count);
 return {count,permanent,terminal,available:new Date(now+delay).toISOString(),finished:terminal?new Date(now).toISOString():null};
}
export async function runJob(env:Env,id:string){
 const db=new Db(env);
 const [job]=await db.rpc<Job[]>("claim_sync",{p_job:id}); if(!job)return;
 // Fence final state changes against a lease recovered by the scheduler.
 const jobFilter={id:eq(id),status:eq("running"),attempts:eq(String(job.attempts))};
 const [channel]=await db.list<Channel>("channels",{id:eq(job.channel_id),select:"*"});
 if(!channel||channel.status!=="connected"||!channel.token_cipher){await db.patch("sync_jobs",jobFilter,{status:"failed",finished_at:new Date().toISOString(),error:"Disconnected"});return;}
 let expiry=channel.token_expires_at;
 const channelFilter=()=>({id:eq(channel.id),owner_id:eq(channel.owner_id),token_expires_at:expiry?eq(expiry):"is.null",status:eq("connected")});
 try {
  const usage=await db.rpc<{database_bytes:number}>("resource_usage");
  if(usage.database_bytes>425000000) throw new ApiError(429,"Database budget reached; export or remove eligible data");
  const context=channel.owner_id+":"+channel.platform+":"+channel.external_id;
  const current=await unseal<Tokens>(env,channel.token_cipher,context);
  let tokens=await refresh(env,channel.platform,current);
  async function saveTokens(){
   const updated=await db.patch("channels",channelFilter(),{token_cipher:await seal(env,tokens,context),token_expires_at:tokens.expiresAt||null});
   if(!updated.length)throw new ApiError(409,"Connection changed during sync");
   expiry=tokens.expiresAt;
  }
  if(tokens!==current)await saveTokens();
  let result;
  try{result=await fetchPlatform(db,env,channel,tokens.access,job.cursor||undefined);}
  catch(e){
   if(!(e instanceof ApiError)||e.status!==401||tokens!==current||channel.platform==="facebook"||!current.refresh)throw e;
   tokens=await refresh(env,channel.platform,current,true);
   await saveTokens();
   result=await fetchPlatform(db,env,channel,tokens.access,job.cursor||undefined);
  }
  if(result.contents.length) await db.insert("contents",result.contents.map(c=>({...c,channel_id:channel.id})),"channel_id,external_id");
  if(result.metrics.length) await db.insert("metrics",result.metrics.map(m=>({...m,channel_id:channel.id,dimension:m.dimension||"",currency:m.currency||"",collected_at:new Date().toISOString()})),"channel_id,entity,entity_id,date,metric,kind,source,dimension,currency");
  const next=nextPage(job,result.nextCursor,result.warnings),now=new Date().toISOString();
  const updated=await db.patch("sync_jobs",jobFilter,{...next,available_at:next.status==="queued"?new Date(Date.now()+PAGE_DELAY_SECONDS*1000).toISOString():now,finished_at:next.status==="queued"?null:now});
  if(updated.length&&next.status==="queued")return {delaySeconds:PAGE_DELAY_SECONDS};
  if(updated.length&&next.status!=="queued")await db.patch("channels",channelFilter(),{last_synced_at:now,next_sync_at:new Date(Date.now()+86400000).toISOString(),last_error:next.error});
 }catch(e){
  const status=e instanceof ApiError?e.status:500;
  const message=e instanceof ApiError?e.message:"Đồng bộ thất bại; kiểm tra Worker logs";
  console.warn("Sync job failed",channel.platform,status,e instanceof Error?e.name:"unknown");
  const plan=failurePlan(job,status);
  const updated=await db.patch("sync_jobs",jobFilter,{status:plan.terminal?"failed":"queued",failure_count:plan.count,error:message,available_at:plan.available,finished_at:plan.finished});
  if(updated.length)await db.patch("channels",channelFilter(),{last_error:message,...(plan.permanent?{status:"reauth_required"}:{}),next_sync_at:plan.terminal&&!plan.permanent?new Date(Date.now()+86400000).toISOString():plan.available});
 }
}
