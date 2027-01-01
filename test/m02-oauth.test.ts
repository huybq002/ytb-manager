import {test} from "node:test";
import assert from "node:assert/strict";
import {handle} from "../src/server/api.ts";
const env={APP_URL:"https://manager.example.com",SUPABASE_URL:"https://db.example.com",SUPABASE_ANON_KEY:"anon",SUPABASE_SERVICE_ROLE_KEY:"secret",TOKEN_ENCRYPTION_KEY:btoa("0123456789abcdef0123456789abcdef"),GOOGLE_CLIENT_ID:"google",GOOGLE_CLIENT_SECRET:"gs",TIKTOK_CLIENT_KEY:"tk",TIKTOK_CLIENT_SECRET:"ts",META_APP_ID:"fb",META_APP_SECRET:"fs"};
for(const platform of ["youtube","tiktok","facebook"] as const)test("M02 OAuth: "+platform+" state, exchange, encrypted storage, replay",async(t)=>{
 let stateHash="",consumed=false,writes=0,stored:any;const urls:string[]=[];
 t.mock.method(globalThis,"fetch",async(input:string,init:RequestInit={})=>{
  const u=new URL(String(input));urls.push(u.hostname+u.pathname);
  if(u.pathname==="/auth/v1/user")return Response.json({id:"owner"});
  if(u.pathname.endsWith("/oauth_states")){stateHash=JSON.parse(String(init.body)).state_hash;return Response.json([]);}
  if(u.pathname.endsWith("/rpc/consume_oauth")){const body=JSON.parse(String(init.body));const ok=!consumed&&body.p_hash===stateHash&&body.p_platform===platform&&body.p_owner==="owner";if(ok)consumed=true;return Response.json(ok?[{ok:true}]:[]);}
  if(u.hostname==="oauth2.googleapis.com")return Response.json({access_token:"secret-access",refresh_token:"secret-refresh",scope:"youtube.readonly",expires_in:3600});
  if(u.hostname==="www.googleapis.com")return Response.json({items:[{id:"yt",snippet:{title:"YouTube"}}]});
  if(u.hostname==="open.tiktokapis.com"&&u.pathname.includes("/oauth/token"))return Response.json({access_token:"secret-access",refresh_token:"secret-refresh",scope:"user.info.basic",expires_in:3600});
  if(u.hostname==="open.tiktokapis.com")return Response.json({data:{user:{open_id:"tt",display_name:"TikTok"}}});
  if(u.hostname==="graph.facebook.com"&&u.pathname.endsWith("/oauth/access_token"))return Response.json({access_token:"secret-access"});
  if(u.hostname==="graph.facebook.com"&&u.pathname.endsWith("/me/accounts"))return Response.json({data:[{id:"page",name:"Facebook",access_token:"secret-page"}]});
  if(u.pathname.endsWith("/channels")){writes++;stored=JSON.parse(String(init.body));return Response.json([]);}
  throw Error("Unexpected mocked endpoint "+u.hostname+u.pathname);
 });
 const invoke=(action:string,query="")=>handle(env,new Request(env.APP_URL+"/api/v2/oauth/"+platform+"/"+action+query,{headers:{cookie:"ytb_session=jwt"}}),["oauth",platform,action]);
 const start=await invoke("start");assert.equal(start.status,302);const auth=new URL(start.headers.get("location")!);const state=auth.searchParams.get("state")!;assert.ok(state);assert.ok(stateHash);assert.notEqual(stateHash,state);
 const bad=await invoke("callback","?state=wrong&code=x");assert.equal(new URL(bad.headers.get("location")!).searchParams.has("error"),true);assert.equal(writes,0);
 const callback=await invoke("callback","?state="+encodeURIComponent(state)+"&code=fixture");assert.equal(new URL(callback.headers.get("location")!).searchParams.get("connected"),platform);
 assert.equal(writes,1);assert.equal(stored.owner_id,"owner");assert.equal(stored.platform,platform);assert.ok(!stored.token_cipher.includes("secret-access"));assert.ok(!JSON.stringify(stored).includes("secret-page"));
 const replay=await invoke("callback","?state="+encodeURIComponent(state)+"&code=fixture");assert.equal(new URL(replay.headers.get("location")!).searchParams.has("error"),true);assert.equal(writes,1);
 assert.ok(urls.some(x=>x.includes("/rpc/consume_oauth")));
});
