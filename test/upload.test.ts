import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseTags, toResource, validate, type Metadata } from "../lib/metadata.ts";
import { sendChunk } from "../lib/upload.ts";
import { isLocal } from "../lib/local.ts";
import { listChannels, removeChannel, saveChannel } from "../lib/store.ts";

const meta: Metadata = {
  title: "Xin chào", description: "", tags: [], privacy: "public",
  madeForKids: true, synthetic: false,
};

test("kiểm tra thông tin video", () => {
  assert.deepEqual(parseTags(" a, b c ,,"), ["a", "b c"]);
  assert.deepEqual(validate(meta), []);
  assert.equal(validate({ ...meta, title: "x".repeat(101) }).length, 1);
  assert.equal(validate({ ...meta, description: "ệ".repeat(1700) }).length, 1);
  assert.equal(validate({ ...meta, tags: ["x".repeat(501)] }).length, 1);
  assert.equal(validate({ ...meta, publishAt: "2000-01-01T00:00:00Z" }).length, 1);
  assert.equal(validate({ ...meta, madeForKids: undefined as any }).length, 1);
});

test("hẹn giờ thì gửi riêng tư kèm publishAt", () => {
  const { status } = toResource({ ...meta, publishAt: "2099-01-01T07:00:00+07:00" });
  assert.equal(status.privacyStatus, "private");
  assert.equal(status.publishAt, "2099-01-01T00:00:00.000Z");
});

test("chỉ nhận yêu cầu từ chính máy này", () => {
  const req = (headers: Record<string, string>) => new Request("http://x", { headers });
  assert.ok(isLocal(req({ host: "localhost:3000" })));
  assert.ok(isLocal(req({ host: "localhost:3000", origin: "http://localhost:3000" })));
  assert.ok(!isLocal(req({ host: "localhost:3000", origin: "https://evil.example" })));
  assert.ok(!isLocal(req({ host: "evil.example" })));
});

test("lưu kênh, không trùng, file chỉ chủ máy đọc được", async () => {
  process.env.DATA_DIR = await mkdtemp(join(tmpdir(), "ytb-"));
  await saveChannel({ id: "a", title: "A", refreshToken: "1" });
  await saveChannel({ id: "a", title: "A2", refreshToken: "2" });
  assert.deepEqual((await listChannels()).map((c) => c.title), ["A2"]);
  assert.equal((await stat(join(process.env.DATA_DIR, "channels.json"))).mode & 0o777, 0o600);
  await removeChannel("a");
  assert.deepEqual(await listChannels(), []);
});

test("gửi theo đoạn: 308 cho vị trí tiếp theo, đoạn cuối cho id video", async (t) => {
  const ranges: string[] = [];
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    ranges.push((init.headers as Record<string, string>)["content-range"]);
    return ranges.length === 1
      ? new Response(null, { status: 308, headers: { range: "bytes=0-3" } })
      : Response.json({ id: "v1" });
  });
  assert.deepEqual(await sendChunk("u", new Uint8Array(4), 0, 6, "video/mp4"), { next: 4 });
  assert.deepEqual(await sendChunk("u", new Uint8Array(2), 4, 6, "video/mp4"), { videoId: "v1" });
  assert.deepEqual(ranges, ["bytes 0-3/6", "bytes 4-5/6"]);
});
