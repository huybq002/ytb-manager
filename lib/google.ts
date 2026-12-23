const TOKEN_URL = "https://oauth2.googleapis.com/token";

export const SCOPES = [
  "https://www.googleapis.com/auth/youtube.upload",
  "https://www.googleapis.com/auth/youtube.readonly",
];

export const redirectUri = () =>
  `${process.env.APP_URL ?? "http://localhost:3000"}/api/auth/callback`;

function client() {
  const id = process.env.GOOGLE_CLIENT_ID;
  const secret = process.env.GOOGLE_CLIENT_SECRET;
  if (!id || !secret)
    throw new Error("Chưa điền GOOGLE_CLIENT_ID và GOOGLE_CLIENT_SECRET trong .env.local.");
  return { id, secret };
}

export function authUrl(state: string) {
  return `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
    client_id: client().id,
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent select_account",
    state,
  })}`;
}

async function token(params: Record<string, string>) {
  const { id, secret } = client();
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    body: new URLSearchParams({ client_id: id, client_secret: secret, ...params }),
    cache: "no-store",
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`Đăng nhập Google lỗi: ${data.error_description ?? data.error}`);
  return data as { access_token: string; refresh_token?: string };
}

export const exchangeCode = (code: string) =>
  token({ grant_type: "authorization_code", code, redirect_uri: redirectUri() });

export async function accessToken(refreshToken: string) {
  return (await token({ grant_type: "refresh_token", refresh_token: refreshToken })).access_token;
}

export async function myChannel(access: string) {
  const res = await fetch(
    "https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true",
    { headers: { authorization: `Bearer ${access}` }, cache: "no-store" },
  );
  const data = await res.json();
  if (!res.ok) throw new Error(`YouTube API ${res.status}: ${data.error?.message}`);
  const channel = data.items?.[0];
  if (!channel) throw new Error("Tài khoản này không có kênh YouTube.");
  return { id: channel.id as string, title: channel.snippet.title as string };
}
