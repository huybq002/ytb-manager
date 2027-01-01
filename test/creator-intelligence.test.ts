import {test} from "node:test";
import assert from "node:assert/strict";
import {ApiError,Db} from "../src/core/db.ts";
import {seal} from "../src/core/crypto.ts";
import {analyticsInput,channelLookup,creatorResearch,discoveryInput,publicVideos,retentionPoints,searchTerms} from "../src/server/creator-research.ts";
import {dailyIdeas,editorialChecklist,keywordVariants,packagingDraft,thumbnailChecks,luminanceSpread} from "../src/core/creator-tools.ts";
import {handle} from "../src/server/api.ts";
const owner="11111111-1111-1111-1111-111111111111",cid="22222222-2222-2222-2222-222222222222",yt="UC"+"a".repeat(22),video="abc123abc12";
const env={APP_URL:"https://manager.example.com",SUPABASE_URL:"https://db.example.com",SUPABASE_ANON_KEY:"anon",SUPABASE_SERVICE_ROLE_KEY:"server",TOKEN_ENCRYPTION_KEY:btoa("a".repeat(32))};
const db=new Db(env),req=(mode:string,b:unknown)=>new Request(env.APP_URL+"/api/v2/research/"+mode,{method:"POST",headers:{origin:env.APP_URL,"content-type":"application/json"},body:JSON.stringify(b)});
const providerVideo={id:video,snippet:{title:"Title",channelId:yt,channelTitle:"Channel",thumbnails:{medium:{url:"https://i.ytimg.com/x.jpg"}}},contentDetails:{duration:"PT2M"},statistics:{viewCount:"0"},status:{privacyStatus:"public"}};
const status=(s:number)=>(e:unknown)=>e instanceof ApiError&&e.status===s;
const channel=async()=>({id:cid,owner_id:owner,platform:"youtube",external_id:yt,status:"connected",scopes:["https://www.googleapis.com/auth/yt-analytics.readonly"],token_cipher:await seal(env,{access:"private-test-token",expiresAt:new Date(Date.now()+3600000).toISOString()},owner+":youtube:"+yt)});
test("keyword suggestions and packaging are manual prompts, not market measurements",()=>{
 assert.equal(keywordVariants("   ").length,0);assert.equal(keywordVariants("truyện ma").length,6);assert.ok(keywordVariants("cats","en").some(v=>v.keyword==="cats series"));
 const draft=packagingDraft("x".repeat(100),"youtube")!;assert.equal(draft.titles.length,3);assert.ok(draft.titles.every(t=>Array.from(t).length<=100));
 assert.equal(editorialChecklist("Topic","description","topic, topic","youtube").find(x=>x.label==="Không trùng từ khóa")?.ok,false);
 assert.equal(dailyIdeas("truyện ma","tiktok").length,5);assert.equal(thumbnailChecks(1280,720)?.wide,true);assert.equal(thumbnailChecks(1080,1920)?.vertical,true);assert.equal(thumbnailChecks(0,10),null);assert.equal(luminanceSpread(new Uint8ClampedArray([0,0,0,255,255,255,255,255,255,255,255,255])),255);
});
test("strict public lookup and search limits reject malicious host and arbitrary controls",()=>{
 assert.deepEqual(channelLookup("https://www.youtube.com/@test"),{forHandle:"@test"});assert.deepEqual(channelLookup(yt),{id:yt});
 for(const url of ["https://youtube.com.evil.example/@test","https://evil.example/@test","https://youtube.com/watch?v="+video,"https://bad@youtube.com/@test"])assert.throws(()=>channelLookup(url),status(400));
 assert.throws(()=>discoveryInput({q:"cat",days:1000}),status(400));assert.throws(()=>discoveryInput({q:"cat",order:"anything"}),status(400));
 assert.throws(()=>analyticsInput({from:"2020-01-01",to:"2020-03-01"}),status(400));assert.throws(()=>analyticsInput({video:"a;video==b"}),status(400));
});
test("public projection filters private videos, preserves zero and missing separately",()=>{
 const rows=publicVideos([providerVideo,{...providerVideo,status:{privacyStatus:"private"}},{...providerVideo,id:"invalid"}]);assert.equal(rows.length,1);assert.equal(rows[0].views,0);assert.equal(rows[0].likes,null);assert.equal(rows[0].duration_seconds,120);
 assert.equal(publicVideos([{...providerVideo,snippet:{...providerVideo.snippet,thumbnails:{medium:{url:"https://evil.example/x"}}}}])[0].thumbnail_url,null);
});
test("official reports use header names, preserve zero/missing/rewatched ratio",()=>{
 assert.deepEqual(searchTerms({columnHeaders:[{name:"views"},{name:"insightTrafficSourceDetail"}],rows:[[0,"term"],[2,""]]}),[{term:"term",views:0,watch_minutes:null}]);
 assert.deepEqual(retentionPoints({columnHeaders:[{name:"elapsedVideoTimeRatio"},{name:"audienceWatchRatio"}],rows:[[.5,0],[.01,1.2],[1.1,3]]}),[{position:.01,audience_watch_ratio:1.2,relative_retention:null},{position:.5,audience_watch_ratio:0,relative_retention:null}]);
});
test("discovery owner-scoped, quota reserved before provider, batches details, no credentials in output",async(t)=>{
 const c=await channel();const budgets:string[]=[];let calls=0;
 t.mock.method(globalThis,"fetch",async(input:string,init:RequestInit)=>{
  const u=new URL(input);
  if(u.pathname.endsWith("/channels")){assert.equal(u.searchParams.get("owner_id"),"eq."+owner);assert.equal(u.searchParams.get("id"),"eq."+cid);return Response.json([c]);}
  if(u.pathname.endsWith("/reserve_budget")){budgets.push(JSON.parse(String(init.body)).p_key);return Response.json(true);}
  assert.equal(u.hostname,"www.googleapis.com");assert.equal((init.headers as Record<string,string>).authorization,"Bearer private-test-token");calls++;
  if(u.pathname.endsWith("/search")){assert.equal(budgets.at(-1),"youtube_search");assert.equal(u.searchParams.get("maxResults"),"20");assert.equal(u.searchParams.get("q"),"truyện ma");return Response.json({items:[{id:{videoId:video}}]});}
  assert.equal(budgets.at(-1),"youtube_data");assert.equal(u.searchParams.get("id"),video);return Response.json({items:[providerVideo]});
 });
 const r=await creatorResearch(db,env,owner,req("discover",{channel_id:cid,q:"truyện ma",days:7}),"discover") as {items:unknown[]};
 assert.equal(r.items.length,1);assert.equal(calls,2);assert.deepEqual(budgets,["creator_read:"+owner,"creator_search","youtube_search","youtube_data"]);assert.ok(!JSON.stringify(r).includes("private-test-token"));
});
test("foreign channel, foreign video and exhausted budget stop provider access",async(t)=>{
 const c=await channel();let phase=0;
 t.mock.method(globalThis,"fetch",async(input:string)=>{const u=new URL(input);assert.equal(u.hostname,"db.example.com");if(u.pathname.endsWith("/channels"))return Response.json(phase===0?[]:[c]);if(u.pathname.endsWith("/contents"))return Response.json([]);if(u.pathname.endsWith("/reserve_budget"))return Response.json(false);throw Error("unexpected");});
 await assert.rejects(creatorResearch(db,env,owner,req("discover",{channel_id:cid,q:"x"}),"discover"),status(404));phase=1;
 await assert.rejects(creatorResearch(db,env,owner,req("retention-live",{channel_id:cid,video}),"retention-live"),status(404));
 await assert.rejects(creatorResearch(db,env,owner,req("metadata",{channel_id:cid,video}),"metadata"),status(404));
 await assert.rejects(creatorResearch(db,env,owner,req("discover",{channel_id:cid,q:"x"}),"discover"),status(429));
});
test("search terms query uses authorized channel, filters and source and does not persist",async(t)=>{
 const c=await channel();t.mock.method(globalThis,"fetch",async(input:string,init:RequestInit)=>{
  const u=new URL(input);if(u.pathname.endsWith("/channels"))return Response.json([c]);if(u.pathname.endsWith("/contents"))return Response.json([{id:cid}]);if(u.pathname.endsWith("/reserve_budget"))return Response.json(true);
  assert.equal(u.hostname,"youtubeanalytics.googleapis.com");assert.equal(u.searchParams.get("ids"),"channel=="+yt);assert.equal(u.searchParams.get("filters"),"insightTrafficSourceType==YT_SEARCH;video=="+video);assert.equal(u.searchParams.get("maxResults"),"25");
  return Response.json({columnHeaders:[{name:"insightTrafficSourceDetail"},{name:"views"}],rows:[["word",2]]});
 });
 const r=await creatorResearch(db,env,owner,req("search-terms",{channel_id:cid,video}),"search-terms") as {items:unknown[]};assert.deepEqual(r.items,[{term:"word",views:2,watch_minutes:null}]);
});
test("metadata checks provider ownership again and returns editable field projection only",async(t)=>{
 const c=await channel();let foreign=true;
 t.mock.method(globalThis,"fetch",async(input:string)=>{const u=new URL(input);if(u.pathname.endsWith("/channels"))return Response.json([c]);if(u.pathname.endsWith("/contents"))return Response.json([{id:cid}]);if(u.pathname.endsWith("/reserve_budget"))return Response.json(true);
  return Response.json({items:[{id:video,snippet:{channelId:foreign?"UC"+"b".repeat(22):yt,title:"title",description:"detail",tags:["a","b"],secret:"not-returned"}}]});
 });
 await assert.rejects(creatorResearch(db,env,owner,req("metadata",{channel_id:cid,video}),"metadata"),status(404));foreign=false;
 const r=await creatorResearch(db,env,owner,req("metadata",{channel_id:cid,video}),"metadata") as Record<string,unknown>;assert.equal(r.tags,"a, b");assert.equal(r.secret,undefined);
});
test("creator endpoint requires dashboard session, rejects foreign origin",async()=>{
 const r=await handle(env,req("discover",{channel_id:cid,q:"x"}),["research","discover"]);assert.equal(r.status,401);
 const r2=await handle(env,new Request(env.APP_URL+"/api/v2/research/discover",{method:"POST",headers:{origin:"https://evil.example"},body:"{}"}),["research","discover"]);assert.equal(r2.status,403);
});
test("MCP new audit tools are owner scoped, read only, database only",async(t)=>{
 const {runTool,tools}=await import("../src/server/mcp.ts");
 const names=["get_channel_quality","list_seo_audit","get_content_strategy"];
 assert.ok(tools.filter(x=>names.includes(x.name)).every(x=>x.annotations.readOnlyHint));
 let foreign=true;
 t.mock.method(globalThis,"fetch",async(input:string)=>{const u=new URL(input);assert.equal(u.hostname,"db.example.com");
  if(u.pathname.endsWith("/channels")){assert.equal(u.searchParams.get("owner_id"),"eq."+owner);return Response.json(foreign?[]:[{id:cid,platform:"youtube",external_id:yt}]);}
  assert.equal(u.pathname,"/rest/v1/contents");assert.equal(u.searchParams.get("channel_id"),"eq."+cid);assert.equal(u.searchParams.get("offset"),"50");return Response.json([{id:cid,external_id:video,title:"sample"}]);
 });
 for(const name of names)await assert.rejects(runTool(db,owner,name,{channel_id:cid}),status(404));
 foreign=false;const result=await runTool(db,owner,"list_seo_audit",{channel_id:cid,page:1}) as unknown as {items:unknown[];page:number};
 assert.equal(result.page,1);assert.equal(result.items.length,1);
});
test("reach CSV accepts exact headers, restricts channel/video, preserves zero and missing",async()=>{
 const {parseReachCsv,safeReportUrl}=await import("../src/server/reach-report.ts");
 const header="date,channel_id,video_id,video_thumbnail_impressions,video_thumbnail_impressions_ctr";
 const r=parseReachCsv([header,"20261230,"+yt+","+video+",0,","20261230,"+yt+","+video+",100,2.5","20261230,UCforeign,"+video+",999,5"].join("\n"),yt,video);
 assert.deepEqual(r.items,[{date:"2026-12-30",video_id:video,impressions:0,ctr:null},{date:"2026-12-30",video_id:video,impressions:100,ctr:2.5}]);
 assert.throws(()=>parseReachCsv("bad,data",yt),status(502));
 assert.throws(()=>safeReportUrl("https://youtubereporting.googleapis.com.evil.example/v1/media/test"),status(502));
 assert.throws(()=>safeReportUrl("https://youtubereporting.googleapis.com/v1/jobs"),status(502));
 assert.ok(safeReportUrl("https://youtubereporting.googleapis.com/v1/media/test?alt=media").includes("alt=media"));
});
test("reach reads existing job and CSV only within capped provider calls",async(t)=>{
 const c=await channel();const calls:string[]=[];
 t.mock.method(globalThis,"fetch",async(input:string,init:RequestInit)=>{
  const u=new URL(input);if(u.pathname.endsWith("/channels"))return Response.json([c]);if(u.pathname.endsWith("/reserve_budget"))return Response.json(true);
  assert.equal(u.hostname,"youtubereporting.googleapis.com");assert.notEqual(init.method,"POST");calls.push(u.pathname);
  if(u.pathname==="/v1/jobs")return Response.json({jobs:[{id:"job1",reportTypeId:"channel_reach_basic_a1"}]});
  if(u.pathname.endsWith("/reports"))return Response.json({reports:[{id:"report1",startTime:"2026-12-29T00:00:00Z",endTime:"2026-12-30T00:00:00Z",downloadUrl:"https://youtubereporting.googleapis.com/v1/media/report1?alt=media"}]});
  assert.equal(init.redirect,"manual");return new Response("date,channel_id,video_id,video_thumbnail_impressions,video_thumbnail_impressions_ctr\n20261229,"+yt+","+video+",0,0");
 });
 const r=await creatorResearch(db,env,owner,req("reach",{channel_id:cid}),"reach") as unknown as {status:string;items:{impressions:number;ctr:number}[]};
 assert.equal(r.status,"ready");assert.equal(r.items[0].impressions,0);assert.equal(r.items[0].ctr,0);assert.equal(calls.length,3);
});
test("reach enable explicit confirmation, no duplicate jobs, never auto-create on read",async(t)=>{
 const c=await channel();let existing=false,created=0,creationReserved=false;
 t.mock.method(globalThis,"fetch",async(input:string,init:RequestInit)=>{
  const u=new URL(input);if(u.hostname==="db.example.com"){if(u.pathname.endsWith("/channels"))return Response.json([c]);if(u.pathname.endsWith("/reserve_budget")){const b=JSON.parse(String(init.body));if(b.p_key.startsWith("reach_enable:")){if(creationReserved)return Response.json(false);creationReserved=true;}return Response.json(true);}}
  if(u.hostname==="www.googleapis.com"){assert.equal(u.searchParams.get("mine"),"true");return Response.json({items:[{id:yt}]});}
  if(u.pathname.endsWith("/reportTypes"))return Response.json({reportTypes:[{id:"channel_reach_basic_a1"}]});
  if(init.method==="POST"){created++;assert.equal(JSON.parse(String(init.body)).reportTypeId,"channel_reach_basic_a1");return Response.json({id:"job1"});}
  return Response.json({jobs:existing?[{id:"job1",reportTypeId:"channel_reach_basic_a1"}]:[]});
 });
 await assert.rejects(creatorResearch(db,env,owner,req("reach-enable",{channel_id:cid}),"reach-enable"),status(400));
 const read=await creatorResearch(db,env,owner,req("reach",{channel_id:cid}),"reach") as {status:string};assert.equal(read.status,"not_configured");assert.equal(created,0);
 const enable=await creatorResearch(db,env,owner,req("reach-enable",{channel_id:cid,confirm:true}),"reach-enable") as {status:string};assert.equal(enable.status,"pending");assert.equal(created,1);
 await creatorResearch(db,env,owner,req("reach-enable",{channel_id:cid,confirm:true}),"reach-enable");assert.equal(created,1);
 existing=true;await creatorResearch(db,env,owner,req("reach-enable",{channel_id:cid,confirm:true}),"reach-enable");assert.equal(created,1);
});

