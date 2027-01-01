/**
 * App không có đăng nhập, nên chỉ nhận yêu cầu từ chính máy này.
 * Chặn cả trang web lạ gửi yêu cầu tới localhost.
 */
export function isLocal(request: Request): boolean {
  if (process.env.LOCAL_MODE === "false" || process.env.APP_URL?.startsWith("https://")) return false;
  const host = request.headers.get("host") ?? "";
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return false;
  const origin = request.headers.get("origin");
  return origin === null || origin === `http://${host}`;
}

export const forbidden = () =>
  Response.json({ error: "Chỉ dùng được trên máy đang chạy app." }, { status: 403 });
