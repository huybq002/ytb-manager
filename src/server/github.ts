import {createPrivateKey,sign} from "node:crypto";
import {ApiError,Db,eq} from "../core/db.ts";
import {GITHUB_LIMITS} from "../core/quota.ts";
import {digest} from "../core/crypto.ts";
import {gitPath,object,repoName,uuid} from "../core/production.ts";
import type {Env} from "../core/types.ts";
export type Installation={id:string;installation_id:string;account_login:string;account_type:string;disabled_at?:string|null};
export type GitSource={repository:string;branch:string;root_path:string;mode:string;github_installation_id?:string|null};
const select="id,installation_id,account_login,account_type,disabled_at";
const api="https://api.github.com/";
const jsonHeaders={"Accept":"application/vnd.github+json","User-Agent":"ytb-manager-github","X-GitHub-Api-Version":"2022-11-28"};
const id=(v:unknown)=>{if(!/^\d{1,20}$/.test(String(v)))throw new ApiError(400,"Invalid GitHub ID");return String(v);};
const page=(v:unknown)=>{const n=Number(v??0);if(!Number.isInteger(n)||n<0||n>99)throw new ApiError(400,"Invalid page");return n;};
export function config(env:Env){if(!env.GITHUB_APP_ID||!env.GITHUB_APP_PRIVATE_KEY||!env.GITHUB_APP_CLIENT_ID||!env.GITHUB_APP_CLIENT_SECRET||!env.GITHUB_APP_SLUG)throw new ApiError(503,"GitHub App chưa được cấu hình.");return {app:env.GITHUB_APP_ID,key:env.GITHUB_APP_PRIVATE_KEY,client:env.GITHUB_APP_CLIENT_ID,secret:env.GITHUB_APP_CLIENT_SECRET,slug:env.GITHUB_APP_SLUG};}
// Explicit uncached transport, with redirect refusal before any credential can be forwarded.
async function githubTransport(url:string,init:RequestInit,stage:string){
 let r:Response;
 try{r=await fetch(url,{...init,cache:"no-store",redirect:"manual",signal:AbortSignal.timeout(15000)});}
 catch(e){const timeout=e instanceof Error&&(e.name==="TimeoutError"||e.name==="AbortError");throw new ApiError(502,"GitHub · "+stage+": "+(timeout?"hết thời gian chờ.":"không kết nối được endpoint (lỗi mạng/transport)."));}
 if(r.status>=300&&r.status<400)throw new ApiError(502,"GitHub · "+stage+": HTTP "+r.status+" chuyển hướng đã bị chặn để bảo vệ quyền truy cập.");
 return r;
}
export async function ghFetch(path:string,token?:string,init:RequestInit={},accept=jsonHeaders.Accept){
 const r=await githubTransport(api+path,{...init,method:init.method||"GET",headers:{...jsonHeaders,Accept:accept,"Cache-Control":"no-store",...(token?{Authorization:"Bearer "+token}:{}),...init.headers}},"API");
 if(!r.ok){if(r.status===404)throw new ApiError(404,"Không tìm thấy repository/nhánh hoặc chưa có quyền GitHub.");if(r.status===401)throw new ApiError(409,"GitHub chưa chấp nhận phiên xác thực; kết nối lại tài khoản.");if(r.status===429||r.status===403&&r.headers.get("x-ratelimit-remaining")==="0")throw new ApiError(429,"GitHub đã hết quota đọc; thử lại sau.");if(r.status===403)throw new ApiError(403,"GitHub từ chối quyền đọc.");throw new ApiError(502,"GitHub API (HTTP "+r.status+")");}return r;
}
export async function boundedText(r:Response,max:number){const reader=r.body?.getReader();if(!reader)throw new ApiError(502,"GitHub trả dữ liệu rỗng");let n=0,out="";const d=new TextDecoder("utf-8",{fatal:true});try{for(;;){const {value,done}=await reader.read();if(done)break;n+=value.length;if(n>max){await reader.cancel();throw new ApiError(413,"GitHub response quá lớn");}out+=d.decode(value,{stream:true});}return out+d.decode();}finally{reader.releaseLock();}}
async function get(path:string,token?:string,init?:RequestInit){const r=await ghFetch(path,token,init);try{return JSON.parse(await boundedText(r,500000)) as Record<string,any>;}catch(e){if(e instanceof ApiError)throw e;throw new ApiError(502,"GitHub trả HTTP "+r.status+" nhưng JSON không hợp lệ.");}}
export async function installation(db:Db,owner:string,key:unknown){if(!uuid(key))throw new ApiError(400,"Invalid installation");const [row]=await db.list<Installation>("github_installations",{owner_id:eq(owner),id:eq(key),select,limit:"1"});if(!row||row.disabled_at)throw new ApiError(404,"GitHub connection not found or disabled");return row;}
export async function ghBudget(db:Db,owner:string){if(!await db.rpc("reserve_budget",{p_key:"production_github:"+owner,p_amount:1,p_limit:GITHUB_LIMITS.owner})||!await db.rpc("reserve_budget",{p_key:"production_github_global",p_amount:1,p_limit:GITHUB_LIMITS.global}))throw new ApiError(429,"Đã đạt ngân sách đọc GitHub trong ngày. Thử lại vào ngày mai.");}
export async function installationToken(env:Env,row:Installation,repo?:string){
 const c=config(env),now=Math.floor(Date.now()/1000),enc=(x:unknown)=>Buffer.from(JSON.stringify(x)).toString("base64url"),input=enc({alg:"RS256",typ:"JWT"})+"."+enc({iat:now-60,exp:now+540,iss:c.app});
 const jwt=input+"."+sign("RSA-SHA256",Buffer.from(input),createPrivateKey(c.key.replace(/\\n/g,"\n"))).toString("base64url");
 const result=await get("app/installations/"+id(row.installation_id)+"/access_tokens",jwt,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({permissions:{contents:"read",metadata:"read"},...(repo?{repositories:[repoName(repo).split("/")[1]]}:{})})});
 if(typeof result.token!=="string")throw new ApiError(502,"GitHub token unavailable");return result.token as string;
}
export async function sourceToken(db:Db,env:Env,owner:string,s:GitSource){if(s.mode==="github"){const row=await installation(db,owner,s.github_installation_id);if(repoName(s.repository).split("/")[0]!==row.account_login.toLowerCase())throw new ApiError(403,"Repository outside installation");await ghBudget(db,owner);return installationToken(env,row,s.repository);}if(s.mode==="public")return undefined;throw new ApiError(400,"Nguồn Runner chưa kết nối GitHub");}
export function scopedPath(s:GitSource,path:unknown,empty=false){const root=gitPath(s.root_path,true),p=gitPath(path,empty);if(root&&p!==root&&!p.startsWith(root+"/"))throw new ApiError(403,"Đường dẫn ngoài thư mục nguồn");return p;}
export const encodedPath=(p:string)=>p.split("/").map(encodeURIComponent).join("/");
export async function githubBrowse(db:Db,env:Env,owner:string,s:GitSource,action:string,args:Record<string,unknown>){
 await ghBudget(db,owner);const token=await sourceToken(db,env,owner,s),repo=repoName(s.repository),prefix="repos/"+repo+"/";
 if(action==="branches"){const rows=await get(prefix+"branches?per_page=30&page="+(page(args.page)+1),token);return (rows as unknown as any[]).map(x=>({name:x.name,sha:x.commit?.sha}));}
 const branch=gitPath(s.branch),data=await get(prefix+"branches/"+encodeURIComponent(branch),token),sha=data.commit?.sha,treeSha=data.commit?.commit?.tree?.sha;
 if(!/^[a-f0-9]{40}$/.test(sha)||!/^[a-f0-9]{40}$/.test(treeSha))throw new ApiError(502,"Invalid commit");
 if(args.commit_sha!==undefined&&args.commit_sha!==sha)throw new ApiError(409,"Branch đã đổi, tải lại danh sách file");
 const path=scopedPath(s,args.path??s.root_path,true);
 // Walk Git trees, not Contents symlinks/submodules; fail closed on truncation.
 let current=treeSha,entry:Record<string,any>|undefined;
 async function tree(hash:string){await ghBudget(db,owner);const result=await get(prefix+"git/trees/"+hash,token);if(result.truncated||!Array.isArray(result.tree))throw new ApiError(413,"Cây thư mục quá lớn");return result.tree as Record<string,any>[];}
 const parts=path?path.split("/"):[];
 if(parts.length>12)throw new ApiError(400,"Đường dẫn quá sâu");
 for(let i=0;i<parts.length;i++){entry=(await tree(current)).find(x=>x.path===parts[i]);if(!entry||!/^[a-f0-9]{40}$/.test(entry.sha))throw new ApiError(404,"File not found");if(i<parts.length-1&&entry.mode!=="040000")throw new ApiError(403,"Không theo liên kết Git");current=entry.sha;}
 if(action==="files"){if(entry&&entry.mode!=="040000")throw new ApiError(400,"Chọn thư mục");const rows=await tree(current),p=page(args.page);return {commit_sha:sha,items:rows.slice(p*30,p*30+30).map(x=>({name:x.path,path:(path?path+"/":"")+x.path,type:x.mode==="040000"?"dir":x.mode==="100644"||x.mode==="100755"?"file":"unsupported",size:x.size??0})),has_more:rows.length>(p+1)*30};}
 if(action==="read"){if(!entry||!["100644","100755"].includes(entry.mode)||!/\.(md|txt|json|srt|vtt|csv)$/i.test(path)||entry.size>12000)throw new ApiError(400,"Chỉ đọc file văn bản tối đa 12 KB (không theo liên kết)");await ghBudget(db,owner);const blob=await get(prefix+"git/blobs/"+current,token);if(blob.encoding!=="base64"||typeof blob.content!=="string"||blob.size>12000)throw new ApiError(400,"File không hợp lệ hoặc vượt 12 KB");const decoded=Buffer.from(blob.content,"base64");if(decoded.length>12000)throw new ApiError(413,"File quá lớn");return {commit_sha:sha,path,text:new TextDecoder("utf-8",{fatal:true}).decode(decoded)};}
 throw new ApiError(404,"Unknown GitHub action");
}
export async function githubApi(db:Db,env:Env,owner:string,r:Request,idValue?:string,action?:string){
 const url=new URL(r.url),own={owner_id:eq(owner)};
 if(r.method==="GET"&&!idValue)return {configured:!!(env.GITHUB_APP_ID&&env.GITHUB_APP_PRIVATE_KEY&&env.GITHUB_APP_CLIENT_ID&&env.GITHUB_APP_CLIENT_SECRET&&env.GITHUB_APP_SLUG),accounts:await db.list<Installation>("github_installations",{...own,select,limit:"100",order:"created_at.desc"})};
 // Explicit public lookup: no OAuth, no token, no write, no installation access.
 if(r.method==="GET"&&idValue==="public-repo"&&!action){
  const repo=repoName(url.searchParams.get("repository"));await ghBudget(db,owner);
  const row=await get("repos/"+repo);
  if(row.private!==false||typeof row.full_name!=="string"||repoName(row.full_name)!==repo||typeof row.default_branch!=="string")throw new ApiError(502,"Không xác minh được repository công khai.");
  return {name:row.full_name,branch:gitPath(row.default_branch),private:false};
 }
 if(r.method==="GET"&&idValue==="public-repos"&&!action){
  const login=url.searchParams.get("login")?.trim()||"";
  if(!/^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/.test(login))throw new ApiError(400,"Nhập tên tài khoản GitHub hợp lệ.");
  const p=page(url.searchParams.get("page")??0);await ghBudget(db,owner);
  const response=await ghFetch("users/"+encodeURIComponent(login)+"/repos?type=owner&sort=updated&per_page=30&page="+(p+1));
  let rows:unknown;try{rows=JSON.parse(await boundedText(response,500000));}catch(e){if(e instanceof ApiError)throw e;throw new ApiError(502,"GitHub trả JSON không hợp lệ.");}
  if(!Array.isArray(rows))throw new ApiError(502,"GitHub không trả danh sách repository.");
  return {items:rows.filter(x=>x&&x.private===false&&typeof x.full_name==="string"&&typeof x.default_branch==="string").flatMap(x=>{try{const name=repoName(x.full_name);if(name.split("/")[0]!==login.toLowerCase())return [];return [{name:x.full_name,branch:gitPath(x.default_branch),private:false}];}catch{return [];}}),has_more:/rel="next"/.test(response.headers.get("link")||"")};
 }
 // Authenticated owner can inspect a selected repository before creating a production source.
 // The installation token is always narrowed to that repository. Anonymous discovery never gets a token.
 if(r.method==="GET"&&(idValue==="public-preview"||uuid(idValue))&&["files","read","branches"].includes(action||"")){
  const repository=repoName(url.searchParams.get("repository")),branch=gitPath(url.searchParams.get("branch")||"main");
  return githubBrowse(db,env,owner,{repository,branch,root_path:"",mode:idValue==="public-preview"?"public":"github",github_installation_id:idValue==="public-preview"?null:idValue},action!,{path:url.searchParams.get("path")||"",page:url.searchParams.get("page")||"0",...(url.searchParams.has("commit_sha")?{commit_sha:url.searchParams.get("commit_sha")}:{})});
 }
 if(r.method==="POST"&&idValue==="start"){
  const c=config(env);await ghBudget(db,owner);const state=crypto.randomUUID()+crypto.randomUUID();
  await db.insert("github_connect_states",{owner_id:owner,state_hash:await digest(state),expires_at:new Date(Date.now()+600000).toISOString()});
  return {install_url:"https://github.com/apps/"+encodeURIComponent(c.slug)+"/installations/new",authorize_url:"https://github.com/login/oauth/authorize?"+new URLSearchParams({client_id:c.client,state,redirect_uri:new URL("/api/v2/github/callback",env.APP_URL).href,prompt:"select_account"})};
 }
 if(r.method==="GET"&&idValue==="callback"){
  const c=config(env),state=url.searchParams.get("state"),code=url.searchParams.get("code");
  if(!state||!code||!await db.rpc("consume_github_connect",{p_owner:owner,p_hash:await digest(state)}))throw new ApiError(403,"Invalid GitHub state");
  // Never repeat a code exchange. State was consumed before the request.
  await ghBudget(db,owner);
  const res=await githubTransport("https://github.com/login/oauth/access_token",{method:"POST",headers:{Accept:"application/json","Cache-Control":"no-store","Content-Type":"application/x-www-form-urlencoded","User-Agent":jsonHeaders["User-Agent"]},body:new URLSearchParams({client_id:c.client,client_secret:c.secret,code,redirect_uri:new URL("/api/v2/github/callback",env.APP_URL).href}).toString()},"đổi mã OAuth");
  let data:Record<string,unknown>;try{data=object(JSON.parse(await boundedText(res,16000)));}catch{throw new ApiError(502,"GitHub · đổi mã OAuth: HTTP "+res.status+", phản hồi không hợp lệ. Bắt đầu kết nối lại.");}
  if(!res.ok||typeof data.access_token!=="string"){
   const reason=data.error==="incorrect_client_credentials"?"Kiểm tra Client ID và Client Secret trên Worker.":data.error==="redirect_uri_mismatch"?"Kiểm tra URL callback trong GitHub App.":data.error==="bad_verification_code"?"Mã hết hạn hoặc đã dùng; bắt đầu kết nối lại.":"GitHub không cấp token. Bắt đầu kết nối lại.";
   throw new ApiError(403,"GitHub · đổi mã OAuth: "+reason);
  }
  await ghBudget(db,owner);const user=await get("user",data.access_token);
  if(!Number.isSafeInteger(user.id)||typeof user.login!=="string")throw new ApiError(502,"GitHub không xác nhận được danh tính.");
  await ghBudget(db,owner);const rows=await get("user/installations?per_page=100",data.access_token);
  if(!Array.isArray(rows.installations))throw new ApiError(502,"GitHub không trả danh sách installation hợp lệ.");
  let count=0;for(const item of rows.installations??[]){if(!item||item.app_id!==Number(c.app)||item.suspended_at||typeof item.account?.login!=="string")continue;
   // Only link personal installations owned by the authorizing GitHub identity. Org support requires verified admin membership.
   if(item.account.type==="User"&&item.account.id!==user.id)continue;
   if(item.account.type==="Organization"){try{await ghBudget(db,owner);const m=await get("user/memberships/orgs/"+encodeURIComponent(item.account.login),data.access_token);if(m.state!=="active"||m.role!=="admin")continue;}catch{continue;}}
   if(!["User","Organization"].includes(item.account.type))continue;
   await db.insert("github_installations",{owner_id:owner,installation_id:id(item.id),account_login:item.account.login,account_type:item.account.type,disabled_at:null},"owner_id,installation_id");count++;
  }
  return Response.redirect(new URL("/dashboard?github_connected="+count,env.APP_URL),303);
 }
 if(r.method==="DELETE"&&uuid(idValue)&&!action){await installation(db,owner,idValue);await db.patch("github_installations",{...own,id:eq(idValue)},{disabled_at:new Date().toISOString()});return {ok:true};}
 if(r.method==="GET"&&action==="repos"){
  const row=await installation(db,owner,idValue);await ghBudget(db,owner);const token=await installationToken(env,row);await ghBudget(db,owner);
  const p=page(url.searchParams.get("page")??0),result=await get("installation/repositories?per_page=30&page="+(p+1),token);return {items:(result.repositories??[]).map((x:any)=>({name:x.full_name,branch:x.default_branch,private:x.private})),has_more:(p+1)*30<result.total_count};
 }
 throw new ApiError(404,"Unknown GitHub endpoint");
}
