import {Db,ApiError,eq} from "./db.ts";
import {reserve} from "./quota.ts";
export type SyncQueue={send(body:{id:string},options?:{delaySeconds:number}):Promise<unknown>};
export type DispatchResult="sent"|"scheduled"|"already_active";
export const MANUAL_SYNC_COOLDOWN_MS=30*60_000;
export async function requestManualSync(db:Db,queue:SyncQueue|undefined,channelId:string,kind:"sync"|"resume"){
 const [latest]=await db.list<{id:string;status:string;created_at:string;finished_at?:string}>("sync_jobs",{channel_id:eq(channelId),select:"id,status,created_at,finished_at",order:"created_at.desc,id.desc",limit:"1"});
 if(latest){
  if(["queued","running"].includes(latest.status))return {job:latest.id,dispatch:"already_active" as const};
  const last=Math.max(Date.parse(latest.created_at)||0,Date.parse(latest.finished_at||"")||0);
  const remaining=MANUAL_SYNC_COOLDOWN_MS-(Date.now()-last);
  if(remaining>0)throw new ApiError(429,"Kênh vừa đồng bộ hoặc kết thúc tác vụ. Thử lại sau "+Math.ceil(remaining/60000)+" phút.");
 }
 const job=await db.rpc<string>(kind==="sync"?"enqueue_sync":"resume_sync",{p_channel:channelId});
 if(!job)throw new ApiError(409,kind==="sync"?"Không thể tạo tác vụ đồng bộ":"Không có cursor để tiếp tục");
 return {job,dispatch:await wakeSync(db,queue,job)};
}
// The persisted job is the source of truth; queue delivery is a wake-up hint.
// Cron will recover a failed/missing dispatch, and claim_sync fences duplicates.
export async function wakeSync(db:Db,queue:SyncQueue|undefined,id:string,delaySeconds=0):Promise<DispatchResult>{
 if(!queue)return "scheduled";
 try {
  const [job]=await db.list<{status:string;available_at:string;attempts:number}>("sync_jobs",{id:eq(id),select:"status,available_at,attempts"});
  if(!job||job.status!=="queued")return "already_active";
  // Respect retry/backoff even when a user repeatedly clicks Sync.
  if(Date.parse(job.available_at)>Date.now()+delaySeconds*1000+1000)return "scheduled";
  if(!await db.rpc<boolean>("reserve_budget",{p_key:"sync_dispatch:"+id+":"+(job.attempts??0),p_amount:1,p_limit:1}))return "already_active";
  await reserve(db,"queue",3);
  await queue.send({id},delaySeconds?{delaySeconds}:undefined);
  return "sent";
 }catch(e){
  console.warn("Sync wake-up deferred to cron",e instanceof Error?e.name:"unknown");
  return "scheduled";
 }
}
