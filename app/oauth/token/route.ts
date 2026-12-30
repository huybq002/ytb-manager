import {tokenEndpoint} from "../../../src/server/mcp-oauth";
export const dynamic="force-dynamic";
export const POST=(r:Request)=>tokenEndpoint(process.env,r);
