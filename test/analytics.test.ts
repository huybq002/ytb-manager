import {test} from "node:test";
import assert from "node:assert/strict";
import {handle} from "../src/server/api.ts";
import {reportFilters,validDate} from "../src/server/reports.ts";
import {researchFields} from "../src/server/research.ts";
import {nextPage,failurePlan} from "../src/core/jobs.ts";
import {csvCell,daysFrom,reportQuery} from "../app/dashboard/report-model.ts";
import {refresh} from "../src/platforms/connect.ts";
const id="11111111-1111-1111-1111-111111111111",owner="22222222-2222-2222-2222-222222222222";
const env={APP_URL:"https://manager.example.com",SUPABASE_URL:"https://db.example.com",SUPABASE_ANON_KEY:"anon",SUPABASE_SECRET_KEY:"sb_secret_fake",TOKEN_ENCRYPTION_KEY:btoa("0123456789abcdef0123456789abcdef"),GOOGLE_CLIENT_ID:"id",GOOGLE_CLIENT_SECRET:"dummy",TIKTOK_CLIENT_KEY:"tik",TIKTOK_CLIENT_SECRET:"dummy"};
const request=(path:string,init:RequestInit={})=>new Request(env.APP_URL+"/api/v2/"+path,{...init,headers:{cookie:"ytb_session=dummy",origin:env.APP_URL,...init.headers}});
test("channel PATCH does not expose ciphertext even when database returns it",async t=>{
 t.mock.method(globalThis,"fetch",async(url:string,opts:RequestInit={})=>url.includes("/auth/v1/user")?Response.json({id:owner}):opts.method==="PATCH"?Response.json([{id,token_cipher:"test-cipher"}]):Response.json([{id,status:"connected"}]));
 const res=await handle(env,request("channels/"+id,{method:"PATCH",body:JSON.stringify({project_id:null})}),["channels",id]);
 assert.equal(res.status,200);assert.deepEqual(await res.json(),{ok:true});
});
test("report dates are canonical, capped and inclusive",()=>{
 assert.equal(validDate("2026-02-30"),false);assert.equal(daysFrom("2026-12-30",7),"2026-12-24");
 assert.throws(()=>reportFilters(new URLSearchParams({to:"bogus"}),owner));
 assert.throws(()=>reportFilters(new URLSearchParams({from:"2020-01-01"}),owner));
 assert.throws(()=>reportFilters(new URLSearchParams({channel:"other"}),owner));
});
test("page queries scope to authenticated owner and pass all filters before paging",async t=>{
 let payload:any;
 t.mock.method(globalThis,"fetch",async(url:string,opts:RequestInit={})=>{
  if(url.includes("/auth/v1/user"))return Response.json({id:owner});
  assert.ok(url.endsWith("rpc/report_rows"));payload=JSON.parse(String(opts.body));return Response.json({items:[{metric:"views"}],hasMore:true});
 });
 const qs=reportQuery({from:"2026-12-01",to:"2026-12-29",platform:"youtube",project:id,channel:id,page:4,metric:"views",source:"youtube.analytics",kind:"daily",q:"views",owner:"untrusted"});
 const res=await handle(env,request("metrics?"+qs),["metrics"]);
 assert.deepEqual(await res.json(),{items:[{metric:"views"}],hasMore:true});
 assert.equal(payload.p_owner,owner);assert.equal(payload.p_project,id);assert.equal(payload.p_platform,"youtube");assert.equal(payload.p_metric,"views");assert.equal(payload.p_page,4);assert.equal(payload.p_kind,"daily");assert.equal(payload.p_source,"youtube.analytics");assert.equal(payload.p_to,"2026-12-29");
});
test("overview uses independent unpaged RPC and preserves actual zero",async t=>{
 t.mock.method(globalThis,"fetch",async(url:string,opts:RequestInit={})=>{
  if(url.includes("/auth/v1/user"))return Response.json({id:owner});
  assert.ok(url.endsWith("rpc/report_overview"));const payload=JSON.parse(String(opts.body));assert.equal(payload.p_owner,owner);assert.equal("p_page" in payload,false);
  return Response.json({series:Array.from({length:300},(_,i)=>({value:i})),snapshots:[{value:0}],contentCount:789});
 });
 const res=await handle(env,request("overview?page=8&metric=views"),["overview"]);const data=await res.json();assert.equal(data.series.length,300);assert.equal(data.snapshots[0].value,0);assert.equal(data.contentCount,789);
});
test("research rejects non-platform URLs, credentials and spoofed domains",()=>{
 const base={title:"A",kind:"competitor",platform:"youtube"};
 assert.equal(researchFields({...base,url:"https://www.youtube.com/@channel"}).url,"https://www.youtube.com/@channel");
 for(const url of ["javascript:alert(1)","https://youtube.com.evil.test","https://user@youtube.com","https://tiktok.com/@a"])assert.throws(()=>researchFields({...base,url}));
});
test("research list is scoped and paging is bounded",async t=>{
 t.mock.method(globalThis,"fetch",async(url:string)=>{if(url.includes("/auth/v1/user"))return Response.json({id:owner});const q=new URL(url).searchParams;assert.equal(q.get("owner_id"),"eq."+owner);assert.equal(q.get("offset"),"100");assert.equal(q.get("limit"),"101");return Response.json(Array.from({length:101},(_,i)=>({id:i})));});
 const res=await handle(env,request("research?page=1"),["research"]);const data=await res.json();assert.equal(data.items.length,100);assert.equal(data.hasMore,true);
});
test("pagination and consecutive errors are independent; partial cursor retained",()=>{
 const job={id,channel_id:id,attempts:12,pages_completed:3,failure_count:0,warnings:["report unavailable"],cursor:"a"};
 assert.equal(nextPage(job,"b",[]).status,"queued");
 assert.equal(nextPage({...job,pages_completed:4},"b",[]).status,"partial");
 assert.equal(nextPage({...job,pages_completed:4},"b",[]).cursor,"b");
 assert.equal(nextPage(job,"a",[]).cursor,null);
 assert.equal(failurePlan(job,503).terminal,false);assert.equal(failurePlan({...job,failure_count:2},503).terminal,true);assert.equal(failurePlan(job,401).permanent,true);
});
test("CSV cells do not evaluate injected formulas; numeric values remain numeric text",()=>{
 assert.equal(csvCell("=SUM(A1:A3)"),'"\'=SUM(A1:A3)"');assert.equal(csvCell(-5),'"-5"');assert.equal(csvCell('hello,"world"'),'"hello,""world"""');
});
test("refresh reports revoked Google and TikTok OAuth safely",async t=>{
 t.mock.method(globalThis,"fetch",async()=>Response.json({error:"invalid_grant"},{status:400}));
 for(const p of ["youtube","tiktok"] as const)await assert.rejects(refresh(env,p,{access:"mock",refresh:"mock",expiresAt:"2000-01-01"}),(e:any)=>e.status===401);
});
test("OAuth callback consumes state before exchanging code and rejects replay",async t=>{
 let consumed=false,exchanges=0;
 t.mock.method(globalThis,"fetch",async(url:string,opts:RequestInit={})=>{
  if(url.includes("/auth/v1/user"))return Response.json({id:owner});
  if(url.endsWith("/rpc/consume_oauth")){const args=JSON.parse(String(opts.body));assert.equal(args.p_owner,owner);assert.equal(args.p_platform,"youtube");assert.notEqual(args.p_hash,"test-state");if(consumed)return Response.json([]);consumed=true;return Response.json([{state_hash:args.p_hash}]);}
  if(url==="https://oauth2.googleapis.com/token"){exchanges++;return Response.json({access_token:"fake-access",refresh_token:"fake-refresh",expires_in:3600});}
  if(url.includes("googleapis.com/youtube/v3/channels"))return Response.json({items:[{id:"test-channel",snippet:{title:"Test"}}]});
  if(url.includes("/rest/v1/channels")){const b=JSON.parse(String(opts.body));assert.equal(b.owner_id,owner);assert.ok(b.token_cipher.startsWith("v1."));assert.ok(!b.token_cipher.includes("fake-refresh"));return Response.json([]);}
  throw Error("unexpected fetch "+url);
 });
 const path="oauth/youtube/callback?state=test-state&code=fake-code";
 const first=await handle(env,request(path),["oauth","youtube","callback"]);assert.equal(new URL(first.headers.get("location")!).searchParams.get("connected"),"youtube");
 const second=await handle(env,request(path),["oauth","youtube","callback"]);assert.ok(new URL(second.headers.get("location")!).searchParams.has("error"));assert.equal(exchanges,1);
});
test("TikTok sandbox callback stores only encrypted tokens and returns redirect",async t=>{
 let saved=false;
 t.mock.method(globalThis,"fetch",async(url:string,opts:RequestInit={})=>{
  if(url.includes("/auth/v1/user"))return Response.json({id:owner});
  if(url.endsWith("/rpc/consume_oauth")){assert.equal(JSON.parse(String(opts.body)).p_platform,"tiktok");return Response.json([{}]);}
  if(url.includes("open.tiktokapis.com/v2/oauth/token/"))return Response.json({access_token:"fake-tiktok-access",refresh_token:"fake-tiktok-refresh",scope:"user.info.basic,user.info.stats,video.list",expires_in:3600});
  if(url.includes("open.tiktokapis.com/v2/user/info/"))return Response.json({data:{user:{open_id:"mock-tt",display_name:"Test Sandbox"}},error:{code:"ok"}});
  if(url.includes("/rest/v1/channels")){const b=JSON.parse(String(opts.body));assert.equal(b.external_id,"mock-tt");assert.equal(b.platform,"tiktok");assert.equal(b.owner_id,owner);assert.ok(b.token_cipher.startsWith("v1."));assert.ok(!b.token_cipher.includes("fake-tiktok"));saved=true;return Response.json([]);}
  throw Error("unexpected request");
 });
 const res=await handle(env,request("oauth/tiktok/callback?state=mock-state&code=mock-code"),["oauth","tiktok","callback"]);assert.equal(res.status,303);assert.equal(new URL(res.headers.get("location")!).searchParams.get("connected"),"tiktok");assert.ok(saved);
});
test("research mutation uses authenticated ownership and cannot edit another account",async t=>{
 t.mock.method(globalThis,"fetch",async(url:string,opts:RequestInit={})=>{if(url.includes("/auth/v1/user"))return Response.json({id:owner});const q=new URL(url).searchParams;assert.equal(q.get("owner_id"),"eq."+owner);assert.equal(q.get("id"),"eq."+id);assert.equal(opts.method,"PATCH");return Response.json([]);});
 const res=await handle(env,request("research/"+id+"/review",{method:"PATCH"}),["research",id,"review"]);assert.equal(res.status,404);
});
