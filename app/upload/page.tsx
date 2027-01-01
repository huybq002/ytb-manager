import { listChannels } from "../../lib/store";
import UploadForm from "./form";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (process.env.LOCAL_MODE === "false" || process.env.APP_URL?.startsWith("https://")) return <main><h1>Tính năng local</h1><p>Chức năng này chỉ chạy trên máy cá nhân.</p><a href="/dashboard">Quay lại dashboard</a></main>;
  const { error } = await searchParams;
  // Không gửi token xuống trình duyệt.
  const channels = (await listChannels()).map(({ id, title }) => ({ id, title }));
  return (
    <main>
      <h1>Đăng video</h1>
      {error && <p role="alert">{error}</p>}
      <p>
        <a href="/api/auth">+ Kết nối kênh YouTube</a>
      </p>
      {channels.length === 0 ? <p>Chưa có kênh nào.</p> : <UploadForm channels={channels} />}
    </main>
  );
}
