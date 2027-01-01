import { test } from "node:test";
import assert from "node:assert/strict";
import { seal,unseal,digest } from "../src/core/crypto.ts";
import { metric,defined } from "../src/core/types.ts";
import { reserve } from "../src/core/quota.ts";
import { Db,ApiError } from "../src/core/db.ts";
import { handle } from "../src/server/api.ts";
import { authorize } from "../src/platforms/connect.ts";
import { uploadMedia } from "../src/server/media.ts";
const env={APP_URL:"https://manager.example.com",SUPABASE_URL:"https://db.example.com",SUPABASE_ANON_KEY:"anon",SUPABASE_SERVICE_ROLE_KEY:"server-only",TOKEN_ENCRYPTION_KEY:btoa("0123456789abcdef0123456789abcdef"),GOOGLE_CLIENT_ID:"client",TIKTOK_CLIENT_KEY:"tik",META_APP_ID:"meta"};
test("AES-GCM token is randomized and bound to owner/platform/channel",async()=>{
 const v={access:"token",refresh:"secret"};
 const a=await seal(env,v,"owner:youtube:id"),b=await seal(env,v,"owner:youtube:id");
 assert.notEqual(a,b);assert.ok(!a.includes("secret"));
 assert.deepEqual(await unseal(env,a,"owner:youtube:id"),v);
 await assert.rejects(unseal(env,a,"other:youtube:id"));
 assert.equal((await digest("state")).length,64);
});
test("metric preserves true zero, does not manufacture missing data",()=>{
 assert.equal(metric("channel","c","views",0,"src")?.value,0);
 for(const v of [null,undefined,"",false,NaN,Infinity,{}])assert.equal(metric("channel","c","views",v,"src"),null);
 assert.equal(defined([null,0,undefined,1]).length,2);
});
test("daily budget fails closed on quota exhaustion",async(t)=>{
 t.mock.method(globalThis,"fetch",async()=>Response.json(false));
 await assert.rejects(reserve(new Db(env),"youtube_data"),(e:unknown)=>e instanceof ApiError&&e.status===429);
});
test("OAuth redirects use configured origin and correct analytics scope; paid/monetary features opt in",()=>{
 const a=new URL(authorize(env,"youtube","state"));
 assert.equal(a.searchParams.get("redirect_uri"),env.APP_URL+"/api/v2/oauth/youtube/callback");
 assert.ok(a.searchParams.get("scope")?.includes("yt-analytics.readonly"));
 assert.ok(!a.searchParams.get("scope")?.includes("monetary"));
 assert.equal(new URL(authorize(env,"tiktok","state")).hostname,"www.tiktok.com");
 assert.equal(new URL(authorize(env,"facebook","state")).hostname,"www.facebook.com");
});
test("anonymous requests fail without touching database",async(t)=>{
 const f=t.mock.method(globalThis,"fetch",async()=>{throw Error("Unexpected fetch");});
 const res=await handle(env,new Request(env.APP_URL+"/api/v2/channels"),["channels"]);
 assert.equal(res.status,401);assert.equal(f.mock.callCount(),0);
});
test("cross-origin mutation rejected before authentication",async(t)=>{
 const f=t.mock.method(globalThis,"fetch",async()=>{throw Error("Unexpected fetch");});
 const res=await handle(env,new Request(env.APP_URL+"/api/v2/channels",{method:"POST",headers:{origin:"https://evil.example"}}),["channels"]);
 assert.equal(res.status,403);assert.equal(f.mock.callCount(),0);
});
test("channel listing is owner scoped and does not select token_cipher",async(t)=>{
 const calls:string[]=[];
 t.mock.method(globalThis,"fetch",async(input: string)=>{calls.push(input);if(input.includes("/auth/v1/user"))return Response.json({id:"owner"});return Response.json([{id:"c",title:"My channel"}]);});
 const res=await handle(env,new Request(env.APP_URL+"/api/v2/channels",{headers:{cookie:"ytb_session=jwt"}}),["channels"]);
 assert.equal(res.status,200);const q=new URL(calls[1]);assert.equal(q.searchParams.get("owner_id"),"eq.owner");assert.ok(!q.searchParams.get("select")?.includes("token_cipher"));
});
test("R2 locked by default before reservation or provider call",async(t)=>{
 const f=t.mock.method(globalThis,"fetch",async()=>{throw Error("Unexpected fetch");});
 const form=new FormData();form.set("provider","r2");form.set("file",new File(["abc"],"video.mp4",{type:"video/mp4"}));
 await assert.rejects(uploadMedia(env,new Db(env),"owner",form),(e:unknown)=>e instanceof ApiError&&e.status===403);
 assert.equal(f.mock.callCount(),0);
});
test("ImageKit rejects video to avoid video processing quota",async(t)=>{
 const f=t.mock.method(globalThis,"fetch",async()=>{throw Error("Unexpected fetch");});
 const form=new FormData();form.set("provider","imagekit");form.set("file",new File(["abc"],"video.mp4",{type:"video/mp4"}));
 await assert.rejects(uploadMedia(env,new Db(env),"owner",form),(e:unknown)=>e instanceof ApiError&&e.status===400);
 assert.equal(f.mock.callCount(),0);
});
test("new Supabase key uses apikey, not JWT bearer, preserving legacy compatibility",async(t)=>{
 const seen:Headers[]=[];
 t.mock.method(globalThis,"fetch",async(_input:string,init:RequestInit)=>{seen.push(new Headers(init.headers));return Response.json([]);});
 await new Db({...env,SUPABASE_SECRET_KEY:"sb_secret_test_only"}).list("projects",{select:"id"});
 await new Db(env).list("projects",{select:"id"});
 assert.equal(seen[0].get("apikey"),"sb_secret_test_only");
 assert.equal(seen[0].get("authorization"),null);
 assert.equal(seen[1].get("authorization"),"Bearer server-only");
});
test("new publishable key used with user JWT for auth",async(t)=>{
 const seen:Headers[]=[];
 t.mock.method(globalThis,"fetch",async(input:string,init:RequestInit)=>{seen.push(new Headers(init.headers));return Response.json(input.includes("/auth/v1/user")?{id:"owner"}:[]);});
 const res=await handle({...env,SUPABASE_PUBLISHABLE_KEY:"sb_publishable_test_only",SUPABASE_SECRET_KEY:"sb_secret_test_only"},new Request(env.APP_URL+"/api/v2/channels",{headers:{cookie:"ytb_session=user-jwt"}}),["channels"]);
 assert.equal(res.status,200);
 assert.equal(seen[0].get("apikey"),"sb_publishable_test_only");
 assert.equal(seen[0].get("authorization"),"Bearer user-jwt");
 assert.equal(seen[1].get("authorization"),null);
});
