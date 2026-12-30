import {test} from "node:test";
import assert from "node:assert/strict";
import {assistant,channelRecommendations,seoRecommendations,kpiPairs,entryFields,calendarDate,type Insight,type Observation} from "../src/server/assistant.ts";
import {Db,ApiError} from "../src/core/db.ts";
import {handle} from "../src/server/api.ts";
const env={APP_URL:"https://manager.example.com",SUPABASE_URL:"https://db.example.com",SUPABASE_ANON_KEY:"anon",SUPABASE_SERVICE_ROLE_KEY:"server"};
const owner="11111111-1111-1111-1111-111111111111",channel="22222222-2222-2222-2222-222222222222",id="33333333-3333-3333-3333-333333333333";
const db=new Db(env),url=env.APP_URL+"/api/v2/assistant";
const req=(path:string,method="GET",body?:unknown)=>new Request(url+path,{method,headers:{"content-type":"application/json",origin:env.APP_URL,cookie:"ytb_session=jwt"},...(body===undefined?{}:{body:JSON.stringify(body)})});
const sample:Insight={id:channel,title:"Sample",platform:"youtube",status:"connected",last_synced_at:null,last_error:null,content_count:0,observations:[],observations_truncated:false};
const kpi={kind:"kpi",title:"Hook",channel_id:channel,before_on:"2026-12-01",after_on:"2026-12-14",metric:"views",metric_kind:"daily",metric_source:"youtube.analytics",entity_id:"video"};
test("rules do not equate missing metrics or thumbnail with performance",()=>{
 const r=channelRecommendations(sample);assert.ok(r.some(x=>x.title==="Chưa có chỉ số trong kỳ"));assert.ok(r.some(x=>x.title==="Kiểm tra đồng bộ"));
 const seo=seoRecommendations({id,channel_id:channel,external_id:"video",title:"Short"});assert.ok(seo.some(x=>x.title==="Tiêu đề ngắn"));assert.ok(seo.some(x=>x.detail.includes("không có ảnh bìa")));
});
test("KPI pairs preserve actual zero, missing and source/unit separation",()=>{
 const a:Observation={metric:"views",date:"2026-12-01",value:0,source:"youtube.analytics",kind:"daily",unit:"count",currency:""};
 const pairs=kpiPairs([a,{...a,date:"2026-12-14",value:5},{...a,date:"2026-12-14",source:"manual.csv",value:20},{...a,date:"2026-12-14",unit:"other",value:42}],"2026-12-01","2026-12-14");
 assert.deepEqual(pairs.map(x=>[x.before,x.after]),[[0,5],[null,20],[null,42]]);
});
test("calendar dates validate real date and KPI rejects backwards/foreign video",async(t)=>{
 assert.equal(calendarDate("2026-02-30"),false);assert.equal(calendarDate("2027-01-10"),true);
 t.mock.method(globalThis,"fetch",async(input:string)=>{const u=new URL(input);if(u.pathname.endsWith("/channels")){assert.equal(u.searchParams.get("owner_id"),"eq."+owner);return Response.json([{id:channel,external_id:"acct"}]);}assert.equal(u.searchParams.get("channel_id"),"eq."+channel);return Response.json([]);});
 await assert.rejects(entryFields(db,owner,{...kpi,before_on:"2026-12-15"}),(e:ApiError)=>e.status===400);
 await assert.rejects(entryFields(db,owner,kpi),(e:ApiError)=>e.status===404);
});
test("new insight passes authenticated owner, filters and cursor; does not expose errors",async(t)=>{
 t.mock.method(globalThis,"fetch",async(input:string,init:RequestInit)=>{assert.ok(input.endsWith("/rpc/assistant_channel_insights"));const b=JSON.parse(String(init.body));assert.equal(b.p_owner,owner);assert.equal(b.p_channel,channel);assert.equal(b.p_page,1);assert.equal(b.p_source,"youtube.data");return Response.json({items:[{...sample,last_error:"private"}],hasMore:true});});
 const r=await assistant(db,owner,req("/insights?from=2026-12-01&to=2026-12-20&channel="+channel+"&source=youtube.data&page=1"),"insights") as {items:Array<Record<string,unknown>>;hasMore:boolean};
 assert.equal(r.hasMore,true);assert.equal(r.items[0].last_error,undefined);assert.ok(r.items[0].recommendations);
});
test("workspace create owner scoped, budget checked, no raw KPI values persisted",async(t)=>{
 t.mock.method(globalThis,"fetch",async(input:string,init:RequestInit)=>{const u=new URL(input);if(u.pathname.endsWith("/channels")){assert.equal(u.searchParams.get("owner_id"),"eq."+owner);return Response.json([{id:channel,external_id:"acct"}]);}if(u.pathname.endsWith("/contents"))return Response.json([{id}]);if(input.endsWith("/rpc/resource_usage"))return Response.json({database_bytes:0});if(input.endsWith("/rpc/reserve_budget")){assert.equal(JSON.parse(String(init.body)).p_key,"assistant_write:"+owner);return Response.json(true);}assert.ok(input.endsWith("/assistant_entries"));const b=JSON.parse(String(init.body));assert.equal(b.owner_id,owner);assert.equal(b.value,undefined);assert.equal(b.entity_id,"video");return Response.json([{...b,id}]);});
 const r=await assistant(db,owner,req("/entries","POST",{...kpi,owner_id:"foreign",value:1000}),"entries") as Record<string,unknown>;assert.equal(r.owner_id,owner);
});
test("cross-owner ID rejected for compare, patch and delete",async(t)=>{
 t.mock.method(globalThis,"fetch",async(input:string,init:RequestInit)=>{const u=new URL(input);assert.equal(u.searchParams.get("owner_id"),"eq."+owner);assert.equal(u.searchParams.get("id"),"eq."+id);assert.equal(init.method,undefined);return Response.json([]);});
 for(const [method,action] of [["GET","compare"],["PATCH",undefined],["DELETE",undefined]])await assert.rejects(assistant(db,owner,req("/"+id,method),id,action),(e:ApiError)=>e.status===404);
});
test("MCP bearer cannot write workspace entries; unauthenticated request fails",async()=>{
 const r=await handle(env,new Request(url+"/entries",{method:"POST",headers:{origin:env.APP_URL,authorization:"Bearer ytbo_"+"a".repeat(64),"content-type":"application/json"},body:"{}"}),["assistant","entries"]);assert.equal(r.status,401);
});
test("KPI compare exact channel, entity, date, kind, source and excludes dimensions",async(t)=>{
 t.mock.method(globalThis,"fetch",async(input:string)=>{const u=new URL(input);
 if(u.pathname.endsWith("/assistant_entries"))return Response.json([{...kpi,id}]);if(u.pathname.endsWith("/channels"))return Response.json([{id:channel,external_id:"acct"}]);
 assert.equal(u.searchParams.get("channel_id"),"eq."+channel);assert.equal(u.searchParams.get("entity"),"eq.content");assert.equal(u.searchParams.get("entity_id"),"eq.video");assert.equal(u.searchParams.get("source"),"eq.youtube.analytics");assert.equal(u.searchParams.get("kind"),"eq.daily");assert.equal(u.searchParams.get("date"),"in.(2026-12-01,2026-12-14)");assert.equal(u.searchParams.get("dimension"),"eq.");return Response.json([{metric:"views",value:3,date:"2026-12-01",source:"youtube.analytics",kind:"daily",unit:"count",currency:""}]);
 });const v=await assistant(db,owner,req("/"+id+"/compare"),id,"compare") as {pairs:{before:number;after:number|null}[]};assert.equal(v.pairs[0].before,3);assert.equal(v.pairs[0].after,null);
});
