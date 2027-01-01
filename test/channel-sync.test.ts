import {test} from "node:test";
import assert from "node:assert/strict";
import {Db,ApiError} from "../src/core/db.ts";
import {wakeSync,requestManualSync} from "../src/core/sync-queue.ts";
import {handle} from "../src/server/api.ts";
import {fetchPlatform} from "../src/platforms/sync.ts";
import {runJob} from "../src/core/jobs.ts";
import {seal} from "../src/core/crypto.ts";
import type {Channel} from "../src/core/types.ts";
const id="11111111-1111-1111-1111-111111111111",owner="22222222-2222-2222-2222-222222222222",job="33333333-3333-3333-3333-333333333333";
const env={APP_URL:"https://manager.example.invalid",SUPABASE_URL:"https://db.example.invalid",SUPABASE_ANON_KEY:"anon",SUPABASE_SECRET_KEY:"sb_secret_fake",TOKEN_ENCRYPTION_KEY:btoa("0123456789abcdef0123456789abcdef"),GOOGLE_CLIENT_ID:"fake",GOOGLE_CLIENT_SECRET:"fake"};
const channel:Channel={id,owner_id:owner,platform:"youtube",external_id:"UC_test",title:"Test",token_cipher:"",scopes:["youtube.readonly","yt-analytics.readonly"],next_sync_at:"",status:"connected"};
const request=new Request(env.APP_URL+"/api/v2/channels/"+id+"/sync",{method:"POST",headers:{cookie:"ytb_session=jwt",origin:env.APP_URL}});
test("authenticated manual sync enqueues and reserves queue before sending",async t=>{
 const seen:string[]=[];
 t.mock.method(globalThis,"fetch",async(u:string,opts:RequestInit={})=>{
  if(u.includes("/auth/v1/user"))return Response.json({id:owner});
  if(u.includes("/rest/v1/channels?")){assert.equal(new URL(u).searchParams.get("owner_id"),"eq."+owner);return Response.json([channel]);}
  if(u.endsWith("/rpc/enqueue_sync")){assert.equal(JSON.parse(String(opts.body)).p_channel,id);seen.push("enqueue");return Response.json(job);}
  if(u.includes("/sync_jobs?"))return Response.json(new URL(u).searchParams.has("channel_id")?[]:[{status:"queued",available_at:new Date(Date.now()-1000).toISOString(),attempts:0}]);
  if(u.endsWith("/rpc/reserve_budget")){const b=JSON.parse(String(opts.body));if(b.p_key.startsWith("sync_dispatch:")){assert.equal(b.p_amount,1);assert.equal(b.p_limit,1);seen.push("dedup");}else{assert.equal(b.p_amount,3);assert.equal(b.p_limit,2500);seen.push("reserve");}return Response.json(true);}
  throw Error("unexpected request");
 });
 const res=await handle(env,request,["channels",id,"sync"],{async send(body){assert.deepEqual(body,{id:job});seen.push("send");}});
 assert.equal(res.status,202);assert.deepEqual(await res.json(),{job,dispatch:"sent"});assert.deepEqual(seen,["enqueue","dedup","reserve","send"]);
});
test("queue failure or unavailable binding preserves persisted request for cron",async t=>{
 let sends=0;
 t.mock.method(globalThis,"fetch",async(u:string)=>Response.json(u.includes("/sync_jobs?")?[{status:"queued",available_at:new Date().toISOString()}]:true));
 assert.equal(await wakeSync(new Db(env),undefined,job),"scheduled");
 assert.equal(await wakeSync(new Db(env),{async send(){sends++;throw new Error("provider failure");}},job),"scheduled");
 assert.equal(sends,1);
});
test("running or future retry jobs are not dispatched again",async t=>{
 let row={status:"running",available_at:new Date().toISOString()};
 t.mock.method(globalThis,"fetch",async()=>Response.json([row]));
 const queue={async send(){assert.fail("unexpected queue delivery");}};
 assert.equal(await wakeSync(new Db(env),queue,job),"already_active");
 row={status:"queued",available_at:new Date(Date.now()+60000).toISOString()};
 assert.equal(await wakeSync(new Db(env),queue,job),"scheduled");
});
test("queue budget denied does not send",async t=>{
 t.mock.method(globalThis,"fetch",async(u:string,opts:RequestInit={})=>Response.json(u.includes("/sync_jobs?")?[{status:"queued",available_at:new Date().toISOString()}]:JSON.parse(String(opts.body)).p_key.startsWith("sync_dispatch:")));
 assert.equal(await wakeSync(new Db(env),{async send(){assert.fail("budget bypass");}},job),"scheduled");
});
test("YouTube Analytics 401 preserves Data API results and stops optional requests",async t=>{
 let reports=0;
 t.mock.method(globalThis,"fetch",async(u:string)=>{
  if(u.endsWith("/rpc/reserve_budget"))return Response.json(true);
  if(u.includes("/youtube/v3/channels"))return Response.json({items:[{statistics:{viewCount:"8"},contentDetails:{relatedPlaylists:{uploads:"playlist"}}}]});
  if(u.includes("/youtube/v3/playlistItems"))return Response.json({items:[{contentDetails:{videoId:"v"}}]});
  if(u.includes("/youtube/v3/videos"))return Response.json({items:[{id:"v",snippet:{title:"Test"},contentDetails:{duration:"PT1M"},statistics:{viewCount:"3"}}]});
  if(u.includes("youtubeanalytics.googleapis.com")){reports++;return Response.json({}, {status:401});}
  throw Error("unexpected request");
 });
 const result=await fetchPlatform(new Db(env),env,channel,"fake");
 assert.equal(result.contents.length,1);assert.equal(result.metrics.length,2);assert.equal(reports,1);assert.match(result.warnings[0],/cấp lại quyền/);
});
test("TikTok missing stats permission retains video catalog and reports warning",async t=>{
 t.mock.method(globalThis,"fetch",async(u:string)=>{
  if(u.endsWith("/rpc/reserve_budget"))return Response.json(true);
  if(u.includes("/user/info/")){assert.ok(!u.includes("follower_count"));return Response.json({data:{user:{open_id:"tt"}},error:{code:"ok"}});}
  if(u.includes("/video/list/"))return Response.json({data:{videos:[{id:"v",view_count:0}],has_more:true,cursor:123},error:{code:"ok"}});
  throw Error("unexpected request");
 });
 const result=await fetchPlatform(new Db(env),env,{...channel,platform:"tiktok",external_id:"tt",scopes:["user.info.basic","video.list"]},"fake");
 assert.equal(result.contents.length,1);assert.equal(result.metrics[0].value,0);assert.equal(result.nextCursor,"123");assert.match(result.warnings[0],/user.info.stats/);
});
test("TikTok 200 error payload rate limit is classified as retryable 429",async t=>{
 t.mock.method(globalThis,"fetch",async(u:string)=>u.endsWith("/rpc/reserve_budget")?Response.json(true):Response.json({error:{code:"rate_limit_exceeded"}}));
 await assert.rejects(fetchPlatform(new Db(env),env,{...channel,platform:"tiktok",external_id:"tt"},"fake"),(e:unknown)=>e instanceof ApiError&&e.status===429);
});
test("primary API 401 refreshes valid-looking OAuth token once, retains refreshed credentials",async t=>{
 const expiry=new Date(Date.now()+3600000).toISOString();
 const cipher=await seal(env,{access:"expired",refresh:"refresh",expiresAt:expiry},owner+":youtube:"+channel.external_id);
 let providerCalls=0,refreshes=0,tokenWrites=0,done=false;
 t.mock.method(globalThis,"fetch",async(u:string,opts:RequestInit={})=>{
  if(u.endsWith("/rpc/claim_sync"))return Response.json([{id:job,channel_id:id,attempts:1,pages_completed:0,failure_count:0,warnings:[]}]);
  if(u.endsWith("/rpc/resource_usage"))return Response.json({database_bytes:0});
  if(u.endsWith("/rpc/reserve_budget"))return Response.json(true);
  if(u.includes("/rest/v1/channels?")){
   if(opts.method==="PATCH"){const b=JSON.parse(String(opts.body));if(b.token_cipher)tokenWrites++;return Response.json([{id}]);}
   return Response.json([{...channel,token_cipher:cipher,token_expires_at:expiry}]);
  }
  if(u==="https://oauth2.googleapis.com/token"){refreshes++;return Response.json({access_token:"new",expires_in:3600});}
  if(u.includes("/youtube/v3/channels")){providerCalls++;if(providerCalls===1)return Response.json({}, {status:401});return Response.json({items:[{statistics:{viewCount:3},contentDetails:{relatedPlaylists:{uploads:"p"}}}]});}
  if(u.includes("/youtube/v3/playlistItems"))return Response.json({items:[]});
  if(u.includes("youtubeanalytics.googleapis.com"))return Response.json({rows:[]});
  if(u.endsWith("/rpc/commit_sync_step")){const b=JSON.parse(String(opts.body));assert.equal(b.p_attempt,1);if(b.p_step==="token"){assert.equal(b.p_cipher,cipher);tokenWrites++;return Response.json(true);}assert.equal(b.p_step,"page");assert.notEqual(b.p_cipher,cipher);done=b.p_payload.status==="done";return Response.json(true);}
  throw Error("unexpected request");
 });
 await runJob(env,job);assert.equal(refreshes,1);assert.equal(providerCalls,2);assert.equal(tokenWrites,1);assert.equal(done,true);
});
test("next page is persisted before a bounded delayed wake; cron fallback can recover it",async t=>{
 const syncWorker=(await import("../workers/sync.ts")).default;
 const expiry=new Date(Date.now()+3600000).toISOString();
 const tt={...channel,platform:"tiktok" as const,external_id:"tt",scopes:["user.info.basic","user.info.stats","video.list"]};
 const cipher=await seal(env,{access:"fresh",refresh:"refresh",expiresAt:expiry},owner+":tiktok:tt");
 let nextStatus="",availableAt="",acked=false,sent=false;
 t.mock.method(globalThis,"fetch",async(u:string,opts:RequestInit={})=>{
  if(u.endsWith("/rpc/claim_sync"))return Response.json([{id:job,channel_id:id,attempts:1,pages_completed:0,failure_count:0,warnings:[]}]);
  if(u.endsWith("/rpc/resource_usage"))return Response.json({database_bytes:0});
  if(u.endsWith("/rpc/reserve_budget"))return Response.json(true);
  if(u.includes("/rest/v1/channels?"))return Response.json([{...tt,token_cipher:cipher,token_expires_at:expiry}]);
  if(u.includes("/user/info/"))return Response.json({data:{user:{open_id:"tt",follower_count:0}},error:{code:"ok"}});
  if(u.includes("/video/list/"))return Response.json({data:{videos:[{id:"v",view_count:1}],has_more:true,cursor:123},error:{code:"ok"}});
  if(u.endsWith("/rpc/commit_sync_step")){const b=JSON.parse(String(opts.body));assert.equal(b.p_step,"page");assert.equal(b.p_cipher,cipher);nextStatus=b.p_payload.status;availableAt=b.p_payload.available_at;assert.equal(b.p_payload.cursor,"123");return Response.json(true);}
  if(u.includes("/rest/v1/sync_jobs?"))return Response.json([{status:nextStatus,available_at:availableAt}]);
  throw Error("unexpected request");
 });
 const bindings={...env,SYNC_QUEUE:{async send(body:{id:string},options?:{delaySeconds:number}){assert.equal(nextStatus,"queued");assert.equal(body.id,job);assert.equal(options?.delaySeconds,30);sent=true;},async sendBatch(){}}};
 await syncWorker.queue({messages:[{body:{id:job},ack(){acked=true;},retry(){assert.fail("unexpected retry");}}]},bindings as unknown as Parameters<typeof syncWorker.queue>[1]);
 assert.equal(acked,true);assert.equal(sent,true);
});

