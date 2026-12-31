"use client";
import {useEffect,useState,type FormEvent} from "react";
type Key={id:string;label:string;created_at:string;expires_at:string};
type Requester=<T>(path:string,init?:RequestInit)=>Promise<T>;
const formatDate=(s:string)=>new Date(s).toLocaleDateString("vi-VN");
export default function McpSettings({request}:{request:Requester}){
 const [grants,setGrants]=useState<Key[]>([]),[grantError,setGrantError]=useState(""),[grantsLoaded,setGrantsLoaded]=useState(false);
 const [keys,setKeys]=useState<Key[]>([]),[label,setLabel]=useState("Codex"),[secret,setSecret]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[loaded,setLoaded]=useState(false),[copied,setCopied]=useState(false),[origin,setOrigin]=useState("");
 async function load(){try{setKeys(await request<Key[]>("mcp-keys"));setLoaded(true);}catch(e){setError(e instanceof Error?e.message:"Không thể tải khóa MCP");}}
 async function loadGrants(){try{setGrants(await request<Key[]>("mcp-grants"));setGrantsLoaded(true);setGrantError("");}catch(e){setGrantError("Không thể tải kết nối OAuth. Kiểm tra migration 004.");}}
 useEffect(()=>{setOrigin(window.location.origin);void load();void loadGrants();},[]);
 async function disconnectGrant(id:string){if(!window.confirm("Thu hồi quyền OAuth của AI này?"))return;setBusy(true);try{await request("mcp-grants/"+id,{method:"DELETE"});await loadGrants();}catch{setGrantError("Không thể thu hồi kết nối OAuth");}finally{setBusy(false);}}
 async function create(e:FormEvent){e.preventDefault();setBusy(true);setError("");setCopied(false);setSecret("");
  try{const item=await request<Key&{token:string}>("mcp-keys",{method:"POST",body:JSON.stringify({label})});setSecret(item.token);await load();}
  catch(e){setError(e instanceof Error?e.message:"Không thể tạo khóa");}finally{setBusy(false);}
 }
 async function revoke(id:string){
  if(!window.confirm("Thu hồi khóa này? AI đang sử dụng khóa sẽ mất quyền tương ứng."))return;
  setBusy(true);setError("");setSecret("");
  try{await request("mcp-keys/"+id,{method:"DELETE"});await load();}
  catch(e){setError(e instanceof Error?e.message:"Không thể thu hồi khóa");}finally{setBusy(false);}
 }
 const endpoint=origin+"/api/mcp";
 return <section className="panel mcp-settings">
  <div className="panel-heading"><div><h2>Kết nối AI · MCP</h2><p>Khóa Analytics và OAuth vẫn chỉ đọc. Khóa Runner tạo từ Nguồn GitHub chỉ ghi bản nháp của một nguồn. Không khóa nào được duyệt, đăng hoặc xóa video.</p></div><span className="status connected"><i/>Analytics chỉ đọc</span></div>
  <p className="mcp-notice">Chỉ cấp khóa cho ứng dụng AI mà bạn tin tưởng; dữ liệu kênh có thể được gửi đến nhà cung cấp AI khi sử dụng. Khóa hết hạn sau 30 ngày, tối đa 5 khóa hoạt động, 200 yêu cầu/ngày/tài khoản.</p>
  {error&&<p role="alert" className="mcp-error">{error} · Kiểm tra đăng nhập và migration 003.</p>}
  <form className="mcp-inline" onSubmit={create}><label>Tên khóa<input required maxLength={80} value={label} onChange={e=>setLabel(e.target.value)} placeholder="Codex hoặc Claude Code"/></label><button className="primary" disabled={busy||!loaded||!label.trim()}>Tạo khóa</button></form>
  {secret&&<div className="mcp-secret"><strong>Khóa mới — chỉ hiển thị lần này</strong><p>Không gửi khóa vào chat, GitHub hoặc tài liệu công khai. Lưu trong biến môi trường của AI client.</p><code>{secret}</code><div className="mcp-inline"><button className="secondary" onClick={async()=>{try{await navigator.clipboard.writeText(secret);setCopied(true);}catch{setCopied(false);}}}>{copied?"Đã sao chép":"Sao chép khóa"}</button><button className="secondary" onClick={()=>setSecret("")}>Ẩn khóa</button></div></div>}
  <div className="table-wrap"><table><thead><tr><th>Tên</th><th>Ngày tạo</th><th>Hết hạn</th><th>Trạng thái</th><th/></tr></thead><tbody>{keys.map(k=><tr key={k.id}><td>{k.label}</td><td>{formatDate(k.created_at)}</td><td>{formatDate(k.expires_at)}</td><td>{Date.parse(k.expires_at)>Date.now()?"Hoạt động":"Hết hạn"}</td><td><button className="secondary" disabled={busy} onClick={()=>void revoke(k.id)}>Thu hồi</button></td></tr>)}</tbody></table>{loaded&&!keys.length&&<p className="mcp-notice">Chưa có khóa. Tạo một khóa cho từng AI client.</p>}</div>
  <div className="mcp-config"><div><h3>Codex · config.toml</h3><pre>{`[mcp_servers.ytb_manager]
url = "${endpoint}"
bearer_token_env_var = "YTB_MANAGER_MCP_TOKEN"`}</pre></div>
  <div><h3>Claude Code · cấu hình MCP JSON</h3><pre>{JSON.stringify({mcpServers:{ytb_manager:{type:"http",url:endpoint,headers:{Authorization:"Bearer ${YTB_MANAGER_MCP_TOKEN}"}}}},null,2)}</pre></div></div>
  <p className="mcp-notice">Cấu hình trên là tùy chọn khóa thủ công. Đặt biến môi trường trước khi mở AI client, không đưa khóa vào Git.</p>
  <div className="mcp-config"><div><h3>Claude Code · OAuth</h3><pre>{`claude mcp add --transport http ytb-manager ${endpoint}`}</pre><p className="mcp-notice">Dùng /mcp để đăng nhập, chọn cấp quyền chỉ đọc.</p></div><div><h3>ChatGPT web · OAuth</h3><pre>{endpoint}</pre><p className="mcp-notice">Plugins → Add custom MCP server → OAuth (Dynamic Client Registration). Workspace phải cho phép plugin tùy chỉnh.</p></div></div>
  <div className="panel-heading"><div><h3>Kết nối OAuth đã cấp quyền</h3><p>Token được làm mới tự động; thu hồi tại đây để ngắt quyền đọc.</p></div><button className="secondary" disabled={busy} onClick={()=>void loadGrants()}>Làm mới</button></div>
  {grantError&&<p className="mcp-error" role="alert">{grantError}</p>}
  <div className="table-wrap"><table><thead><tr><th>AI client</th><th>Ngày cấp</th><th>Hết hạn</th><th>Trạng thái</th><th/></tr></thead><tbody>{grants.map(g=><tr key={g.id}><td>{g.label}</td><td>{formatDate(g.created_at)}</td><td>{formatDate(g.expires_at)}</td><td>{Date.parse(g.expires_at)>Date.now()?"Hoạt động":"Hết hạn"}</td><td><button className="secondary" disabled={busy} onClick={()=>void disconnectGrant(g.id)}>Thu hồi</button></td></tr>)}</tbody></table>{grantsLoaded&&!grants.length&&<p className="mcp-notice">Chưa có kết nối OAuth.</p>}</div>
 </section>;
}