test("reach network and forbidden responses are sanitized, no token exposure",async(t)=>{
 const c=await channel();let forbidden=false;
 t.mock.method(globalThis,"fetch",async(input:string)=>{
  const u=new URL(input);if(u.pathname.endsWith("/channels"))return Response.json([c]);if(u.pathname.endsWith("/reserve_budget"))return Response.json(true);
  if(forbidden)return new Response("private token", {status:403});throw new Error("private token");
 });
 await assert.rejects(creatorResearch(db,env,owner,req("reach",{channel_id:cid}),"reach"),(e:Error)=>e.message.includes("danh sách job")&&!e.message.includes("private token"));
 forbidden=true;
 await assert.rejects(creatorResearch(db,env,owner,req("reach",{channel_id:cid}),"reach"),(e:Error)=>e.message.includes("Google từ chối quyền")&&!e.message.includes("private token"));
});
test("reach refuses external redirect and never sends authorization to another host",async(t)=>{
 const c=await channel();
 t.mock.method(globalThis,"fetch",async(input:string)=>{
  const u=new URL(input);if(u.pathname.endsWith("/channels"))return Response.json([c]);if(u.pathname.endsWith("/reserve_budget"))return Response.json(true);
  assert.equal(u.hostname,"youtubereporting.googleapis.com");
  if(u.pathname==="/v1/jobs")return Response.json({jobs:[{id:"job1",reportTypeId:"channel_reach_basic_a1"}]});
  if(u.pathname.endsWith("/reports"))return Response.json({reports:[{id:"report1",startTime:"2026-12-29T00:00:00Z",endTime:"2026-12-30T00:00:00Z",downloadUrl:"https://youtubereporting.googleapis.com/v1/media/report1"}]});
  assert.equal(u.searchParams.get("alt"),"media");return new Response(null,{status:302,headers:{location:"https://evil.example/private"}});
 });
 await assert.rejects(creatorResearch(db,env,owner,req("reach",{channel_id:cid}),"reach"),(e:Error)=>e.message.includes("ngoài endpoint"));
});

