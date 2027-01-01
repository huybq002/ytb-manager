import {useState,type ReactNode} from "react";
import {sourceName,unitName} from "./analytics-model";
import { chartSeries,fmt,names,type Channel,type Metric } from "./model";
const paths:Record<string,ReactNode>={
 sources:<><path d="M6 3v13M6 7h8a4 4 0 0 1 4 4v5"/><circle cx="6" cy="4" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="19" r="2"/></>,
 pipeline:<><rect x="3" y="3" width="4" height="18" rx="1"/><rect x="10" y="3" width="4" height="11" rx="1"/><rect x="17" y="3" width="4" height="15" rx="1"/></>,
 approval:<><rect x="5" y="3" width="14" height="18" rx="2"/><path d="m8 12 3 3 5-6"/></>,
 research:<><circle cx="10" cy="10" r="6"/><path d="m14.5 14.5 5 5M4 20h8"/></>,
 overview:<><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
 channels:<><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 10v10"/></>,
 content:<><rect x="3" y="4" width="18" height="16" rx="2"/><path d="m10 8 6 4-6 4z"/></>,
 analytics:<><path d="M3 3v18h18M7 15l4-4 4 3 6-8"/></>,
 revenue:<><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M6 12h1m10 0h1"/></>,
 media:<><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="2"/><path d="m21 15-5-5L5 21"/></>,
 imports:<><path d="M5 8h14m-4-4 4 4-4 4M19 16H5m4-4-4 4 4 4"/></>,
 insights:<><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></>,
 jobs:<><path d="M20 7v5h-5M4 17v-5h5M5 9a8 8 0 0 1 14-3l1 1M19 15a8 8 0 0 1-14 3l-1-1"/></>,
 settings:<><circle cx="12" cy="12" r="3"/><path d="m9 3-.5 3-2 1-3-1L2 9l2 2v2l-2 2 1.5 3 3-1 2 1 .5 3h6l.5-3 2-1 3 1 1.5-3-2-2v-2l2-2-1.5-3-3 1-2-1-.5-3z"/></>,
 plus:<path d="M12 5v14M5 12h14"/>,search:<><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></>,chevron:<path d="m9 18 6-6-6-6"/>,check:<path d="m5 12 4 4L19 6"/>,menu:<path d="M4 6h16M4 12h16M4 18h16"/>,close:<path d="m6 6 12 12M6 18 18 6"/>,moon:<path d="M21 13a9 9 0 1 1-10-10 7 7 0 0 0 10 10Z"/>,sun:<><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></>,logout:<path d="M10 4H4v16h6m-1-8h12m-4-4 4 4-4 4"/>,arrow:<path d="M4 12h15m-6-6 6 6-6 6"/>,external:<><path d="M13 5h6v6M19 5l-8 8M19 13v6H5V5h6"/></>,users:<><circle cx="9" cy="8" r="3"/><path d="M3 20v-3a6 6 0 0 1 12 0v3M16 5a3 3 0 0 1 0 6m2 3c2 0 3 2 3 4v2"/></>,clock:<><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,shield:<path d="m12 3 8 3v6c0 5-5 8-8 10-3-2-8-5-8-10V6z M8 12l3 3 5-6"/>,file:<><path d="M6 3h8l4 4v14H6zM14 3v5h4M9 13h6M9 17h6"/></>,upload:<path d="M12 16V4m-4 4 4-4 4 4M4 16v4h16v-4"/>,warning:<><path d="M12 3 2 21h20zM12 9v5m0 3v1"/></>,filter:<><path d="M4 6h16M7 12h10M10 18h4"/><circle cx="8" cy="6" r="1"/><circle cx="15" cy="12" r="1"/></>
};
export function Icon({name,size=18}:{name:string;size?:number}){return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[name]||paths.overview}</svg>}
export function PlatformIcon({platform,size=24}:{platform:string;size?:number}){return <span className={"platform-icon "+platform} style={{width:size,height:size}} aria-label={names[platform]||platform}>
 {platform==="youtube"?<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="4"/><path fill="white" d="m10 9 6 3-6 3z"/></svg>:platform==="tiktok"?<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" aria-hidden="true"><path d="M14 3v12a4 4 0 1 1-4-4m4-8c0 4 3 6 7 6"/></svg>:<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M14 21v-8h3l.5-3H14V8c0-1 .3-2 2-2h2V3h-3c-3.2 0-5 1.8-5 5v2H7v3h3v8z"/></svg>}
 </span>}
