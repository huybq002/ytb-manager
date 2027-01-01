import {test} from "node:test";
import assert from "node:assert/strict";
import {repoName,gitPath,parsePackage} from "../src/core/production.ts";
import {importMarkdown,runnerTool,transition} from "../src/server/production.ts";
import {handleMcp,productionTools} from "../src/server/mcp.ts";
import {handle} from "../src/server/api.ts";
import {Db} from "../src/core/db.ts";
const env={APP_URL:"https://manager.example.com",SUPABASE_URL:"https://db.example.com",SUPABASE_ANON_KEY:"anon",SUPABASE_SERVICE_ROLE_KEY:"test"};
const id="11111111-1111-1111-1111-111111111111",other="22222222-2222-2222-2222-222222222222",sha="a".repeat(40),hash="b".repeat(64);
const source={id,channel_id:id,repository:"huybq002/yt-len-story",branch:"main",root_path:"phim",brief:"",mode:"public" as const,created_at:"now"};
const pkg={title:"Video",script:"Script",description:"Description",video_name:"test.mp4",video_bytes:100,video_sha256:hash,commit_sha:sha,quality_notes:"QC",privacy:"private",audience:"not_made_for_kids",ai_disclosure:"no"};
test("Source validation rejects arbitrary URLs, traversal and encoded paths",()=>{
 assert.equal(repoName("https://github.com/huybq002/yt-len-story"),source.repository);
 for(const v of ["https://evil.example/a/b","a/..","a/b?x=1","a/b/c"])assert.throws(()=>repoName(v));
 for(const v of ["../file.md","phim//x","phim/%2e%2e/x","/etc/passwd","phim/a\\b"])assert.throws(()=>gitPath(v));
});
test("Markdown import pins the public branch commit, bounds path and prevents redirects",async(t)=>{
 const mock=t.mock.method(globalThis,"fetch",async(input:string,init:RequestInit)=>{
  assert.equal(init.redirect,"manual");assert.ok(input.startsWith("https://api.github.com/repos/"+source.repository+"/"));
  if(input.endsWith("/branches/main"))return Response.json({commit:{sha}});
  assert.ok(input.endsWith("/contents/phim/a.md?ref="+sha));return new Response("# Script");
 });
 assert.deepEqual(await importMarkdown(source,"phim/a.md"),{markdown:"# Script",commit_sha:sha,source_path:"phim/a.md"});
 await assert.rejects(importMarkdown(source,"else/a.md"));await assert.rejects(importMarkdown(source,"phim/large.mp4"));assert.equal(mock.mock.callCount(),2);
});
test("Package requires unambiguous immutable file metadata and policy settings",()=>{
 assert.equal(parsePackage(pkg).video_sha256,hash);
 for(const p of [{video_sha256:"x"},{video_name:"https://evil/video.mp4"},{commit_sha:"main"},{video_bytes:0},{audience:""},{privacy:"auto"},{quality_notes:""}])assert.throws(()=>parsePackage({...pkg,...p}));
});
test("Runner token can only see its source and cannot approve or use Analytics",async(t)=>{
 t.mock.method(globalThis,"fetch",async(input:string)=>{
  if(input.endsWith("/rpc/consume_production_key"))return Response.json([{owner_id:"owner",source_id:id,limited:false}]);
  const u=new URL(input);
  assert.ok(u.pathname.endsWith("/content_sources"));assert.equal(u.searchParams.get("owner_id"),"eq.owner");assert.equal(u.searchParams.get("id"),"eq."+id);return Response.json([source]);
 });
 const req=(name:string,args:unknown)=>new Request(env.APP_URL+"/api/mcp",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer ytbp_"+"a".repeat(64)},body:JSON.stringify({jsonrpc:"2.0",id:1,method:"tools/call",params:{name,arguments:args}})});
 assert.equal(productionTools.length,8);
 for(const name of ["approve","list_channels","delete_video"])assert.equal((await (await handleMcp(env,req(name,{}))).json()).result.isError,true);
 assert.equal((await (await handleMcp(env,req("get_content_source",{}))).json()).result.isError,false);
});
test("Runner task and feedback reads are both owner and source scoped",async(t)=>{
 t.mock.method(globalThis,"fetch",async(input:string)=>{
  const u=new URL(input);assert.equal(u.searchParams.get("owner_id"),"eq.owner");
  if(u.pathname.endsWith("content_sources"))return Response.json([source]);
  assert.equal(u.searchParams.get("source_id"),"eq."+id);assert.equal(u.searchParams.get("id"),"eq."+other);return Response.json([]);
 });
 await assert.rejects(runnerTool(new Db(env),"owner",id,"get_review_feedback",{task_id:other}),/Task not found/);
});
test("Submit uses owner/source/revision in atomic RPC; stale versions fail closed",async(t)=>{
 t.mock.method(globalThis,"fetch",async(input:string,init:RequestInit)=>{
  if(input.endsWith("/rpc/reserve_budget"))return Response.json(true);
  if(input.endsWith("/rpc/resource_usage"))return Response.json({database_bytes:0});
  assert.ok(input.endsWith("/rpc/production_transition"));const b=JSON.parse(String(init.body));assert.equal(b.p_owner,"owner");assert.equal(b.p_source,id);assert.equal(b.p_revision,3);assert.equal(b.p_action,"submit");assert.equal(b.p_actor,"runner");return Response.json(null);
 });
 await assert.rejects(transition(new Db(env),"owner",other,3,"submit","runner",id,pkg),/phiên bản/);
});
test("Approval controller rejects bearer-only and wrong verified digest",async(t)=>{
 const req=(cookie?:string)=>new Request(env.APP_URL+"/api/v2/production/tasks/"+id+"/approve",{method:"POST",headers:{origin:env.APP_URL,"content-type":"application/json",authorization:"Bearer ytbp_"+"a".repeat(64),...(cookie?{cookie}:{})},body:JSON.stringify({confirmed:true,revision:3,verified_sha256:"wrong"})});
 let calls=0;
 t.mock.method(globalThis,"fetch",async(input:string)=>{calls++;if(input.includes("/auth/v1/user"))return Response.json({id:"owner"});const u=new URL(input);assert.equal(u.searchParams.get("owner_id"),"eq.owner");return Response.json([{id,revision:3,status:"review",package:pkg}]);});
 assert.equal((await handle(env,req(),["production","tasks",id,"approve"])).status,401);assert.equal(calls,0);
 assert.equal((await handle(env,req("ytb_session=test"),["production","tasks",id,"approve"])).status,409);assert.equal(calls,2);
});
