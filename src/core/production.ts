import {ApiError} from "./db.ts";
export const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export const object=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=="object"||Array.isArray(v))throw new ApiError(400,"Expected object");return v as Record<string,unknown>;};
export function field(v:unknown,max:number,required=true):string{
 if(v===undefined&&!required)return "";
 if(typeof v!=="string"||v.length>max||(required&&!v.trim()))throw new ApiError(400,"Invalid text field");
 return v.trim();
}
export function repoName(v:unknown){
 const s=field(v,200).replace(/^https:\/\/github\.com\//i,"").replace(/\.git$/,"").replace(/\/$/,"");
 if(!/^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}\/[a-zA-Z0-9_.-]{1,100}$/.test(s)||s.split("/").some(x=>x==="."||x===".."))throw new ApiError(400,"Repository phải là owner/repo trên GitHub");
 return s.toLowerCase();
}
export function gitPath(v:unknown,empty=false){
 const s=field(v,240,!empty);
 if(!s&&empty)return "";
 if(!/^[a-zA-Z0-9_.\-/]+$/.test(s)||s.split("/").some(x=>!x||x==="."||x===".."))throw new ApiError(400,"Đường dẫn Git không hợp lệ");
 return s;
}
export function revision(v:unknown){if(typeof v!=="number"||!Number.isSafeInteger(v)||v<1||v>1000000)throw new ApiError(400,"Invalid revision");return v;}
export type ProductionPackage={script:string;title:string;description:string;tags:string;thumbnail:string;video_name:string;video_path:string;thumbnail_path:string;video_sha256:string;video_bytes:number;commit_sha:string;artifact_run:string;thumbnail_sha256:string;quality_notes:string;audience:string;privacy:string;ai_disclosure:string};
export function parsePackage(value:unknown):ProductionPackage{
 const p=object(value);
 const digest=(v:unknown,optional=false)=>{const s=field(v,64,!optional);if(s&&!/^[a-f0-9]{64}$/.test(s))throw new ApiError(400,"SHA-256 không hợp lệ");return s;};
 const video_name=field(p.video_name,160);
 if(!/^[^/\\\x00-\x1f]+\.mp4$/i.test(video_name))throw new ApiError(400,"Cần tên file MP4, không dùng URL hoặc đường dẫn");
 if(typeof p.video_bytes!=="number"||!Number.isSafeInteger(p.video_bytes)||p.video_bytes<1||p.video_bytes>5*1024**3)throw new ApiError(400,"Invalid video size");
 const commit_sha=field(p.commit_sha,40);
 if(!/^[a-f0-9]{40}$/.test(commit_sha))throw new ApiError(400,"Cần commit SHA cố định");
 const artifact_run=field(p.artifact_run,20,false);
 if(artifact_run&&!/^\d+$/.test(artifact_run))throw new ApiError(400,"Invalid GitHub Actions run ID");
 const audience=field(p.audience,30),privacy=field(p.privacy,20),ai_disclosure=field(p.ai_disclosure,20);
 if(!["made_for_kids","not_made_for_kids"].includes(audience)||!["private","unlisted","public"].includes(privacy)||!["yes","no","review_required"].includes(ai_disclosure))throw new ApiError(400,"Cần thiết lập đối tượng, quyền riêng tư và khai báo AI");
 const video_path=gitPath(p.video_path??"",true),thumbnail_path=gitPath(p.thumbnail_path??"",true);
 if(video_path&&(!video_path.endsWith(".mp4")||video_path.split("/").at(-1)!==video_name)||thumbnail_path&&!/\.(jpg|jpeg|png|webp)$/i.test(thumbnail_path))throw new ApiError(400,"Invalid artifact path");
 const result={video_path,thumbnail_path,script:field(p.script,6000),title:field(p.title,100),description:field(p.description,3500),tags:field(p.tags,500,false),thumbnail:field(p.thumbnail,500,false),video_name,video_sha256:digest(p.video_sha256),video_bytes:p.video_bytes,commit_sha,artifact_run,thumbnail_sha256:digest(p.thumbnail_sha256,true),quality_notes:field(p.quality_notes,2000),audience,privacy,ai_disclosure};
 if(new TextEncoder().encode(JSON.stringify(result)).length>14000)throw new ApiError(413,"Package vượt 14 KiB");
 return result;
}
