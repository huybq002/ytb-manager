import {fmt,type Metric} from "./model.ts";
export const sourceNames:Record<string,string>={"YouTube Data API":"YouTube · Dữ liệu công khai","YouTube Analytics API":"YouTube · Phân tích","YouTube Reporting API":"YouTube · Reach","youtube.data":"YouTube · Tổng tích lũy","youtube.analytics":"YouTube · Phân tích","youtube.reporting":"YouTube · Reach","tiktok.display":"TikTok","facebook.graph":"Facebook · Tổng tích lũy","facebook.video_insights":"Facebook · Phân tích video","manual.csv":"CSV nhập tay","preview.snapshot":"Dữ liệu mẫu"};
export const sourceName=(s:string)=>sourceNames[s]||"Nguồn khác";
export const unitName=(u:string)=>({count:"",percent:"%",minutes:"phút",seconds:"giây",milliseconds:"ms",ratio:"tỷ lệ"} as Record<string,string>)[u]??u;
export const metricValue=(m:Metric)=>fmt(m.value)+(m.currency?" "+m.currency:unitName(m.unit)==="%"?"%":unitName(m.unit)?" "+unitName(m.unit):"");
const dimensionNames:Record<string,string>={country:"Quốc gia",deviceType:"Thiết bị",insightTrafficSourceType:"Nguồn lưu lượng",ageGroup:"Độ tuổi",gender:"Giới tính",window_start:"Từ ngày"};
const values:Record<string,string>={DESKTOP:"Máy tính",MOBILE:"Điện thoại",TABLET:"Máy tính bảng",TV:"TV",RELATED_VIDEO:"Video đề xuất",SUBSCRIBER:"Trang chủ / đăng ký",YT_SEARCH:"Tìm kiếm YouTube",YT_CHANNEL:"Trang kênh",PLAYLIST:"Danh sách phát",EXT_URL:"Nguồn bên ngoài",NO_LINK_OTHER:"Trực tiếp / khác",YT_OTHER_PAGE:"Trang YouTube khác",female:"Nữ",male:"Nam",user_specified:"Khác"};
function parts(d:string){return Object.fromEntries(d.split("|").map(p=>{const i=p.indexOf(":");return i<0?[p,""]:[p.slice(0,i),p.slice(i+1)]}));}
function human(v:string){return values[v]||v.replace(/^age(?=\d)/,"");}
export function dimensionName(d:string){return Object.entries(parts(d)).filter(([k])=>k!=="window_start"&&k).map(([k,v])=>[dimensionNames[k]||k,human(v)].filter(Boolean).join(": ")).join(" · ")||"—";}
type Breakdown={key:string;title:string;from:string;to:string;source:string;unit:string;rows:{name:string;value:number}[]};
const families=[["insightTrafficSourceType","Nguồn lưu lượng","views"],["deviceType","Thiết bị","views"],["country","Quốc gia","views"],["ageGroup","Độ tuổi & giới tính","viewer_percent"]] as const;
/** Each card contains only a single exact window/source/unit. Never add rolling windows or unrelated dimensions. */
export function breakdowns(rows:Metric[]):Breakdown[]{
 const out:Breakdown[]=[];
 for(const [family,title,metric] of families){
  const groups=new Map<string,Breakdown>();
  for(const r of rows){if(r.kind!=="window"||r.entity!=="channel"||r.metric!==metric||!Number.isFinite(r.value)||r.value<0)continue;const p=parts(r.dimension);if(!p[family]||!p.window_start)continue;
   const key=[r.channel_id,family,r.source,r.unit,r.currency,p.window_start,r.date].join("|");let g=groups.get(key);if(!g){g={key,title,from:p.window_start,to:r.date,source:r.source,unit:r.currency||r.unit,rows:[]};groups.set(key,g);}
   g.rows.push({name:family==="ageGroup"?[human(p.ageGroup),p.gender?human(p.gender):""].filter(Boolean).join(" · "):human(p[family]),value:r.value});
  }
  const list=[...groups.values()].sort((a,b)=>b.to.localeCompare(a.to)||b.from.localeCompare(a.from));
  if(list.length){const last=list[0];out.push(...list.filter(g=>g.to===last.to&&g.from===last.from).map(g=>({...g,rows:g.rows.sort((a,b)=>b.value-a.value)})));}
 }
 return out;
}
