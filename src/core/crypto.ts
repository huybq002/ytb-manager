import { required, type Env } from "./types.ts";
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const b64 = (v: Uint8Array) => btoa(String.fromCharCode(...v));
const unb64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function key(env: Env) {
  const raw = unb64(required(env, "TOKEN_ENCRYPTION_KEY"));
  if (raw.length !== 32) throw new Error("TOKEN_ENCRYPTION_KEY phải là 32 byte base64");
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}
export async function seal(env: Env, value: unknown, context: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({name:"AES-GCM", iv, additionalData: encoder.encode(context)}, await key(env), encoder.encode(JSON.stringify(value)));
  return "v1." + b64(iv) + "." + b64(new Uint8Array(cipher));
}
export async function unseal<T>(env: Env, sealed: string, context: string): Promise<T> {
  const [version, iv, cipher] = sealed.split(".");
  if (version !== "v1" || !iv || !cipher) throw new Error("Invalid encrypted token");
  const plain = await crypto.subtle.decrypt({name:"AES-GCM",iv:unb64(iv),additionalData:encoder.encode(context)}, await key(env), unb64(cipher));
  return JSON.parse(decoder.decode(plain));
}
export async function digest(s: string) { return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(s))), b=>b.toString(16).padStart(2,"0")).join(""); }