export function Status({value}:{value:string}){const t:Record<string,string>={connected:"Đã kết nối",reauth_required:"Cần xác thực",manual:"Thủ công",queued:"Đang chờ",running:"Đang chạy",done:"Hoàn tất",partial:"Một phần",failed:"Lỗi",ready:"Sẵn sàng",reserved:"Chờ xác nhận"};const tone=["connected","done","ready"].includes(value)?"success":["queued","manual","reserved","reauth_required","partial"].includes(value)?"warning":value==="failed"?"danger":"info";return <span className={"status "+tone}><i/>{t[value]||value}</span>}
export function Empty({icon="analytics",title,description,children}:{icon?:string;title:string;description?:string;children?:ReactNode}){return <div className="empty"><div className="empty-icon"><Icon name={icon} size={27}/></div><h3>{title}</h3>{description&&<p>{description}</p>}{children}</div>}
export function Avatar({channel}:{channel:Channel}){return <div className={"channel-avatar "+channel.platform}>{channel.avatar_url&&/^https:\/\//.test(channel.avatar_url)?<img src={channel.avatar_url} alt="" loading="lazy"/>:<span>{channel.title.trim().split(/\s+/).slice(0,2).map(s=>s[0]).join("").toUpperCase()}</span>}<PlatformIcon platform={channel.platform} size={15}/></div>}
export function Meter({name,value,max,unit}:{name:string;value:number;max:number;unit:string}){const ratio=value/max;return <div className="meter"><div><strong>{name}</strong><span>{fmt(value)} / {fmt(max)} {unit}</span></div><div className="track"><div style={{width:Math.max(0,Math.min(100,ratio*100))+"%",background:ratio>.85?"var(--warning)":"var(--accent)"}}/></div><small>{Math.round(ratio*100)}% ngân sách nội bộ</small></div>}
export function TrendChart({rows,channels,metric,kind="daily"}:{rows:Metric[];channels:Channel[];metric:string;kind?:"daily"|"snapshot"}){
 const [active,setActive]=useState<string|null>(null);
 const series=chartSeries(rows,channels,metric,4,kind);
 if(!series.length)return <Empty title={kind==="daily"?"Chưa có dữ liệu theo ngày":"Chưa có snapshot"} description="Đồng bộ kênh hoặc nhập dữ liệu CSV để hiển thị biểu đồ." />;
 const dates=[...new Set(series.flatMap(s=>[...s.points.keys()]))].sort();
 const ts=dates.map(d=>Date.parse(d+"T00:00:00Z"));
 const start=ts[0],end=ts.at(-1)!;
 const values=series.flatMap(s=>[...s.points.values()]);
 const max=Math.max(1,...values),min=Math.min(0,...values),range=max-min;
 const W=760,H=240,p={l:62,r:20,t:16,b:36},w=W-p.l-p.r,h=H-p.t-p.b;
 const x=(d:string)=>p.l+(end===start?w/2:(Date.parse(d+"T00:00:00Z")-start)/(end-start)*w);
 const y=(v:number)=>p.t+h-(v-min)/range*h;
 const colors=["#6659e8","#1eac92","#eea03d","#ca71c9"];
 const ticks=Array.from({length:5},(_,i)=>min+range*i/4);
 const labels=dates.filter((_,i)=>i===0||i===dates.length-1||(i%Math.max(1,Math.ceil(dates.length/5))===0));
 const precise=(v:number)=>new Intl.NumberFormat("vi-VN",{maximumFractionDigits:20}).format(v);
 const selected=active&&dates.includes(active)?active:null;
 const tooltip=(d:string)=>series.map((s,i)=>({name:s.name,source:sourceName(s.source),unit:s.currency||unitName(s.unit),value:s.points.get(d),color:colors[i]}));
 const spoken=(d:string)=>d+": "+tooltip(d).map(s=>s.name+" · "+s.source+": "+(s.value===undefined?"Chưa có dữ liệu":precise(s.value)+" "+s.unit)).join("; ");
 return <><div className="chart-box chart-interactive" onPointerLeave={()=>setActive(null)}><svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Biểu đồ chỉ số theo ngày, từng nguồn dữ liệu và kênh được tách riêng">
  {ticks.map((t,i)=><g key={i}><line x1={p.l} y1={y(t)} x2={W-p.r} y2={y(t)} className="gridline"/><text x={p.l-10} y={y(t)+4} textAnchor="end" className="axis-label">{fmt(t,true)}</text></g>)}
  {labels.map(d=><text key={d} x={x(d)} y={H-11} textAnchor="middle" className="axis-label">{d.slice(8)}/{d.slice(5,7)}</text>)}
  {series.map((s,i)=>{const pts=[...s.points].sort(([a],[b])=>a.localeCompare(b));let path="";pts.forEach(([d,v],j)=>{const prev=pts[j-1];path+=(j&&Date.parse(d)-Date.parse(prev[0])===86400000?" L":" M")+x(d)+" "+y(v);});return <g key={s.key}><path d={path} fill="none" stroke={colors[i]} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round"/>{pts.map(([d,v])=><circle key={d} cx={x(d)} cy={y(v)} r={pts.length<3?4:2.6} fill={colors[i]}><title>{s.name} · {sourceName(s.source)} · {d}: {fmt(v)} {s.currency||unitName(s.unit)}</title></circle>)}</g>})}
  {selected&&<line x1={x(selected)} x2={x(selected)} y1={p.t} y2={p.t+h} className="chart-crosshair"/>}
  {dates.map((d,i)=>{const left=i===0?p.l:(x(dates[i-1])+x(d))/2,right=i===dates.length-1?W-p.r:(x(d)+x(dates[i+1]))/2;return <rect key={d} className="chart-hit" data-chart-day={d} x={left} y={p.t} width={Math.max(1,right-left)} height={h} fill="transparent" tabIndex={0} role="button" aria-label={spoken(d)} onPointerEnter={()=>setActive(d)} onFocus={()=>setActive(d)} onBlur={()=>setActive(null)} onClick={()=>setActive(d)} onKeyDown={e=>{if(e.key==="Escape")setActive(null);if(e.key==="Enter"||e.key===" "){e.preventDefault();setActive(d)}}}/>})}
 </svg>{selected&&<div role="tooltip" className="chart-tooltip" style={x(selected)>W/2?{right:"2%"}:{left:"2%"}}><strong>{selected.slice(8)}/{selected.slice(5,7)}/{selected.slice(0,4)}</strong>{tooltip(selected).map((s,i)=><div className="chart-tooltip-row" key={i}><i style={{background:s.color}}/><span>{s.name}<small>{s.source}</small></span><b>{s.value===undefined?"—":precise(s.value)+(s.unit?" "+s.unit:"")}</b></div>)}</div>}</div><div className="chart-legend">{series.map((s,i)=><span key={s.key}><i style={{background:colors[i]}}/>{s.name}<small title={sourceName(s.source)}>{sourceName(s.source)}{s.currency?" · "+s.currency:unitName(s.unit)?" · "+unitName(s.unit):""}</small></span>)}</div></>;
}
