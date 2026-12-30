import { ApiError } from "../core/db.ts";
import { required, type Env } from "../core/types.ts";
const cookie=(r:Request,name:string)=>r.headers.get("cookie")?.split(";").map(s=>s.trim()).find(s=>s.startsWith(name+"="))?.slice(name.length+1);
type AuthResult={access_token:string;refresh_token:string;expires_in:number;user:{id:string;email?:string}};
function authHeaders(env:Env){return {apikey:env.SUPABASE_PUBLISHABLE_KEY||required(env,"SUPABASE_ANON_KEY"),"content-type":"application/json"};}
export async function session(env:Env,request:Request){
 const token=cookie(request,"ytb_session");if(!token)throw new ApiError(401,"Vui lòng đăng nhập");
 const res=await fetch(required(env,"SUPABASE_URL")+"/auth/v1/user",{headers:{...authHeaders(env),authorization:"Bearer "+token},cache:"no-store"});
 if(!res.ok)throw new ApiError(401,"Phiên đã hết hạn");
 const user=await res.json() as {id:string;email?:string};if(!user.id)throw new ApiError(401,"Phiên không hợp lệ");return user;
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
 else {const b=await r.json();if(typeof b.email!=="string"||typeof b.password!=="string"||b.password.length>200)throw new ApiError(400,"Thông tin không hợp lệ");payload={email:b.email,password:b.password};}
 const res=await fetch(required(env,"SUPABASE_URL")+"/auth/v1/token?grant_type="+(refresh?"refresh_token":"password"),{method:"POST",headers:authHeaders(env),body:JSON.stringify(payload)});
 if(!res.ok)throw new ApiError(401,"Đăng nhập thất bại");
 const data=await res.json() as AuthResult;return cookies(env,data,{user:{id:data.user.id,email:data.user.email}});
}
export async function logout(env:Env,r:Request){const token=cookie(r,"ytb_session");if(token)await fetch(required(env,"SUPABASE_URL")+"/auth/v1/logout?scope=local",{method:"POST",headers:{...authHeaders(env),authorization:"Bearer "+token}}).catch(()=>{});return cookies(env,null,{ok:true});}
