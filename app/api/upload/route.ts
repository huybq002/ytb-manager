import { accessToken } from "../../../lib/google";
import { forbidden, isLocal } from "../../../lib/local";
import { validate, type Metadata } from "../../../lib/metadata";
import { listChannels } from "../../../lib/store";
import { sendChunk, startUpload } from "../../../lib/upload";

type Session = { url: string; size: number; type: string };
const g = globalThis as { uploads?: Map<string, Session> };
const sessions = (g.uploads ??= new Map());

const error = (message: string, status = 400) => Response.json({ error: message }, { status });

/** Bước 1: nhận thông tin video, tạo phiên tải lên. */
export async function POST(request: Request) {
  if (!isLocal(request)) return forbidden();
  try {
    const { channelId, metadata, size, type } = (await request.json()) as {
      channelId: string; metadata: Metadata; size: number; type: string;
    };
    const invalid = validate(metadata);
    if (invalid.length) return error(invalid.join(" "));
    const channel = (await listChannels()).find((c) => c.id === channelId);
    if (!channel) return error("Kênh chưa được kết nối.", 404);
    const access = await accessToken(channel.refreshToken);
    const id = crypto.randomUUID();
    sessions.set(id, { url: await startUpload(access, metadata, size, type), size, type });
    return Response.json({ id });
  } catch (e) {
    return error((e as Error).message, 502);
  }
}

/** Bước 2: nhận từng đoạn file và chuyển sang YouTube. */
export async function PUT(request: Request) {
  if (!isLocal(request)) return forbidden();
  const params = new URL(request.url).searchParams;
  const id = params.get("id") ?? "";
  const session = sessions.get(id);
  if (!session) return error("Phiên tải lên không còn, hãy đăng lại.", 404);
  try {
    const chunk = new Uint8Array(await request.arrayBuffer());
    const start = Number(params.get("start"));
    const result = await sendChunk(session.url, chunk, start, session.size, session.type);
    if ("videoId" in result) sessions.delete(id);
    return Response.json(result);
  } catch (e) {
    return error((e as Error).message, 502);
  }
}
