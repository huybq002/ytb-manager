export type Video = {
  id: string;
  title: string;
  channelId: string;
  channelTitle: string;
  publishedAt: string;
  views: number;
  seconds: number;
  thumbnail: string;
};

export type Outlier = Video & { typicalViews: number; score: number };

// Shorts của YouTube dài tối đa 3 phút.
export const isShort = (v: Pick<Video, "seconds">) => v.seconds <= 180;

export function parseDuration(iso: string): number {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(iso);
  if (!m) return 0;
  const [d, h, min, s] = m.slice(1).map((x) => Number(x ?? 0));
  return d * 86400 + h * 3600 + min * 60 + s;
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/**
 * Điểm đột phá = view của video / view trung vị của các video khác cùng kênh
 * và cùng dạng (Shorts hoặc video dài). Bỏ qua kênh có quá ít video để so sánh.
 */
export function rankOutliers(
  candidates: Video[],
  history: Video[],
  minSamples = 5,
): Outlier[] {
  const result: Outlier[] = [];
  for (const video of candidates) {
    const others = history.filter(
      (h) =>
        h.channelId === video.channelId &&
        h.id !== video.id &&
        isShort(h) === isShort(video),
    );
    if (others.length < minSamples) continue;
    const typicalViews = median(others.map((o) => o.views));
    if (typicalViews <= 0) continue;
    result.push({ ...video, typicalViews, score: video.views / typicalViews });
  }
  return result.sort((a, b) => b.score - a.score);
}
