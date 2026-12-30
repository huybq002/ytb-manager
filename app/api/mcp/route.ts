import { handleMcp, rejectMcpMethod } from "../../../src/server/mcp";
export const dynamic="force-dynamic";
export const POST=(r:Request)=>handleMcp(process.env,r);
export const GET=rejectMcpMethod;
export const DELETE=rejectMcpMethod;
