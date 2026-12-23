"use client";

import { useState, type FormEvent } from "react";
import { parseTags, validate, type Metadata, type Privacy } from "../../lib/metadata";
import { CHUNK_SIZE } from "../../lib/upload";

type Channel = { id: string; title: string };
type Text = { title: string; description: string; tags: string };
type Status = { message: string; videoId?: string };

const empty: Text = { title: "", description: "", tags: "" };

async function send(id: string, file: File, onProgress: (p: number) => void) {
  let start = 0;
  while (start < file.size) {
    onProgress(Math.floor((start / file.size) * 100));
    const res = await fetch(`/api/upload?id=${id}&start=${start}`, {
      method: "PUT",
      body: file.slice(start, start + CHUNK_SIZE),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    if (data.videoId) return data.videoId as string;
    if (data.next <= start) throw new Error("YouTube không nhận thêm dữ liệu, hãy đăng lại.");
    start = data.next;
  }
  throw new Error("Đã gửi hết file nhưng YouTube chưa xác nhận.");
}

function Fields({ value, onChange, fallback }: {
  value: Text; onChange: (v: Text) => void; fallback?: Text;
}) {
  return (
    <>
      <input placeholder={fallback?.title || "Tiêu đề"} value={value.title}
        onChange={(e) => onChange({ ...value, title: e.target.value })} />
      <textarea rows={4} placeholder={fallback?.description || "Mô tả"} value={value.description}
        onChange={(e) => onChange({ ...value, description: e.target.value })} />
      <input placeholder={fallback?.tags || "Tags, cách nhau bằng dấu phẩy"} value={value.tags}
        onChange={(e) => onChange({ ...value, tags: e.target.value })} />
    </>
  );
}

export default function UploadForm({ channels }: { channels: Channel[] }) {
  const [file, setFile] = useState<File | null>(null);
  const [common, setCommon] = useState<Text>(empty);
  const [own, setOwn] = useState<Record<string, Text>>({});
  const [selected, setSelected] = useState<string[]>([]);
  const [privacy, setPrivacy] = useState<Privacy>("private");
  const [publishAt, setPublishAt] = useState("");
  const [kids, setKids] = useState("");
  const [synthetic, setSynthetic] = useState(false);
  const [status, setStatus] = useState<Record<string, Status>>({});
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  // Ô để trống của từng kênh sẽ dùng nội dung chung.
  const metadataFor = (id: string): Metadata => ({
    title: own[id]?.title || common.title,
    description: own[id]?.description || common.description,
    tags: parseTags(own[id]?.tags || common.tags),
    privacy,
    publishAt: publishAt ? new Date(publishAt).toISOString() : undefined,
    madeForKids: kids === "" ? (undefined as unknown as boolean) : kids === "yes",
    synthetic,
  });

  const report = (id: string, s: Status) => setStatus((all) => ({ ...all, [id]: s }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    // Không đăng lại kênh đã đăng xong, tránh trùng video.
    const targets = channels.filter((c) => selected.includes(c.id) && !status[c.id]?.videoId);
    const problems = targets.flatMap((c) => validate(metadataFor(c.id)).map((e) => `${c.title}: ${e}`));
    if (!file) problems.push("Chưa chọn file video.");
    if (!targets.length) problems.push("Chưa chọn kênh cần đăng.");
    setErrors(problems);
    if (!file || problems.length) return;

    setBusy(true);
    for (const channel of targets) {
      try {
        report(channel.id, { message: "Đang chuẩn bị..." });
        const type = file.type || "video/*";
        const res = await fetch("/api/upload", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            channelId: channel.id, metadata: metadataFor(channel.id), size: file.size, type,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        const videoId = await send(data.id, file, (p) =>
          report(channel.id, { message: `Đang tải lên ${p}%` }));
        report(channel.id, { message: "Đã đăng", videoId });
      } catch (e) {
        report(channel.id, { message: (e as Error).message });
      }
    }
    setBusy(false);
  }

  async function disconnect(id: string) {
    if (!confirm("Ngắt kết nối kênh này khỏi app?")) return;
    await fetch(`/api/channels?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    location.reload();
  }

  return (
    <form className="upload" onSubmit={submit}>
      <label>File video
        <input type="file" accept="video/*" onChange={(e) => {
          setFile(e.target.files?.[0] ?? null);
          setStatus({});
        }} />
      </label>

      <fieldset>
        <legend>Nội dung chung</legend>
        <Fields value={common} onChange={setCommon} />
      </fieldset>

      {channels.map((c) => (
        <fieldset key={c.id}>
          <legend>
            <label>
              <input type="checkbox" checked={selected.includes(c.id)}
                onChange={(e) => setSelected((s) =>
                  e.target.checked ? [...s, c.id] : s.filter((x) => x !== c.id))} />
              {c.title}
            </label>
          </legend>
          {selected.includes(c.id) && (
            <>
              <p className="muted">Để trống để dùng nội dung chung.</p>
              <Fields value={own[c.id] ?? empty} fallback={common}
                onChange={(v) => setOwn((o) => ({ ...o, [c.id]: v }))} />
            </>
          )}
          <button type="button" className="link" disabled={busy} onClick={() => disconnect(c.id)}>
            Ngắt kết nối
          </button>
          {status[c.id] && (
            <p role="status">
              {status[c.id].message}{" "}
              {status[c.id].videoId && (
                <a href={`https://studio.youtube.com/video/${status[c.id].videoId}/edit`}
                  target="_blank" rel="noreferrer">Mở trong Studio</a>
              )}
            </p>
          )}
        </fieldset>
      ))}

      <label>Video dành cho trẻ em?
        <select value={kids} onChange={(e) => setKids(e.target.value)}>
          <option value="">-- Chọn --</option>
          <option value="yes">Có</option>
          <option value="no">Không</option>
        </select>
      </label>
      <label>
        <input type="checkbox" checked={synthetic} onChange={(e) => setSynthetic(e.target.checked)} />
        Có nội dung AI trông như thật (khai báo với YouTube)
      </label>
      <label>Hiển thị
        <select value={privacy} disabled={!!publishAt}
          onChange={(e) => setPrivacy(e.target.value as Privacy)}>
          <option value="private">Riêng tư</option>
          <option value="unlisted">Không công khai</option>
          <option value="public">Công khai</option>
        </select>
      </label>
      <label>Hẹn giờ công khai (không bắt buộc)
        <input type="datetime-local" value={publishAt} onChange={(e) => setPublishAt(e.target.value)} />
      </label>

      {selected.length > 1 && (
        <p className="muted">Đăng cùng một video lên nhiều kênh có thể bị YouTube coi là nội dung lặp lại.</p>
      )}
      <p className="muted">
        Khi project Google chưa qua audit, YouTube khóa video đăng qua API ở chế độ riêng tư.
      </p>
      {errors.map((e) => <p role="alert" key={e}>{e}</p>)}
      <button disabled={busy}>{busy ? "Đang đăng..." : "Đăng video"}</button>
    </form>
  );
}
