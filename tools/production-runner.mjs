// Local bridge; never sends video bytes, GitHub secrets, or deletes files.
// Node 24+. Token only in environment; endpoint HTTPS or loopback HTTP.
import {createHash} from "node:crypto";
import {createReadStream} from "node:fs";
import {readFile,stat} from "node:fs/promises";
import {basename,resolve,dirname} from "node:path";
import {execFileSync} from "node:child_process";
const token=process.env.YTB_PRODUCTION_TOKEN,endpoint=process.env.YTB_MCP_URL;
if(!token||!/^ytbp_[a-f0-9]{64}$/.test(token)||!endpoint)throw Error("Set YTB_PRODUCTION_TOKEN and YTB_MCP_URL in the environment");
const url=new URL(endpoint);
if((url.protocol!=="https:"&&!(url.protocol==="http:"&&["localhost","127.0.0.1"].includes(url.hostname)))||url.pathname!=="/api/mcp"||url.username||url.password||url.search||url.hash)throw Error("Invalid MCP endpoint");
async function call(name,args={}){
 const res=await fetch(url,{method:"POST",redirect:"error",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({jsonrpc:"2.0",id:1,method:"tools/call",params:{name,arguments:args}}),signal:AbortSignal.timeout(25000)});
 if(!res.ok)throw Error("MCP HTTP "+res.status);
 const r=await res.json();
 if(r.error||r.result?.isError)throw Error(r.error?.message||r.result?.content?.[0]?.text||"MCP error");
 return JSON.parse(r.result.content[0].text);
}
async function hash(file){const h=createHash("sha256");for await(const chunk of createReadStream(file))h.update(chunk);return h.digest("hex");}
const [command,task,rev,file]=process.argv.slice(2);
let result;
if(command==="source")result=await call("get_content_source");
else if(command==="list")result=await call("get_production_tasks",{page:Number(task||0)});
else if(command==="feedback")result=await call("get_review_feedback",{task_id:task});
else if(command==="start")result=await call("report_production_status",{task_id:task,revision:Number(rev)});
else if(command==="submit"){
 if(!file)throw Error("submit TASK_ID REVISION /path/to/package.json");
 const manifest=resolve(file),dir=dirname(manifest),data=JSON.parse(await readFile(manifest,"utf8"));
 const {video_file,script_file,thumbnail_file,...pkg}=data;
 const video=resolve(dir,video_file),videoStat=await stat(video);
 if(!videoStat.isFile()||!video.toLowerCase().endsWith(".mp4"))throw Error("MP4 required");
 if(script_file){const script=resolve(dir,script_file);if((await stat(script)).size>24000)throw Error("Script file too large; summarize before review");pkg.script=await readFile(script,"utf8");}
 pkg.video_name=basename(video);pkg.video_bytes=videoStat.size;pkg.video_sha256=await hash(video);
 if(thumbnail_file)pkg.thumbnail_sha256=await hash(resolve(dir,thumbnail_file));
 pkg.commit_sha=execFileSync("git",["rev-parse","HEAD"],{cwd:dir,encoding:"utf8"}).trim();
 result=await call("submit_production_package",{task_id:task,revision:Number(rev),package:pkg});
}else throw Error("Commands: source | list [page] | feedback TASK | start TASK REV | submit TASK REV package.json");
console.log(JSON.stringify(result,null,2));
