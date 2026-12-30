import { required, type Env } from "../core/types.ts";
import { ApiError, Db, eq } from "../core/db.ts";
import { reserve, STORAGE_LIMITS } from "../core/quota.ts";
import { digest } from "../core/crypto.ts";
type Provider=keyof typeof STORAGE_LIMITS;
const encoder=new TextEncoder();
const hex=(b:ArrayBuffer)=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,"0")).join("");
async function hmac(k:Uint8Array,s:string){return new Uint8Array(await crypto.subtle.sign("HMAC",await crypto.subtle.importKey("raw",new Uint8Array(k),{name:"HMAC",hash:"SHA-256"},false,["sign"]),encoder.encode(s)));}
// Minimal AWS SigV4 for private R2 objects, no public bucket URLs. Dedicated credentials only.
async function r2(env:Env,method:string,key:string,body?:ArrayBuffer,mime?:string){
 const account=required(env,"R2_ACCOUNT_ID"),bucket=required(env,"R2_BUCKET");
 if(!/^[a-z0-9-]+$/.test(bucket)||!(/^[a-f0-9]+$/i).test(account))throw new Error("Invalid R2 configuration");
 const host=account+".r2.cloudflarestorage.com";
 const path="/"+bucket+"/"+key.split("/").map(encodeURIComponent).join("/");
 const now=new Date().toISOString().replace(/[:-]|\.\d{3}/g,"");const date=now.slice(0,8);
 const payload=body?hex(await crypto.subtle.digest("SHA-256",body)):await digest("");
 const signed="host;x-amz-content-sha256;x-amz-date";
 const canonical=[method,path,"","host:"+host+"\nx-amz-content-sha256:"+payload+"\nx-amz-date:"+now+"\n",signed,payload].join("\n");
 const scope=date+"/auto/s3/aws4_request";
 const stringToSign="AWS4-HMAC-SHA256\n"+now+"\n"+scope+"\n"+await digest(canonical);
 const k=await hmac(await hmac(await hmac(await hmac(encoder.encode("AWS4"+required(env,"R2_SECRET_ACCESS_KEY")),date),"auto"),"s3"),"aws4_request");
 const signature=hex((await hmac(k,stringToSign)).buffer as ArrayBuffer);
 return fetch("https://"+host+path,{method,body,headers:{"x-amz-content-sha256":payload,"x-amz-date":now,authorization:"AWS4-HMAC-SHA256 Credential="+required(env,"R2_ACCESS_KEY_ID")+"/"+scope+", SignedHeaders="+signed+", Signature="+signature,...(mime?{"content-type":mime}:{})}});
}
const imageAuth=(env:Env)=>"Basic "+btoa(required(env,"IMAGEKIT_PRIVATE_KEY")+":");
export async function uploadMedia(env:Env,db:Db,owner:string,form:FormData){
 const file=form.get("file"),provider=form.get("provider") as Provider;
 if(!(file instanceof File)||!(provider in STORAGE_LIMITS))throw new ApiError(400,"Chọn file và nơi lưu trữ");
 if(file.size<=0||file.size>8*1024*1024)throw new ApiError(400,"Giới hạn upload qua web: 8 MiB. File lớn dùng quy trình local.");
 if(provider==="r2"&&env.ENABLE_R2!=="true")throw new ApiError(403,"R2 bị khóa trong Zero Cost Mode. Chỉ bật khi bạn chấp nhận rủi ro phí vượt hạn mức.");
 if(provider==="imagekit"&&!/^image\/(jpeg|png|webp|gif|avif)$/.test(file.type))throw new ApiError(400,"ImageKit chỉ nhận ảnh trong chế độ miễn phí");
 const name=file.name.replace(/[^a-zA-Z0-9._-]/g,"_").slice(-100)||"asset";
 const key=owner+"/"+crypto.randomUUID()+"/"+name;
 const asset=await db.rpc<string|null>("reserve_media",{p_owner:owner,p_provider:provider,p_key:key,p_name:name,p_size:file.size,p_mime:file.type||"application/octet-stream",p_cap:STORAGE_LIMITS[provider]});
 if(!asset)throw new ApiError(429,"Đã đạt ngân sách lưu trữ nội bộ");
 try {
  let provider_id:string|null=null,url:string|null=null;
  if(provider==="r2"){
   await reserve(db,"r2_write");
   const res=await r2(env,"PUT",key,await file.arrayBuffer(),file.type);
   if(!res.ok)throw new ApiError(502,"R2 upload failed");
  }else if(provider==="imagekit"){
   const f=new FormData(); f.set("file",file);f.set("fileName",name);f.set("folder","/ytb-manager/"+owner+"/"+key.split("/")[1]);f.set("useUniqueFileName","false");f.set("isPrivateFile","true");
   const res=await fetch("https://upload.imagekit.io/api/v1/files/upload",{method:"POST",headers:{authorization:imageAuth(env)},body:f});
   if(!res.ok)throw new ApiError(502,"ImageKit upload failed");
   const data=await res.json() as {fileId:string;url:string};provider_id=data.fileId;url=data.url;
  }else{
   const secret=required(env,"SUPABASE_SERVICE_ROLE_KEY");
   const res=await fetch(required(env,"SUPABASE_URL")+"/storage/v1/object/media/"+key,{method:"POST",headers:{authorization:"Bearer "+secret,apikey:secret,"content-type":file.type||"application/octet-stream","x-upsert":"false"},body:file});
   if(!res.ok)throw new ApiError(502,"Supabase Storage upload failed");
  }
  await db.patch("media_assets",{id:eq(asset)},{status:"ready",provider_id,url});return {id:asset};
 }catch(e){
  // Retain reservation if external outcome uncertain; manual reconciliation required.
  console.error("Media upload not confirmed",asset);
  throw e;
 }
}
type Asset={id:string;provider:Provider;object_key:string;provider_id?:string;name:string;mime_type:string;status:string};
export async function removeMedia(env:Env,db:Db,owner:string,id:string){
 const [asset]=await db.list<Asset>("media_assets",{id:eq(id),owner_id:eq(owner),select:"*"});if(!asset)throw new ApiError(404,"File not found");
 if(asset.status!=="ready")throw new ApiError(409,"File chưa xác nhận; kiểm tra trên provider trước khi giải phóng reservation");
 let res:Response;
 if(asset.provider==="r2"){await reserve(db,"r2_write");res=await r2(env,"DELETE",asset.object_key);}
 else if(asset.provider==="imagekit"){if(!asset.provider_id)throw new ApiError(409,"Missing provider ID");res=await fetch("https://api.imagekit.io/v1/files/"+encodeURIComponent(asset.provider_id),{method:"DELETE",headers:{authorization:imageAuth(env)}});}
 else{const secret=required(env,"SUPABASE_SERVICE_ROLE_KEY");res=await fetch(required(env,"SUPABASE_URL")+"/storage/v1/object/media/"+asset.object_key,{method:"DELETE",headers:{authorization:"Bearer "+secret,apikey:secret}});}
 if(!res.ok&&res.status!==404)throw new ApiError(502,"Không xóa được file từ dịch vụ lưu trữ");
 await db.remove("media_assets",{id:eq(id),owner_id:eq(owner)});
}
