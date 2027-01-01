import { ApiError } from "../core/db.ts";
import { required, type Env } from "../core/types.ts";
const cookie=(r:Request,name:string)=>r.headers.get("cookie")?.split(";").map(s=>s.trim()).find(s=>s.startsWith(name+"="))?.slice(name.length+1);
type AuthResult={access_token:string;refresh_token:string;expires_in:number;user:{id:string;email?:string}};
function authHeaders(env:Env){return {apikey:env.SUPABASE_PUBLISHABLE_KEY||required(env,"SUPABASE_ANON_KEY"),"content-type":"application/json"};}
// Authentication is never cached or redirected; upstream outages are not expired sessions.
async function authFetch(url:string,init:RequestInit){
 try{return await fetch(url,{...init,cache:"no-store",redirect:"manual",signal:AbortSignal.timeout(15000)});}
 catch{throw new ApiError(503,"Dịch vụ xác thực tạm thời không kết nối được. Thử lại sau.");}
}
function authFailure(res:Response){
 if(res.status===429)throw new ApiError(429,"Quá nhiều yêu cầu xác thực. Thử lại sau.");
 if(res.status>=500||res.status>=300&&res.status<400)throw new ApiError(503,"Dịch vụ xác thực tạm thời không khả dụng. Thử lại sau.");
}
async function loginBody(r:Request){
 if(!r.headers.get("content-type")?.toLowerCase().startsWith("application/json"))throw new ApiError(415,"Yêu cầu JSON.");
 const reader=r.body?.getReader();if(!reader)throw new ApiError(400,"Thông tin không hợp lệ");
 let size=0,text="";const decoder=new TextDecoder("utf-8",{fatal:true});
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>8192){await reader.cancel();throw new ApiError(413,"Thông tin đăng nhập quá lớn");}text+=decoder.decode(value,{stream:true});}
 const b=JSON.parse(text+decoder.decode());if(!b||typeof b!=="object"||typeof b.email!=="string"||!b.email.trim()||b.email.length>254||typeof b.password!=="string"||!b.password||b.password.length>200)throw new ApiError(400,"Thông tin không hợp lệ");
 return {email:b.email.trim(),password:b.password};
 }catch(e){if(e instanceof ApiError)throw e;throw new ApiError(400,"Thông tin không hợp lệ");}finally{reader.releaseLock();}
}
async function authJson(res:Response){
 try{return await res.json();}catch{throw new ApiError(502,"Dịch vụ xác thực trả dữ liệu không hợp lệ.");}
}
const cookieValue=(v:unknown):v is string=>typeof v==="string"&&v.length>0&&v.length<=8192&&/^[A-Za-z0-9._~+\/=-]+$/.test(v);
export async function session(env:Env,request:Request){
 const token=cookie(request,"ytb_session");if(!token)throw new ApiError(401,"Vui lòng đăng nhập");
 const res=await authFetch(required(env,"SUPABASE_URL")+"/auth/v1/user",{headers:{...authHeaders(env),authorization:"Bearer "+token},cache:"no-store"});
 authFailure(res);
 if(!res.ok)throw new ApiError(401,"Phiên đã hết hạn");
 const user=await authJson(res) as {id:string;email?:string};if(!user||typeof user.id!=="string"||!user.id)throw new ApiError(502,"Phiên xác thực không hợp lệ.");return user;
}
export function assertOrigin(env:Env,r:Request){
 if(["GET","HEAD"].includes(r.method))return;
 const allowed=new URL(required(env,"APP_URL")).origin;
 if(r.headers.get("origin")!==allowed)throw new ApiError(403,"Origin không hợp lệ");
}
function cookies(env:Env,data:AuthResult|null,body:unknown){
 const res=Response.json(body,{headers:{"cache-control":"no-store"}});
 const secure=required(env,"APP_URL").startsWith("https:")?"; Secure":"";
 const base="; Path=/; HttpOnly; SameSite=Lax"+secure;
 res.headers.append("Set-Cookie","ytb_session="+(data?.access_token||"")+"; Max-Age="+(data?Math.min(data.expires_in,3600):0)+base);
 res.headers.append("Set-Cookie","ytb_refresh="+(data?.refresh_token||"")+"; Max-Age="+(data?604800:0)+base);
 return res;
}
export async function login(env:Env,r:Request,refresh=false){
 let payload:unknown;
 if(refresh){const token=cookie(r,"ytb_refresh");if(!token)throw new ApiError(401,"Vui lòng đăng nhập lại");payload={refresh_token:token};}
 else payload=await loginBody(r);
 const res=await authFetch(required(env,"SUPABASE_URL")+"/auth/v1/token?grant_type="+(refresh?"refresh_token":"password"),{method:"POST",headers:authHeaders(env),body:JSON.stringify(payload)});
 authFailure(res);
 if(!res.ok)throw new ApiError(401,"Đăng nhập thất bại");
 const data=await authJson(res) as AuthResult;if(!data||!cookieValue(data.access_token)||!cookieValue(data.refresh_token)||!Number.isSafeInteger(data.expires_in)||data.expires_in<=0||typeof data.user?.id!=="string"||!data.user.id)throw new ApiError(502,"Dịch vụ xác thực trả phiên không hợp lệ.");return cookies(env,data,{user:{id:data.user.id,email:data.user.email}});
}
export async function logout(env:Env,r:Request){const token=cookie(r,"ytb_session");if(token)await authFetch(required(env,"SUPABASE_URL")+"/auth/v1/logout?scope=local",{method:"POST",headers:{...authHeaders(env),authorization:"Bearer "+token}}).catch(()=>{});return cookies(env,null,{ok:true});}
