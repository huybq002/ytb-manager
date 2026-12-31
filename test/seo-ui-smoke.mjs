// Optional browser smoke: run npm run build && npm run start -- --port 3008.
// Install Playwright/Chromium in a test environment only (not web runtime).
import {createRequire} from "node:module";
import assert from "node:assert/strict";
const {chromium}=createRequire(import.meta.url)("playwright");
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});
const base=process.env.SMOKE_URL||"http://127.0.0.1:3008";
const cid="11111111-1111-1111-1111-111111111111",channel={id:cid,title:"Mock Channel",platform:"youtube",external_id:"mock",status:"connected"};
const q={channel:{...channel,has_error:false,last_synced_at:"2026-12-30T00:00:00Z"},catalog:{stored_count:2,period_count:1,undated_count:1,latest_published_at:null},coverage:[],coverage_truncated:false,counts:[],counts_truncated:false,video_views:[],video_views_truncated:false,job:null,warnings:[{title:"Fixture warning",detail:"Fixture only",priority:"high"}]};
const context=await browser.newContext({viewport:{width:1280,height:900}});
const page=await context.newPage(),errors=[],calls=[];
page.on("pageerror",e=>errors.push(String(e)));
await page.route("**/api/v2/**",async route=>{
 const url=new URL(route.request().url()),path=url.pathname.replace("/api/v2/",""),method=route.request().method();calls.push({path,method,query:Object.fromEntries(url.searchParams),body:method==="POST"?route.request().postDataJSON():null});
 let data=[];
 if(path==="auth/me")data={user:{email:"mock@example.invalid"}};
 else if(path==="channels")data=[channel];
 else if(path==="overview")data={series:[],snapshots:[],seriesTotal:0,seriesShown:0,snapshotsTruncated:false,contentCount:0};
 else if(path==="usage")data={database_bytes:0,media:{},operations:{},r2_enabled:false};
 else if(path==="assistant/quality")data=q;
 else if(path==="assistant/catalog")data={items:[{id:"1",title:"Old #{num}",channel_id:cid,external_id:"video-1",recommendations:[{title:"Placeholder chưa thay",detail:"fixture",priority:"high"}]}],hasMore:false};
 else if(path==="assistant/retention")data={items:[{entity_id:"video-1",date:"2026-12-30",metric:"avg_watch_percent",kind:"daily",source:"youtube.analytics",unit:"percent",value:0,dimension:"",currency:""}],hasMore:false,notice:"Fixture retention only"};
 else if(path==="assistant/strategy")data={recommendations:[{title:"Fixture strategy",detail:"Evidence fixture",priority:"normal"}],sample:1,truncated:false,notice:"Fixture only"};
 else if(path==="assistant/weekly")data={title:"Báo cáo tuần Mock Channel",note:"Fixture weekly report"};
 else if(path==="assistant/entries"&&method==="POST")data={id:"entry",...route.request().postDataJSON()};
 else if(path.startsWith("assistant/")||path==="research")data={items:[],hasMore:false};
 await route.fulfill({json:data});
});
try{
 await page.goto(base+"/dashboard");await page.getByRole("button",{name:"AI & SEO",exact:true}).click();
 await page.getByText("Fixture warning",{exact:true}).waitFor();
 await page.getByRole("button",{name:"Audit toàn bộ video",exact:true}).click();await page.getByText("Placeholder chưa thay",{exact:false}).waitFor();
 await page.getByRole("button",{name:"Xem retention & CTR"}).click();await page.getByText("Fixture retention only",{exact:true}).waitFor();
 assert.equal(calls.find(x=>x.path==="assistant/retention").query.video,"video-1");
 await page.getByRole("button",{name:"Chiến lược nội dung",exact:true}).click();await page.getByText("Fixture strategy",{exact:true}).waitFor();
 await page.getByRole("button",{name:"Kế hoạch & KPI",exact:true}).click();
 await page.getByRole("button",{name:"Tạo báo cáo tuần",exact:true}).click();
 await page.locator('textarea[name="note"]').waitFor();await page.waitForFunction(()=>document.querySelector('textarea[name="note"]')?.value==="Fixture weekly report");
 await page.getByRole("button",{name:"Lưu mục",exact:true}).click();await page.getByText("Đã lưu mục.",{exact:true}).waitFor();
 assert.equal(calls.find(x=>x.path==="assistant/entries"&&x.method==="POST").body.channel_id,cid);
 await page.getByRole("button",{name:"Lịch nội dung",exact:true}).click();
 await page.getByPlaceholder("Nhập chủ đề hoặc từ khóa").fill("Chủ đề thử nghiệm");
 await page.getByRole("button",{name:"Chọn",exact:true}).first().waitFor();
 assert.equal(await page.getByRole("button",{name:"Chọn",exact:true}).count(),7);
 await page.getByRole("button",{name:"Chọn",exact:true}).first().click();
 assert.match(await page.locator('input[name="title"]').inputValue(),/Chủ đề thử nghiệm/);
 await page.getByRole("button",{name:"Từ khóa",exact:true}).click();
 await page.getByText("Lưu nhóm từ khóa",{exact:true}).waitFor();
 await page.getByRole("button",{name:"Thử nghiệm A/B",exact:true}).click();
 await page.getByText("Tạo thử nghiệm tiêu đề / thumbnail",{exact:true}).waitFor();
 assert.equal(await page.locator('input[name="entity_id"]').getAttribute("required"),"");
 assert.equal(await page.locator('textarea[name="note"]').getAttribute("required"),"");
 await page.setViewportSize({width:390,height:844});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),"no page-level horizontal overflow");
 assert.deepEqual(errors,[]);
 // Demo stays disconnected: no API calls, no save enabled.
 const before=calls.length;await page.goto(base+"/preview");await page.getByRole("button",{name:"Mở menu",exact:true}).click();await page.getByRole("button",{name:"AI & SEO",exact:true}).click();await page.getByText("Đăng nhập để kiểm tra dữ liệu thật").waitFor();
 assert.equal(calls.length,before);
 console.log("Browser fixture smoke: quality, catalog → retention, strategy, weekly draft/save, 7-day plan, keywords, experiment, responsive, preview isolation PASS");
}finally{await browser.close();}
