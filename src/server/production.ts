import {ApiError,Db,eq} from "../core/db.ts";
import {githubPreview} from "./github-preview.ts";
import {githubBrowse,sourceToken,ghFetch,ghBudget,encodedPath} from "./github.ts";
import type {Env} from "../core/types.ts";
import {digest} from "../core/crypto.ts";
import {field,gitPath,object,parsePackage,repoName,revision,uuid} from "../core/production.ts";
export type Source={id:string;channel_id:string;repository:string;branch:string;root_path:string;mode:"public"|"runner"|"github";github_installation_id?:string|null;brief:string;created_at:string};
export type Task={id:string;source_id:string;title:string;status:string;revision:number;package:Record<string,unknown>;feedback:string;created_at:string;updated_at:string};
const own=(owner:string)=>({owner_id:eq(owner)});
const sourceFields="id,channel_id,repository,branch,root_path,mode,brief,created_at,github_installation_id";
const taskFields="id,source_id,title,status,revision,package,feedback,created_at,updated_at";
const taskSummary="id,source_id,title,status,revision,feedback,created_at,updated_at";
export async function sourceById(db:Db,owner:string,id:unknown){
 if(!uuid(id))throw new ApiError(400,"Invalid source ID");
 const [s]=await db.list<Source>("content_sources",{...own(owner),id:eq(id),select:sourceFields,limit:"1"});
 if(!s)throw new ApiError(404,"Không tìm thấy nguồn");
 return s;
}
export async function budget(db:Db,owner:string,kind="write"){
 const limit=kind==="github"?20:100;
 if(!await db.rpc<boolean>("reserve_budget",{p_key:"production_"+kind+":"+owner,p_amount:1,p_limit:limit}))throw new ApiError(429,"Đã đạt ngân sách nội bộ");
 if(kind==="github"&&!await db.rpc<boolean>("reserve_budget",{p_key:"production_github_global",p_amount:1,p_limit:40}))throw new ApiError(429,"GitHub budget exhausted");
 if(kind==="write"){
  const usage=await db.rpc<{database_bytes:number}>("resource_usage");
  if(usage.database_bytes>425000000)throw new ApiError(429,"Database budget reached");
 }
}
async function readText(r:Request|Response,max:number){
 const reader=r.body?.getReader();if(!reader)throw new ApiError(400,"Missing body");
 let bytes=0,out="";const decoder=new TextDecoder("utf-8",{fatal:true});
 try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>max){await reader.cancel();throw new ApiError(413,"Body quá lớn");}out+=decoder.decode(value,{stream:true});}return out+decoder.decode();}finally{reader.releaseLock();}
}
async function body(r:Request){try{return object(JSON.parse(await readText(r,20000)));}catch(e){if(e instanceof ApiError)throw e;throw new ApiError(400,"JSON không hợp lệ");}}
async function github(path:string,accept="application/vnd.github+json",token?:string){
 const r=await ghFetch("repos/"+path,token,{},accept);
 if(!r.ok)throw new ApiError(r.status===404?404:r.status===403||r.status===429?429:502,"GitHub không truy cập được ("+r.status+"). Repo private dùng Runner.");
 return readText(r,accept.includes("raw")?12000:64000);
}
export async function resolveCommit(s:Source,token?:string){
 if(s.mode!=="public"&&s.mode!=="github")throw new ApiError(400,"Nguồn Runner không gọi GitHub từ cloud");
 // Never use user-supplied absolute URL, arbitrary hosts, credentials or redirects.
 const repo=repoName(s.repository),branch=gitPath(s.branch);
 const data=object(JSON.parse(await github(repo+"/branches/"+encodeURIComponent(branch),undefined,token)));
 const sha=object(data.commit).sha;
 if(typeof sha!=="string"||!/^[a-f0-9]{40}$/.test(sha))throw new ApiError(502,"GitHub commit không hợp lệ");
 return sha;
}
export async function importMarkdown(s:Source,pathValue:unknown,token?:string){
 const path=gitPath(pathValue),root=gitPath(s.root_path,true);
 if(!path.endsWith(".md")||(root&&!(path.startsWith(root+"/"))))throw new ApiError(400,"Chỉ nhận Markdown trong thư mục nguồn");
 const commit_sha=await resolveCommit(s,token);
 const markdown=await github(repoName(s.repository)+"/contents/"+path.split("/").map(encodeURIComponent).join("/")+"?ref="+commit_sha,"application/vnd.github.raw+json",token);
 return {markdown,commit_sha,source_path:path};
}
export async function transition(db:Db,owner:string,id:unknown,rev:unknown,action:string,actor:"human"|"runner",source:string|null,pkg:unknown=null,feedback=""){
 if(!uuid(id))throw new ApiError(400,"Invalid task ID");
 const version=revision(rev);
 const p=action==="submit"?parsePackage(pkg):null;
 if(action==="approve"&&actor==="human"){
  const [task]=await db.list<Task>("production_tasks",{...own(owner),id:eq(id),select:taskFields,limit:"1"});
  if(!task||task.revision!==version||task.status!=="review")throw new ApiError(409,"Phiên bản đã thay đổi, tải lại");
  if(task.package.ai_disclosure==="review_required")throw new ApiError(409,"Xác nhận khai báo AI trong bản chỉnh sửa trước khi duyệt");
 }
 await budget(db,owner);
 const result=await db.rpc<Task|null>("production_transition",{p_owner:owner,p_task:id,p_revision:version,p_action:action,p_actor:actor,p_source:source,p_package:p,p_feedback:feedback});
 if(!result)throw new ApiError(409,"Trạng thái hoặc phiên bản đã thay đổi; không thể thực hiện");
 return result;
}
async function createTask(db:Db,owner:string,source:Source,title:unknown,pkg:object={}){
 const name=field(title,160);
 await budget(db,owner);
 return (await db.insert<Task>("production_tasks",{owner_id:owner,source_id:source.id,title:name,package:pkg}))[0];
}
export async function issueRunner(db:Db,owner:string,s:Source,labelValue:unknown){
 const label=field(labelValue,60),token="ytbp_"+Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");
 const [key]=await db.rpc<{id:string;label:string;expires_at:string}[]>("issue_production_key",{p_owner:owner,p_source:s.id,p_hash:await digest(token),p_label:"Sản xuất: "+label});
 if(!key)throw new ApiError(429,"Không thể tạo khóa; tối đa 5 khóa MCP đang hoạt động");
 return {...key,token};
}
export async function authenticateRunner(db:Db,request:Request){
 const token=request.headers.get("authorization")?.match(/^Bearer (ytbp_[a-f0-9]{64})$/)?.[1];
 if(!token)throw new ApiError(401,"Invalid production key");
 const [row]=await db.rpc<{owner_id:string;source_id:string;limited:boolean}[]>("consume_production_key",{p_hash:await digest(token)});
 if(!row)throw new ApiError(401,"Invalid production key");
 if(row.limited)throw new ApiError(429,"Daily MCP budget exhausted");
 return {owner:row.owner_id,source:row.source_id};
}
export async function productionApi(db:Db,owner:string,r:Request,id?:string,action?:string,extra?:string,env:Env={}){
 if(id==="sources"){
  if(r.method==="GET"&&!action)return db.list<Source>("content_sources",{...own(owner),select:sourceFields,order:"created_at.desc,id",limit:"100"});
  if(r.method==="POST"&&!action){
   const b=await body(r);
   if(!uuid(b.channel_id)||!(await db.list("channels",{...own(owner),id:eq(b.channel_id),select:"id",limit:"1"})).length)throw new ApiError(404,"Kênh không tồn tại");
   const mode=b.mode;if(mode!=="runner"&&mode!=="public"&&mode!=="github")throw new ApiError(400,"Invalid source mode");
   const s={repository:repoName(b.repository),branch:gitPath(b.branch),root_path:gitPath(b.root_path??"",true),brief:field(b.brief,2000,false),mode,channel_id:b.channel_id,github_installation_id:mode==="github"?b.github_installation_id:null};
   if(mode!=="runner"){await ghBudget(db,owner);await resolveCommit(s as Source,await sourceToken(db,env,owner,s as Source));}
   await budget(db,owner);
   return (await db.insert<Source>("content_sources",{...s,owner_id:owner}))[0];
  }
  if(action&&r.method==="GET"&&extra&&["branches","files","read"].includes(extra)){const s=await sourceById(db,owner,action);return githubBrowse(db,env,owner,s,extra,Object.fromEntries(new URL(r.url).searchParams));}
  if(action&&r.method==="POST"){
   const s=await sourceById(db,owner,action);
   if(extra==="key"){const b=await body(r);return issueRunner(db,owner,s,b.label);}
   if(extra==="verify"){await ghBudget(db,owner);return {commit_sha:await resolveCommit(s,await sourceToken(db,env,owner,s))};}
   if(extra==="connect"){const b=await body(r);const next={...s,mode:"github" as const,github_installation_id:b.github_installation_id as string};await ghBudget(db,owner);await resolveCommit(next,await sourceToken(db,env,owner,next));await budget(db,owner);return (await db.patch<Source>("content_sources",{...own(owner),id:eq(s.id)},{mode:"github",github_installation_id:next.github_installation_id}))[0];}
   if(extra==="import"){const b=await body(r);await budget(db,owner,"github");await budget(db,owner,"github");const doc=await githubBrowse(db,env,owner,s,"read",{path:b.path}) as {text:string;commit_sha:string;path:string};return createTask(db,owner,s,b.title,{markdown:doc.text,commit_sha:doc.commit_sha,source_path:doc.path});}
  }
 }
 if(id==="tasks"){
  if(r.method==="GET"&&!action){
   const q=new URL(r.url).searchParams,offset=Number(q.get("offset")||0),status=q.get("status"),source=q.get("source");
   if(!Number.isSafeInteger(offset)||offset<0||offset>5000||(source&&!uuid(source))||(status&&!["idea","producing","review","changes_requested","approved","rejected"].includes(status)))throw new ApiError(400,"Invalid filter");
   const rows=await db.list<Task>("production_tasks",{...own(owner),select:taskSummary,order:"updated_at.desc,id",limit:"31",offset:String(offset),...(status?{status:eq(status)}:{}),...(source?{source_id:eq(source)}:{})});
   return {items:rows.slice(0,30),hasMore:rows.length>30};
  }
  if(r.method==="POST"&&!action){const b=await body(r);return createTask(db,owner,await sourceById(db,owner,b.source_id),b.title);}
  if(action&&uuid(action)){
   if(r.method==="GET"&&extra&&["video","thumbnail"].includes(extra)){const [task]=await db.list<Task>("production_tasks",{...own(owner),id:eq(action),select:taskFields,limit:"1"});if(!task)throw new ApiError(404,"Không tìm thấy video");return githubPreview(db,env,owner,await sourceById(db,owner,task.source_id),task,extra,r);}
   if(r.method==="GET"&&!extra){
    const [task]=await db.list<Task>("production_tasks",{...own(owner),id:eq(action),select:taskFields,limit:"1"});
    if(!task)throw new ApiError(404,"Không tìm thấy video");
    const events=await db.list("production_events",{...own(owner),task_id:eq(task.id),select:"revision,action,actor,feedback,created_at",order:"created_at.desc",limit:"30"});return {task,events};
   }
   if(r.method==="POST"&&extra&&["start","submit","approve","changes","reject"].includes(extra)){
    const b=await body(r);
    if(extra==="approve"){
     const [task]=await db.list<Task>("production_tasks",{...own(owner),id:eq(action),select:taskFields,limit:"1"});
     if(b.confirmed!==true||!task||b.revision!==task.revision||typeof b.verified_sha256!=="string"||b.verified_sha256!==task.package.video_sha256||(task.package.thumbnail_sha256&&b.verified_thumbnail_sha256!==task.package.thumbnail_sha256))throw new ApiError(409,"Cần xác nhận đúng hash video/thumbnail và phiên bản");
    }
    return transition(db,owner,action,b.revision,extra,"human",null,b.package,field(b.feedback,2000,false));
   }
  }
 }
 throw new ApiError(404,"Production endpoint not found");
}
export async function runnerTool(db:Db,owner:string,source:string,name:unknown,input:unknown,env:Env={}){
 const a=object(input??{});
 const s=await sourceById(db,owner,source);
 if(name==="get_content_source")return s;
 if(name==="list_repository_branches")return githubBrowse(db,env,owner,s,"branches",a);
 if(name==="list_repository_files")return githubBrowse(db,env,owner,s,"files",a);
 if(name==="read_repository_file")return githubBrowse(db,env,owner,s,"read",a);
 if(name==="get_production_tasks"){
  const page=a.page??0;if(!Number.isInteger(page)||Number(page)<0||Number(page)>99)throw new ApiError(400,"Invalid page");
  const rows=await db.list<Task>("production_tasks",{...own(owner),source_id:eq(source),status:"in.(idea,producing,changes_requested)",select:taskFields,order:"updated_at.desc,id",limit:"6",offset:String(Number(page)*5)});
  return {items:rows.slice(0,5),next_page:rows.length>5?Number(page)+1:null};
 }
 if(name==="get_review_feedback"){
  if(!uuid(a.task_id))throw new ApiError(400,"Invalid task ID");
  const [task]=await db.list<Task>("production_tasks",{...own(owner),source_id:eq(source),id:eq(a.task_id),select:"id,title,status,revision,feedback",limit:"1"});
  if(!task)throw new ApiError(404,"Task not found");return task;
 }
 if(name==="report_production_status")return transition(db,owner,a.task_id,a.revision,"start","runner",source);
 if(name==="submit_production_package")return transition(db,owner,a.task_id,a.revision,"submit","runner",source,a.package);
 throw new ApiError(400,"Unknown production tool");
}
