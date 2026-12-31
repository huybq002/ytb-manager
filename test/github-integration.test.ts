import {test} from "node:test";
import assert from "node:assert/strict";
import {generateKeyPairSync} from "node:crypto";
import {Db} from "../src/core/db.ts";
import {githubApi,githubBrowse,installationToken,sourceToken,scopedPath} from "../src/server/github.ts";
import {githubPreview,mediaLocation} from "../src/server/github-preview.ts";
import type {Source,Task} from "../src/server/production.ts";
const env={APP_URL:"https://app.example",SUPABASE_URL:"https://db.example",SUPABASE_SERVICE_ROLE_KEY:"test"};
const id="11111111-1111-1111-1111-111111111111",sha="a".repeat(40),hash="b".repeat(64),tree="c".repeat(40),blob="d".repeat(40);
const s:Source={id,channel_id:id,repository:"huybq002/yt-len-story",branch:"main",root_path:"phim",mode:"public",brief:"",created_at:""};
const task:Task={id,source_id:id,title:"test",revision:3,status:"review",package:{video_name:"test.mp4",video_bytes:100,video_sha256:hash,thumbnail_sha256:hash,commit_sha:sha},feedback:"",created_at:"",updated_at:""};
const db=new Db(env);
test("GitHub source access is owner scoped; disabled connection fails closed",async(t)=>{
 t.mock.method(globalThis,"fetch",async(input:string)=>{const url=new URL(input);assert.equal(url.searchParams.get("owner_id"),"eq.owner");assert.equal(url.searchParams.get("id"),"eq."+id);return Response.json([{id,disabled_at:"now"}]);});
 await assert.rejects(sourceToken(db,env,"owner",{...s,mode:"github",github_installation_id:id}),/disabled/);
 assert.throws(()=>scopedPath(s,"other/a.md"),/ngoài/);
 assert.throws(()=>scopedPath(s,"phim/../secret.md"));
});
test("App creates scoped read-only installation token and never returns JWT to user",async(t)=>{
 const key=generateKeyPairSync("rsa",{modulusLength:2048}).privateKey.export({type:"pkcs1",format:"pem"}).toString();
 t.mock.method(globalThis,"fetch",async(input:string,init:RequestInit)=>{assert.equal(input,"https://api.github.com/app/installations/123/access_tokens");const p=JSON.parse(String(init.body));assert.deepEqual(p,{permissions:{contents:"read",metadata:"read"},repositories:["yt-len-story"]});assert.match(String((init.headers as Record<string,string>).Authorization),/^Bearer [^.]+\.[^.]+\.[^.]+$/);return Response.json({token:"short-lived"});});
 assert.equal(await installationToken({...env,GITHUB_APP_ID:"42",GITHUB_APP_PRIVATE_KEY:key,GITHUB_APP_SLUG:"ytb",GITHUB_APP_CLIENT_ID:"client",GITHUB_APP_CLIENT_SECRET:"secret"},{id,installation_id:"123",account_login:"huybq002",account_type:"User"},s.repository),"short-lived");
});
test("Git tree reader pins head and refuses symlinks/outside source",async(t)=>{
 t.mock.method(globalThis,"fetch",async(input:string)=>{if(input.includes("/rpc/reserve_budget"))return Response.json(true);
 if(input.endsWith("/branches/main"))return Response.json({commit:{sha,commit:{tree:{sha:tree}}}});
 if(input.endsWith("/trees/"+tree))return Response.json({tree:[{path:"phim",mode:"040000",sha:blob}]});
 if(input.endsWith("/trees/"+blob))return Response.json({tree:[{path:"a.md",mode:"100644",sha,size:4},{path:"link.md",mode:"120000",sha,size:4}]});
 if(input.endsWith("/blobs/"+sha))return Response.json({encoding:"base64",size:4,content:Buffer.from("test").toString("base64")});
 throw Error(input);
 });
 assert.deepEqual(await githubBrowse(db,env,"owner",s,"read",{path:"phim/a.md",commit_sha:sha}),{commit_sha:sha,path:"phim/a.md",text:"test"});
 await assert.rejects(githubBrowse(db,env,"owner",s,"read",{path:"phim/link.md"}),/không theo/);
 await assert.rejects(githubBrowse(db,env,"owner",s,"read",{path:"phim/a.md",commit_sha:blob}),/Branch/);
});
test("Preview uses immutable GitHub URL, forwards Range and rejects stale revision/size",async(t)=>{
 let calls=0;
 t.mock.method(globalThis,"fetch",async(input:string,init:RequestInit)=>{if(input.includes("/rpc/reserve_budget"))return Response.json(true);calls++;assert.equal(input,"https://raw.githubusercontent.com/huybq002/yt-len-story/"+sha+"/test.mp4");assert.equal((init.headers as Record<string,string>).Range,"bytes=0-9");return new Response(new Uint8Array(10),{status:206,headers:{"Content-Length":"10","Content-Range":"bytes 0-9/100","Accept-Ranges":"bytes"}});});
 const req=new Request(env.APP_URL+"/api/v2/production/tasks/"+id+"/video?revision=3",{headers:{Range:"bytes=0-9"}});
 const res=await githubPreview(db,env,"owner",s,task,"video",req);assert.equal(res.status,206);assert.equal(res.headers.get("cache-control"),"private, no-store");assert.equal(res.headers.get("content-type"),"video/mp4");assert.equal((await res.arrayBuffer()).byteLength,10);
 await assert.rejects(githubPreview(db,env,"owner",s,{...task,revision:4},"video",req),/Phiên bản/);assert.equal(calls,1);
 assert.throws(()=>mediaLocation({...task,package:{...task.package,video_path:"../x.mp4"}},"video"));
 assert.equal(mediaLocation(task,"thumbnail").path,"anh-bia-test.jpg");
 await assert.rejects(githubPreview(db,env,"owner",s,{...task,package:{...task.package,video_bytes:99}},"video",req),/Kích thước/);
});
test("GitHub account listing is safe metadata only and callback fails without state",async(t)=>{
 t.mock.method(globalThis,"fetch",async(input:string)=>{const u=new URL(input);assert.equal(u.searchParams.get("owner_id"),"eq.owner");assert.match(u.searchParams.get("select")!,/^id,installation_id,account_login,account_type,disabled_at$/);return Response.json([]);});
 assert.deepEqual(await githubApi(db,env,"owner",new Request(env.APP_URL+"/api/v2/github")),{configured:false,accounts:[]});
 await assert.rejects(githubApi(db,env,"owner",new Request(env.APP_URL+"/api/v2/github/callback"),"callback"),/chưa được cấu hình/);
});
