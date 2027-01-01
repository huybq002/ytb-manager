export type Platform = "youtube" | "tiktok" | "facebook";
export const platforms = ["youtube", "tiktok", "facebook"] as const;
export type Env = Record<string, string | undefined>;
export type Channel = { id: string; owner_id: string; platform: Platform; external_id: string; title: string; avatar_url?: string; project_id?: string; token_cipher: string; token_expires_at?: string; scopes: string[]; next_sync_at: string; status: string; };
export type Tokens = { access: string; refresh?: string; expiresAt?: string };
export type Metric = { entity: "channel" | "content"; entity_id: string; date: string; metric: string; value: number; kind: "snapshot" | "daily" | "window"; source: string; unit: string; dimension?: string; currency?: string };
export type Content = { external_id: string; title: string; url?: string; thumbnail_url?: string; published_at?: string; duration_seconds?: number; format?: string };
export type SyncResult = { contents: Content[]; metrics: Metric[]; nextCursor?: string; warnings: string[] };
export const day = () => new Date().toISOString().slice(0, 10);
export function metric(entity: Metric["entity"], entity_id: string, metric: string, value: unknown, source: string, options: Partial<Metric> = {}): Metric | null {
  if (value === null || value === undefined || value === "" || !["number","string"].includes(typeof value)) return null;
  const n = Number(value);
  return Number.isFinite(n) ? { entity, entity_id, date: day(), metric, value: n, kind: "snapshot", source, unit: "count", ...options } : null;
}
export function defined<T>(items: (T | null | undefined)[]): T[] { return items.filter((x): x is T => x != null); }
export function required(env: Env, name: string): string { const v = env[name]; if (!v) throw new Error("Thiếu cấu hình " + name); return v; }