test("manual sync reuses an active job and rejects recent completed jobs",async t=>{
 let status="running";
 t.mock.method(globalThis,"fetch",async(u:string)=>{
  assert.ok(u.includes("/sync_jobs?"));
  return Response.json([{id:job,status,created_at:new Date(Date.now()-45*60_000).toISOString(),finished_at:new Date().toISOString()}]);
 });
 const db=new Db(env),queue={async send(){assert.fail("unexpected dispatch");}};
 assert.deepEqual(await requestManualSync(db,queue,id,"sync"),{job,dispatch:"already_active"});
 status="done";
 await assert.rejects(requestManualSync(db,queue,id,"sync"),(e:unknown)=>e instanceof ApiError&&e.status===429);
 await assert.rejects(requestManualSync(db,queue,id,"resume"),(e:unknown)=>e instanceof ApiError&&e.status===429);
});
test("concurrent wake calls reserve a single dispatch for the same attempt",async t=>{
 let dedup=false,sends=0;
 t.mock.method(globalThis,"fetch",async(u:string,opts:RequestInit={})=>{
  if(u.includes("/sync_jobs?"))return Response.json([{status:"queued",available_at:new Date().toISOString(),attempts:1}]);
  const b=JSON.parse(String(opts.body));if(b.p_key.startsWith("sync_dispatch:")){assert.equal(b.p_key,"sync_dispatch:"+job+":1");if(dedup)return Response.json(false);dedup=true;}
  return Response.json(true);
 });
 const db=new Db(env),queue={async send(){sends++;}};
 assert.deepEqual((await Promise.all([wakeSync(db,queue,job),wakeSync(db,queue,job)])).sort(),["already_active","sent"]);
 assert.equal(sends,1);
});
