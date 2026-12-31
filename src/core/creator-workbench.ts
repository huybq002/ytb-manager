/** Editorial checks on user-entered text, never a search ranking or predicted performance score. */
const normalize=(value:string)=>value.normalize('NFC').toLowerCase().trim().replace(/\s+/g,' ');
const tokens=(value:string)=>normalize(value).match(/[\p{L}\p{N}]+/gu)||[];
export function phrasePresent(text:string,phrase:string){const a=tokens(text),b=tokens(phrase);return b.length>0&&a.some((_,i)=>b.every((word,j)=>a[i+j]===word));}
export function keywordList(text:string){return [...new Set(text.split(/[,\n]+/).map(normalize).filter(Boolean))].slice(0,30);}
export const charCount=(text:string)=>Array.from(text).length;
export const utf8Length=(text:string)=>new TextEncoder().encode(text).length;
export function tagLength(tags:string){const parts=tags.split(/[,\n]+/).map(x=>x.trim()).filter(Boolean);return parts.reduce((n,t,i)=>n+charCount(t)+(t.includes(' ')?2:0)+(i?1:0),0);}
export function inspectDraft(title:string,description:string,tags:string,primary:string,secondary:string,platform:string){
 const youtube=platform==='youtube',keywords=keywordList([primary,secondary].join('\n')),tagList=tags.split(/[,\n]+/).map(normalize).filter(Boolean);
 const checks=[{label:'Tiêu đề có nội dung',ok:!!title.trim(),detail:'Tiêu đề phải phản ánh đúng nội dung.'},{label:'Từ khóa chính trong tiêu đề',ok:phrasePresent(title,primary),detail:'So khớp nguyên cụm từ, không xét thứ hạng.'},{label:'Từ khóa chính trong mở đầu mô tả',ok:phrasePresent(Array.from(description).slice(0,150).join(''),primary),detail:'Kiểm tra 150 ký tự đầu như một gợi ý biên tập.'},{label:'Mô tả có nội dung',ok:!!description.trim(),detail:'Thêm tóm tắt và lời dẫn phù hợp.'},{label:'Không trùng tag',ok:tagList.length>0&&new Set(tagList).size===tagList.length,detail:'Nhập tag cách nhau bằng dấu phẩy hoặc xuống dòng.'}];
 if(youtube)checks.push({label:'Tiêu đề tối đa 100 ký tự',ok:charCount(title)<=100,detail:`${charCount(title)}/100 ký tự.`},{label:'Mô tả tối đa 5.000 byte UTF-8',ok:utf8Length(description)<=5000,detail:`${utf8Length(description)}/5000 byte.`},{label:'Tổng tag trong giới hạn',ok:tagLength(tags)<=500,detail:`${tagLength(tags)}/500 ký tự (tính cả phân cách và dấu ngoặc kép cho tag có khoảng trắng).`},{label:'Không có dấu ngoặc nhọn trong tiêu đề / mô tả',ok:!/[<>]/.test(title+description),detail:'YouTube không chấp nhận hai dấu này trong metadata.'});
 return {checks,keywords:keywords.map(keyword=>({keyword,title:phrasePresent(title,keyword),description:phrasePresent(description,keyword),tags:tagList.some(t=>phrasePresent(t,keyword))}))};
}
export function titleReview(title:string,keyword:string,platform:string){return {length:charCount(title),hasKeyword:phrasePresent(title,keyword),fits:!!title.trim()&&(platform==='youtube'?charCount(title)<=100:charCount(title)<=150),preview:Array.from(title).slice(0,65).join('')+(charCount(title)>65?'…':'')};}
export function parseTimestamp(value:string):number|null{const p=value.split(':');if(p.length<2||p.length>3||!p.every(x=>/^\d+$/.test(x))||p.slice(1).some(x=>x.length!==2||Number(x)>59))return null;const nums=p.map(Number);const total=nums.reduce((a,n)=>a*60+n,0);return Number.isSafeInteger(total)?total:null;}
export function formatTimestamp(seconds:number){const h=Math.floor(seconds/3600),m=Math.floor(seconds/60)%60,s=seconds%60;return (h?`${h}:`:'')+`${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;}
export function validateChapters(text:string,duration:number|null){
 const rows:{seconds:number;title:string}[]=[],errors:string[]=[];const lines=text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 if(lines.length>100)return {rows,errors:['Tối đa 100 chương mỗi bản nháp.'],output:''};
 lines.forEach((line,i)=>{const match=line.match(/^(\d+(?::\d{2}){1,2})\s+(.+)$/);const seconds=match?parseTimestamp(match[1]):null;if(!match||seconds===null){errors.push(`Dòng ${i+1}: cần mốc MM:SS hoặc H:MM:SS và tên chương.`);return;}rows.push({seconds,title:match[2].trim()});});
 if(rows.length<3)errors.push('Cần ít nhất 3 chương.');
 if(rows[0]?.seconds!==0)errors.push('Mốc đầu tiên phải là 00:00.');
 for(let i=1;i<rows.length;i++){if(rows[i].seconds-rows[i-1].seconds<10)errors.push(`Chương ${i+1}: mốc phải tăng dần và cách ít nhất 10 giây.`);}
 if(duration===null||!Number.isSafeInteger(duration)||duration<=0)errors.push('Nhập tổng thời lượng video theo giây để kiểm tra chương cuối.');else if(rows.length&&duration-rows[rows.length-1].seconds<10)errors.push('Chương cuối phải nằm trong thời lượng video và dài ít nhất 10 giây.');
 return {rows,errors,output:errors.length?'':rows.map(r=>formatTimestamp(r.seconds)+' '+r.title).join('\n')};
}
