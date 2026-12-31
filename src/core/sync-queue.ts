import {Db,eq} from "./db.ts";
import {reserve} from "./quota.ts";
export type SyncQueue={send(body:{id:string},options?:{delaySeconds:number}):Promise<unknown>};
export type DispatchResult="sent"|"scheduled"|"already_active";
// The persisted job is the source of truth; queue delivery is a wake-up hint.
// Cron will recover a failed/missing dispatch, and claim_sync fences duplicates.
export async function wakeSync(db:Db,queue:SyncQueue|undefined,id:string,delaySeconds=0):Promise<DispatchResult>{
 if(!queue)return "scheduled";
 try {
  const [job]=await db.list<{status:string;available_at:string}>("sync_jobs",{id:eq(id),select:"status,available_at"});
  if(!job||job.status!=="queued")return "already_active";
  // Respect retry/backoff even when a user repeatedly clicks Sync.
  if(Date.parse(job.available_at)>Date.now()+delaySeconds*1000+1000)return "scheduled";
  await reserve(db,"queue",3);
  await queue.send({id},delaySeconds?{delaySeconds}:undefined);
  return "sent";
 }catch(e){
  console.warn("Sync wake-up deferred to cron",e instanceof Error?e.name:"unknown");
  return "scheduled";
 }
}
