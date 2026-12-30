import { handle } from "../../../../src/server/api";
export const dynamic="force-dynamic";
type Params={params:Promise<{path:string[]}>};
const dispatch=async (r:Request,c:Params)=>handle(process.env,r,(await c.params).path);
export {dispatch as GET,dispatch as POST,dispatch as PATCH,dispatch as DELETE};
