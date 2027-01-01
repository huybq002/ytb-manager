import {Db,ApiError,eq} from "../core/db.ts";
import {digest} from "../core/crypto.ts";
import {type Env,required} from "../core/types.ts";
import {login,session} from "./auth.ts";

export const scope="analytics:read";
export const issuer=(env:Env)=>new URL(required(env,"APP_URL")).origin;
export const resource=(env:Env)=>issuer(env)+"/api/mcp";
export const resourceMetadata=(env:Env)=>issuer(env)+"/.well-known/oauth-protected-resource/api/mcp";
export const challengeHeader=(env:Env)=>'Bearer resource_metadata="'+resourceMetadata(env)+'", scope="'+scope+'"';
const noStore={"cache-control":"no-store","pragma":"no-cache","x-content-type-options":"nosniff","referrer-policy":"no-referrer"};
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:noStore});
const fail=(error:string,status=400)=>json({error},status);
const random=(prefix:string)=>prefix+Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,"0")).join("");
const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
const bounded=(v:unknown,n:number):v is string=>typeof v==="string"&&v.length>0&&v.length<=n;
const plain=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const authMethods=["none","client_secret_post","client_secret_basic"];
const safeEq=(a:string,b:string)=>{if(a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;};
export async function pkce(verifier:string){
 const bytes=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(verifier)));
 return btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
}
export function allowedRedirect(value:unknown):value is string{
 if(!bounded(value,500))return false;
 try{
  const u=new URL(value);
  if(u.href!==value||u.username||u.password||u.hash||u.search)return false;
  if(u.origin==="https://chatgpt.com")return u.pathname==="/connector_platform_oauth_redirect"||/^\/connector\/oauth\/[a-zA-Z0-9_-]{1,150}$/.test(u.pathname);
  // Claude Code desktop/CLI registers exact loopback callback and ephemeral port.
  return u.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(u.hostname)&&!!u.port&&Number(u.port)>=1024&&u.pathname==="/callback";
 }catch{return false;}
}
export function asMetadata(env:Env){
 const base=issuer(env);
 return {issuer:base,authorization_endpoint:base+"/oauth/authorize",token_endpoint:base+"/oauth/token",registration_endpoint:base+"/oauth/register",revocation_endpoint:base+"/oauth/revoke",response_types_supported:["code"],response_modes_supported:["query"],grant_types_supported:["authorization_code","refresh_token"],token_endpoint_auth_methods_supported:authMethods,revocation_endpoint_auth_methods_supported:authMethods,code_challenge_methods_supported:["S256"],scopes_supported:[scope],authorization_response_iss_parameter_supported:true};
}
export function prMetadata(env:Env){return {resource:resource(env),authorization_servers:[issuer(env)],scopes_supported:[scope],bearer_methods_supported:["header"],resource_name:"YTB Manager Analytics"};}
export const authorizationMetadata=(env:Env)=>json(asMetadata(env));
export const protectedMetadata=(env:Env)=>json(prMetadata(env));

