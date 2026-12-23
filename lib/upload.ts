import { toResource, type Metadata } from "./metadata.ts";

const UPLOAD_URL =
  "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status";

async function fail(res: Response): Promise<never> {
  const body = await res.json().catch(() => null);
  throw new Error(`YouTube API ${res.status}: ${body?.error?.message ?? res.statusText}`);
}

/** Tạo phiên tải lên, trả về URL để gửi file. */
export async function startUpload(
  access: string,
  metadata: Metadata,
  size: number,
  type: string,
): Promise<string> {
  const res = await fetch(UPLOAD_URL, {
    method: "POST",
    headers: {
      authorization: `Bearer ${access}`,
      "content-type": "application/json; charset=UTF-8",
      "x-upload-content-length": String(size),
      "x-upload-content-type": type,
    },
    body: JSON.stringify(toResource(metadata)),
    cache: "no-store",
  });
  if (!res.ok) await fail(res);
  const location = res.headers.get("location");
  if (!location) throw new Error("YouTube không trả về địa chỉ tải lên.");
  return location;
}

// Gửi từng đoạn để mỗi yêu cầu ngắn: Node cắt yêu cầu kéo dài quá 5 phút.
// Kích thước phải là bội số của 256 KB.
export const CHUNK_SIZE = 8 * 1024 * 1024;

export type Progress = { videoId: string } | { next: number };

/** Chuyển một đoạn file sang YouTube, không lưu xuống đĩa. */
export async function sendChunk(
  url: string,
  chunk: Uint8Array,
  start: number,
  size: number,
  type: string,
): Promise<Progress> {
  const res = await fetch(url, {
    method: "PUT",
    headers: {
      "content-type": type,
      "content-range": `bytes ${start}-${start + chunk.length - 1}/${size}`,
    },
    body: chunk as BodyInit,
    redirect: "manual",
    cache: "no-store",
  });
  // 308: YouTube đã nhận một phần, header Range cho biết tới đâu.
  if (res.status === 308) {
    const range = /-(\d+)$/.exec(res.headers.get("range") ?? "");
    return { next: range ? Number(range[1]) + 1 : 0 };
  }
  if (!res.ok) await fail(res);
  return { videoId: (await res.json()).id };
}
