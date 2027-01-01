import {createRequire} from "node:module";
import assert from "node:assert/strict";
const {chromium}=createRequire(import.meta.url)("playwright");
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});
const page=await browser.newPage({viewport:{width:1366,height:900}}),errors=[];
page.on("pageerror",e=>errors.push(e.message));
try{
 await page.goto((process.env.SMOKE_URL||"http://127.0.0.1:3008")+"/preview");
 await page.getByRole("navigation",{name:"Menu chính"}).getByRole("button",{name:"Kênh & dự án",exact:true}).click();
 await page.getByRole("heading",{name:"Danh sách kênh"}).waitFor();
 const rows=page.locator("table tbody tr");assert.equal(await rows.count(),4);
 await page.getByLabel("Trạng thái kênh").selectOption("reauth_required");assert.equal(await rows.count(),1);
 assert.match(await rows.first().textContent(),/English Everyday/);
 await page.getByLabel("Trạng thái kênh").selectOption("all");
 await page.getByRole("button",{name:"Giải trí & kể chuyện",exact:true}).click();assert.equal(await rows.count(),2);
 assert.equal(await page.getByLabel("Dự án",{exact:true}).inputValue(),"p1");
 await page.getByLabel("Tìm kênh").fill("Anime");assert.equal(await rows.count(),1);
 await page.getByLabel("Tìm kênh").fill("");
 await page.getByLabel("Sắp xếp kênh").selectOption("attention");
 assert.equal(await page.getByRole("button",{name:"Đổi tên",exact:true}).first().isDisabled(),true);
 await page.setViewportSize({width:390,height:844});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),"M02 mobile overflow");
 assert.deepEqual(errors,[]);console.log("M02 UI preview: filters, project, search, sort, disabled writes, mobile PASS");
}finally{await browser.close();}
