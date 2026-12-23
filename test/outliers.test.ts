import { test } from "node:test";
import assert from "node:assert/strict";
import { median, parseDuration, rankOutliers, type Video } from "../lib/outliers.ts";

const video = (id: string, views: number, seconds = 600, channelId = "a"): Video => ({
  id, views, seconds, channelId,
  title: id, channelTitle: channelId, publishedAt: "2026-01-01T00:00:00Z", thumbnail: "",
});

test("parseDuration", () => {
  assert.equal(parseDuration("PT1H2M3S"), 3723);
  assert.equal(parseDuration("PT45S"), 45);
  assert.equal(parseDuration("P1DT1S"), 86401);
  assert.equal(parseDuration("P0D"), 0);
});

test("median", () => {
  assert.equal(median([]), 0);
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 2, 3]), 2.5);
});

test("so với video cùng dạng của cùng kênh, không tính chính nó", () => {
  const hit = video("hit", 1000);
  const history = [
    hit,
    ...[1, 2, 3, 4, 5].map((i) => video(`l${i}`, 100)),
    ...[1, 2, 3, 4, 5].map((i) => video(`s${i}`, 999999, 30)),
    video("other", 5, 600, "b"),
  ];
  const [r] = rankOutliers([hit], history);
  assert.equal(r.typicalViews, 100);
  assert.equal(r.score, 10);
});

test("bỏ kênh thiếu dữ liệu và sắp xếp theo điểm", () => {
  const history = [1, 2, 3, 4, 5].map((i) => video(`h${i}`, 100));
  const ranked = rankOutliers(
    [video("low", 200), video("high", 900), video("new", 5000, 600, "b")],
    history,
  );
  assert.deepEqual(ranked.map((r) => r.id), ["high", "low"]);
});
