import { test } from "node:test";
import assert from "node:assert/strict";
import { findOutliers } from "../lib/youtube.ts";

const item = (id: string, views: number) => ({
  id,
  snippet: { title: id, channelId: "c1", channelTitle: "Kênh", publishedAt: "2026-01-01T00:00:00Z", thumbnails: {} },
  statistics: { viewCount: String(views) },
  contentDetails: { duration: "PT10M" },
});

test("tìm, lấy lịch sử kênh rồi chấm điểm", async (t) => {
  const history = ["h1", "h2", "h3", "h4", "h5"];
  t.mock.method(globalThis, "fetch", async (input: string) => {
    const url = new URL(input);
    const path = url.pathname.split("/").pop();
    if (path === "search") return Response.json({ items: [{ id: { videoId: "hit" } }] });
    if (path === "channels")
      return Response.json({ items: [{ contentDetails: { relatedPlaylists: { uploads: "u1" } } }] });
    if (path === "playlistItems")
      return Response.json({ items: history.map((videoId) => ({ contentDetails: { videoId } })) });
    const ids = url.searchParams.get("id")!.split(",");
    return Response.json({ items: ids.map((id) => item(id, id === "hit" ? 500 : 100)) });
  });

  const [r] = await findOutliers({ query: "x", days: 30, short: false });
  assert.equal(r.id, "hit");
  assert.equal(r.score, 5);
});

test("báo lỗi của YouTube API", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ error: { message: "quota" } }, { status: 403 }),
  );
  await assert.rejects(findOutliers({ query: "x", days: 30, short: false }), /403: quota/);
});
