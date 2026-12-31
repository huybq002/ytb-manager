import {useEffect,useState} from "react";
import {Avatar,Empty} from "./ui";
import {fmt,label,names,type Metric,type Channel} from "./model";
import {reportQuery,type Paged} from "./report-model";

import {sourceName,metricValue,breakdowns,windowOutsideRange} from "./analytics-model";
export function Tabs({label:aria,items,value,onChange}:{label:string;items:readonly (readonly [string,string])[];value:string;onChange:(v:string)=>void}){return <div className="workspace-tabs" role="group" aria-label={aria}>{items.map(([key,title])=><button key={key} aria-pressed={value===key} onClick={()=>onChange(key)}>{title}</button>)}</div>;}

export function ChannelSnapshots({channels,rows,loading}:{channels:Channel[];rows:Metric[];loading:boolean}){
 const keys=["views","followers","likes","content_count"];
 return <section className="panel"><div className="panel-heading"><div><h2>Tổng tích lũy theo kênh</h2><p>Số gần nhất trong kỳ đã chọn, không phải tổng phát sinh trong kỳ.</p></div></div>
 {loading?<p role="status">Đang tải dữ liệu…</p>:!channels.length?<Empty title="Chưa có kênh phù hợp"/>:<div className="channel-summary-grid">{channels.map(c=><article className="channel-summary-card" key={c.id}><div className="channel-cell"><Avatar channel={c}/><div><strong>{c.title}</strong><small>{names[c.platform]}</small></div></div><div className="channel-stat-grid">{keys.map(k=>{const found=rows.filter(r=>r.channel_id===c.id&&r.entity==="channel"&&r.kind==="snapshot"&&!r.dimension&&r.metric===k).sort((a,b)=>b.date.localeCompare(a.date));const seen=new Set<string>();const latest=found.filter(r=>{const key=[r.source,r.unit,r.currency].join("|");if(seen.has(key))return false;seen.add(key);return true;});return <div key={k}><span>{label[k]}</span>{latest.length?latest.map(m=><div key={m.source+m.unit+m.currency} title={sourceName(m.source)}><strong>{metricValue(m)}</strong><small>{m.date}{latest.length>1?" · "+sourceName(m.source):""}</small></div>):<strong aria-label="Chưa có dữ liệu">—</strong>}</div>})}</div></article>)}</div>}
 </section>;
}

type Requester=<T>(path:string,init?:RequestInit)=>Promise<T>;
export function AudienceBreakdowns({channels,scope,demo,previewRows,request}:{channels:Channel[];scope:{from:string;to:string;platform:string;project:string;channel:string;source:string};demo:boolean;previewRows:Metric[];request:Requester}){
 const [chosen,setChosen]=useState(""),[rows,setRows]=useState<Metric[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(""),[more,setMore]=useState(false);
 const channel=channels.find(c=>c.id===chosen)||channels[0];
 const id=channel?.id||"";
 useEffect(()=>{let active=true;setRows([]);setError("");setMore(false);if(!id||demo){setBusy(false);return;}setBusy(true);
  request<Paged<Metric>>("metrics?"+reportQuery({...scope,channel:id,kind:"window",page:0})).then(r=>{if(active){setRows(r.items);setMore(r.hasMore)}}).catch(e=>active&&setError(e.message)).finally(()=>active&&setBusy(false));return()=>{active=false};
 },[scope,id,demo,request]);
 const cards=breakdowns((demo?previewRows:rows).filter(r=>r.channel_id===id&&r.date>=scope.from&&r.date<=scope.to));
 return <section className="panel"><div className="panel-heading"><div><h2>Khán giả & nguồn lượt xem</h2><p>Mỗi biểu đồ là kỳ báo cáo gần nhất có ngày kết thúc trong khoảng lọc. Không cộng các kỳ chồng lấp hoặc quy đổi thành dữ liệu 7 ngày.</p></div><select aria-label="Kênh phân tích khán giả" value={id} disabled={!channels.length} onChange={e=>setChosen(e.target.value)}>{!channels.length&&<option value="">Chưa có kênh</option>}{channels.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select></div>
 {busy?<p role="status">Đang tải dữ liệu…</p>:error?<p role="alert" className="error">{error}</p>:!cards.length?<Empty title="Chưa có phân tích khán giả trong kỳ" description="Chỉ hiển thị dữ liệu phân nhóm đã được nền tảng cung cấp."/>:<><div className="breakdown-grid">{cards.map(g=><article className="breakdown-card" key={g.key}><h3>{g.title}</h3><small>{g.from} – {g.to} · {sourceName(g.source)}</small>{windowOutsideRange(g.from,g.to,scope)&&<p className="report-period">Kỳ này bắt đầu trước khoảng lọc; không phải số liệu riêng của khoảng đã chọn.</p>}<div className="bar-list">{g.rows.slice(0,12).map((r,i)=><div key={i} className="bar-row chart-value-hover" tabIndex={0} aria-label={r.name+": "+fmt(r.value)+(g.unit==="percent"?"%":"")}><span className="chart-value-tip">{r.name}: {fmt(r.value)}{g.unit==="percent"?"%":""}</span><div><span>{r.name}</span><strong>{fmt(r.value)}{g.unit==="percent"?"%":""}</strong></div><div className="bar-track"><i style={{width:Math.min(100,r.value/(g.unit==="percent"?100:Math.max(1,...g.rows.map(x=>x.value)))*100)+"%"}}/></div></div>)}</div>{g.rows.length>12&&<small>Hiển thị 12/{g.rows.length} mục.</small>}</article>)}</div>{more&&<p className="chart-note">Chỉ đọc 250 dòng window gần nhất; biểu đồ có thể chưa đầy đủ. Thu hẹp khoảng ngày hoặc xem dữ liệu chi tiết.</p>}</>}
 </section>;
}
