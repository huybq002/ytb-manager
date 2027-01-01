import {test} from "node:test";
import assert from "node:assert/strict";
import {Db} from "../src/core/db.ts";
import {GITHUB_LIMITS} from "../src/core/quota.ts";
import {handle} from "../src/server/api.ts";
import {productionApi} from "../src/server/production.ts";
const env={APP_URL:"https://app.example",SUPABASE_URL:"https://db.example",SUPABASE_ANON_KEY:"anon",SUPABASE_SERVICE_ROLE_KEY:"test"};
const id="11111111-1111-1111-1111-111111111111",sha="a".repeat(40),tree="b".repeat(40),blob="c".repeat(40);
const owner="owner";
const request=(path:string,init:RequestInit={})=>new Request(env.APP_URL+"/api/v2/"+path,{...init,headers:{origin:env.APP_URL,cookie:"ytb_session=jwt","content-type":"application/json",...init.headers}});
test("Markdown import charges exactly one GitHub reservation per upstream call, plus one task write",async(t)=>{
 const reservations:Record<string,unknown>[]=[];let reads=0;
 t.mock.method(globalThis,"fetch",async(input:string,init:RequestInit)=>{
  if(input.includes("/content_sources?"))return Response.json([{id,repository:"owner/repo",branch:"main",root_path:"",mode:"public"}]);
  if(input.endsWith("/rpc/reserve_budget")){reservations.push(JSON.parse(String(init.body)));return Response.json(true);}
  if(input.endsWith("/rpc/resource_usage"))return Response.json({database_bytes:0});
  if(input.endsWith("/production_tasks"))return Response.json([{id}]);
  reads++;
  if(input.endsWith("/branches/main"))return Response.json({commit:{sha,commit:{tree:{sha:tree}}}});
  if(input.endsWith("/trees/"+tree))return Response.json({tree:[{path:"a.md",mode:"100644",sha:blob,size:4}]});
  if(input.endsWith("/blobs/"+blob))return Response.json({encoding:"base64",size:4,content:"dGVzdA=="});
  throw Error(input);
 });
 await productionApi(new Db(env),owner,request("production/sources/"+id+"/import",{method:"POST",body:JSON.stringify({path:"a.md",title:"Script"})}),"sources",id,"import",env);
 assert.equal(reads,3);
 assert.deepEqual(reservations.filter(x=>x.p_key==="production_github:"+owner),Array(reads).fill({p_key:"production_github:"+owner,p_amount:1,p_limit:GITHUB_LIMITS.owner}));
 assert.deepEqual(reservations.filter(x=>x.p_key==="production_github_global"),Array(reads).fill({p_key:"production_github_global",p_amount:1,p_limit:GITHUB_LIMITS.global}));
 assert.equal(reservations.filter(x=>x.p_key==="production_write:"+owner).length,1);
});
test("Usage exposes own GitHub count and global aggregate, never another owner's or job key",async(t)=>{
 t.mock.method(globalThis,"fetch",async(input:string)=>input.includes("/auth/v1/user")?Response.json({id:owner}):Response.json({database_bytes:100,operations:{"production_github:owner":7,"production_github:other":9,production_github_global:16,"sync_dispatch:job:0":1,"future_private:other":2,queue:5}}));
 const r=await handle(env,request("usage"),["usage"]);assert.equal(r.status,200);const b=await r.json();
 assert.deepEqual(b.operations,{production_github_global:16,queue:5});
 assert.deepEqual(b.github,{owner_used:7,global_used:16,owner_limit:GITHUB_LIMITS.owner,global_limit:GITHUB_LIMITS.global});
});
test("Auth outage and throttling do not masquerade as expired sessions; redirects refused",async(t)=>{
 let status=503;
 t.mock.method(globalThis,"fetch",async(_input:string,init:RequestInit)=>{assert.equal(init.redirect,"manual");assert.equal(init.cache,"no-store");assert.ok(init.signal);return new Response(null,{status});});
 for(const [upstream,expected] of [[503,503],[429,429],[302,503],[401,401]]){status=upstream;assert.equal((await handle(env,request("auth/me"),["auth","me"])).status,expected);}
});
test("Login rejects malformed or oversized input locally and malformed provider credentials",async(t)=>{
 let calls=0;const mock=t.mock.method(globalThis,"fetch",async()=>{calls++;return Response.json({access_token:"jwt; Path=/",refresh_token:"refresh",expires_in:3600,user:{id:owner}});});
 for(const [body,status] of [["{",400],["null",400],[JSON.stringify({email:"x",password:"",}),400],[JSON.stringify({email:"x",password:"a".repeat(9000)}),413]] as const)
  assert.equal((await handle(env,request("auth/login",{method:"POST",body}),["auth","login"])).status,status);
 assert.equal(calls,0);
 const response=await handle(env,request("auth/login",{method:"POST",body:JSON.stringify({email:"user@example.test",password:"valid"})}),["auth","login"]);
 assert.equal(response.status,502);assert.equal(response.headers.get("set-cookie"),null);assert.equal(mock.mock.callCount(),1);
});

test("GitHub browser callback returns safe dashboard error without reflecting provider values",async(t)=>{
 t.mock.method(globalThis,"fetch",async(input:string)=>input.includes("/auth/v1/user")?Response.json({id:owner}):Response.json(false));
 const r=await handle(env,request("github/callback?state=not-valid&code=private-code",{headers:{"sec-fetch-mode":"navigate"}}),["github","callback"]);
 assert.equal(r.status,303);assert.equal(r.headers.get("location"),env.APP_URL+"/dashboard?github_error=connect");
});
