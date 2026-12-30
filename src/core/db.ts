import { required, type Env } from "./types.ts";
export class ApiError extends Error { status: number; constructor(status: number, message: string) { super(message); this.status=status; } }
// New Supabase secret API keys are not JWTs. Keep legacy JWT support during migration.
export function adminHeaders(env:Env):Record<string,string>{
 const key=env.SUPABASE_SECRET_KEY||required(env,"SUPABASE_SERVICE_ROLE_KEY");
 return key.startsWith("sb_secret_")?{apikey:key}:{apikey:key,authorization:"Bearer "+key};
}
export class Db {
  private env: Env; constructor(env: Env) { this.env=env; }
  async call<T>(path: string, options: RequestInit = {}): Promise<T> {
    const res = await fetch(required(this.env,"SUPABASE_URL").replace(/\/$/,"") + "/rest/v1/" + path, {
      ...options, headers: { ...adminHeaders(this.env), "content-type":"application/json", ...options.headers }, cache:"no-store",
    });
    if (!res.ok) { console.error("Database request failed", res.status, path.split("?")[0]); throw new ApiError(res.status === 409 ? 409 : 502, "Database request failed ("+res.status+")"); }
    const raw = await res.text(); return raw ? JSON.parse(raw) as T : undefined as T;
  }
  rpc<T>(name:string, args: object = {}) { return this.call<T>("rpc/"+name,{method:"POST",body:JSON.stringify(args)}); }
  list<T>(table:string, params:Record<string,string>) { return this.call<T[]>(table+"?"+new URLSearchParams(params)); }
  insert<T>(table:string, body:unknown, conflict?:string) { return this.call<T[]>(table+(conflict?"?on_conflict="+encodeURIComponent(conflict):""),{method:"POST",headers:{Prefer:"return=representation"+(conflict?",resolution=merge-duplicates":"")},body:JSON.stringify(body)}); }
  patch<T>(table:string, params:Record<string,string>,body:object) { return this.call<T[]>(table+"?"+new URLSearchParams(params),{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify(body)}); }
  remove(table:string,params:Record<string,string>) { return this.call(table+"?"+new URLSearchParams(params),{method:"DELETE"}); }
}
export const eq=(s:string)=>"eq."+s;
export async function jsonFetch<T>(url:string, init:RequestInit = {}):Promise<T> {
  const response=await fetch(url,{...init,cache:"no-store",signal:AbortSignal.timeout(20000)});
  if (!response.ok) throw new ApiError(response.status,"Provider API returned "+response.status);
  const data=await response.json() as T;
  return data;
}
