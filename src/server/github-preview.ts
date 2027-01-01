import {ApiError,Db} from "../core/db.ts";
import type {Env} from "../core/types.ts";
import {gitPath,repoName} from "../core/production.ts";
import {encodedPath,ghBudget,ghFetch,sourceToken} from "./github.ts";
import type {Source,Task} from "./production.ts";
export function mediaLocation(task:Task,kind:string){
 const p=task.package,sha=p.commit_sha;
 if(typeof sha!=="string"||!/^[a-f0-9]{40}$/.test(sha))throw new ApiError(400,"Thiếu commit cố định");
 const video=kind==="video";if(!video&&kind!=="thumbnail")throw new ApiError(400,"Invalid media");
 const hash=video?p.video_sha256:p.thumbnail_sha256;if(typeof hash!=="string"||!/^[a-f0-9]{64}$/.test(hash))throw new ApiError(400,"Thiếu SHA-256");
 const path=gitPath(video?p.video_path||p.video_name:p.thumbnail_path||("anh-bia-"+String(p.video_name).replace(/\.mp4$/i,".jpg")));
 if(video?!/\.mp4$/i.test(path):!/\.(jpg|jpeg|png|webp)$/i.test(path))throw new ApiError(400,"Invalid media path");
 const max=video?100*1024*1024:8*1024*1024;
 if(video&&(typeof p.video_bytes!=="number"||p.video_bytes>max||p.video_bytes<1))throw new ApiError(413,"Preview GitHub hỗ trợ MP4 tối đa 100 MiB; dùng Runner/local nếu lớn hơn");
 return {sha,path,hash,max,bytes:video?p.video_bytes as number:undefined,type:video?"video/mp4":/\.png$/i.test(path)?"image/png":/\.webp$/i.test(path)?"image/webp":"image/jpeg"};
}
export async function githubPreview(db:Db,env:Env,owner:string,source:Source,task:Task,kind:string,request:Request){
 const rev=new URL(request.url).searchParams.get("revision");if(rev!==String(task.revision))throw new ApiError(409,"Phiên bản đã đổi");
 const m=mediaLocation(task,kind),repo=repoName(source.repository);
 const range=request.headers.get("range");if(range&&!/^bytes=(?:\d+-\d*|-\d+)$/.test(range))throw new ApiError(416,"Invalid range");
 await ghBudget(db,owner);
 const headers:Record<string,string>=range?{Range:range}:{};
 let upstream:Response;
 if(source.mode==="github"){
  const token=await sourceToken(db,env,owner,source);
  upstream=await ghFetch("repos/"+repo+"/contents/"+encodedPath(m.path)+"?ref="+m.sha,token,{headers},"application/vnd.github.raw+json");
 }else{
  // Public fallback for legacy Runner packages; no credentials and fixed GitHub host/commit.
  try{upstream=await fetch("https://raw.githubusercontent.com/"+repo+"/"+m.sha+"/"+encodedPath(m.path),{headers,cache:"no-store",redirect:"manual",signal:AbortSignal.timeout(15000)});}catch{throw new ApiError(502,"Không đọc được video GitHub");}
  if(!upstream.ok)throw new ApiError(upstream.status===404?404:502,"Không tìm thấy file GitHub; kết nối GitHub App cho repo riêng tư");
 }
 const length=Number(upstream.headers.get("content-length")),contentRange=upstream.headers.get("content-range");
 const total=upstream.status===206&&contentRange?Number(contentRange.split("/")[1]):length;
 if(![200,206].includes(upstream.status)||!upstream.body||!Number.isSafeInteger(total)||total<1||total>m.max||(m.bytes!==undefined&&total!==m.bytes)){await upstream.body?.cancel();throw new ApiError(409,"Kích thước file GitHub không khớp hồ sơ hoặc vượt giới hạn");}
 const outputHeaders=new Headers({"Content-Type":m.type,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin","Content-Disposition":"inline"});
 for(const h of ["content-length","content-range","accept-ranges"]){const v=upstream.headers.get(h);if(v)outputHeaders.set(h,v);}
 return new Response(upstream.body,{status:upstream.status,headers:outputHeaders});
}