async function bodyText(r:Request){
 const reader=r.body?.getReader();if(!reader)throw new ApiError(400,"invalid_request");
 const decoder=new TextDecoder("utf-8",{fatal:true});let length=0,out="";
 try{for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>16384){await reader.cancel();throw new ApiError(413,"invalid_request");}out+=decoder.decode(value,{stream:true});}return out+decoder.decode();}
 finally{reader.releaseLock();}
}
const isType=(r:Request,type:string)=>r.headers.get("content-type")?.split(";")[0].trim().toLowerCase()===type;
async function form(r:Request){if(!isType(r,"application/x-www-form-urlencoded"))throw new ApiError(400,"invalid_request");const p=new URLSearchParams(await bodyText(r));if([...p.keys()].some(k=>p.getAll(k).length!==1))throw new ApiError(400,"invalid_request");return p;}
function oauthError(e:unknown){return e instanceof ApiError&&e.status<500?fail(e.message,e.status):fail("server_error",503);}
type Client={id:string;label:string;redirect_uris:string[];auth_method:string;secret_hash:string|null};
async function getClient(db:Db,id:unknown){
 if(!uuid(id))throw new ApiError(400,"invalid_client");
 const [c]=await db.list<Client>("mcp_oauth_clients",{id:eq(id),select:"id,label,redirect_uris,auth_method,secret_hash",limit:"1"});
 if(!c)throw new ApiError(400,"invalid_client");return c;
}
export async function registerClient(env:Env,r:Request){
 try{
  if(!isType(r,"application/json"))return fail("invalid_client_metadata");
  let b:unknown;try{b=JSON.parse(await bodyText(r));}catch{return fail("invalid_client_metadata");}if(!plain(b))return fail("invalid_client_metadata");
  const redirects=b.redirect_uris;
  if(!Array.isArray(redirects)||!redirects.length||redirects.length>4||!redirects.every(allowedRedirect))return fail("invalid_redirect_uri");
  const method=b.token_endpoint_auth_method??"client_secret_basic";
  if(typeof method!=="string"||!authMethods.includes(method))return fail("invalid_client_metadata");
  if(b.grant_types!==undefined&&(!Array.isArray(b.grant_types)||!b.grant_types.includes("authorization_code")||b.grant_types.some(x=>!["authorization_code","refresh_token"].includes(x))))return fail("invalid_client_metadata");
  if(b.response_types!==undefined&&(!Array.isArray(b.response_types)||b.response_types.length!==1||b.response_types[0]!=="code"))return fail("invalid_client_metadata");
  if(b.scope!==undefined&&b.scope!==scope)return fail("invalid_client_metadata");
  const label=typeof b.client_name==="string"?b.client_name.trim().slice(0,80)||"MCP client":"MCP client";
  const secret=method==="none"?null:random("ytbs_");
  const id=await new Db(env).rpc<string|null>("register_mcp_oauth_client",{p_label:label,p_redirects:[...new Set(redirects)],p_method:method,p_secret:secret?await digest(secret):null});
  if(!id)return fail("temporarily_unavailable",429);
  return json({client_id:id,client_name:label,redirect_uris:redirects,token_endpoint_auth_method:method,grant_types:["authorization_code","refresh_token"],response_types:["code"],scope,...(secret?{client_secret:secret,client_secret_expires_at:0}:{})},201);
 }catch(e){return oauthError(e);}
}
async function verifyClient(db:Db,r:Request,p:URLSearchParams){
 let id=p.get("client_id"),secret=p.get("client_secret"),method=secret?"client_secret_post":"none";
 const authorization=r.headers.get("authorization");
 if(authorization){
  if(secret||!authorization.startsWith("Basic "))throw new ApiError(401,"invalid_client");
  try{const decoded=atob(authorization.slice(6)),i=decoded.indexOf(":");if(i<1)throw Error();const basicId=decodeURIComponent(decoded.slice(0,i).replace(/\+/g," "));if(id&&id!==basicId)throw Error();id=basicId;secret=decodeURIComponent(decoded.slice(i+1).replace(/\+/g," "));method="client_secret_basic";}catch{throw new ApiError(401,"invalid_client");}
 }
 const c=await getClient(db,id);
 if(c.auth_method!==method||(method!=="none"&&(!bounded(secret,200)||!c.secret_hash||!safeEq(await digest(secret),c.secret_hash))))throw new ApiError(401,"invalid_client");
 return c;
}
const tokenPattern=(p:string,v:unknown)=>typeof v==="string"&&new RegExp("^"+p+"[a-f0-9]{64}$").test(v);
export async function tokenEndpoint(env:Env,r:Request){
 try{
 const p=await form(r),db=new Db(env),client=await verifyClient(db,r,p);
 const aud=p.get("resource")??resource(env);
 if(aud!==resource(env))return fail("invalid_target");
 if(p.has("scope")&&p.get("scope")!==scope)return fail("invalid_scope");
 const access=random("ytbo_"),refresh=random("ytbr_"),base={p_client:client.id,p_resource:aud,p_access:await digest(access),p_refresh:await digest(refresh)};
 let ok:boolean;
 if(p.get("grant_type")==="authorization_code"){
  const code=p.get("code"),redirect=p.get("redirect_uri"),verifier=p.get("code_verifier");
  if(!tokenPattern("ytbc_",code)||!client.redirect_uris.includes(redirect||"")||!verifier||!/^[-a-zA-Z0-9._~]{43,128}$/.test(verifier))return fail("invalid_grant");
  ok=await db.rpc<boolean>("exchange_mcp_oauth_code",{...base,p_hash:await digest(code!),p_redirect:redirect,p_challenge:await pkce(verifier)});
 }else if(p.get("grant_type")==="refresh_token"){
  const old=p.get("refresh_token");if(!tokenPattern("ytbr_",old))return fail("invalid_grant");
  ok=await db.rpc<boolean>("refresh_mcp_oauth_grant",{...base,p_hash:await digest(old!)});
 }else return fail("unsupported_grant_type");
 if(!ok)return fail("invalid_grant");
 return json({access_token:access,token_type:"Bearer",expires_in:3600,refresh_token:refresh,scope});
 }catch(e){return oauthError(e);}
}
export async function revokeEndpoint(env:Env,r:Request){
 try{const p=await form(r),db=new Db(env),client=await verifyClient(db,r,p),token=p.get("token");
 if(tokenPattern("ytbo_",token)||tokenPattern("ytbr_",token))await db.rpc("revoke_mcp_oauth_grant",{p_client:client.id,p_hash:await digest(token!)});
 return new Response(null,{status:200,headers:noStore});}catch(e){return oauthError(e);}
}
export function listGrants(db:Db,owner:string){return db.list("mcp_oauth_grants",{owner_id:eq(owner),select:"id,label,created_at,expires_at",order:"created_at.desc",limit:"20"});}
export async function revokeGrant(db:Db,owner:string,id:string){await db.remove("mcp_oauth_grants",{owner_id:eq(owner),id:eq(id)});}
const fields=["client_id","redirect_uri","response_type","code_challenge","code_challenge_method","scope","resource","state"] as const;
type AuthParams=Record<typeof fields[number],string>;
async function authorizationRequest(env:Env,db:Db,p:URLSearchParams){
 if(fields.some(k=>p.getAll(k).length>1))throw new ApiError(400,"invalid_request");
 const client=await getClient(db,p.get("client_id"));
 const redirect=p.get("redirect_uri");if(!allowedRedirect(redirect)||!client.redirect_uris.includes(redirect))throw new ApiError(400,"invalid_redirect_uri");
 const challenge=p.get("code_challenge"),state=p.get("state")??"";
 if(p.get("response_type")!=="code"||p.get("code_challenge_method")!=="S256"||!challenge||!/^[-_a-zA-Z0-9]{43}$/.test(challenge)||state.length>1000)throw new ApiError(400,"invalid_request");
 if((p.get("resource")??resource(env))!==resource(env))throw new ApiError(400,"invalid_target");
 if((p.get("scope")??scope)!==scope)throw new ApiError(400,"invalid_scope");
 const params:AuthParams={client_id:client.id,redirect_uri:redirect,response_type:"code",code_challenge:challenge,code_challenge_method:"S256",scope,resource:resource(env),state};
 return {client,params};
}
const esc=(s:unknown)=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
// One cookie per OAuth request: parallel tabs cannot overwrite another flow.
async function csrfCookieName(env:Env,params:AuthParams){
 return (issuer(env).startsWith("https:")?"__Host-":"")+"mcp_csrf_"+(await digest(JSON.stringify(fields.map(k=>params[k])))).slice(0,32);
}
function csrfCookie(env:Env,name:string,value:string,age:number){
 return name+"="+value+"; Max-Age="+age+"; Path=/; HttpOnly; SameSite=Lax"+(issuer(env).startsWith("https:")?"; Secure":"");
}
function sameOriginNavigation(env:Env,r:Request){
 const origin=r.headers.get("origin"),site=r.headers.get("sec-fetch-site");
 // A browser may serialize an opaque/referrer-suppressed origin as null.
 // Only accept that case with browser-controlled same-origin Fetch Metadata
 // AND the independent, flow-bound CSRF cookie (checked below).
 return (origin===issuer(env)&&(!site||site==="same-origin"))||(origin==="null"&&site==="same-origin");
}
function originFailure(){
 return new Response('<!doctype html><html lang="vi"><meta charset="utf-8"><title>YTB Manager · OAuth</title><h1>Không thể xác minh yêu cầu cấp quyền</h1><p>Trình duyệt không xác nhận nguồn yêu cầu (OAUTH_ORIGIN). Hãy mở lại kết nối từ ChatGPT hoặc ứng dụng AI và thử lại.</p></html>',{status:403,headers:{...noStore,"content-type":"text/html; charset=utf-8","content-security-policy":"default-src 'none'; frame-ancestors 'none'; base-uri 'none'","x-frame-options":"DENY"}});
}
async function consentPage(env:Env,client:Client,params:AuthParams,user:{email?:string}|null,notice="",status=200){
 const csrf=random("csrf_"),cookieName=await csrfCookieName(env,params);
 const hidden=Object.entries(params).map(([k,v])=>'<input type="hidden" name="'+esc(k)+'" value="'+esc(v)+'">').join("")+'<input type="hidden" name="csrf" value="'+csrf+'">';
 const body='<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>YTB Manager · OAuth</title><style>body{background:#f4f5fa;color:#22263b;font:15px system-ui;margin:0;display:grid;min-height:100vh;place-items:center}main{margin:20px;max-width:500px;background:white;border:1px solid #e6e8ef;border-radius:18px;padding:28px;box-shadow:0 8px 36px #22263b12}h1{font-size:24px;margin:10px 0}p,li{line-height:1.5}label{display:block;font-size:13px;margin:12px 0 5px}input:not([type=hidden]){box-sizing:border-box;width:100%;padding:12px;border:1px solid #c7cbd8;border-radius:8px}button{margin:8px 8px 0 0;padding:12px 18px;border:0;border-radius:9px;font:inherit;background:#584bd6;color:white;cursor:pointer}button.secondary{background:#ececf4;color:#22263b}.muted{font-size:13px;color:#656b80}.notice{color:#af2346}code{overflow-wrap:anywhere}</style></head><body><main><strong style="color:#6255df">YTB Manager</strong><h1>Kết nối AI · OAuth</h1><p>Ứng dụng yêu cầu quyền: <strong>'+esc(client.label)+'</strong> (tên do client tự khai báo)</p><p class="muted">Địa chỉ nhận mã: <code>'+esc(params.redirect_uri)+'</code></p><ul><li>Đọc dự án, kênh, video, chỉ số đã đồng bộ và thông tin danh sách nghiên cứu (không gồm ghi chú riêng tư).</li><li>Không chỉnh sửa, đăng video hoặc xem OAuth token của nền tảng.</li></ul><p class="muted">Dữ liệu có thể được gửi tới nhà cung cấp AI. Chỉ cấp quyền cho client bạn tin tưởng. Grant tối đa 30 ngày, có thể thu hồi trong Cài đặt.</p>'+(notice?'<p role="alert" class="notice">'+esc(notice)+'</p>':'')+'<form method="post" action="/oauth/authorize">'+hidden+(user?'<p>Đang đăng nhập: <strong>'+esc(user.email||"tài khoản YTB Manager")+'</strong></p><button name="decision" value="approve">Cấp quyền chỉ đọc</button><button class="secondary" name="decision" value="deny">Từ chối</button>':'<label for="email">Email YTB Manager</label><input required id="email" name="email" type="email" autocomplete="username"><label for="password">Mật khẩu</label><input required id="password" name="password" type="password" autocomplete="current-password"><button name="decision" value="login">Đăng nhập để tiếp tục</button><button class="secondary" name="decision" value="deny" formnovalidate>Từ chối</button>')+'</form></main></body></html>';
 // A navigation-mode POST from no-referrer sends Origin: null in browsers.
 // Keep same-origin form submissions working without leaking referrers cross-origin.
 // form-action also governs browser redirects after the POST. The only
 // additional source is the validated, exact registered callback URL.
 return new Response(body,{status,headers:{...noStore,"referrer-policy":"same-origin","content-type":"text/html; charset=utf-8","content-security-policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self' "+params.redirect_uri+"; frame-ancestors 'none'; base-uri 'none'","x-frame-options":"DENY","set-cookie":csrfCookie(env,cookieName,csrf,900)}});
}
const getCookie=(r:Request,name:string)=>r.headers.get("cookie")?.split(";").map(s=>s.trim()).find(s=>s.startsWith(name+"="))?.slice(name.length+1);
async function getUser(env:Env,r:Request){try{return await session(env,r);}catch(e){if(e instanceof ApiError&&e.status===401)return null;throw e;}}
async function callback(env:Env,p:AuthParams,values:Record<string,string>){
 const url=new URL(p.redirect_uri);for(const [k,v] of Object.entries(values))url.searchParams.set(k,v);
 if(p.state)url.searchParams.set("state",p.state);url.searchParams.set("iss",issuer(env));
 return new Response(null,{status:303,headers:{...noStore,location:url.href,"set-cookie":csrfCookie(env,await csrfCookieName(env,p),"",0)}});
}
export async function authorizeGet(env:Env,r:Request){
 try{const {client,params}=await authorizationRequest(env,new Db(env),new URL(r.url).searchParams);return consentPage(env,client,params,await getUser(env,r));}catch(e){return oauthError(e);}
}
export async function authorizePost(env:Env,r:Request){
 try{
  if(!sameOriginNavigation(env,r))return originFailure();
  const p=await form(r),db=new Db(env),{client,params}=await authorizationRequest(env,db,p),decision=p.get("decision");
  const cookie=getCookie(r,await csrfCookieName(env,params)),csrf=p.get("csrf");
  if(!cookie||!csrf||!/^csrf_[a-f0-9]{64}$/.test(csrf)||!safeEq(cookie,csrf)){
   return consentPage(env,client,params,await getUser(env,r),"Phiên xác nhận đã hết hạn hoặc thay đổi (OAUTH_CSRF). Vui lòng xác nhận lại; chưa có quyền nào được cấp.",403);
  }
  if(decision==="deny")return callback(env,params,{error:"access_denied"});
  if(decision==="login"){
   const email=p.get("email"),password=p.get("password");if(!bounded(email,254)||!bounded(password,200))return fail("invalid_request");
   try{
    const res=await login(env,new Request(issuer(env)+"/api/v2/auth/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({email,password})}));
    const headers=new Headers({...noStore,"referrer-policy":"same-origin",location:issuer(env)+"/oauth/authorize?"+new URLSearchParams(params)});
    for(const c of res.headers.getSetCookie())headers.append("set-cookie",c);
    return new Response(null,{status:303,headers});
   }catch(e){if(e instanceof ApiError&&e.status===401)return consentPage(env,client,params,null,"Đăng nhập thất bại. Thử lại.");throw e;}
  }
  const user=await getUser(env,r);
  if(decision!=="approve")return fail("invalid_request",400);
  if(!user)return consentPage(env,client,params,null,"Phiên đăng nhập đã hết hạn (OAUTH_SESSION). Vui lòng đăng nhập lại.",403);
  const code=random("ytbc_");
  const ok=await db.rpc<boolean>("issue_mcp_oauth_code",{p_owner:user.id,p_client:client.id,p_hash:await digest(code),p_redirect:params.redirect_uri,p_challenge:params.code_challenge,p_resource:params.resource});
  return callback(env,params,ok?{code}:{error:"temporarily_unavailable"});
 }catch(e){return oauthError(e);}
}
