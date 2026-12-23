import { NextResponse } from "next/server";
import { authUrl } from "../../../lib/google";
import { forbidden, isLocal } from "../../../lib/local";

export async function GET(request: Request) {
  if (!isLocal(request)) return forbidden();
  const state = crypto.randomUUID();
  try {
    const res = NextResponse.redirect(authUrl(state));
    res.cookies.set("oauth_state", state, { httpOnly: true, sameSite: "lax", maxAge: 600 });
    return res;
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
