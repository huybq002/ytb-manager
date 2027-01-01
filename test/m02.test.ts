import {test} from "node:test";
import assert from "node:assert/strict";
import {handle} from "../src/server/api.ts";
const env={APP_URL:"https://manager.example.com",SUPABASE_URL:"https://db.example.com",SUPABASE_ANON_KEY:"anon",SUPABASE_SERVICE_ROLE_KEY:"secret"};
const id="11111111-1111-1111-1111-111111111111";
test("M02 validates project ownership, rename and explicit assignment",async(t)=>{
 const calls:{url:URL,method:string,body?:any}[]=[];
 t.mock.method(globalThis,"fetch",async(input:string,init:RequestInit={})=>{
  if(input.includes("/auth/v1/user"))return Response.json({id:"owner"});
  const u=new URL(input),method=init.method||"GET";calls.push({url:u,method,body:init.body?JSON.parse(String(init.body)):undefined});
  if(u.pathname.endsWith("/channels"))return Response.json([{id,status:"connected"}]);
  if(u.pathname.endsWith("/projects"))return Response.json(method==="PATCH"?[{id}]:[]);
  throw Error("Unexpected request");
 });
 const call=(path:string[],method:string,body?:unknown)=>handle(env,new Request(env.APP_URL+"/api/v2/"+path.join("/"),{method,headers:{cookie:"ytb_session=jwt",origin:env.APP_URL,"content-type":"application/json"},...(body===undefined?{}:{body:JSON.stringify(body)})}),path);
 assert.equal((await call(["channels",id],"PATCH",{})).status,400);
 assert.equal(calls.filter(c=>c.method==="PATCH").length,0);
 assert.equal((await call(["channels",id],"PATCH",{project_id:id})).status,404);
 assert.equal(calls.filter(c=>c.method==="PATCH").length,0);
 assert.equal((await call(["projects",id],"PATCH",{name:"   "})).status,400);
 assert.equal((await call(["projects",id],"PATCH",{name:"  Mới  "})).status,200);
 const patch=calls.find(c=>c.method==="PATCH")!;
 assert.equal(patch.url.searchParams.get("owner_id"),"eq.owner");assert.deepEqual(patch.body,{name:"Mới"});
 assert.equal((await call(["projects",id],"DELETE")).status,404);
 assert.equal(calls.filter(c=>c.method==="DELETE").length,0);
});
