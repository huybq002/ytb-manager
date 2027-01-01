import {createRequire} from "node:module";
import assert from "node:assert/strict";
const {chromium}=createRequire(import.meta.url)("playwright");
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});
const base=process.env.SMOKE_URL||"http://127.0.0.1:3008";
const day=(d,n)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10);
const youtube={id:"11111111-1111-1111-1111-111111111111",title:"Kênh fixture YouTube",platform:"youtube",external_id:"yt",status:"connected",last_synced_at:"2026-12-29T09:00:00Z"};
const tiktok={id:"22222222-2222-2222-2222-222222222222",title:"Kênh fixture TikTok",platform:"tiktok",external_id:"tt",status:"connected"};
const page=await browser.newPage({viewport:{width:1366,height:900}}),errors=[];
let fail=false,requests=0;
page.on("pageerror",e=>errors.push(e.message));
await page.route("**/api/v2/**",async route=>{
 const url=new URL(route.request().url()),path=url.pathname.replace("/api/v2/","");let data=[];
 if(path==="auth/me")data={user:{email:"fixture@example.invalid"}};
 else if(path==="channels")data=[youtube,tiktok];
 else if(path==="usage")data={database_bytes:0,media:{},operations:{},r2_enabled:false};
 else if(path==="overview-summary"){
  requests++;await new Promise(r=>setTimeout(r,450));
  if(fail){fail=false;return route.fulfill({status:503,json:{error:"fixture unavailable"}}).catch(()=>{});}
  const from=url.searchParams.get("from"),to=url.searchParams.get("to"),n=Math.round((Date.parse(to)-Date.parse(from))/86400000)+1;
  const yt={...youtube,published_count:2,series:[{metric:"views",kind:"daily",source:"youtube.analytics",unit:"count",points:[[from,0],[day(from,1),20],[day(from,2),30],[day(from,-n),10],[day(from,1-n),10],[day(from,2-n),5]]},{metric:"views",kind:"snapshot",source:"youtube.data",unit:"count",points:[[to,1000]]}],top:{date:to,source:"youtube.data",observed:2,items:[{id:"v1",title:"Fixture video",value:100},{id:"v2",title:"Fixture zero",value:0}]}};
  const tt={...tiktok,published_count:0,series:[{metric:"followers",kind:"snapshot",source:"tiktok.display",unit:"count",points:[[to,0]]}],top:null};
  const items=url.searchParams.get("platform")==="tiktok"?[tt]:[yt,tt];data={total:items.length,connected:items.length,published:items.includes(yt)?2:0,activeJobs:0,platforms:Object.fromEntries(items.map(c=>[c.platform,{total:1,connected:1}])),recentJobs:[],alerts:[],items};
 }
 else if(path==="overview")data={series:[],snapshots:[],seriesTotal:0,seriesShown:0,snapshotsTruncated:false,contentCount:0};
 return route.fulfill({json:data}).catch(()=>{});
});
try{
 await page.goto(base+"/dashboard");
 await page.getByText("Đang tải Tổng quan…",{exact:true}).waitFor();
 assert.equal(await page.locator(".m01 .kpi").count(),0,"must not show false KPI zeros while loading");
 await page.getByRole("heading",{name:"Hiệu suất từng kênh"}).waitFor();
 const yt=page.getByRole("row").filter({hasText:youtube.title}),tt=page.getByRole("row").filter({hasText:tiktok.title});
 assert.match(await yt.textContent(),/\+100%/);assert.match(await tt.textContent(),/—/);
 assert.equal(await tt.locator("td").nth(4).locator("strong").textContent(),"0");
 assert.equal(await page.getByText("youtube.analytics",{exact:true}).count(),0);
 await page.getByText("Fixture video",{exact:true}).waitFor();
 const hit=page.locator(".m01 .chart-hit").first();await hit.hover();await page.getByRole("tooltip").waitFor();
 assert.match(await page.getByRole("tooltip").textContent(),/Kỳ trước/);
 await hit.focus();await hit.press("Escape");assert.equal(await page.getByRole("tooltip").count(),0);
 const before=requests;await page.getByLabel("Chỉ số biểu đồ").selectOption("watch_minutes");await page.getByText("Chưa có dữ liệu theo ngày",{exact:true}).waitFor();assert.equal(requests,before);
 await page.getByLabel("Chỉ số biểu đồ").selectOption("views");
 fail=true;await page.getByRole("button",{name:"7 ngày",exact:true}).click();
 await page.getByText("Đang tải Tổng quan…",{exact:true}).waitFor();
 await page.getByRole("alert").filter({hasText:"Không tải được báo cáo Tổng quan"}).waitFor();
 assert.equal(await page.locator(".m01 .kpi").count(),0);
 await page.getByRole("button",{name:"Thử lại",exact:true}).click();
 await page.getByRole("heading",{name:"Hiệu suất từng kênh"}).waitFor();
 await page.getByLabel("Nền tảng",{exact:true}).selectOption("tiktok");await page.getByText("Đang tải Tổng quan…",{exact:true}).waitFor();
 await page.getByRole("row").filter({hasText:tiktok.title}).waitFor();
 assert.equal(await page.getByRole("row").filter({hasText:youtube.title}).count(),0);
 await page.setViewportSize({width:390,height:844});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),"mobile overview overflows");
 await page.getByRole("button",{name:"Đổi giao diện sáng/tối"}).click();assert.equal(await page.locator(".app-shell").getAttribute("data-theme"),"dark");
 await page.getByRole("row").filter({hasText:tiktok.title}).getByRole("button",{name:"Phân tích"}).click();
 await page.getByRole("heading",{level:1,name:"Phân tích",exact:true}).waitFor();
 assert.equal(await page.getByLabel("Kênh",{exact:true}).inputValue(),tiktok.id);
 assert.deepEqual(errors,[]);console.log("M01 authenticated fixture: loading, zero, scope, paired hover, no refetch, error/retry, dark/mobile, drilldown PASS");
}finally{await browser.close();}
