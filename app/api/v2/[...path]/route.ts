import {getCloudflareContext} from "@opennextjs/cloudflare";
import type {SyncQueue} from "../../../../src/core/sync-queue";
import { handle } from "../../../../src/server/api";
export const dynamic="force-dynamic";
type Params={params:Promise<{path:string[]}>};
const dispatch=async (r:Request,c:Params)=>{
 const path=(await c.params).path;
 let queue:SyncQueue|undefined;
 if(r.method==="POST"&&path[0]==="channels"&&["sync","resume"].includes(path[2])){
  // Dev/Node fixtures have no Cloudflare binding; durable cron fallback remains valid.
  try{queue=(getCloudflareContext().env as {SYNC_QUEUE?:SyncQueue}).SYNC_QUEUE;}catch{}
 }
 return handle(process.env,r,path,queue);
};
export {dispatch as GET,dispatch as POST,dispatch as PATCH,dispatch as DELETE};
