import {authorizationMetadata} from "../../../src/server/mcp-oauth";
export const dynamic="force-dynamic";
export const GET=()=>authorizationMetadata(process.env);
