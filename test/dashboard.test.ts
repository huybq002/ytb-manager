import {test} from "node:test";
import assert from "node:assert/strict";
import {chartSeries, latestMetric, searchMatch, type Channel, type Metric} from "../app/dashboard/model.ts";

const channels:Channel[]=[{id:"yt",title:"YouTube A",platform:"youtube",external_id:"1",status:"connected"},{id:"tt",title:"TikTok B",platform:"tiktok",external_id:"2",status:"connected"}];
const row=(patch:Partial<Metric>={}):Metric=>({channel_id:"yt",entity:"channel",entity_id:"yt",date:"2026-12-01",metric:"views",value:10,kind:"daily",source:"youtube.analytics",unit:"count",dimension:"",currency:"",...patch});

test("chart preserves separate platform/source series, zeroes and missing dates",()=>{
 const series=chartSeries([row(),row({date:"2026-12-03",value:0}),row({source:"manual.csv",value:3}),row({channel_id:"tt",source:"tiktok.display"}),row({dimension:"country:VN",value:99}),row({kind:"snapshot",value:50})],channels,"views");
 assert.equal(series.length,3);
 assert.deepEqual([...series[0].points],[["2026-12-01",10],["2026-12-03",0]]);
 assert.equal(series[0].points.has("2026-12-02"),false);
 assert.equal(series.find(s=>s.source==="manual.csv")?.points.get("2026-12-01"),3);
});
test("chart does not place differing units or currencies on the same axis",()=>{
 const series=chartSeries([row(),row({date:"2026-12-03"}),row({source:"manual.csv",unit:"USD",currency:"USD"})],channels,"views");
 assert.equal(series.length,1);
});
test("latest snapshot excludes daily and dimension rows",()=>{
 assert.equal(latestMetric([row(),row({kind:"snapshot",value:2}),row({kind:"snapshot",date:"2026-12-02",value:7}),row({kind:"snapshot",date:"2026-12-03",dimension:"country",value:99})],"yt","views")?.value,7);
});
test("search is case and accent insensitive",()=>assert.equal(searchMatch("luot xem","Lượt xem"),true));
test("snapshot chart preserves source values without deriving daily deltas",()=>{
 const series=chartSeries([row({kind:"snapshot",value:100}),row({kind:"snapshot",date:"2026-12-02",value:140}),row({kind:"daily",date:"2026-12-02",value:40})],channels,"views",4,"snapshot");
 assert.deepEqual([...series[0].points],[["2026-12-01",100],["2026-12-02",140]]);
});