test("Reach distinguishes provider HTTP, invalid JSON and error reasons while failing closed",async(t)=>{
 const c=await channel();let result=()=>new Response("upstream secret",{status:200}),calls=0;
 t.mock.method(globalThis,"fetch",async(input:string,init:RequestInit)=>{
  const u=new URL(input);if(u.pathname.endsWith("/channels"))return Response.json([c]);if(u.pathname.endsWith("/reserve_budget"))return Response.json(true);
  assert.equal(u.hostname,"youtubereporting.googleapis.com");assert.equal(init.method,"GET");assert.equal(init.redirect,"manual");calls++;return result();
 });
 const read=()=>creatorResearch(db,env,owner,req("reach",{channel_id:cid}),"reach");
 await assert.rejects(read(),/HTTP 200 nhưng nội dung JSON không hợp lệ/);
 result=()=>Response.json({error:{code:403,details:[{reason:"SERVICE_DISABLED",metadata:{secret:"untrusted"}}]}},{status:403});
 await assert.rejects(read(),/chưa được bật trong project OAuth/);
 result=()=>Response.json({error:{code:403,details:[{reason:"ACCESS_TOKEN_SCOPE_INSUFFICIENT"}]}},{status:403});
 await assert.rejects(read(),/Thiếu quyền yt-analytics.readonly/);
 result=()=>Response.json({jobs:"invalid"});await assert.rejects(read(),/cấu trúc danh sách không hợp lệ/);
 result=()=>new Response(null,{status:302,headers:{location:"https://evil.example/secret"}});await assert.rejects(read(),/chuyển hướng HTTP 302/);
 assert.equal(calls,5);
});
test("Reach retries only a bounded GET transport failure, never creates on failed read",async(t)=>{
 const c=await channel();let calls=0;
 t.mock.method(globalThis,"fetch",async(input:string,init:RequestInit)=>{
  const u=new URL(input);if(u.pathname.endsWith("/channels"))return Response.json([c]);if(u.pathname.endsWith("/reserve_budget"))return Response.json(true);
  assert.equal(init.method,"GET");calls++;if(calls===1)throw new TypeError("private transport detail");return Response.json({});
 });
 const r=await creatorResearch(db,env,owner,req("reach",{channel_id:cid}),"reach") as {status:string};
 assert.equal(r.status,"not_configured");assert.equal(calls,2);
});
