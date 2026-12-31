// Mock browser fixture; no real GitHub, DB or platform side effects.
import {createRequire} from "node:module";
import assert from "node:assert/strict";
const {chromium}=createRequire(import.meta.url)("playwright");
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});
const base=process.env.SMOKE_URL||"http://127.0.0.1:3008",id="11111111-1111-1111-1111-111111111111",sid="22222222-2222-2222-2222-222222222222",tid="33333333-3333-3333-3333-333333333333",hash="a".repeat(64);
const src={id:sid,channel_id:id,repository:"huybq002/yt-len-story",branch:"main",root_path:"phim",mode:"public",brief:"Story"};
const now=new Date().toISOString();
const pkg={title:"Fixture title",script:"Fixture script",description:"Fixture description",tags:"",thumbnail:"",thumbnail_sha256:"",video_name:"test.mp4",video_sha256:hash,video_bytes:100,commit_sha:"a".repeat(40),artifact_run:"",quality_notes:"QC",audience:"not_made_for_kids",privacy:"private",ai_disclosure:"no"};
let task={id:tid,source_id:sid,title:"Fixture video",status:"review",revision:3,package:pkg,feedback:"",updated_at:now,created_at:now};
const page=await browser.newPage({viewport:{width:1280,height:900}}),calls=[],errors=[];
page.on("pageerror",e=>errors.push(e.message));
await page.route("**/api/v2/**",async route=>{
 const path=new URL(route.request().url()).pathname.replace("/api/v2/",""),method=route.request().method(),body=method==="POST"?route.request().postDataJSON():null;calls.push({path,method,body});
 let data=[];
 if(path==="auth/me")data={user:{email:"mock@example.invalid"}};
 else if(path==="github")data={configured:true,accounts:[{id:sid,account_login:"huybq002",account_type:"User"}]};
 else if(path==="channels")data=[{id,title:"Fixture channel",platform:"youtube",external_id:"UC"+"a".repeat(22),status:"connected"}];
 else if(path==="overview")data={series:[],snapshots:[],seriesTotal:0,seriesShown:0,snapshotsTruncated:false,contentCount:0};
 else if(path==="production/sources")data=[src];
 else if(path==="production/tasks")data={items:[task],hasMore:false};
 else if(path==="production/tasks/"+tid)data={task,events:[]};
 else if(path==="production/tasks/"+tid+"/approve"){assert.equal(body.verified_sha256,hash);assert.equal(body.revision,3);task={...task,revision:4,status:"approved"};data=task;}
 else if(path==="contents"||path==="metrics")data={items:[],hasMore:false};
 await route.fulfill({json:data});
});
try{
 await page.goto(base+"/dashboard");
 await page.getByRole("button",{name:"Nguồn GitHub",exact:true}).click();
 await page.getByText(src.repository,{exact:true}).waitFor();
 await page.getByRole("button",{name:"Sản xuất",exact:true}).click();
 await page.getByRole("button",{name:/Fixture video/}).click();
 await page.getByRole("heading",{name:"Fixture video",exact:true}).waitFor();
 await page.getByRole("button",{name:"Chờ duyệt",exact:true}).click();
 await page.getByRole("button",{name:/Fixture video/}).click();
 await page.getByRole("button",{name:"Xem video từ GitHub",exact:true}).click();
 assert.match(await page.locator("video").getAttribute("src"),/\/video\?revision=3$/);
 const approve=page.getByRole("button",{name:"Phê duyệt (chưa đăng)",exact:true});
 assert.equal(await approve.isEnabled(),false);
 await page.getByLabel("SHA-256 đã kiểm tra",{exact:true}).fill(hash);
 await page.getByLabel("Tôi đã xem đúng phiên bản video, kiểm tra thumbnail, quyền tài nguyên và metadata.").check();
 assert.equal(await approve.isEnabled(),true);
 await approve.click();
 await page.getByText("Đã duyệt phiên bản này. Chưa đăng video.",{exact:true}).waitFor();
 assert.equal(calls.filter(x=>x.path.endsWith("/approve")).length,1);
 assert.deepEqual(errors,[]);
 console.log("Production browser fixture: sources, pipeline, local hash attestation, approval PASS");
}finally{await browser.close();}
