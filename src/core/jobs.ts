import { Db, eq, ApiError } from "./db.ts";
import { unseal, seal } from "./crypto.ts";
import { refresh } from "../platforms/connect.ts";
import { fetchPlatform } from "../platforms/sync.ts";
import type { Channel, Env, Tokens } from "./types.ts";
type Job={id:string;channel_id:string;attempts:number;cursor?:string};
export async function runJob(env:Env,id:string){
 const db=new Db(env);
 const [job]=await db.rpc<Job[]>("claim_sync",{p_job:id}); if(!job)return;
 const [channel]=await db.list<Channel>("channels",{id:eq(job.channel_id),select:"*"});
 if(!channel||channel.status!=="connected"||!channel.token_cipher){await db.patch("sync_jobs",{id:eq(id)},{status:"failed",finished_at:new Date().toISOString(),error:"Disconnected"});return;}
 try {
  const usage=await db.rpc<{database_bytes:number}>("resource_usage");
  if(usage.database_bytes>425000000) throw new ApiError(429,"Database budget reached; export or remove eligible data");
  const context=channel.owner_id+":"+channel.platform+":"+channel.external_id;
  const current=await unseal<Tokens>(env,channel.token_cipher,context);
  const tokens=await refresh(env,channel.platform,current);
  if(tokens!==current) await db.patch("channels",{id:eq(channel.id)},{token_cipher:await seal(env,tokens,context),token_expires_at:tokens.expiresAt||null});
  const result=await fetchPlatform(db,env,channel,tokens.access,job.cursor);
  if(result.contents.length) await db.insert("contents",result.contents.map(c=>({...c,channel_id:channel.id})),"channel_id,external_id");
  if(result.metrics.length) await db.insert("metrics",result.metrics.map(m=>({...m,channel_id:channel.id,dimension:m.dimension||"",currency:m.currency||"",collected_at:new Date().toISOString()})),"channel_id,entity,entity_id,date,metric,kind,source,dimension,currency");
  // Paginate incrementally; cap per run so free usage is predictable.
  const now=new Date().toISOString();
  if(result.nextCursor&&result.nextCursor!==job.cursor&&job.attempts<5){
   await db.patch("sync_jobs",{id:eq(id)},{status:"queued",cursor:result.nextCursor,available_at:new Date(Date.now()+600000).toISOString()});
  }else{
   await db.patch("sync_jobs",{id:eq(id)},{status:"done",finished_at:now,error:result.warnings.join("; ").slice(0,500)||null});
   await db.patch("channels",{id:eq(channel.id)},{last_synced_at:now,next_sync_at:new Date(Date.now()+86400000).toISOString(),last_error:result.warnings.join("; ").slice(0,500)||null});
  }
 }catch(e){
  const status=e instanceof ApiError?e.status:500;
  const message=e instanceof ApiError?e.message:"Sync failed; inspect worker logs";
  const permanent=status===401||status===404;
  const terminal=permanent||job.attempts>=3;
  const delay=status===429?86400000:Math.min(3600000,60000*2**job.attempts);
  await db.patch("sync_jobs",{id:eq(id)},{status:terminal?"failed":"queued",error:message,available_at:new Date(Date.now()+delay).toISOString(),finished_at:terminal?new Date().toISOString():null});
  await db.patch("channels",{id:eq(channel.id)},{last_error:message,...(permanent?{status:"reauth_required"}:{}),next_sync_at:new Date(Date.now()+delay).toISOString()});
 }
}
