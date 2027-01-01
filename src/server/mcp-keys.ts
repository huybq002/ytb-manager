import { ApiError, Db, eq } from "../core/db.ts";
import { digest } from "../core/crypto.ts";
import {type Env} from "../core/types.ts";
import {resource} from "./mcp-oauth.ts";
export const keyFields = "id,label,created_at,expires_at";
type KeyInfo = {id:string;label:string;created_at:string;expires_at:string};
export async function issueKey(db:Db,owner:string,label:unknown) {
 if(typeof label!=="string"||!label.trim()||label.trim().length>80) throw new ApiError(400,"Tên khóa phải có 1–80 ký tự");
 const token="ytbm_"+Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");
 const [key]=await db.rpc<KeyInfo[]>("issue_mcp_key",{p_owner:owner,p_hash:await digest(token),p_label:label.trim()});
 if(!key) throw new ApiError(429,"Tối đa 5 khóa đang hoạt động và 20 lần tạo/ngày");
 return {...key,token};
}
export function listKeys(db:Db,owner:string) {
 return db.list<KeyInfo>("mcp_keys",{owner_id:eq(owner),select:keyFields,order:"created_at.desc",limit:"20"});
}
export async function deleteKey(db:Db,owner:string,id:string) {
 await db.remove("mcp_keys",{owner_id:eq(owner),id:eq(id)});
}
export async function authenticateMcp(db:Db,request:Request,env:Env) {
 const token=request.headers.get("authorization")?.match(/^Bearer (ytb[mo]_[a-f0-9]{64})$/i)?.[1];
 if(!token) throw new ApiError(401,"A valid YTB Manager MCP key is required");
 const hash=await digest(token);
 const [key]=token.startsWith("ytbo_")?await db.rpc<{owner_id:string;limited:boolean}[]>("consume_mcp_oauth_token",{p_hash:hash,p_resource:resource(env)}):await db.rpc<{owner_id:string;limited:boolean}[]>("consume_mcp_key",{p_hash:hash});
 if(!key) throw new ApiError(401,"MCP key is invalid, expired or revoked");
 if(key.limited) throw new ApiError(429,"MCP daily request budget exhausted");
 return key.owner_id;
}
