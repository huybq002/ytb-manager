import {test} from "node:test";
import assert from "node:assert/strict";
import {compareSeries,recommendation,rangeDays,shift,type OverviewSeries,type M01Channel} from "../app/dashboard/overview-model.ts";
import {report} from "../src/server/reports.ts";
import type {Db} from "../src/core/db.ts";
const series=(points:OverviewSeries["points"]):OverviewSeries=>({metric:"views",kind:"daily",source:"youtube.analytics",unit:"count",points});
test("M01: no observations != actual zero; sparse date pairs do not get zero-filled",()=>{
 let x=compareSeries(undefined,"2026-12-26","2027-01-01");assert.equal(x.observed,null);assert.equal(x.change,null);assert.equal(x.coverage,0);
 x=compareSeries(series([["2026-12-26",0],["2026-12-27",10],["2026-12-19",5],["2026-12-21",10]]),"2026-12-26","2027-01-01");
 assert.equal(x.coverage,2);assert.equal(x.observed,10);assert.equal(x.pairedDays,1);assert.equal(x.pairedCurrent,0);assert.equal(x.change,null);
});
test("M01 compares only matching offsets over a cross-year range; unmatched highs excluded",()=>{
 const x=compareSeries(series([["2026-12-19",10],["2026-12-20",20],["2026-12-21",10],["2026-12-26",20],["2026-12-27",40],["2026-12-28",20],["2026-12-31",1000]]),"2026-12-26","2027-01-01");
 assert.equal(x.days,7);assert.equal(x.observed,1080);assert.equal(x.pairedDays,3);assert.equal(x.pairedPrevious,40);assert.equal(x.pairedCurrent,80);assert.equal(x.change,100);
 assert.equal(rangeDays("2024-02-28","2024-03-01"),3);assert.equal(shift("2024-03-01",-1),"2024-02-29");
});
test("M01: zero prior and invalid values do not produce infinite growth",()=>{
 const x=compareSeries(series([["2026-12-19",0],["2026-12-20",0],["2026-12-21",0],["2026-12-26",1],["2026-12-27",0],["2026-12-28",2],["2026-12-29",NaN],["2026-12-30",-1]]),"2026-12-26","2027-01-01");
 assert.equal(x.change,null);assert.equal(x.coverage,3);assert.equal(x.observed,3);
});
test("M01: deterministic action, reauth before analysis; missing observations never imply decline",()=>{
 const c={id:"c",title:"channel",platform:"youtube",external_id:"ext",status:"connected",published_count:0,series:[],top:null} satisfies M01Channel;
 assert.equal(recommendation(c,"2026-12-26","2027-01-01").target,"analytics");
 assert.equal(recommendation({...c,status:"reauth_required"},"2026-12-26","2027-01-01").target,"channels");
});
test("M01: endpoint sends authenticated owner and bounded page, rejects bad inputs",async()=>{
 let sent:unknown;const db={rpc:async(name:string,args:unknown)=>{sent={name,args};return {};}} as unknown as Db;
 const owner="11111111-1111-1111-1111-111111111111";
 await report(db,owner,"overview-summary",new URLSearchParams("from=2026-12-01&to=2026-12-02&page=2&owner=foreign"));
 assert.deepEqual(sent,{name:"report_overview_m01",args:{p_owner:owner,p_from:"2026-12-01",p_to:"2026-12-02",p_platform:null,p_project:null,p_channel:null,p_page:2}});
 await assert.rejects(report(db,owner,"overview-summary",new URLSearchParams("page=-1")));
 await assert.rejects(report(db,owner,"overview-summary",new URLSearchParams("page=1001")));
 await assert.rejects(report(db,owner,"overview-summary",new URLSearchParams("channel=not-a-uuid")));
});
