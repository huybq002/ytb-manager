import {test} from "node:test";
import assert from "node:assert/strict";
import {handleMcp,runTool,tools} from "../src/server/mcp.ts";
import {issueKey} from "../src/server/mcp-keys.ts";
import {handle} from "../src/server/api.ts";
import {Db} from "../src/core/db.ts";
import {digest} from "../src/core/crypto.ts";
const env={APP_URL:"https://manager.example.com",SUPABASE_URL:"https://db.example.com",SUPABASE_ANON_KEY:"anon",SUPABASE_SERVICE_ROLE_KEY:"test-only"};
const token="ytbm_"+"a".repeat(64),channel="11111111-1111-1111-1111-111111111111";
function req(method:string,params:unknown={},auth=true,headers:Record<string,string>={}){
 return new Request(env.APP_URL+"/api/mcp",{method:"POST",headers:{"content-type":"application/json",...(auth?{authorization:"Bearer "+token}:{}),...headers},body:JSON.stringify({jsonrpc:"2.0",id:1,method,params})});
}
test("MCP rejects missing token and cross-origin before any DB lookup",async(t)=>{
 const fetch=t.mock.method(globalThis,"fetch",async()=>{throw Error("Unexpected fetch");});
 assert.equal((await handleMcp(env,req("tools/list",{},false))).status,401);
 assert.equal((await handleMcp(env,req("tools/list",{},true,{origin:"https://evil.example"}))).status,403);
 assert.equal((await handleMcp(env,new Request(env.APP_URL+"/api/mcp"))).status,405);
 assert.equal(fetch.mock.callCount(),0);
});
test("MCP checks hash, expires/revokes and applies daily limits",async(t)=>{
 let allowed=false,limited=false;
 t.mock.method(globalThis,"fetch",async(input:string,init:RequestInit)=>{
  assert.ok(input.endsWith("/rpc/consume_mcp_key"));
  assert.deepEqual(JSON.parse(String(init.body)),{p_hash:await digest(token)});
  return Response.json(allowed?[{owner_id:"o",limited}]:[]);
 });
 assert.equal((await handleMcp(env,req("tools/list"))).status,401);
 allowed=true;limited=true;
 assert.equal((await handleMcp(env,req("tools/list"))).status,429);
 limited=false;
 const r=await handleMcp(env,req("initialize",{protocolVersion:"2025-03-26"}));
 assert.equal((await r.json()).result.protocolVersion,"2025-03-26");
 assert.equal(r.headers.get("cache-control"),"no-store");
});
test("MCP tool catalog is read-only and ownership enforced before content query",async(t)=>{
 assert.equal(tools.length,10);
 assert.ok(tools.every(x=>x.annotations.readOnlyHint&&!x.annotations.destructiveHint));
 let calls=0;
 t.mock.method(globalThis,"fetch",async(input:string)=>{
  calls++;const u=new URL(input);
  if(input.includes("/rpc/consume_mcp_key"))return Response.json([{owner_id:"owner",limited:false}]);
  assert.ok(u.pathname.endsWith("/channels"));assert.equal(u.searchParams.get("owner_id"),"eq.owner");
  assert.equal(u.searchParams.get("id"),"eq."+channel);
  return Response.json([]);
 });
 const r=await handleMcp(env,req("tools/call",{name:"list_metrics",arguments:{channel_id:channel}}));
 assert.equal((await r.json()).result.isError,true);
 assert.equal(calls,2);
});
test("MCP metrics preserve source, zero and pagination, and never select credential fields",async(t)=>{
 const row={metric:"views",value:0,source:"youtube.data",kind:"snapshot",date:"2025-01-01"};
 t.mock.method(globalThis,"fetch",async(input:string)=>{
  const u=new URL(input);
  if(u.pathname.endsWith("/channels")){assert.equal(u.searchParams.get("owner_id"),"eq.owner");return Response.json([{id:channel}]);}
  assert.ok(u.pathname.endsWith("/metrics"));assert.equal(u.searchParams.get("channel_id"),"eq."+channel);
  assert.equal(u.searchParams.get("limit"),"2");assert.equal(u.searchParams.get("offset"),"2");
  assert.equal(u.searchParams.get("and"),"(date.gte.2025-01-01,date.lte.2025-01-02)");
  assert.equal(u.searchParams.get("kind"),"eq.snapshot");
  assert.ok(!u.searchParams.get("select")?.includes("token"));
  return Response.json([row,row]);
 });
 const r=await runTool(new Db(env),"owner","list_metrics",{channel_id:channel,kind:"snapshot",from:"2025-01-01",to:"2025-01-02",page:2,limit:1});
 assert.deepEqual(r.rows,[row]);assert.equal(r.next_page,3);
});
test("invalid filters, excessive pagination and unsupported mutation do not query DB",async(t)=>{
 const fetch=t.mock.method(globalThis,"fetch",async()=>{throw Error("Unexpected fetch");});
 for(const [name,args] of [["list_channels",{limit:10000}],["list_channels",{owner_id:"other"}],["list_metrics",{channel_id:"bad"}],["list_metrics",{channel_id:channel,from:"2025-02-30"}],["delete_channel",{channel_id:channel}]] as const)
  await assert.rejects(runTool(new Db(env),"owner",name,args));
 assert.equal(fetch.mock.callCount(),0);
});
test("MCP key creation sends only SHA-256 hash, key is returned once",async(t)=>{
 let hash="";
 t.mock.method(globalThis,"fetch",async(input:string,init:RequestInit)=>{
  assert.ok(input.endsWith("/rpc/issue_mcp_key"));const b=JSON.parse(String(init.body));
  assert.equal(b.p_owner,"owner");assert.equal(b.p_label,"Codex");hash=b.p_hash;
  return Response.json([{id:"key",label:"Codex",created_at:"now",expires_at:"later"}]);
 });
 const key=await issueKey(new Db(env),"owner","Codex");
 assert.match(key.token,/^ytbm_[a-f0-9]{64}$/);assert.equal(hash,await digest(key.token));assert.notEqual(hash,key.token);
});
test("MCP key can't access existing cookie-only API",async(t)=>{
 const f=t.mock.method(globalThis,"fetch",async()=>{throw Error("Unexpected fetch");});
 const r=await handle(env,new Request(env.APP_URL+"/api/v2/channels",{headers:{authorization:"Bearer "+token}}),["channels"]);
 assert.equal(r.status,401);assert.equal(f.mock.callCount(),0);
});
test("key list and revoke are owner scoped; hash never returned",async(t)=>{
 const f=t.mock.method(globalThis,"fetch",async(input:string,init:RequestInit)=>{
  if(input.includes("/auth/v1/user"))return Response.json({id:"owner"});
  const u=new URL(input);assert.ok(u.pathname.endsWith("/mcp_keys"));
  assert.equal(u.searchParams.get("owner_id"),"eq.owner");
  if(init.method==="DELETE"){assert.equal(u.searchParams.get("id"),"eq."+channel);return new Response(null,{status:204});}
  assert.equal(u.searchParams.get("select"),"id,label,created_at,expires_at");return Response.json([]);
 });
 const h={cookie:"ytb_session=jwt",origin:env.APP_URL};
 assert.equal((await handle(env,new Request(env.APP_URL+"/api/v2/mcp-keys",{headers:h}),["mcp-keys"])).status,200);
 assert.equal((await handle(env,new Request(env.APP_URL+"/api/v2/mcp-keys/"+channel,{method:"DELETE",headers:h}),["mcp-keys",channel])).status,200);
 assert.equal(f.mock.callCount(),4);
});
test("MCP rejects oversized input without database calls",async(t)=>{
 const f=t.mock.method(globalThis,"fetch",async()=>{throw Error("Unexpected fetch");});
 const r=await handleMcp(env,req("tools/list",{data:"x".repeat(16400)}));
 assert.equal(r.status,413);assert.equal(f.mock.callCount(),0);
});
test("dashboard usage must not reveal owner-specific MCP quota keys",async(t)=>{
 t.mock.method(globalThis,"fetch",async(input:string)=>{
  if(input.includes("/auth/v1/user"))return Response.json({id:"owner"});
  return Response.json({database_bytes:10,operations:{"mcp_read:other":3,"mcp_issue:other":2,mcp_read_global:5,queue:10}});
 });
 const r=await handle(env,new Request(env.APP_URL+"/api/v2/usage",{headers:{cookie:"ytb_session=jwt"}}),["usage"]);
 const d=await r.json();assert.deepEqual(d.operations,{mcp_read_global:5,queue:10});
});
test("Analytics 2.1 MCP overview reuses owner scoped report and preserves coverage",async(t)=>{
 t.mock.method(globalThis,"fetch",async(input:string,init:RequestInit)=>{
  if(input.includes("/channels?"))return Response.json([{id:channel}]);
  assert.ok(input.endsWith("/rpc/report_overview")); const b=JSON.parse(String(init.body));
  assert.equal(b.p_owner,"owner");assert.equal(b.p_channel,channel);assert.equal(b.p_metric,"views");
  return Response.json({series:[{value:0,source:"youtube.analytics"}],seriesTotal:5,seriesShown:4,snapshots:Array(100).fill({value:0})});
 });
 const r=await runTool(new Db(env),"owner","get_channel_overview",{channel_id:channel,from:"2025-01-01",to:"2025-01-30"});
 assert.ok("snapshots" in r);if(!("snapshots" in r))throw Error("Expected overview");assert.equal(r.seriesTotal,5);assert.equal(r.seriesShown,4);assert.equal(r.snapshots.length,80);assert.equal(r.snapshotsTruncated,true);
});
test("research MCP lists only owner metadata, never includes private notes",async(t)=>{
 t.mock.method(globalThis,"fetch",async(input:string)=>{
  const u=new URL(input);assert.ok(u.pathname.endsWith("/research_items"));assert.equal(u.searchParams.get("owner_id"),"eq.owner");
  assert.ok(!u.searchParams.get("select")?.split(",").includes("note"));assert.equal(u.searchParams.get("kind"),"eq.topic");
  return Response.json([{id:"r",title:"Topic"}]);
 });
 const r=await runTool(new Db(env),"owner","list_research",{kind:"topic"});
 assert.deepEqual(r.rows,[{id:"r",title:"Topic"}]);
});
