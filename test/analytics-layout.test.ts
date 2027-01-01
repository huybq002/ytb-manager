import {test} from "node:test";
import assert from "node:assert/strict";
import {breakdowns,dimensionName,metricValue,sourceName,windowOutsideRange,dimensionGroupName,entityName,jobName} from "../app/dashboard/analytics-model.ts";
import type {Metric} from "../app/dashboard/model.ts";
const row=(p:Partial<Metric>={}):Metric=>({channel_id:"a",entity:"channel",entity_id:"a",date:"2026-12-30",metric:"views",kind:"window",source:"youtube.analytics",unit:"count",currency:"",value:0,dimension:"deviceType:MOBILE|window_start:2026-12-01",...p});
test("window cards choose only the latest exact window per family and preserve observed zero",()=>{
 const data=breakdowns([row({value:10}),row({dimension:"deviceType:TV|window_start:2026-12-01",value:0}),row({date:"2026-12-29",dimension:"deviceType:MOBILE|window_start:2026-11-30",value:100}),row({dimension:"country:VN|window_start:2026-12-01",value:9}),row({kind:"snapshot",value:400}),row({metric:"watch_minutes",value:500})]);
 assert.equal(data.length,2);
 assert.deepEqual(data.find(x=>x.title==="Thiết bị")?.rows,[{name:"Điện thoại",value:10},{name:"TV",value:0}]);
 assert.equal(data.find(x=>x.title==="Quốc gia")?.rows[0].value,9);
});
test("different sources are kept separate and missing values not synthesized",()=>{
 const data=breakdowns([row({value:4}),row({source:"manual.csv",value:8}),row({value:NaN}),row({dimension:"deviceType:TV",value:9})]);
 assert.equal(data.length,2);assert.deepEqual(data.map(x=>x.rows[0].value).sort(),[4,8]);
});
test("friendly display labels preserve units without count clutter",()=>{
 assert.equal(metricValue(row({value:0})),"0");
 assert.equal(metricValue(row({unit:"percent",value:17.2})),"17,2%");
 assert.equal(sourceName("youtube.data"),"YouTube · Tổng tích lũy");
 assert.equal(dimensionName("ageGroup:age25-34|gender:female|window_start:2026-12-01"),"Độ tuổi: 25-34 · Giới tính: Nữ");
});

test("report periods are disclosed when earlier than requested filter",()=>{assert.equal(windowOutsideRange("2026-12-01","2026-12-30",{from:"2026-12-25",to:"2026-12-31"}),true);assert.equal(windowOutsideRange("2026-12-25","2026-12-30",{from:"2026-12-25",to:"2026-12-31"}),false);assert.equal(entityName("content"),"Video");assert.equal(dimensionGroupName("deviceType"),"Thiết bị");assert.equal(jobName("done"),"Hoàn tất");});
