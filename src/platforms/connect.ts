import { required, type Env, type Platform, type Tokens } from "../core/types.ts";
import { jsonFetch, ApiError } from "../core/db.ts";
type Raw=Record<string,any>;
export type Connected = {external_id:string;title:string;avatar_url?:string;tokens:Tokens;scopes:string[]};
export const scopes: Record<Platform,string[]> = {
 youtube:["https://www.googleapis.com/auth/youtube.readonly","https://www.googleapis.com/auth/yt-analytics.readonly"],
 tiktok:["user.info.basic","user.info.stats","video.list"],
 facebook:["pages_show_list","pages_read_engagement","read_insights","pages_manage_engagement"]
};
const expiry=(s:unknown)=>Number(s)>0?new Date(Date.now()+Number(s)*1000).toISOString():undefined;
const cb=(env:Env,p:Platform)=>required(env,"APP_URL").replace(/\/$/,"")+"/api/v2/oauth/"+p+"/callback";
const metaBase=(env:Env)=>"https://graph.facebook.com/"+(env.META_GRAPH_VERSION||"v25.0");
export function authorize(env:Env,p:Platform,state:string) {
 if(p==="youtube") return "https://accounts.google.com/o/oauth2/v2/auth?"+new URLSearchParams({client_id:required(env,"GOOGLE_CLIENT_ID"),redirect_uri:cb(env,p),response_type:"code",scope:[...scopes[p],...(env.ENABLE_YOUTUBE_REVENUE==="true"?["https://www.googleapis.com/auth/yt-analytics-monetary.readonly"]:[])].join(" "),access_type:"offline",prompt:"consent select_account",state});
 if(p==="tiktok") return "https://www.tiktok.com/v2/auth/authorize/?"+new URLSearchParams({client_key:required(env,"TIKTOK_CLIENT_KEY"),scope:scopes[p].join(","),response_type:"code",redirect_uri:cb(env,p),state});
 return "https://www.facebook.com/"+(env.META_GRAPH_VERSION||"v25.0")+"/dialog/oauth?"+new URLSearchParams({client_id:required(env,"META_APP_ID"),redirect_uri:cb(env,p),scope:scopes[p].join(","),response_type:"code",state});
}
async function postForm(url:string,fields:Record<string,string>) {
 const response=await fetch(url,{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams(fields),cache:"no-store",signal:AbortSignal.timeout(20000)});
 const data=await response.json().catch(()=>({})) as Raw;
 const code=typeof data.error==="string"?data.error:data.error?.code;
 if(["invalid_grant","invalid_token","invalid_refresh_token","access_token_invalid","refresh_token_invalid"].includes(code))throw new ApiError(401,"Cần cấp lại quyền OAuth");
 if(!response.ok||code&&code!=="ok")throw new ApiError(response.ok?403:response.status,"Provider OAuth returned "+response.status);
 return data;
}
function parseTokens(d:Raw,previous?:Tokens):Tokens { if(!d.access_token) throw new ApiError(403,"Provider did not grant access"); return {access:d.access_token,refresh:d.refresh_token||previous?.refresh,expiresAt:expiry(d.expires_in)}; }
const bearer=(access:string)=>({authorization:"Bearer "+access});
export async function exchange(env:Env,p:Platform,code:string):Promise<Connected[]> {
 if(p==="youtube") {
  const d=await postForm("https://oauth2.googleapis.com/token",{client_id:required(env,"GOOGLE_CLIENT_ID"),client_secret:required(env,"GOOGLE_CLIENT_SECRET"),code,grant_type:"authorization_code",redirect_uri:cb(env,p)});
  const tokens=parseTokens(d);
  if(!tokens.refresh) throw new ApiError(403,"Google không trả refresh token. Hãy cấp lại quyền.");
  const me=await jsonFetch<Raw>("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true",{headers:bearer(tokens.access)});
  return (me.items||[]).map((c:Raw)=>({external_id:c.id,title:c.snippet.title,avatar_url:c.snippet.thumbnails?.default?.url,tokens,scopes:typeof d.scope==="string"?d.scope.split(" "):scopes[p]}));
 }
 if(p==="tiktok") {
  const d=await postForm("https://open.tiktokapis.com/v2/oauth/token/",{client_key:required(env,"TIKTOK_CLIENT_KEY"),client_secret:required(env,"TIKTOK_CLIENT_SECRET"),code,grant_type:"authorization_code",redirect_uri:cb(env,p)});
  const tokens=parseTokens(d);
  const me=await jsonFetch<Raw>("https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,avatar_url",{headers:bearer(tokens.access)});
  const u=me.data?.user;
  if(!u?.open_id) throw new ApiError(403,"Không tìm thấy tài khoản TikTok");
  return [{external_id:u.open_id,title:u.display_name,avatar_url:u.avatar_url,tokens,scopes:typeof d.scope==="string"?d.scope.split(","):scopes[p]}];
 }
 const url=metaBase(env)+"/oauth/access_token?";
 const d=await jsonFetch<Raw>(url+new URLSearchParams({client_id:required(env,"META_APP_ID"),client_secret:required(env,"META_APP_SECRET"),redirect_uri:cb(env,p),code}));
 const long=await jsonFetch<Raw>(url+new URLSearchParams({grant_type:"fb_exchange_token",client_id:required(env,"META_APP_ID"),client_secret:required(env,"META_APP_SECRET"),fb_exchange_token:parseTokens(d).access}));
 const access=parseTokens(long).access;
 // Return all authorized pages, never expose Page tokens to the browser.
 const pages:Connected[]=[];
 let after="";
 for(let i=0;i<5;i++){
  const data=await jsonFetch<Raw>(metaBase(env)+"/me/accounts?"+new URLSearchParams({fields:"id,name,picture,access_token",limit:"50",...(after?{after}:{})}),{headers:bearer(access)});
  for(const page of data.data||[]) if(page.access_token) pages.push({external_id:page.id,title:page.name,avatar_url:page.picture?.data?.url,tokens:{access:page.access_token},scopes:scopes[p]});
  after=data.paging?.next?data.paging.cursors?.after:""; if(!after) break;
 }
 return pages;
}
export async function refresh(env:Env,p:Platform,t:Tokens,force=false):Promise<Tokens> {
 if(p==="facebook") return t;
 if(!force&&t.expiresAt && Date.parse(t.expiresAt)>Date.now()+180000) return t;
 if(!t.refresh) throw new ApiError(401,"Reconnect required");
 if(p==="youtube") return parseTokens(await postForm("https://oauth2.googleapis.com/token",{client_id:required(env,"GOOGLE_CLIENT_ID"),client_secret:required(env,"GOOGLE_CLIENT_SECRET"),refresh_token:t.refresh,grant_type:"refresh_token"}),t);
 return parseTokens(await postForm("https://open.tiktokapis.com/v2/oauth/token/",{client_key:required(env,"TIKTOK_CLIENT_KEY"),client_secret:required(env,"TIKTOK_CLIENT_SECRET"),refresh_token:t.refresh,grant_type:"refresh_token"}),t);
}
