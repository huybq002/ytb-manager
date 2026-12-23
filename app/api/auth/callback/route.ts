import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { exchangeCode, myChannel } from "../../../../lib/google";
import { forbidden, isLocal } from "../../../../lib/local";
import { saveChannel } from "../../../../lib/store";

export async function GET(request: Request) {
  // Google chuyển hướng về đây nên không kiểm tra Origin, chỉ kiểm tra Host và state.
  if (!isLocal(new Request(request.url, { headers: { host: request.headers.get("host") ?? "" } })))
    return forbidden();

  const url = new URL(request.url);
  const back = new URL("/upload", `http://${request.headers.get("host")}`);
  try {
    const expected = (await cookies()).get("oauth_state")?.value;
    if (!expected || url.searchParams.get("state") !== expected)
      throw new Error("Phiên đăng nhập không khớp, hãy kết nối lại.");
    const code = url.searchParams.get("code");
    if (!code) throw new Error("Bạn chưa cấp quyền cho app.");
    const tokens = await exchangeCode(code);
    if (!tokens.refresh_token) throw new Error("Google không trả về token dài hạn, hãy thử lại.");
    const channel = await myChannel(tokens.access_token);
    await saveChannel({ ...channel, refreshToken: tokens.refresh_token });
  } catch (e) {
    back.searchParams.set("error", (e as Error).message);
  }
  const res = NextResponse.redirect(back);
  res.cookies.delete("oauth_state");
  return res;
}
