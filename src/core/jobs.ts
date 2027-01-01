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
 let cipher=channel.token_cipher;
 const commit=(step:string,payload:object)=>db.rpc<boolean>("commit_sync_step",{p_job:id,p_attempt:job.attempts,p_channel:channel.id,p_cipher:cipher,p_step:step,p_payload:payload});
 try {
  const usage=await db.rpc<{database_bytes:number}>("resource_usage");
  if(usage.database_bytes>425000000) throw new ApiError(429,"Database budget reached; export or remove eligible data");
  const context=channel.owner_id+":"+channel.platform+":"+channel.external_id;
  const current=await unseal<Tokens>(env,channel.token_cipher,context);
  let tokens=await refresh(env,channel.platform,current);
  async function saveTokens(){
   const nextCipher=await seal(env,tokens,context);
   if(!await commit("token",{token_cipher:nextCipher,token_expires_at:tokens.expiresAt||null}))return false;
   cipher=nextCipher;return true;
  }
  if(tokens!==current&&!await saveTokens())return;
  let result;
  try{result=await fetchPlatform(db,env,channel,tokens.access,job.cursor||undefined);}
  catch(e){
   if(!(e instanceof ApiError)||e.status!==401||tokens!==current||channel.platform==="facebook"||!current.refresh)throw e;
   tokens=await refresh(env,channel.platform,current,true);
   if(!await saveTokens())return;
   result=await fetchPlatform(db,env,channel,tokens.access,job.cursor||undefined);
  }
  const next=nextPage(job,result.nextCursor,result.warnings),now=new Date().toISOString();
  // The lease, connection identity, metrics, catalog and final status are checked/written in one transaction.
  const updated=await commit("page",{...next,contents:result.contents,metrics:result.metrics,available_at:next.status==="queued"?new Date(Date.now()+PAGE_DELAY_SECONDS*1000).toISOString():now});
  if(updated&&next.status==="queued")return {delaySeconds:PAGE_DELAY_SECONDS};
 }catch(e){
  const status=e instanceof ApiError?e.status:500;
  const message=e instanceof ApiError?e.message:"Đồng bộ thất bại; kiểm tra Worker logs";
  console.warn("Sync job failed",channel.platform,status,e instanceof Error?e.name:"unknown");
  const plan=failurePlan(job,status);
  await commit("failure",{status:plan.terminal?"failed":"queued",permanent:plan.permanent,error:message,available_at:plan.available});
 }
}
