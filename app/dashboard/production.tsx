"use client";
import {useEffect,useState,type FormEvent} from "react";
import {names,type Channel} from "./model";
import type {Source,Task} from "../../src/server/production";
import {Empty,Icon} from "./ui";
type Requester=<T>(path:string,init?:RequestInit)=>Promise<T>;
type Event={revision:number;action:string;actor:string;feedback:string;created_at:string};
const states=[["idea","Ý tưởng"],["producing","Đang sản xuất"],["review","Chờ duyệt"],["changes_requested","Cần chỉnh sửa"],["approved","Đã duyệt"],["rejected","Từ chối"]];
const titleOf=(status:string)=>states.find(s=>s[0]===status)?.[1]||status;
const post=(value:unknown)=>({method:"POST",body:JSON.stringify(value)});
const text=(v:unknown)=>typeof v==="string"?v:"";
const blank={script:"",title:"",description:"",tags:"",thumbnail:"",thumbnail_sha256:"",video_name:"",video_sha256:"",video_bytes:0,commit_sha:"",artifact_run:"",quality_notes:"",audience:"",privacy:"private",ai_disclosure:"review_required"};
const date=(s:string)=>new Date(s).toLocaleString("vi-VN");
export function Production({demo,request,channels,section}:{demo:boolean;request:Requester;channels:Channel[];section:"sources"|"pipeline"|"approval"}){
 const [sources,setSources]=useState<Source[]>([]),[tasks,setTasks]=useState<Task[]>([]),[selected,setSelected]=useState(""),[filter,setFilter]=useState(""),[page,setPage]=useState(0),[more,setMore]=useState(false);
 const [busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(""),[notice,setNotice]=useState(""),[secret,setSecret]=useState("");
 const [sourceForm,setSourceForm]=useState({repository:"",branch:"main",root_path:"",mode:"public",channel_id:"",brief:""});
 const [newTask,setNewTask]=useState({source_id:"",title:"",path:""});
 const [detail,setDetail]=useState<Task|null>(null),[events,setEvents]=useState<Event[]>([]);
 const [pkg,setPkg]=useState(blank),[feedback,setFeedback]=useState(""),[verified,setVerified]=useState(""),[verifiedThumbnail,setVerifiedThumbnail]=useState(""),[videoUrl,setVideoUrl]=useState(""),[imageUrl,setImageUrl]=useState(""),[confirmed,setConfirmed]=useState(false),[dirty,setDirty]=useState(false);
 const taskPath=(id:string)=>"production/tasks/"+id;
 const status=section==="approval"?"review":filter;
 async function load(){
  if(demo){setLoading(false);return;}
  setLoading(true);setError("");
  try{
   const [src,result]=await Promise.all([request<Source[]>("production/sources"),request<{items:Task[];hasMore:boolean}>("production/tasks?"+new URLSearchParams({offset:String(page*30),...(status?{status}:{}),...(selected?{source:selected}:{})}))]);
   setSources(src);setTasks(result.items);setMore(result.hasMore);
  }catch(e){setError(e instanceof Error?e.message:"Không tải được pipeline");}finally{setLoading(false);}
 }
 useEffect(()=>{void load();},[section,selected,status,page,demo]);
 useEffect(()=>()=>{if(videoUrl)URL.revokeObjectURL(videoUrl);},[videoUrl]);
 useEffect(()=>()=>{if(imageUrl)URL.revokeObjectURL(imageUrl);},[imageUrl]);
 async function perform(fn:()=>Promise<void>){setBusy(true);setError("");setNotice("");try{await fn();}catch(e){setError(e instanceof Error?e.message:"Không thể thực hiện");}finally{setBusy(false);}}
 async function open(id:string){
  const result=await request<{task:Task;events:Event[]}>(taskPath(id));setDetail(result.task);setEvents(result.events);
  const p=result.task.package;setPkg({...blank,...Object.fromEntries(Object.keys(blank).filter(k=>k in p).map(k=>[k,p[k]])),title:text(p.title)||result.task.title.slice(0,100),script:text(p.script)||text(p.markdown)} as typeof blank);
  setFeedback("");setDirty(false);setVerified("");setVerifiedThumbnail("");setVideoUrl("");setImageUrl("");setConfirmed(false);
 }
 async function act(action:string){
  if(!detail)return;
  await perform(async()=>{
   await request(taskPath(detail.id)+"/"+action,post({revision:detail.revision,package:action==="submit"?pkg:undefined,feedback,confirmed,verified_sha256:verified,verified_thumbnail_sha256:verifiedThumbnail}));
   await open(detail.id);await load();setNotice(action==="approve"?"Đã duyệt phiên bản này. Chưa đăng video.":"Đã cập nhật tiến độ.");
  });
 }
 function edit<K extends keyof typeof blank>(k:K,v:typeof blank[K]){setPkg(p=>({...p,[k]:v}));setDirty(true);setConfirmed(false);}
 async function verifyFile(file:File|undefined,isThumb=false){
  if(!file||!detail)return;
  setConfirmed(false);if(isThumb){setVerifiedThumbnail("");setImageUrl("");}else{setVerified("");setVideoUrl("");}
  await perform(async()=>{
   if(file.size>500*1024*1024)throw new Error("File vượt 500 MiB. Hãy tính SHA-256 trên máy và xác minh bằng ô bên dưới.");
   if(isThumb?!file.type.startsWith("image/"):!file.name.toLowerCase().endsWith(".mp4"))throw new Error("Loại file không đúng");
   const sha=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await file.arrayBuffer())),b=>b.toString(16).padStart(2,"0")).join("");
   if(isThumb){setImageUrl(URL.createObjectURL(file));setVerifiedThumbnail(sha);}else{setVideoUrl(URL.createObjectURL(file));setVerified(sha);}
   setNotice("Đã tính SHA-256 trên thiết bị. File không được tải lên cloud.");
  });
 }
 if(demo)return <Empty icon="file" title="Quy trình sản xuất" description="Đăng nhập để kết nối GitHub, giao việc cho AI và duyệt video. Chế độ xem thử không ghi dữ liệu."/>;
 const source=detail?sources.find(s=>s.id===detail.source_id):undefined;
 return <div className="production-workspace">
  {error&&<p role="alert" className="production-error">{error}</p>}{notice&&<p role="status" className="production-notice">{notice}</p>}
  {section==="sources"?<>
   <section className="panel"><div className="panel-heading"><div><h2>Kết nối GitHub</h2><p>Gắn một repo sản xuất với kênh đích. Repo riêng tư sử dụng Runner/MCP, không cấp GitHub token cho YTB Manager.</p></div></div>
   <form className="production-form" onSubmit={(e:FormEvent)=>{e.preventDefault();void perform(async()=>{await request("production/sources",post(sourceForm));setNotice("Đã thêm nguồn");setSourceForm({...sourceForm,repository:"",brief:""});await load();});}}>
    <label>Repository<input required placeholder="huybq002/yt-len-story" value={sourceForm.repository} onChange={e=>setSourceForm({...sourceForm,repository:e.target.value})}/></label>
    <label>Nhánh<input required value={sourceForm.branch} onChange={e=>setSourceForm({...sourceForm,branch:e.target.value})}/></label>
    <label>Thư mục sản phẩm<input placeholder="phim" value={sourceForm.root_path} onChange={e=>setSourceForm({...sourceForm,root_path:e.target.value})}/></label>
    <label>Kênh đích<select required value={sourceForm.channel_id} onChange={e=>setSourceForm({...sourceForm,channel_id:e.target.value})}><option value="">Chọn kênh</option>{channels.map(c=><option key={c.id} value={c.id}>{c.title} · {names[c.platform]||c.platform}</option>)}</select></label>
    <label>Cách truy cập<select value={sourceForm.mode} onChange={e=>setSourceForm({...sourceForm,mode:e.target.value})}><option value="public">GitHub công khai</option><option value="runner">Runner / repo private</option></select></label>
    <label className="production-wide">Định hướng kênh<textarea rows={3} maxLength={2000} value={sourceForm.brief} onChange={e=>setSourceForm({...sourceForm,brief:e.target.value})}/></label><button className="primary" disabled={busy||!sourceForm.channel_id}>Thêm nguồn</button>
   </form></section>
   {secret&&<section className="panel"><h3>Khóa MCP sản xuất · chỉ hiển thị một lần</h3><p>Chỉ cấp cho AI tin cậy. Lưu trong biến môi trường; thu hồi tại Tài nguyên → Kết nối AI.</p><pre className="production-secret">{secret}</pre><button className="secondary" onClick={()=>void navigator.clipboard.writeText(secret)}>Sao chép</button> <button className="secondary" onClick={()=>setSecret("")}>Ẩn</button><pre>{'[mcp_servers.ytb_production]\nurl = "'+(typeof window!=="undefined"?window.location.origin:"")+'/api/mcp"\nbearer_token_env_var = "YTB_PRODUCTION_TOKEN"'}</pre></section>}
   <section className="panel"><div className="panel-heading"><h2>Nguồn đã liên kết</h2><button className="secondary" disabled={busy} onClick={()=>void load()}>Làm mới</button></div>{loading?<p>Đang tải…</p>:!sources.length?<Empty title="Chưa có nguồn"/>:<div className="production-source-grid">{sources.map(s=><article key={s.id} className="production-card"><h3><a href={"https://github.com/"+s.repository} target="_blank" rel="noreferrer">{s.repository} <Icon name="external" size={14}/></a></h3><p>{s.branch} · {s.root_path||"/"} · {s.mode==="public"?"Công khai":"Runner"}</p><p>{channels.find(c=>c.id===s.channel_id)?.title||"Kênh chưa có tên hiển thị"}<details className="metric-provenance"><summary>Thông tin kỹ thuật</summary><small>ID kênh: {s.channel_id}</small></details></p><div className="toolbar">{s.mode==="public"&&<button className="secondary" disabled={busy} onClick={()=>void perform(async()=>{const r=await request<{commit_sha:string}>("production/sources/"+s.id+"/verify",post({}));setNotice("GitHub commit: "+r.commit_sha);})}>Kiểm tra GitHub</button>}<button className="secondary" disabled={busy} onClick={()=>void perform(async()=>{const r=await request<{token:string}>("production/sources/"+s.id+"/key",post({label:s.repository.slice(0,60)}));setSecret(r.token);})}>Tạo khóa Runner</button></div></article>)}</div>}</section>
  </>:<>
   {section==="pipeline"&&<section className="panel"><div className="panel-heading"><div><h2>Tạo nhiệm vụ</h2><p>Giao việc cho AI hoặc nhập Markdown từ commit cố định của GitHub.</p></div></div>
    <form className="production-form" onSubmit={e=>{e.preventDefault();void perform(async()=>{const t=await request<Task>(newTask.path?"production/sources/"+newTask.source_id+"/import":"production/tasks",post(newTask));setNewTask({...newTask,title:"",path:""});await load();await open(t.id);});}}>
     <label>Nguồn<select required value={newTask.source_id} onChange={e=>setNewTask({...newTask,source_id:e.target.value,path:""})}><option value="">Chọn nguồn</option>{sources.map(s=><option key={s.id} value={s.id}>{s.repository}</option>)}</select></label><label>Chủ đề<input required maxLength={160} value={newTask.title} onChange={e=>setNewTask({...newTask,title:e.target.value})}/></label>
     {sources.find(s=>s.id===newTask.source_id)?.mode==="public"&&<label className="production-wide">Markdown (không bắt buộc)<input placeholder="phim/chu-de/kich-ban.md" value={newTask.path} onChange={e=>setNewTask({...newTask,path:e.target.value})}/></label>}<button className="primary" disabled={busy||!newTask.source_id}>Tạo nhiệm vụ</button>
    </form></section>}
   <section className="panel"><div className="panel-heading"><h2>{section==="approval"?"Hàng đợi kiểm duyệt":"Dây chuyền sản xuất"}</h2><button className="secondary" disabled={busy} onClick={()=>void load()}>Làm mới</button></div><div className="toolbar"><select aria-label="Lọc nguồn" value={selected} onChange={e=>{setSelected(e.target.value);setPage(0);}}><option value="">Tất cả nguồn</option>{sources.map(s=><option key={s.id} value={s.id}>{s.repository}</option>)}</select>{section==="pipeline"&&<select aria-label="Lọc trạng thái" value={filter} onChange={e=>{setFilter(e.target.value);setPage(0);}}><option value="">Tất cả trạng thái</option>{states.map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>}</div>
    {loading?<p>Đang tải…</p>:!tasks.length?<Empty title="Chưa có nhiệm vụ phù hợp"/>:<div className="production-board">{states.filter(([k])=>!status||k===status).map(([k,v])=><div className="production-lane" key={k}><h3>{v} <span>{tasks.filter(t=>t.status===k).length}</span></h3>{tasks.filter(t=>t.status===k).map(t=><button className={"production-card production-task "+(detail?.id===t.id?"active":"")} key={t.id} disabled={busy} onClick={()=>void perform(()=>open(t.id))}><strong>{t.title}</strong><small>{sources.find(s=>s.id===t.source_id)?.repository||"Nguồn đã liên kết"}</small><small>v{t.revision} · {date(t.updated_at)}</small></button>)}</div>)}</div>}
    <div className="toolbar"><button className="secondary" disabled={!page} onClick={()=>setPage(page-1)}>Trang trước</button><span>Trang {page+1}</span><button className="secondary" disabled={!more} onClick={()=>setPage(page+1)}>Trang tiếp</button></div>
   </section>
   {detail&&<section className="panel"><div className="panel-heading"><div><h2>{detail.title}</h2><p>{titleOf(detail.status)} · Phiên bản {detail.revision} · {source?.repository}</p></div><button className="secondary" onClick={()=>setDetail(null)}>Đóng</button></div>
    {detail.feedback&&<p className="production-notice">Phản hồi: {detail.feedback}</p>}
    {source&&text(detail.package.commit_sha)&&<p><a href={"https://github.com/"+source.repository+"/commit/"+encodeURIComponent(text(detail.package.commit_sha))} target="_blank" rel="noreferrer">Commit nguồn</a> {text(detail.package.artifact_run)&&<> · <a href={"https://github.com/"+source.repository+"/actions/runs/"+encodeURIComponent(text(detail.package.artifact_run))} target="_blank" rel="noreferrer">Tải artifact từ GitHub Actions</a></>}</p>}
    {detail.status==="idea"&&<button className="secondary" disabled={busy} onClick={()=>void act("start")}>Bắt đầu sản xuất</button>}
    <div className="production-form">
     {(["title","script","description","tags","thumbnail","quality_notes","video_name","video_sha256","thumbnail_sha256","commit_sha","artifact_run"] as const).map(k=><label key={k} className={["script","description","quality_notes"].includes(k)?"production-wide":""}>{{title:"Tiêu đề đăng",script:"Kịch bản",description:"Mô tả",tags:"Tags / hashtags",thumbnail:"Mô tả thumbnail",quality_notes:"Kiểm tra chất lượng & quyền tài nguyên",video_name:"Tên MP4",video_sha256:"SHA-256 video",thumbnail_sha256:"SHA-256 thumbnail (nếu có)",commit_sha:"Commit SHA",artifact_run:"Actions run ID (nếu có)"}[k]}{["script","description","quality_notes"].includes(k)?<textarea rows={5} value={pkg[k]} disabled={["approved","rejected"].includes(detail.status)} onChange={e=>edit(k,e.target.value)}/>:<input value={pkg[k]} disabled={["approved","rejected"].includes(detail.status)} onChange={e=>edit(k,e.target.value)}/>}</label>)}
     <label>Dung lượng MP4 (bytes)<input type="number" min={1} value={pkg.video_bytes} disabled={["approved","rejected"].includes(detail.status)} onChange={e=>edit("video_bytes",Number(e.target.value))}/></label>
     <label>Đối tượng<select value={pkg.audience} disabled={["approved","rejected"].includes(detail.status)} onChange={e=>edit("audience",e.target.value)}><option value="">Chọn</option><option value="made_for_kids">Dành cho trẻ em</option><option value="not_made_for_kids">Không dành cho trẻ em</option></select></label>
     <label>Quyền riêng tư<select value={pkg.privacy} disabled={["approved","rejected"].includes(detail.status)} onChange={e=>edit("privacy",e.target.value)}><option value="private">Riêng tư</option><option value="unlisted">Không công khai</option><option value="public">Công khai</option></select></label>
     <label>Khai báo AI<select value={pkg.ai_disclosure} disabled={["approved","rejected"].includes(detail.status)} onChange={e=>edit("ai_disclosure",e.target.value)}><option value="review_required">Cần kiểm tra</option><option value="yes">Có</option><option value="no">Không</option></select></label>
    </div>
    {!["approved","rejected"].includes(detail.status)&&<button className="primary" disabled={busy} onClick={()=>void act("submit")}>Lưu phiên bản & gửi duyệt</button>}
    {detail.status==="review"&&<div className="production-review"><h3>Kiểm tra bản MP4 trước khi duyệt</h3><p>Mở file từ máy để xem và đối chiếu hash. Không upload file vào YTB Manager. Với file lớn, tính SHA-256 bằng công cụ trên máy và nhập kết quả.</p><label>MP4<input type="file" accept="video/mp4,.mp4" disabled={busy} onChange={e=>void verifyFile(e.target.files?.[0])}/></label>{videoUrl&&<video controls src={videoUrl} preload="metadata"/>}<label>SHA-256 đã kiểm tra<input value={verified} onChange={e=>{setVerified(e.target.value);setConfirmed(false);}}/></label>
     {pkg.thumbnail_sha256&&<><label>Thumbnail<input type="file" accept="image/*" disabled={busy} onChange={e=>void verifyFile(e.target.files?.[0],true)}/></label>{imageUrl&&<img src={imageUrl} alt="Thumbnail cần duyệt"/>}<label>SHA-256 thumbnail đã kiểm tra<input value={verifiedThumbnail} onChange={e=>{setVerifiedThumbnail(e.target.value);setConfirmed(false);}}/></label></>}
     <p role="status">{verified&&verified===pkg.video_sha256?"✓ Hash video khớp":verified?"Hash chưa khớp":"Chưa xác minh video"}</p>
     <label className="production-check"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> Tôi đã xem đúng phiên bản video, kiểm tra thumbnail, quyền tài nguyên và metadata.</label><button className="primary" disabled={busy||dirty||!confirmed||!verified||verified!==pkg.video_sha256||!!pkg.thumbnail_sha256&&verifiedThumbnail!==pkg.thumbnail_sha256||pkg.ai_disclosure==="review_required"} onClick={()=>void act("approve")}>Phê duyệt (chưa đăng)</button>{dirty&&<p>Lưu lại bản chỉnh sửa trước khi phê duyệt.</p>}
    </div>}
    {(detail.status==="review"||detail.status==="approved")&&<div className="production-review"><label>Phản hồi cho AI<textarea value={feedback} maxLength={2000} onChange={e=>setFeedback(e.target.value)}/></label><div className="toolbar"><button className="secondary" disabled={busy||!feedback.trim()} onClick={()=>void act("changes")}>Yêu cầu sửa / thu hồi duyệt</button>{detail.status==="review"&&<button className="secondary" disabled={busy||!feedback.trim()} onClick={()=>void act("reject")}>Từ chối</button>}</div></div>}
    <h3>Lịch sử xử lý</h3>{events.length?events.map(e=><p key={e.revision}>v{e.revision} · {e.action} · {e.actor==="human"?"Người dùng":"AI Runner"} · {date(e.created_at)} {e.feedback&&"· "+e.feedback}</p>):<p>Chưa có thay đổi.</p>}
   </section>}
  </>}
 </div>;
}
