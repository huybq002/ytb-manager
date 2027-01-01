import { Db, ApiError } from "./db.ts";
export const LIMITS = { youtube_data: 8000, youtube_search: 70, youtube_analytics: 500, tiktok: 500, facebook: 500, queue: 2500, r2_write: 10000, r2_read: 50000 } as const;
export const GITHUB_LIMITS = { owner: 60, global: 120 } as const;
export const STORAGE_LIMITS = { imagekit: 2400000000, r2: 8000000000, supabase: 700000000 } as const;
export async function reserve(db:Db,key:keyof typeof LIMITS,amount=1) {
  if (!await db.rpc<boolean>("reserve_budget",{p_key:key,p_amount:amount,p_limit:LIMITS[key]})) throw new ApiError(429,"Đã đạt ngân sách miễn phí nội bộ: "+key);
}
export function safeLimit(value:unknown, fallback:number,max:number) {
  const n=Number(value); return Number.isInteger(n)&&n>0?Math.min(n,max):fallback;
}
