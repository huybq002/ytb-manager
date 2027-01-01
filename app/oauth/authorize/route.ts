import {authorizeGet,authorizePost} from "../../../src/server/mcp-oauth";
export const dynamic="force-dynamic";
export const GET=(r:Request)=>authorizeGet(process.env,r);
export const POST=(r:Request)=>authorizePost(process.env,r);
