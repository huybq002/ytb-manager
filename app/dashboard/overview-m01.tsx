"use client";
import {useEffect,useState,useMemo,type ReactNode} from "react";
import {Avatar,Empty,Icon,PlatformIcon,Status} from "./ui";
import {names,type Channel,type Content,type Job,type Metric} from "./model";
import {sourceName} from "./analytics-model";
import {compareSeries,dailyMetrics,demoSummary,pageSize,rangeDays,recommendation,shift,type M01Summary,type M01Channel,type OverviewSeries} from "./overview-model";
import {reportQuery} from "./report-model";

const number=(v:number|null|undefined)=>v==null?"—":new Intl.NumberFormat("vi-VN",{maximumFractionDigits:2}).format(v);
const metricNames:Record<string,string>={views:"Lượt xem",watch_minutes:"Phút xem",followers_gained:"Người theo dõi mới"};
const localTime=(s?:string)=>s?new Intl.DateTimeFormat("vi-VN",{timeZone:"Asia/Ho_Chi_Minh",dateStyle:"short",timeStyle:"short"}).format(new Date(s)):"Chưa đồng bộ";
const changeText=(v:number|null)=>v===null?"Chưa đủ đối chiếu":(v>0?"+":"")+number(v)+"%";
const choose=(c:M01Channel,metric:string,kind="daily")=>c.series.find(s=>s.metric===metric&&s.kind===kind);
type Scope={from:string;to:string;platform:string;project:string;channel:string};
type Go=(page:string,channel?:Channel)=>void;
function Panel({title,description,children,action}:{title:string;description?:string;children:ReactNode;action?:ReactNode}){
 return <section className="panel m01-panel"><div className="panel-heading"><div><h2>{title}</h2>{description&&<p>{description}</p>}</div>{action}</div>{children}</section>;
}
function Kpi({name,value,detail,icon,tone}:{name:string;value:ReactNode;detail:string;icon:string;tone:string}){
 return <div className="panel kpi"><div className="kpi-head"><span>{name}</span><div className={"kpi-icon "+tone}><Icon name={icon} size={19}/></div></div><strong>{value}</strong><small>{detail}</small></div>;
}
function paths(points:Map<string,number>,from:string,to:string,x:(i:number)=>number,y:(v:number)=>number){
 let path="",last=-2;
 for(let i=0;i<rangeDays(from,to);i++){const d=shift(from,i),v=points.get(d);if(v===undefined)continue;path+=(i===last+1?" L":" M")+x(i)+" "+y(v);last=i;}
 return path;
}
function Spark({series,from,to}:{series?:OverviewSeries;from:string;to:string}){
 const data=compareSeries(series,from,to);if(!data.coverage)return <span className="muted">—</span>;
 const max=Math.max(1,...data.current.values()),x=(i:number)=>4+i*86/Math.max(1,data.days-1),y=(v:number)=>27-v/max*23;
 return <svg className="m01-spark" viewBox="0 0 94 30" role="img" aria-label={data.coverage+" ngày có số liệu"}><path d={paths(data.current,from,to,x,y)} stroke="var(--accent)" fill="none" strokeWidth="2"/>{[...data.current].map(([d,v])=><circle key={d} cx={x(rangeDays(from,d)-1)} cy={y(v)} r="1.8" fill="var(--accent)"><title>{d}: {number(v)}</title></circle>)}</svg>;
}
function Comparison({series,from,to}:{series?:OverviewSeries;from:string;to:string}){
 const [active,setActive]=useState<number|null>(null);
 const data=compareSeries(series,from,to),{days,current,previous}=data;
 if(!data.coverage)return <Empty title="Chưa có dữ liệu theo ngày" description="Snapshot không được dùng thay cho số liệu theo ngày."/>;
 const W=760,H=238,left=66,right=16,top=15,bottom=34,w=W-left-right,h=H-top-bottom;
 const max=Math.max(1,...current.values(),...previous.values()),x=(i:number)=>left+(days===1?w/2:i*w/(days-1)),y=(v:number)=>top+h-v/max*h;
 const selected=active!==null&&active<days?active:null;
 const day=(i:number)=>shift(from,i),old=(i:number)=>shift(day(i),-days);
 const label=(i:number)=>day(i)+" · "+number(current.get(day(i)))+"; kỳ trước "+old(i)+" · "+number(previous.get(day(i)));
 const ticks=Array.from({length:Math.min(5,days)},(_,i)=>Math.round(i*(days-1)/Math.max(1,Math.min(5,days)-1)));
 return <><div className="chart-box chart-interactive m01-chart" onPointerLeave={()=>setActive(null)}><svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label="So sánh cùng vị trí ngày giữa hai kỳ">
  {[0,.25,.5,.75,1].map(t=><g key={t}><line x1={left} x2={W-right} y1={y(t*max)} y2={y(t*max)} className="gridline"/><text x={left-8} y={y(t*max)+4} textAnchor="end" className="axis-label">{number(t*max)}</text></g>)}
  {ticks.map(i=><text key={i} x={x(i)} y={H-10} textAnchor="middle" className="axis-label">{day(i).slice(8)}/{day(i).slice(5,7)}</text>)}
  {[[previous,"#8491ad",true],[current,"#6659e8",false]].map(([points,color,dashed],idx)=><g key={idx}><path d={paths(points as Map<string,number>,from,to,x,y)} stroke={color as string} strokeWidth="2.5" strokeDasharray={dashed?"5 5":undefined} fill="none"/>{[...(points as Map<string,number>)].map(([d,v])=><circle key={d} cx={x(rangeDays(from,d)-1)} cy={y(v)} r={days>90?1.3:2.6} fill={color as string}/>)}</g>)}
  {selected!==null&&<line x1={x(selected)} x2={x(selected)} y1={top} y2={top+h} className="chart-crosshair"/>}
  {Array.from({length:days},(_,i)=>{const lo=i===0?left:(x(i-1)+x(i))/2,hi=i===days-1?W-right:(x(i)+x(i+1))/2;return <rect key={i} className="chart-hit" data-chart-day={day(i)} x={lo} y={top} width={Math.max(1,hi-lo)} height={h} fill="transparent" tabIndex={selected===i||selected===null&&i===0?0:-1} role="button" aria-label={label(i).replaceAll("—","Chưa có dữ liệu")} onPointerEnter={()=>setActive(i)} onFocus={()=>setActive(i)} onBlur={()=>setActive(null)} onClick={()=>setActive(i)} onKeyDown={e=>{if(e.key==="Escape")setActive(null);if(e.key==="Enter"||e.key===" "){e.preventDefault();setActive(i);}if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();const sibling=e.key==="ArrowLeft"?e.currentTarget.previousElementSibling:e.currentTarget.nextElementSibling;if(sibling?.classList.contains("chart-hit"))(sibling as SVGElement).focus();}}}/>})}
 </svg>{selected!==null&&<div role="tooltip" className="chart-tooltip" style={selected>days/2?{right:"2%"}:{left:"2%"}}><strong>{day(selected)}</strong><div className="chart-tooltip-row"><i style={{background:"#6659e8"}}/><span>Kỳ này</span><b>{number(current.get(day(selected)))}</b></div><div className="chart-tooltip-row"><i style={{background:"#8491ad"}}/><span>Kỳ trước · {old(selected)}</span><b>{number(previous.get(day(selected)))}</b></div></div>}</div><div className="chart-legend"><span><i style={{background:"#6659e8"}}/>Kỳ này</span><span><i style={{background:"#8491ad"}}/>Kỳ trước</span><span>{sourceName(series!.source)}</span></div></>;
}
export default function OverviewM01({scope,valid,ready,revision,request,demo,channels,metrics,contents,jobs,onGo,onPlatform}:{scope:Scope;valid:boolean;ready:boolean;revision:number;request:(path:string,init?:RequestInit)=>Promise<M01Summary>;demo:boolean;channels:Channel[];metrics:Metric[];contents:Content[];jobs:Job[];onGo:Go;onPlatform:(platform:string)=>void}){
 const {from,to}=scope;
 const [page,setPage]=useState(0),[metric,setMetric]=useState<string>("views"),[selected,setSelected]=useState(""),[retry,setRetry]=useState(0);
 const key=reportQuery({...scope,page}),[result,setResult]=useState<{key:string;revision:number;retry:number;data?:M01Summary;error?:string}|null>(null);
 useEffect(()=>{if(demo||!valid||!ready)return;const controller=new AbortController();let alive=true;
  request("overview-summary?"+key,{signal:controller.signal}).then(data=>{if(alive){if(!Array.isArray(data?.items)||typeof data.total!=="number"||!data.platforms||!Array.isArray(data.recentJobs)||!Array.isArray(data.alerts))throw new Error("Báo cáo chưa khả dụng");setResult({key,revision,retry,data});}}).catch(()=>{if(alive)setResult({key,revision,retry,error:"Không tải được báo cáo Tổng quan. Thử lại; dữ liệu chưa được thay bằng số 0."});});
  return()=>{alive=false;controller.abort();};
 },[demo,valid,ready,key,revision,retry,request]);
 const sample=useMemo(()=>demo&&valid?demoSummary(channels,metrics,contents,jobs,from,to,page):null,[demo,valid,channels,metrics,contents,jobs,from,to,page]);
 const matching=result?.key===key&&result.revision===revision&&result.retry===retry;
 const data=sample??(matching?result.data:undefined);
 const error=matching?result.error:undefined;
 if(!valid)return null;
 if(!data)return <section className="panel m01-loading" aria-busy={!error}>{error?<><p role="alert">{error}</p><button className="secondary" onClick={()=>setRetry(v=>v+1)}>Thử lại</button></>:<><p role="status">Đang tải Tổng quan…</p><div className="m01-skeleton"/><div className="m01-skeleton"/></>}</section>;
 const items=data.items,channel=items.find(c=>c.id===selected)??items.find(c=>choose(c,metric))??items[0];
 const series=channel&&choose(channel,metric),comp=compareSeries(series,from,to),priorFrom=shift(from,-comp.days),priorTo=shift(from,-1);
 const btn=(label:string,target:string,c?:Channel)=><button className="secondary" onClick={()=>onGo(target,c)}>{label}<Icon name="arrow" size={15}/></button>;
 return <div className="m01">
  <div className="kpis"><Kpi name="Kênh đang quản lý" value={number(data.total)} detail="Trong bộ lọc hiện tại" icon="channels" tone="purple"/><Kpi name="Đã kết nối OAuth" value={number(data.connected)} detail={number(data.total-data.connected)+" kênh chưa kết nối"} icon="check" tone="green"/><Kpi name="Nội dung đã tải" value={number(data.published)} detail="Nội dung đã lưu, xuất bản trong kỳ (UTC)" icon="content" tone="blue"/><Kpi name="Tác vụ đồng bộ" value={number(data.activeJobs)} detail="Đang chờ hoặc chạy" icon="jobs" tone="orange"/></div>
  {comp.days*2>30&&<p className="chart-note">Dữ liệu API cũ hơn 30 ngày được dọn định kỳ. Khoảng thiếu không được tính là 0.</p>}
  <div className="overview-grid">
   <Panel title="Xu hướng hiệu suất" description="Đối chiếu từng kênh, cùng nguồn và cùng vị trí ngày.">
    {channel?<><div className="toolbar m01-chart-controls"><select aria-label="Kênh biểu đồ" value={channel.id} onChange={e=>setSelected(e.target.value)}>{items.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select><select aria-label="Chỉ số biểu đồ" value={metric} onChange={e=>setMetric(e.target.value)}>{dailyMetrics.map(m=><option key={m} value={m}>{metricNames[m]}</option>)}</select></div>
    <div className="m01-trend-stats"><div><small>{metricNames[metric]} quan sát được</small><strong>{number(comp.observed)}</strong><small>{comp.coverage}/{comp.days} ngày có dữ liệu</small></div><div><small>So với kỳ trước</small><strong className={comp.change===null?"":comp.change>=0?"m01-positive":"m01-negative"}>{changeText(comp.change)}</strong><small>{comp.pairedDays}/{comp.days} ngày khớp · {number(comp.pairedDays?comp.pairedCurrent:null)} / {number(comp.pairedDays?comp.pairedPrevious:null)}</small></div></div>
    <Comparison key={channel.id+metric+from+to} series={series} from={from} to={to}/><p className="chart-note">Kỳ này {from} – {to} · Kỳ trước {priorFrom} – {priorTo}. Ưu tiên dữ liệu chính thức; CSV khi không có dữ liệu chính thức trong kỳ. Tăng trưởng chỉ hiện khi có ít nhất 3 ngày khớp và kỳ trước lớn hơn 0.</p></>:<Empty title="Chưa có kênh trong bộ lọc"/>}
   </Panel>
   <Panel title="Nền tảng" description="Phân bổ kênh trong bộ lọc"><div className="platform-summary">{Object.entries(names).map(([k,n])=>{const counts=data.platforms[k]??{total:0,connected:0};return <button key={k} className="platform-row" onClick={()=>onPlatform(k)}><div className={"platform-badge "+k}><PlatformIcon platform={k} size={25}/></div><div className="platform-row-info"><strong>{n}</strong><small>{counts.connected} kết nối · {counts.total} kênh</small><div className="track"><div style={{width:counts.total/Math.max(1,data.total)*100+"%"}} className={k}/></div></div><Icon name="chevron" size={16}/></button>})}</div><div className="platform-footer"><span className="status-dot"/><span>{data.connected} / {data.total} kênh đã kết nối</span></div>{btn("Quản lý kênh","channels")}</Panel>
  </div>
  <Panel title="Hiệu suất từng kênh" description="Lượt xem theo ngày, số tích lũy và độ phủ được hiển thị riêng." action={btn("Quản lý kênh","channels")}>
   {items.length?<div className="table-wrap"><table className="m01-table"><thead><tr><th>Kênh</th><th>Lượt xem trong kỳ</th><th>So kỳ trước</th><th>Tổng lượt xem</th><th>Người theo dõi</th><th>Đã tải</th><th>Đồng bộ cuối (VN)</th><th>Chi tiết</th></tr></thead><tbody>{items.map(c=>{const v=choose(c,"views"),d=compareSeries(v,from,to),snap=choose(c,"views","snapshot"),followers=choose(c,"followers","snapshot");return <tr key={c.id}><td><div className="channel-cell"><Avatar channel={c}/><div><strong>{c.title}</strong><small>{names[c.platform]}</small><Status value={c.status}/></div></div></td><td><strong>{number(d.observed)}</strong><small>{d.coverage}/{d.days} ngày</small><Spark series={v} from={from} to={to}/>{v&&<small>{sourceName(v.source)}</small>}</td><td><strong className={d.change===null?"":d.change>=0?"m01-positive":"m01-negative"}>{changeText(d.change)}</strong><small>{d.pairedDays} ngày khớp</small></td><td><strong>{number(snap?.points[0]?.[1])}</strong><small>{snap?.points[0]?.[0]??"Chưa có dữ liệu"}</small>{snap&&<small>{sourceName(snap.source)}</small>}</td><td><strong>{number(followers?.points[0]?.[1])}</strong><small>{followers?.points[0]?.[0]??"Chưa có dữ liệu"}</small>{followers&&<small>{sourceName(followers.source)}</small>}</td><td>{number(c.published_count)}</td><td>{localTime(c.last_synced_at)}</td><td><button className="text-button" onClick={()=>{setSelected(c.id);setMetric("views");}}>Biểu đồ</button><button className="text-button" onClick={()=>onGo("analytics",c)}>Phân tích <Icon name="arrow" size={14}/></button></td></tr>})}</tbody></table></div>:<Empty title="Chưa có kênh phù hợp" description="Thay đổi bộ lọc hoặc kết nối kênh.">{btn("Kết nối kênh","channels")}</Empty>}
   {data.total>pageSize&&<div className="pagination"><button className="secondary" disabled={!page} onClick={()=>setPage(p=>p-1)}>Trước</button><span>Trang {page+1} / {Math.ceil(data.total/pageSize)}</span><button className="secondary" disabled={(page+1)*pageSize>=data.total} onClick={()=>setPage(p=>p+1)}>Sau</button></div>}
  </Panel>
  <div className="overview-grid bottom-grid">
   <Panel title="Video nổi bật" description={channel?channel.title:"Theo kênh đang xem"} action={channel&&btn("Nội dung","content",channel)}>
    {channel?.top?.items.length?<><p className="chart-note">Tổng lượt xem tích lũy tại {channel.top.date} · {sourceName(channel.top.source)} · {channel.top.observed} video có quan sát. Không phải lượt xem trong kỳ.</p>{channel.top.items.map(v=><div key={v.id} className="list-row"><div className="list-icon"><Icon name="content"/></div><div className="list-main"><strong>{v.title}</strong><div className="track"><div style={{width:100*v.value/Math.max(1,channel.top!.items[0].value)+"%",background:"var(--accent)"}}/></div></div><b>{number(v.value)}</b></div>)}</>:<Empty title="Chưa có lượt xem video cùng ngày" description="Không xếp hạng từ ngày hoặc nguồn khác nhau."/>}
   </Panel>
   <Panel title="Cơ hội & việc cần làm" description="Gợi ý theo dữ liệu quan sát, không phải điểm SEO hay dự đoán.">
    {items.length?items.map(c=>{const r=recommendation(c,from,to);return <div className="list-row" key={c.id}><div className="list-icon"><Icon name="analytics"/></div><div className="list-main"><strong>{c.title}</strong><small>{r.text}</small></div><button className="text-button" onClick={()=>onGo(r.target,c)} aria-label={"Xem đề xuất "+c.title}><Icon name="arrow"/></button></div>}):<Empty title="Chưa có dữ liệu để đề xuất"/>}
   </Panel>
  </div>
  <div className="overview-grid bottom-grid"><Panel title="Tác vụ gần đây" action={btn("Đồng bộ","jobs")}><p className="chart-note">{data.activeJobs} tác vụ đang chờ hoặc chạy trong bộ lọc.</p>{data.recentJobs.map(j=><div className="list-row" key={j.id}><div className="list-icon"><Icon name="jobs"/></div><div className="list-main"><strong>{j.title}</strong><small>{localTime(j.created_at)}</small></div><Status value={j.status}/></div>)}{!data.recentJobs.length&&<Empty title="Chưa có tác vụ"/>}</Panel><Panel title="Cảnh báo" action={btn("Chi tiết","insights")}><p className="chart-note">Kiểm tra lỗi quyền truy cập, độ phủ và tình trạng đồng bộ.</p>{data.alerts.map(c=><div className="list-row" key={c.id}><div className="alert-icon"><Icon name="warning"/></div><div className="list-main"><strong>{c.title}</strong><small>Cần kiểm tra đồng bộ</small></div></div>)}{!data.alerts.length&&<Empty icon="check" title={data.total?"Không có cảnh báo":"Chưa có kênh"}/>}</Panel></div>
 </div>;
}
