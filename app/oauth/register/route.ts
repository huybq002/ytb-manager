import {registerClient} from "../../../src/server/mcp-oauth";
export const dynamic="force-dynamic";
export const POST=(r:Request)=>registerClient(process.env,r);
