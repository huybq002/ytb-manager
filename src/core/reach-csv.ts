export type ReachRow={date:string;video_id:string;impressions:number|null;ctr:number|null};
const number=(v:string|undefined)=>v!==undefined&&v.trim()!==""&&/^\d+(?:\.\d+)?$/.test(v.trim())&&Number.isFinite(Number(v))?Number(v):null;
// Exact header mapping; quotes are decoded, not interpreted as formulas. No raw CSV is persisted.
function csvRow(line:string){
 const out:string[]=[];let value="",quoted=false;
 for(let i=0;i<line.length;i++){const c=line[i];
  if(c==='"'){if(quoted&&line[i+1]==='"'){value+='"';i++;}else quoted=!quoted;}
  else if(c===","&&!quoted){out.push(value);value="";}else value+=c;
 }
 if(quoted)throw new Error("Reporting CSV không hợp lệ");
 out.push(value);return out;
}
export function parseReachCsv(csv:string,channel:string,video?:string){
 const lines=csv.replace(/^\uFEFF/,"").split(/\r?\n/);const header=csvRow(lines.shift()||"").map(v=>v.trim());
 const fields=["date","channel_id","video_id","video_thumbnail_impressions","video_thumbnail_impressions_ctr"];
 if(fields.some(f=>header.filter(h=>h===f).length!==1))throw new Error("Báo cáo không có cột reach chính thức");
 const indices=fields.map(f=>header.indexOf(f));const items:ReachRow[]=[];let truncated=false;
 for(const line of lines){if(!line.trim())continue;const r=csvRow(line),[date,c,v,impressions,ctr]=indices.map(i=>r[i]);
  if(c!==channel||!v||!/^[A-Za-z0-9_-]{11}$/.test(v)||video&&v!==video)continue;
  if(!/^\d{8}$|^\d{4}-\d{2}-\d{2}$/.test(date||""))continue;
  const iso=date.length===8?date.slice(0,4)+"-"+date.slice(4,6)+"-"+date.slice(6):date;if(!Number.isFinite(Date.parse(iso))||new Date(iso).toISOString().slice(0,10)!==iso)continue;
  if(items.length>=200){truncated=true;break;}
  const imp=number(impressions),rate=number(ctr);
  items.push({date:iso,video_id:v,impressions:imp!==null&&Number.isSafeInteger(imp)?imp:null,ctr:rate!==null&&rate<=100?rate:null});
 }
 return {items,truncated};
}
