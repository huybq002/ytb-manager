import test from "node:test";
import assert from "node:assert/strict";
import {videoSeries} from "../app/dashboard/video-compare-model.ts";
import type {Metric} from "../app/dashboard/model.ts";
test("video trends keep zero, gaps, conflicts and exact scope; sources never mixed",()=>{
 const m=(date:string,value:number,extra:Partial<Metric>={}):Metric=>({channel_id:"c",entity:"content",entity_id:"v",metric:"views",kind:"daily",source:"youtube.analytics",unit:"count",currency:"",dimension:"",date,value,...extra});
 const g=videoSeries([m("2026-12-28",0),m("2026-12-30",2),m("2026-12-30",3),m("2026-12-29",99,{source:"manual.csv"}),m("2026-12-29",10,{channel_id:"other"}),m("2026-12-29",10,{dimension:"x"})],"c","v","views","daily","2026-12-28","2026-12-30");
 assert.equal(g.length,2);assert.equal(g[0].points[0].row?.value,0);assert.equal(g[0].points[1].row,null);assert.equal(g[0].points[2].conflict,true);assert.equal(g[1].points[1].row?.value,99);
});
