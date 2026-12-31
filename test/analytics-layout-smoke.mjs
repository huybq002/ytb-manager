import {createRequire} from "node:module";
import assert from "node:assert/strict";
const {chromium}=createRequire(import.meta.url)("playwright");
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});
const base=process.env.SMOKE_URL||"http://127.0.0.1:3008";
try{
 const page=await browser.newPage({viewport:{width:1366,height:900}}),errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 await page.goto(base+"/preview");
 const menu=name=>page.getByRole("navigation",{name:"Menu chính"}).getByRole("button",{name,exact:true});
 await menu("Phân tích").click();
 await page.getByRole("heading",{name:"Xu hướng hiệu suất"}).waitFor();
 assert.equal(await page.getByRole("heading",{name:"Reach & CTR",exact:true}).count(),0);
 assert.equal(await page.getByRole("heading",{name:"Bảng chỉ số"}).count(),0);
 assert.equal(await page.getByLabel("Nguồn chỉ số").isVisible(),false);
 await page.getByRole("heading",{name:"Tổng tích lũy theo kênh"}).waitFor();
 await page.getByRole("button",{name:"Khán giả",exact:true}).click();
 await page.getByRole("heading",{name:"Thiết bị",exact:true}).waitFor();
 await page.getByText("Điện thoại",{exact:true}).waitFor();
 await page.getByRole("button",{name:"Reach & CTR",exact:true}).click();
 assert.equal(await page.getByRole("button",{name:"Bật báo cáo Reach"}).isEnabled(),false);
 await page.getByRole("button",{name:"Dữ liệu chi tiết",exact:true}).click();
 await page.getByLabel("Phạm vi chỉ số").selectOption("window");
 await page.getByText("window",{exact:true}).last().waitFor();
 await page.getByText("Nguồn dữ liệu",{exact:true}).click();
 assert.equal(await page.getByLabel("Nguồn chỉ số").isVisible(),true);
 await page.getByLabel("Nguồn chỉ số").selectOption("youtube.analytics");
 assert.equal(await page.locator("tbody").getByText("youtube.analytics",{exact:false}).first().isVisible(),false);
 await menu("AI & SEO").click();
 await page.getByRole("heading",{name:"Kiểm tra dữ liệu & SEO chuyên sâu"}).waitFor();
 await page.getByRole("button",{name:"Soạn nội dung",exact:true}).click();
 assert.equal(await page.getByRole("heading",{name:"Kiểm tra dữ liệu & SEO chuyên sâu"}).count(),0);
 for(const name of ["Kênh & dự án","Nội dung","Nguồn GitHub","Sản xuất","Chờ duyệt","Doanh thu & chi phí","Cảnh báo","Nghiên cứu","Kế hoạch & KPI","Thư viện media","Nhập & xuất dữ liệu","Đồng bộ","Tài nguyên"]){
  await menu(name).click();await page.getByRole("heading",{level:1,name,exact:true}).waitFor();
 }
 await menu("Nghiên cứu").click();assert.equal(await page.getByLabel("Nguồn chỉ số").count(),0);
 await menu("Phân tích").click();
 await page.setViewportSize({width:390,height:844});
 await page.getByRole("button",{name:"Khán giả",exact:true}).click();
 await page.getByRole("heading",{name:"Thiết bị",exact:true}).waitFor();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),"mobile page overflows");
 await page.getByRole("button",{name:"Đổi giao diện sáng/tối"}).click();
 assert.equal(await page.locator(".app-shell").getAttribute("data-theme"),"dark");
 assert.deepEqual(errors,[]);
 console.log("Analytics preview: tabs, charts, scope, all dashboard pages, mobile and dark mode PASS");
}finally{await browser.close();}
