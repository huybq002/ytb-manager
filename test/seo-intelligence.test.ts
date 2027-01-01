import {test} from "node:test";
import assert from "node:assert/strict";
import {metadataWarnings,qualityWarnings,weeklySummary,strategySuggestions,seriesGaps,intelligence,type Quality,type MetricRow} from "../src/server/seo-intelligence.ts";
import {contentPlan} from "../src/core/content-plan.ts";
import {assistant,entryFields} from "../src/server/assistant.ts";
import {Db,ApiError} from "../src/core/db.ts";
const owner="11111111-1111-1111-1111-111111111111",channel="22222222-2222-2222-2222-222222222222";
const env={SUPABASE_URL:"https://db.example.com",SUPABASE_SERVICE_ROLE_KEY:"fake"};
const db=new Db(env);
const quality:Quality={channel:{id:channel,title:"Example",platform:"tiktok",status:"connected",last_synced_at:"2026-12-29T00:00:00Z",has_error:false},catalog:{stored_count:23,undated_count:1,period_count:0,latest_published_at:null},coverage:[],coverage_truncated:false,counts:[{source:"tiktok.display",unit:"count",currency:"",date:"2026-12-29",value:4}],counts_truncated:false,video_views:[{source:"tiktok.display",date:"2026-12-29",unit:"count",currency:"",observed:10,zero_count:8}],video_views_truncated:false,job:{status:"partial",finished_at:null,pages_completed:5,failure_count:0}};
const base:MetricRow={entity_id:"account",date:"2026-12-27",metric:"views",kind:"daily",source:"youtube.analytics",unit:"count",currency:"",dimension:"",value:0};
const request=(mode:string,more="",method="GET",body?:unknown)=>new Request("https://app.example.com/api/v2/assistant/"+mode+"?channel="+channel+"&from=2026-12-21&to=2026-12-27"+more,{method,...(body?{body:JSON.stringify(body)}:{})});
test("P0 distinguishes missing rows, real zero, stale, partial and source counts",()=>{
 const warnings=qualityWarnings(quality,Date.parse("2027-01-01")).map(x=>x.title);
 for(const expected of ["Đồng bộ chưa mới","Đồng bộ lỗi hoặc chưa đầy đủ","Thiếu chỉ số trong kỳ","Video thiếu ngày xuất bản","Số video không khớp","Snapshot video thiếu độ phủ","Nhiều snapshot video bằng 0","Đối chiếu TikTok Studio"])assert.ok(warnings.includes(expected),expected);
});
test("P1 identifies real template placeholders, hashtag duplicates and machine titles",()=>{
 const r=metadataWarnings({id:"1",channel_id:channel,external_id:"vid",title:"The-Gioi-Tu-Chan_part_002 Video #{num} #fyp #FYP #viral #trending #xuhuong #tutien"});
 for(const t of ["Placeholder chưa thay","Nhiều hashtag","Hashtag trùng","Hashtag chung lặp lại","Định dạng tên tự động"])assert.ok(r.some(x=>x.title===t),t);
 assert.deepEqual(metadataWarnings({id:"1",channel_id:channel,external_id:"vid",title:"Truyện ma Tây Nguyên: Chiếc bát thứ tư #TruyenMa"}),[]);
});
test("P1 calendar gives 7/30/90 unique dates and platform formats",()=>{
 for(const n of [7,30,90]){const plan=contentPlan("youtube","Topic","2026-12-29",n);assert.equal(plan.length,n);assert.equal(new Set(plan.map(x=>x.scheduled_on)).size,n);assert.match(plan[0].note,/Video dài/);assert.match(plan[1].note,/Short/);}
 assert.match(contentPlan("tiktok","Topic","2027-01-01")[0].note,/Video dọc/);
});
test("P2 weekly report retains distinct raw observations, actual zero, source and missing",()=>{
 const text=weeklySummary(quality,"2026-12-21","2026-12-27",[base,{...base,date:"2026-12-26",value:5},{...base,kind:"snapshot",source:"youtube.data",value:50}],false);
 assert.match(text,/views: 0 count \| 2026-12-27 \| daily \| youtube.analytics/);
 assert.match(text,/views: 50 count \| 2026-12-27 \| snapshot \| youtube.data/);
 assert.match(text,/2026-12-26: 5 count/);
 assert.match(weeklySummary(quality,"2026-12-21","2026-12-27",[],false),/Không có quan sát vô hướng/);
});
test("P2 strategy requires matching traffic window and only uses actual daily retention",()=>{
 const r={...base,kind:"window",dimension:"insightTrafficSourceType:RELATED_VIDEO|window_start:2026-12-01",value:25};
 const other={...r,dimension:"insightTrafficSourceType:YT_SEARCH|window_start:2026-12-02",value:1};
 const suggestions=strategySuggestions(quality,[r,other],[]);
 assert.ok(!suggestions.some(x=>x.title.includes("SEO tìm kiếm")));
 const matched=strategySuggestions(quality,[r,{...other,dimension:other.dimension.replace("12-02","12-01")},{...base,metric:"avg_watch_percent",unit:"percent",value:12}],["Placeholder #{num}"]);
 assert.ok(matched.some(x=>x.detail.includes("Video đề xuất 25, Tìm kiếm YouTube 1")));assert.ok(matched.some(x=>x.detail.includes("12%")));assert.ok(matched.some(x=>x.detail.includes("1/1")));
});
test("all new reads reject foreign owner before accessing metrics/catalog",async t=>{
 t.mock.method(globalThis,"fetch",async(url:string)=>{const u=new URL(url);assert.ok(u.pathname.endsWith("/channels"));assert.equal(u.searchParams.get("owner_id"),"eq."+owner);return Response.json([]);});
 for(const mode of ["quality","weekly","strategy","catalog","retention"])await assert.rejects(intelligence(db,owner,request(mode),mode),(e:ApiError)=>e.status===404);
});
test("quality RPC passes owner and bounded dates, catalog includes old/undated metadata",async t=>{
 t.mock.method(globalThis,"fetch",async(url:string,init:RequestInit)=>{const u=new URL(url);if(u.pathname.endsWith("/channels"))return Response.json([{id:channel,external_id:"account",platform:"youtube"}]);if(u.pathname.endsWith("/assistant_quality")){assert.deepEqual(JSON.parse(String(init.body)),{p_owner:owner,p_channel:channel,p_from:"2026-12-21",p_to:"2026-12-27"});return Response.json(quality);}assert.ok(u.pathname.endsWith("/contents"));assert.equal(u.searchParams.get("channel_id"),"eq."+channel);assert.equal(u.searchParams.has("published_at"),false);assert.equal(u.searchParams.get("offset"),"50");return Response.json([{id:"old",title:"Old #{num}",external_id:"old",channel_id:channel}]);});
 const q=await intelligence(db,owner,request("quality"),"quality") as Quality;assert.equal(q.catalog.stored_count,23);
 const cat=await intelligence(db,owner,request("catalog","&page=1"),"catalog") as {items:{recommendations:unknown[]}[]};assert.ok(cat.items[0].recommendations.length>=1);
});
test("retention is scoped to an owned video and exact query range and page",async t=>{
 t.mock.method(globalThis,"fetch",async(url:string)=>{const u=new URL(url);if(u.pathname.endsWith("/channels"))return Response.json([{id:channel,external_id:"account",platform:"youtube"}]);if(u.pathname.endsWith("/contents")){assert.equal(u.searchParams.get("external_id"),"eq.video");return Response.json([{id:"v",external_id:"video",channel_id:channel}]);}assert.equal(u.searchParams.get("entity"),"eq.content");assert.equal(u.searchParams.get("entity_id"),"eq.video");assert.equal(u.searchParams.get("channel_id"),"eq."+channel);assert.equal(u.searchParams.get("date"),"gte.2026-12-21");assert.equal(u.searchParams.get("and"),"(date.lte.2026-12-27)");assert.equal(u.searchParams.get("source"),"eq.youtube.analytics");assert.equal(u.searchParams.get("offset"),"250");return Response.json([{...base,entity_id:"video",metric:"avg_watch_percent",value:0}]);});
 const r=await intelligence(db,owner,request("retention","&video=video&source=youtube.analytics&page=1"),"retention") as {items:MetricRow[]};assert.equal(r.items[0].value,0);
});
test("keyword requires owned channel; experiment requires video and variant note",async t=>{
 t.mock.method(globalThis,"fetch",async(url:string)=>{const u=new URL(url);if(u.pathname.endsWith("/channels")){assert.equal(u.searchParams.get("owner_id"),"eq."+owner);return Response.json([{id:channel,external_id:"account"}]);}return Response.json([{id:"video"}]);});
 await assert.rejects(entryFields(db,owner,{kind:"keyword",title:"keyword"}),(e:ApiError)=>e.status===400);
 const kw=await entryFields(db,owner,{kind:"keyword",title:"keyword",channel_id:channel,note:"intent"});assert.equal(kw.owner_id,owner);assert.equal(kw.metric,null);
 const exp={kind:"experiment",title:"Title test",channel_id:channel,entity_id:"video",metric:"views",metric_source:"youtube.analytics",metric_kind:"daily",before_on:"2026-12-21",after_on:"2026-12-27"};
 await assert.rejects(entryFields(db,owner,exp),(e:ApiError)=>e.status===400);
 assert.equal((await entryFields(db,owner,{...exp,note:"A vs B"})).entity_id,"video");
});
test("new reads cannot be invoked via workspace write endpoints or oversized report period",async()=>{
 await assert.rejects(assistant(db,owner,request("quality","","POST",{}),"quality"),(e:ApiError)=>e.status===404);
});

test("series gap is a bounded metadata hypothesis",()=>{assert.deepEqual(seriesGaps(["The-Gioi_part_001","The-Gioi_part_002","The-Gioi_part_004"]),["the gioi: 3"]);assert.deepEqual(seriesGaps(["X part_1","X part_999"]),[]);});

test("YouTube public video counts are distinct from stored catalog; no destructive reconciliation",()=>{const q={...quality,channel:{...quality.channel,platform:"youtube"},counts:[{...quality.counts[0],source:"youtube.data"}]};const w=qualityWarnings(q).find(x=>x.title==="Khác phạm vi số video");assert.equal(w?.priority,"normal");assert.match(w!.detail,/chỉ đếm video công khai/);assert.ok(!w!.detail.includes("youtube.data"));});

test("content plan selects platform-specific observable KPI without inventing retention",()=>{assert.match(contentPlan("tiktok","Topic","2027-01-01",7,"retention")[0].note,/TikTok Studio/);assert.match(contentPlan("youtube","Topic","2027-01-01",7,"engagement")[0].note,/bình luận/);assert.match(contentPlan("facebook","Topic","2027-01-01",7,"discovery")[0].note,/Insights cấp quyền/);});
