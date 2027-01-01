// Mock browser fixture; no real GitHub, DB or platform side effects.
import {createRequire} from "node:module";
import assert from "node:assert/strict";
const {chromium}=createRequire(import.meta.url)("playwright");
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});
const base=process.env.SMOKE_URL||"http://127.0.0.1:3008",id="11111111-1111-1111-1111-111111111111",sid="22222222-2222-2222-2222-222222222222",tid="33333333-3333-3333-3333-333333333333",hash="a".repeat(64);
const src={id:sid,channel_id:id,repository:"huybq002/yt-len-story",branch:"main",root_path:"phim",mode:"public",brief:"Story"};
const now=new Date().toISOString();
const pkg={title:"Fixture title",script:"Fixture script",description:"Fixture description",tags:"chuyện len, gia đình",thumbnail:"Fixture thumbnail",thumbnail_sha256:hash,video_name:"test.mp4",video_sha256:hash,video_bytes:100,commit_sha:"a".repeat(40),artifact_run:"",quality_notes:"QC",audience:"not_made_for_kids",privacy:"private",ai_disclosure:"no"};
let task={id:tid,source_id:sid,title:"Fixture video",status:"review",revision:3,package:pkg,feedback:"",updated_at:now,created_at:now};
const page=await browser.newPage({viewport:{width:1280,height:900}}),calls=[],errors=[];
page.on("pageerror",e=>errors.push(e.message));
await page.route("**/api/v2/**",async route=>{
 const path=new URL(route.request().url()).pathname.replace("/api/v2/",""),method=route.request().method(),body=method==="POST"?route.request().postDataJSON():null;calls.push({path,method,body});
 let data=[];
 if(path==="auth/me")data={user:{email:"mock@example.invalid"}};
 else if(path==="github")data={configured:false,accounts:[]};
 else if(path==="github/public-repos")data={items:[{name:"huybq002/public-fixture",branch:"feat/production",private:false}],has_more:false};
 else if(path==="github/public-preview/files")data={commit_sha:"a".repeat(40),items:[{name:"README.md",path:"README.md",type:"file",size:15}],has_more:false};
 else if(path==="github/public-preview/read")data={text:"Fixture README"};
 else if(path==="github/public-repo")data={name:"huybq002/public-fixture",branch:"feat/production",private:false};
 else if(path==="channels")data=[{id,title:"Fixture channel",platform:"youtube",external_id:"UC"+"a".repeat(22),status:"connected"}];
 else if(path==="overview")data={series:[],snapshots:[],seriesTotal:0,seriesShown:0,snapshotsTruncated:false,contentCount:0};
 else if(path==="production/sources")data=[src];
 else if(path==="production/tasks"){const status=new URL(route.request().url()).searchParams.get("status");data={items:!status||status===task.status?[task]:[],hasMore:false};}
 else if(path==="production/tasks/"+tid)data={task,events:[]};
 else if(path==="production/tasks/"+tid+"/changes"){assert.equal(body.feedback,"Sửa cảnh ôm và tay cầm đồ");assert.equal(body.revision,3);task={...task,revision:4,status:"changes_requested",feedback:body.feedback};data=task;}
 else if(path==="production/tasks/"+tid+"/approve"){assert.equal(body.verified_sha256,hash);assert.equal(body.revision,5);assert.equal(body.verified_thumbnail_sha256,hash);task={...task,revision:6,status:"approved"};data=task;}
 else if(path==="contents"||path==="metrics")data={items:[],hasMore:false};
 await route.fulfill({json:data});
});
try{
 await page.goto(base+"/dashboard");
 await page.getByRole("button",{name:"Nguồn GitHub",exact:true}).click();
 await page.getByText(src.repository,{exact:true}).waitFor();
 await page.getByLabel("Tên tài khoản GitHub",{exact:true}).fill("huybq002");
 await page.getByRole("button",{name:"Tìm repository công khai",exact:true}).click();
 await page.getByRole("button",{name:"Duyệt trước",exact:true}).click();
 await page.getByRole("button",{name:"Đọc",exact:true}).click();
 await page.getByText("Fixture README",{exact:true}).waitFor();
 assert.equal(calls.filter(x=>x.path==="production/sources"&&x.method==="POST").length,0);
 await page.getByRole("button",{name:"Chọn repo công khai",exact:true}).click();
 assert.equal(await page.getByLabel("Repository",{exact:true}).inputValue(),"huybq002/public-fixture");
 assert.equal(await page.getByLabel("Nhánh",{exact:true}).inputValue(),"feat/production");
 await page.getByRole("button",{name:"Kiểm tra repo & nhánh mặc định",exact:true}).click();
 await page.getByText("Repo công khai đã xác minh · nhánh feat/production",{exact:true}).waitFor();
 await page.getByRole("button",{name:"Sản xuất",exact:true}).click();
 await page.getByRole("button",{name:/Fixture video/}).click();
 await page.getByRole("heading",{name:"Fixture video",exact:true}).waitFor();
 await page.getByRole("button",{name:"Chờ duyệt",exact:true}).click();
 await page.getByRole("button",{name:/Fixture video/}).click();
 await page.getByRole("heading",{name:"Kiểm tra bản MP4 trước khi duyệt"}).waitFor();
 assert.match(await page.locator("video").getAttribute("src"),/\/video\?revision=3$/);
 await page.getByText("chuyện len",{exact:true}).waitFor();
 assert.match(await page.getByAltText("Thumbnail từ GitHub").getAttribute("src"),/thumbnail\?revision=3$/);
 await page.getByRole("button",{name:"Yêu cầu sửa / thu hồi duyệt"}).click();
 await page.getByText("Nhập phản hồi trước khi gửi yêu cầu sửa.").waitFor();
 await page.getByLabel("Phản hồi cho AI").fill("Sửa cảnh ôm và tay cầm đồ");
 await page.getByRole("button",{name:"Yêu cầu sửa / thu hồi duyệt"}).click();
 await page.getByText("Đã gửi yêu cầu sửa. AI Runner có thể nhận nhiệm vụ qua MCP; đang chờ Runner xử lý.").waitFor();
 await page.getByText("Phản hồi: Sửa cảnh ôm và tay cầm đồ").waitFor();
 assert.equal(await page.getByLabel("Trạng thái kiểm duyệt").inputValue(),"changes_requested");
 assert.equal(calls.filter(x=>x.path.endsWith("/changes")).length,1);
 task={...task,status:"review",revision:5,feedback:""};
 await page.getByLabel("Trạng thái kiểm duyệt").selectOption("review");
 await page.getByRole("button",{name:/Fixture video/}).click();
 const approve=page.getByRole("button",{name:"Phê duyệt (chưa đăng)",exact:true});
 assert.equal(await approve.isEnabled(),false);
 await page.getByLabel("SHA-256 đã kiểm tra",{exact:true}).fill(hash);
 await page.getByLabel("SHA-256 thumbnail đã kiểm tra",{exact:true}).fill(hash);
 await page.getByLabel("Tôi đã xem đúng phiên bản video, kiểm tra thumbnail, quyền tài nguyên và metadata.").check();
 assert.equal(await approve.isEnabled(),true);
 await approve.click();
 await page.getByText("Đã duyệt phiên bản này. Chưa đăng video.",{exact:true}).waitFor();
 assert.equal(calls.filter(x=>x.path.endsWith("/approve")).length,1);
 assert.deepEqual(errors,[]);
 console.log("Production browser fixture: sources, pipeline, local hash attestation, approval PASS");
}finally{await browser.close();}
