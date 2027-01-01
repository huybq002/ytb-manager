import { findOutliers } from "../../lib/youtube";
import type { Outlier } from "../../lib/outliers";

type Search = { q?: string; days?: string; type?: string };

const fmt = new Intl.NumberFormat("vi-VN", { notation: "compact" });

export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  if (process.env.LOCAL_MODE === "false" || process.env.APP_URL?.startsWith("https://")) return <main><h1>Tính năng local</h1><p>Chức năng này chỉ chạy trên máy cá nhân.</p><a href="/dashboard">Quay lại dashboard</a></main>;
  const params = await searchParams;
  const query = (params.q ?? "").trim();
  const days = [7, 30, 90].includes(Number(params.days)) ? Number(params.days) : 30;
  const short = params.type === "short";

  let videos: Outlier[] = [];
  let error = "";
  if (query) {
    try {
      videos = await findOutliers({ query, days, short });
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
  }

  return (
    <main>
      <h1>Tìm video đột phá</h1>
      <form>
        <input name="q" defaultValue={query} placeholder="Từ khóa, ví dụ: truyện cho bé" required />
        <select name="days" defaultValue={days}>
          <option value="7">7 ngày qua</option>
          <option value="30">30 ngày qua</option>
          <option value="90">90 ngày qua</option>
        </select>
        <select name="type" defaultValue={short ? "short" : "long"}>
          <option value="long">Video dài</option>
          <option value="short">Shorts</option>
        </select>
        <button>Tìm</button>
      </form>

      {error && <p role="alert">{error}</p>}
      {query && !error && videos.length === 0 && <p>Không tìm thấy video nào đủ dữ liệu để so sánh.</p>}

      <ul>
        {videos.map((v) => (
          <li key={v.id}>
            <a href={`https://www.youtube.com/watch?v=${v.id}`} target="_blank" rel="noreferrer">
              <img src={v.thumbnail} alt="" />
              <div>{v.title}</div>
            </a>
            <div className="score">{v.score.toFixed(1)}× mức thường của kênh</div>
            <div className="muted">
              {v.channelTitle} · {fmt.format(v.views)} view (thường {fmt.format(v.typicalViews)}) ·{" "}
              {new Date(v.publishedAt).toLocaleDateString("vi-VN")}
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
