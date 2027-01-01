import {protectedMetadata} from "../../../../../src/server/mcp-oauth";
export const dynamic="force-dynamic";
export const GET=()=>protectedMetadata(process.env);
