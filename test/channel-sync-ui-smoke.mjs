// No live credentials: assert a real UI sends exactly one sync and displays its active state.
import {createRequire} from "node:module";
import assert from "node:assert/strict";
const {chromium}=createRequire(import.meta.url)("playwright");
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});
const base=process.env.SMOKE_URL||"http://127.0.0.1:3008",id="11111111-1111-1111-1111-111111111111",job="22222222-2222-2222-2222-222222222222";
const channel={id,title:"Fixture sync channel",platform:"youtube",external_id:"UC"+"a".repeat(22),status:"connected",last_synced_at:"2026-12-30T12:00:00Z",next_sync_at:"2026-12-31T12:00:00Z"};
let jobs=[],requests=0; const errors=[];
const page=await browser.newPage();page.on("pageerror",e=>errors.push(e.message));
await page.route("**/api/v2/**",async route=>{
 const path=new URL(route.request().url()).pathname.replace("/api/v2/","");let data=[];
 if(path==="auth/me")data={user:{email:"fixture@example.invalid"}};
 else if(path==="channels")data=[channel];
 else if(path==="jobs")data=jobs;
 else if(path==="usage")data={database_bytes:1000000,media:{},operations:{},r2_enabled:false,github:{owner_used:7,global_used:16,owner_limit:60,global_limit:120}};
 else if(path==="overview")data={series:[],snapshots:[],seriesTotal:0,seriesShown:0,snapshotsTruncated:false,contentCount:0};
 else if(path==="channels/"+id+"/sync"){requests++;assert.equal(route.request().method(),"POST");jobs=[{id:job,channel_id:id,status:"queued",created_at:new Date().toISOString(),available_at:new Date().toISOString(),pages_completed:0,failure_count:0}];data={job,dispatch:"sent"};}
 await route.fulfill({json:data,status:path.endsWith("/sync")?202:200});
});
try{
 await page.goto(base+"/dashboard");
 await page.getByRole("button",{name:"Kênh & dự án",exact:true}).click();
 const row=page.getByRole("row").filter({hasText:channel.title});
 const sync=row.getByRole("button",{name:"Đồng bộ",exact:true});
 await sync.click();
 await page.getByText("Đã gửi tác vụ cho Worker. Trạng thái tự cập nhật khi chờ hoặc đang chạy.",{exact:true}).waitFor();
 await row.getByText("Đang chờ",{exact:true}).waitFor();
 assert.equal(await sync.isEnabled(),false);assert.equal(requests,1);
 await page.getByRole("navigation",{name:"Menu chính"}).getByRole("button",{name:"Đồng bộ",exact:true}).click();
 await page.getByRole("row").filter({hasText:channel.title}).getByText("Đang chờ",{exact:true}).waitFor();
 await page.getByRole("navigation",{name:"Menu chính"}).getByRole("button",{name:"Tài nguyên",exact:true}).click();
 await page.getByText("GitHub · tài khoản của bạn",{exact:true}).waitFor();
 await page.getByText("7 / 60 lượt",{exact:true}).waitFor();
 await page.getByText("16 / 120 lượt",{exact:true}).waitFor();
 assert.deepEqual(errors,[]);console.log("Channel sync browser fixture PASS");
}finally{await browser.close();}
