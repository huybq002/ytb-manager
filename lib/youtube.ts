import { isShort, parseDuration, rankOutliers, type Outlier, type Video } from "./outliers.ts";

const API = "https://www.googleapis.com/youtube/v3";

async function get(path: string, params: Record<string, string>): Promise<any> {
  const key = process.env.YOUTUBE_API_KEY;
  const res = await fetch(`${API}/${path}?${new URLSearchParams(params)}`, {
    headers: key ? { "x-goog-api-key": key } : {},
    // Lưu kết quả 1 giờ để tiết kiệm hạn mức tìm kiếm.
    next: { revalidate: 3600 },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(`YouTube API ${res.status}: ${body?.error?.message ?? res.statusText}`);
  }
  return res.json();
}

async function getVideos(ids: string[]): Promise<Video[]> {
  const videos: Video[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    const data = await get("videos", {
      part: "snippet,statistics,contentDetails",
      id: ids.slice(i, i + 50).join(","),
    });
    for (const v of data.items) {
      // Kênh có thể ẩn số view; không tính các video đó.
      if (v.statistics?.viewCount === undefined) continue;
      videos.push({
        id: v.id,
        title: v.snippet.title,
        channelId: v.snippet.channelId,
        channelTitle: v.snippet.channelTitle,
        publishedAt: v.snippet.publishedAt,
        views: Number(v.statistics.viewCount),
        seconds: parseDuration(v.contentDetails.duration),
        thumbnail: v.snippet.thumbnails.medium?.url ?? "",
      });
    }
  }
  return videos;
}

export async function findOutliers(opts: {
  query: string;
  days: number;
  short: boolean;
}): Promise<Outlier[]> {
  // Làm tròn theo ngày để các lần tìm trong ngày dùng chung cache.
  const since = new Date(Date.now() - opts.days * 86_400_000);
  since.setUTCHours(0, 0, 0, 0);

  const search = await get("search", {
    part: "id",
    type: "video",
    q: opts.query,
    order: "viewCount",
    publishedAfter: since.toISOString(),
    relevanceLanguage: "vi",
    regionCode: "VN",
    maxResults: "50",
    ...(opts.short ? { videoDuration: "short" } : {}),
  });
  const found = await getVideos(search.items.map((i: any) => i.id.videoId));
  const candidates = found.filter((v) => isShort(v) === opts.short);
  if (candidates.length === 0) return [];

  const channelIds = [...new Set(candidates.map((v) => v.channelId))];
  const channels = await get("channels", {
    part: "contentDetails",
    id: channelIds.join(","),
    maxResults: "50",
  });

  const uploads = await Promise.all(
    channels.items.map((c: any) =>
      get("playlistItems", {
        part: "contentDetails",
        playlistId: c.contentDetails.relatedPlaylists.uploads,
        maxResults: "30",
      }).catch(() => ({ items: [] })),
    ),
  );
  const historyIds = uploads.flatMap((u: any) =>
    u.items.map((i: any) => i.contentDetails.videoId),
  );

  return rankOutliers(candidates, await getVideos(historyIds));
}
