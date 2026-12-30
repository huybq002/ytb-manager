import {test} from "node:test";
import assert from "node:assert/strict";
import {allowedRedirect,asMetadata,prMetadata,pkce,registerClient,authorizeGet,authorizePost,tokenEndpoint,revokeEndpoint} from "../src/server/mcp-oauth.ts";
import {handleMcp,tools} from "../src/server/mcp.ts";
import {handle} from "../src/server/api.ts";
import {digest} from "../src/core/crypto.ts";
const env={APP_URL:"https://manager.example.com",SUPABASE_URL:"https://db.example.com",SUPABASE_ANON_KEY:"anon",SUPABASE_SERVICE_ROLE_KEY:"server-only"};
const endpoint=env.APP_URL+"/api/mcp",clientId="11111111-1111-1111-1111-111111111111",redirect="http://localhost:8934/callback";
const verifier="a".repeat(64),oauthCode="ytbc_"+"a".repeat(64),oauthToken="ytbo_"+"b".repeat(64),refresh="ytbr_"+"c".repeat(64);
const client={id:clientId,label:"<script>bad</script>",redirect_uris:[redirect],auth_method:"none",secret_hash:null};
const baseParams=async()=>({client_id:clientId,redirect_uri:redirect,response_type:"code",code_challenge:await pkce(verifier),code_challenge_method:"S256",state:"state-1",resource:endpoint,scope:"analytics:read"});
function form(path:string,params:Record<string,string>,headers:Record<string,string>={}){
 return new Request(env.APP_URL+path,{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded",...headers},body:new URLSearchParams(params)});
}
test("OAuth metadata includes exact issuer, resource, scope, PKCE and DCR",async()=>{
 const a=asMetadata(env),p=prMetadata(env);
 assert.equal(a.issuer,env.APP_URL);assert.equal(p.resource,endpoint);assert.deepEqual(p.authorization_servers,[a.issuer]);
 assert.deepEqual(a.code_challenge_methods_supported,["S256"]);assert.equal(a.authorization_response_iss_parameter_supported,true);
 assert.deepEqual(p.scopes_supported,["analytics:read"]);assert.equal(a.registration_endpoint,env.APP_URL+"/oauth/register");
 assert.equal(await pkce("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"),"E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
});
test("OAuth redirect allowlist rejects host confusion, non-loopback, arbitrary paths",()=>{
 for(const good of [redirect,"http://127.0.0.1:8934/callback","http://[::1]:8934/callback","https://chatgpt.com/connector_platform_oauth_redirect","https://chatgpt.com/connector/oauth/abc-123"])assert.ok(allowedRedirect(good),good);
 for(const bad of ["https://chatgpt.com.evil.test/connector_platform_oauth_redirect","https://chatgpt.com@evil.test/connector_platform_oauth_redirect","https://chatgpt.com/connector_platform_oauth_redirect?next=x","http://localhost.evil.test:8934/callback","http://localhost:8934/other","https://evil.test/callback","http://localhost/callback","http://localhost:8934/callback#x"])assert.equal(allowedRedirect(bad),false,bad);
});
test("DCR validates redirect before DB; returns confidential secret once, stores hash only",async(t)=>{
 let stored:Record<string,string>;
 const f=t.mock.method(globalThis,"fetch",async(input:string,init:RequestInit)=>{
  assert.ok(input.endsWith("/rpc/register_mcp_oauth_client"));stored=JSON.parse(String(init.body));return Response.json(clientId);
 });
 function register(uri:string){return registerClient(env,new Request(env.APP_URL+"/oauth/register",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({redirect_uris:[uri],client_name:"ChatGPT",token_endpoint_auth_method:"client_secret_post"})}));}
 assert.equal((await register("https://evil.test/callback")).status,400);assert.equal(f.mock.callCount(),0);
 const r=await register("https://chatgpt.com/connector_platform_oauth_redirect");assert.equal(r.status,201);const data=await r.json();
 assert.equal(data.client_id,clientId);assert.equal(stored!.p_secret,await digest(data.client_secret));assert.notEqual(stored!.p_secret,data.client_secret);
});
test("authorize requires PKCE and exact registered redirect; consent escapes untrusted client label",async(t)=>{
 t.mock.method(globalThis,"fetch",async(input:string)=>{assert.ok(input.includes("/mcp_oauth_clients"));return Response.json([client]);});
 const base=await baseParams(),get=(p:Record<string,string>)=>authorizeGet(env,new Request(env.APP_URL+"/oauth/authorize?"+new URLSearchParams(p)));
 assert.equal((await get({...base,code_challenge_method:"plain"})).status,400);
 assert.equal((await get({...base,redirect_uri:"http://localhost:8935/callback"})).status,400);
 assert.equal((await get({...base,resource:"https://evil.test/mcp"})).status,400);
 const r=await get(base);assert.equal(r.status,200);
 // HTML form navigation must preserve its same-origin Origin header.
 assert.equal(r.headers.get("referrer-policy"),"same-origin");
 assert.match(r.headers.get("set-cookie")!,/__Host-mcp_csrf_[a-f0-9]{32}=csrf_[a-f0-9]{64}; Max-Age=900; Path=\/; HttpOnly; SameSite=Lax; Secure/);
 assert.ok(r.headers.get("content-security-policy")!.includes("form-action 'self' "+redirect+";"));
 assert.match(r.headers.get("content-security-policy")!,/frame-ancestors 'none'/);
 const html=await r.text();assert.ok(html.includes("&lt;script&gt;bad&lt;/script&gt;"));assert.ok(!html.includes("<script>bad</script>"));
});
async function flow(params:Record<string,string>,sessionCookie=""){
 const r=await authorizeGet(env,new Request(env.APP_URL+"/oauth/authorize?"+new URLSearchParams(params),{headers:{cookie:sessionCookie}}));
 assert.equal(r.status,200);return readFlow(r,params);
}
async function readFlow(r:Response,params:Record<string,string>){
 const cookie=r.headers.get("set-cookie")!.split(";")[0],csrf=cookie.split("=")[1];
 assert.ok((await r.text()).includes('name="csrf" value="'+csrf+'"'));
 return {cookie,p:{...params,csrf,decision:"approve"} as Record<string,string>};
}
test("cross-site and opaque requests without same-origin metadata cannot issue codes",async(t)=>{
 const f=t.mock.method(globalThis,"fetch",async(input:string)=>{assert.ok(input.includes("/mcp_oauth_clients"));return Response.json([client]);});
 const a=await flow(await baseParams());
 const headers={cookie:a.cookie};
 for(const h of [{origin:"https://evil.test","sec-fetch-site":"same-origin"},{origin:"null"},{origin:"null","sec-fetch-site":"cross-site"},{origin:env.APP_URL,"sec-fetch-site":"same-site"},{}]){
  const r=await authorizePost(env,form("/oauth/authorize",a.p,{...headers,...h}));
  assert.equal(r.status,403);assert.match(await r.text(),/OAUTH_ORIGIN/);
 }
 assert.equal(f.mock.callCount(),1);
});
test("expired CSRF is recoverable; unauthenticated approval cannot issue a code",async(t)=>{
 const f=t.mock.method(globalThis,"fetch",async(input:string)=>{assert.ok(input.includes("/mcp_oauth_clients"));return Response.json([client]);});
 const params=await baseParams(),a=await flow(params);
 const expired=await authorizePost(env,form("/oauth/authorize",a.p,{origin:env.APP_URL}));
 assert.equal(expired.status,403);const fresh=await readFlow(expired.clone(),params);assert.match(await expired.text(),/OAUTH_CSRF/);assert.notEqual(fresh.cookie,a.cookie);
 const next=await authorizePost(env,form("/oauth/authorize",fresh.p,{origin:env.APP_URL,cookie:fresh.cookie}));
 assert.equal(next.status,403);assert.match(await next.text(),/OAUTH_SESSION/);assert.equal(f.mock.callCount(),3);
});
test("consent approval binds code hash to signed-in owner/client/redirect/resource; state and iss preserved",async(t)=>{
 let saved:Record<string,string>;
 t.mock.method(globalThis,"fetch",async(input:string,init:RequestInit)=>{
  if(input.includes("/mcp_oauth_clients"))return Response.json([client]);
  if(input.includes("/auth/v1/user"))return Response.json({id:"owner",email:"owner@example.test"});
  assert.ok(input.endsWith("/rpc/issue_mcp_oauth_code"));saved=JSON.parse(String(init.body));return Response.json(true);
 });
 const a=await flow(await baseParams(),"ytb_session=jwt");
 const r=await authorizePost(env,form("/oauth/authorize",a.p,{origin:env.APP_URL,cookie:a.cookie+"; ytb_session=jwt"}));
 assert.equal(r.status,303);const url=new URL(r.headers.get("location")!);
 assert.equal(url.origin,new URL(redirect).origin);assert.equal(url.searchParams.get("state"),"state-1");assert.equal(url.searchParams.get("iss"),env.APP_URL);
 assert.deepEqual(saved!,{p_owner:"owner",p_client:clientId,p_hash:await digest(url.searchParams.get("code")!),p_redirect:redirect,p_challenge:a.p.code_challenge,p_resource:endpoint});
 assert.equal(r.headers.get("set-cookie")!.split("=")[0],a.cookie.split("=")[0]);assert.match(r.headers.get("set-cookie")!,/Max-Age=0/);
});
test("parallel OAuth flows stay independent; opaque same-origin POST needs exact flow cookie",async(t)=>{
 let issued=0;
 t.mock.method(globalThis,"fetch",async(input:string)=>{
  if(input.includes("/mcp_oauth_clients"))return Response.json([client]);
  if(input.includes("/auth/v1/user"))return Response.json({id:"owner"});
  assert.ok(input.endsWith("/rpc/issue_mcp_oauth_code"));issued++;return Response.json(true);
 });
 const p=await baseParams(),a=await flow(p),b=await flow({...p,state:"another-state"});
 assert.notEqual(a.cookie.split("=")[0],b.cookie.split("=")[0]);
 const h={origin:"null","sec-fetch-site":"same-origin",cookie:b.cookie+"; ytb_session=jwt"};
 const wrong=await authorizePost(env,form("/oauth/authorize",a.p,h));assert.equal(wrong.status,403);assert.match(await wrong.text(),/OAUTH_CSRF/);assert.equal(issued,0);
 for(const x of [a,b])assert.equal((await authorizePost(env,form("/oauth/authorize",x.p,{...h,cookie:a.cookie+"; "+b.cookie+"; ytb_session=jwt"}))).status,303);
 assert.equal(issued,2);
});
test("login redirect preserves origin policy, session cookies and fresh consent",async(t)=>{
 t.mock.method(globalThis,"fetch",async(input:string)=>{
  if(input.includes("/mcp_oauth_clients"))return Response.json([client]);
  if(input.includes("/auth/v1/token"))return Response.json({access_token:"jwt",refresh_token:"refresh",expires_in:3600,user:{id:"owner"}});
  if(input.includes("/auth/v1/user"))return Response.json({id:"owner"});
  assert.ok(input.endsWith("/rpc/issue_mcp_oauth_code"));return Response.json(true);
 });
 const params=await baseParams(),a=await flow(params);
 const result=await authorizePost(env,form("/oauth/authorize",{...a.p,decision:"login",email:"test@example.test",password:"test"},{origin:env.APP_URL,cookie:a.cookie}));
 assert.equal(result.status,303);assert.equal(result.headers.get("referrer-policy"),"same-origin");assert.equal(result.headers.getSetCookie().length,2);
 const next=await authorizeGet(env,new Request(result.headers.get("location")!,{headers:{cookie:"ytb_session=jwt; "+a.cookie}}));
 const fresh=await readFlow(next.clone(),params);assert.match(await next.text(),/Cấp quyền chỉ đọc/);assert.notEqual(fresh.cookie,a.cookie);
 assert.equal((await authorizePost(env,form("/oauth/authorize",fresh.p,{origin:env.APP_URL,cookie:fresh.cookie+"; ytb_session=jwt"}))).status,303);
});
test("declining consent returns access_denied with state and issuer, no code",async(t)=>{
 t.mock.method(globalThis,"fetch",async()=>Response.json([client]));
 const a=await flow(await baseParams());
 const r=await authorizePost(env,form("/oauth/authorize",{...a.p,decision:"deny"},{origin:env.APP_URL,cookie:a.cookie}));
 const u=new URL(r.headers.get("location")!);assert.equal(u.searchParams.get("error"),"access_denied");assert.equal(u.searchParams.get("iss"),env.APP_URL);assert.equal(u.searchParams.get("state"),"state-1");assert.equal(u.searchParams.get("code"),null);
});
test("token exchange binds hash and PKCE verifier, rejects wrong resource and denied/replayed code",async(t)=>{
 let calls=0,match=false;
 t.mock.method(globalThis,"fetch",async(input:string,init:RequestInit)=>{
  if(input.includes("/mcp_oauth_clients"))return Response.json([client]);
  calls++;assert.ok(input.endsWith("/rpc/exchange_mcp_oauth_code"));
  const b=JSON.parse(String(init.body));assert.equal(b.p_hash,await digest(oauthCode));assert.equal(b.p_client,clientId);assert.equal(b.p_resource,endpoint);assert.equal(b.p_redirect,redirect);
  const allowed=match&&b.p_challenge===await pkce(verifier);match=false;return Response.json(allowed);
 });
 const p={grant_type:"authorization_code",client_id:clientId,code:oauthCode,redirect_uri:redirect,code_verifier:verifier,resource:endpoint};
 assert.equal((await tokenEndpoint(env,form("/oauth/token",{...p,resource:"https://evil.test"}))).status,400);assert.equal(calls,0);
 assert.equal((await tokenEndpoint(env,form("/oauth/token",{...p,code_verifier:"short"}))).status,400);assert.equal(calls,0);
 assert.equal((await tokenEndpoint(env,form("/oauth/token",{...p,code_verifier:"b".repeat(64)}))).status,400);assert.equal(calls,1);
 match=true;const r=await tokenEndpoint(env,form("/oauth/token",p));assert.equal(r.status,200);const v=await r.json();assert.match(v.access_token,/^ytbo_[a-f0-9]{64}$/);assert.match(v.refresh_token,/^ytbr_[a-f0-9]{64}$/);assert.equal(v.scope,"analytics:read");
 assert.equal((await tokenEndpoint(env,form("/oauth/token",p))).status,400);
});
test("refresh and revocation use client-bound hashed tokens; OAuth access cannot call dashboard write API",async(t)=>{
 let used=false;
 t.mock.method(globalThis,"fetch",async(input:string,init:RequestInit)=>{
  if(input.includes("/mcp_oauth_clients"))return Response.json([client]);
  const b=JSON.parse(String(init.body));assert.equal(b.p_client,clientId);assert.equal(b.p_hash,await digest(refresh));
  if(input.endsWith("/rpc/refresh_mcp_oauth_grant")){assert.equal(b.p_resource,endpoint);assert.notEqual(b.p_refresh,b.p_hash);if(used)return Response.json(false);used=true;return Response.json(true);}
  assert.ok(input.endsWith("/rpc/revoke_mcp_oauth_grant"));return Response.json(null);
 });
 const p={grant_type:"refresh_token",client_id:clientId,refresh_token:refresh,resource:endpoint};
 assert.equal((await tokenEndpoint(env,form("/oauth/token",p))).status,200);
 assert.equal((await tokenEndpoint(env,form("/oauth/token",p))).status,400);
 assert.equal((await revokeEndpoint(env,form("/oauth/revoke",{client_id:clientId,token:refresh}))).status,200);
 const r=await handle(env,new Request(env.APP_URL+"/api/v2/channels",{method:"DELETE",headers:{origin:env.APP_URL,authorization:"Bearer "+oauthToken}}),["channels",clientId]);assert.equal(r.status,401);
});
test("OAuth MCP challenges discovery, verifies audience and exposes OAuth-only tool metadata",async(t)=>{
 const req=(token?:string)=>new Request(endpoint,{method:"POST",headers:{"content-type":"application/json",...(token?{authorization:"Bearer "+token}:{})},body:JSON.stringify({jsonrpc:"2.0",method:"tools/list",id:1})});
 const f=t.mock.method(globalThis,"fetch",async(input:string,init:RequestInit)=>{
  assert.ok(input.endsWith("/rpc/consume_mcp_oauth_token"));assert.deepEqual(JSON.parse(String(init.body)),{p_hash:await digest(oauthToken),p_resource:endpoint});return Response.json([{owner_id:"owner",limited:false}]);
 });
 const missing=await handleMcp(env,req());assert.equal(missing.status,401);assert.match(missing.headers.get("www-authenticate")!,/oauth-protected-resource\/api\/mcp/);assert.equal(f.mock.callCount(),0);
 const ok=await handleMcp(env,req(oauthToken));assert.equal(ok.status,200);assert.ok(tools.every(t=>t.securitySchemes[0].scopes.includes("analytics:read")));
});
test("grant management uses session owner and never returns secret hashes",async(t)=>{
 t.mock.method(globalThis,"fetch",async(input:string,init:RequestInit)=>{
  if(input.includes("/auth/v1/user"))return Response.json({id:"owner"});
  const u=new URL(input);assert.equal(u.searchParams.get("owner_id"),"eq.owner");
  if(init.method==="DELETE"){assert.equal(u.searchParams.get("id"),"eq."+clientId);return new Response(null,{status:204});}
  assert.equal(u.searchParams.get("select"),"id,label,created_at,expires_at");return Response.json([]);
 });
 const h={origin:env.APP_URL,cookie:"ytb_session=jwt"};
 assert.equal((await handle(env,new Request(env.APP_URL+"/api/v2/mcp-grants",{headers:h}),["mcp-grants"])).status,200);
 assert.equal((await handle(env,new Request(env.APP_URL+"/api/v2/mcp-grants/"+clientId,{method:"DELETE",headers:h}),["mcp-grants",clientId])).status,200);
});
