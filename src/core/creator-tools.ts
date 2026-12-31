// Local editorial prompts based only on text entered by the user, not API-derived scores.
const clean=(v:string,max=120)=>v.trim().replace(/\s+/g," ").slice(0,max);
export function keywordVariants(seed:string,language:"vi"|"en"="vi"){
 const topic=clean(seed);if(!topic)return [];
 const patterns=language==="en"?[[topic,"Core"],[topic+" for beginners","Learn"],["how to "+topic,"How-to"],[topic+" explained","Explore"],[topic+" examples","Examples"],[topic+" series","Series"]]:[[topic,"Chủ đề chính"],[topic+" cho người mới","Tìm hiểu"],["cách "+topic,"Hướng dẫn"],["giải thích "+topic,"Khám phá"],[topic+" thực tế","Ví dụ"],[topic+" nhiều tập","Series"]];
 return patterns.map(([keyword,intent])=>({keyword:keyword.slice(0,160),intent}));
}
export function packagingDraft(topic:string,platform:string,language:"vi"|"en"="vi"){
 const seed=clean(topic,80);if(!seed)return null;
 const en=language==="en";
 const titles=(en?[seed+" — the story behind it","What to know about "+seed,seed+": a closer look"]:[seed+" – câu chuyện phía sau","Điều cần biết về "+seed,seed+": góc nhìn khác"]).map(t=>Array.from(t).slice(0,platform==="youtube"?100:150).join(""));
 const tags=[...new Set(keywordVariants(seed,language).map(v=>v.keyword))].slice(0,6);
 return {titles,description:en?"Explore "+seed+".\nAdd the specific details, context, sources and next step for the viewer before publishing.":"Khám phá "+seed+".\nBổ sung chi tiết chính, ngữ cảnh, nguồn tham khảo và lời mời xem nội dung liên quan trước khi xuất bản.",tags,hashtags:[...new Set(seed.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[])].slice(0,5).map(v=>"#"+v)};
}
export function editorialChecklist(title:string,description:string,keywords:string,platform:string){
 const normalized=(v:string)=>v.normalize("NFC").toLowerCase().trim();
 const words=keywords.split(/[,\n]+/).map(normalized).filter(Boolean);
 const hasKeyword=words.some(k=>normalized(title).includes(k));
 const len=Array.from(title.trim()).length;
 return [
  {label:"Có tiêu đề",ok:len>0,detail:"Tiêu đề cần mô tả đúng nội dung."},
  {label:"Độ dài tiêu đề",ok:len>0&&len<=(platform==="youtube"?100:150),detail:platform==="youtube"?"YouTube tối đa 100 ký tự.":"Ngưỡng 150 ký tự là gợi ý biên tập, không phải giới hạn API."},
  {label:"Từ khóa xuất hiện trong tiêu đề",ok:hasKeyword,detail:"Chỉ kiểm tra văn bản bản nháp, không đo xếp hạng."},
  {label:"Mô tả đã viết",ok:!!description.trim(),detail:"Thêm bối cảnh và thông tin người xem cần."},
  {label:"Không trùng từ khóa",ok:words.length>0&&new Set(words).size===words.length,detail:"Rà soát bộ từ khóa, tránh nhồi từ khóa."},
 ];
}
export function thumbnailChecks(width:number,height:number){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<=0||height<=0)return null;
 return {width,height,wide:Math.abs(width/height-16/9)<0.03,vertical:Math.abs(width/height-9/16)<0.03,adequate:width>=1280&&height>=720};
}
export function dailyIdeas(topic:string,platform:string){
 const seed=clean(topic,100);if(!seed)return [];
 return ["Câu hỏi mở đầu","Một chi tiết bất ngờ","Giải thích ngắn","Một câu chuyện nối tiếp","Góc nhìn khác"].map((angle,i)=>({title:seed+" · "+angle,note:"Giả thuyết biên tập #"+(i+1)+". "+(platform==="youtube"?"Thử video dài hoặc clip ngắn.":"Thử video dọc với hook ngay đầu.")+" Kiểm tra nội dung thật, không hứa lượt xem; theo dõi số quan sát 24h/72h/7d."}));
}

/** Sample luminance range, not text contrast/readability or a predictive score. */
export function luminanceSpread(rgba:Uint8ClampedArray){
 const vals:number[]=[];
 for(let i=0;i+3<rgba.length;i+=4)if(rgba[i+3]>=128)vals.push(.2126*rgba[i]+.7152*rgba[i+1]+.0722*rgba[i+2]);
 if(!vals.length)return null;
 vals.sort((a,b)=>a-b);return Math.round(vals[Math.floor((vals.length-1)*.95)]-vals[Math.floor((vals.length-1)*.05)]);
}
