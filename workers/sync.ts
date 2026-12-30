import { Db, eq } from "../src/core/db.ts";
import { reserve } from "../src/core/quota.ts";
import { runJob } from "../src/core/jobs.ts";
import type { Env } from "../src/core/types.ts";
type Bindings={SYNC_QUEUE:{sendBatch(messages:{body:{id:string}}[]):Promise<void>}} & Env;
type Batch={messages:{body:{id:string};ack():void;retry():void}[]};
export default {
 async scheduled(_controller:unknown,env:Bindings){
  const db=new Db(env);
  await db.rpc("prune_expired");
  const usage=await db.rpc<{database_bytes:number}>("resource_usage");if(usage.database_bytes>425000000)return;
  const jobs=await db.rpc<{id:string}[]>("schedule_due",{p_limit:15});if(!jobs.length)return;
  // Budget includes the write, read and deletion of each queue message.
  await reserve(db,"queue",jobs.length*3);
  await env.SYNC_QUEUE.sendBatch(jobs.map(j=>({body:{id:j.id}})));
 },
 async queue(batch:Batch,env:Bindings){
  for(const msg of batch.messages){try{await runJob(env,msg.body.id);msg.ack();}catch{msg.retry();}}
 },
};
