import {revokeEndpoint} from "../../../src/server/mcp-oauth";
export const dynamic="force-dynamic";
export const POST=(r:Request)=>revokeEndpoint(process.env,r);
