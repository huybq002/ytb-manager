import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";

export type Channel = { id: string; title: string; refreshToken: string };

// File chứa token đăng nhập: chỉ nằm trên máy, đã được .gitignore.
const dir = () => process.env.DATA_DIR ?? join(process.cwd(), ".data");
const file = () => join(dir(), "channels.json");

export async function listChannels(): Promise<Channel[]> {
  try {
    return JSON.parse(await readFile(file(), "utf8"));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw e;
  }
}

async function write(channels: Channel[]) {
  await mkdir(dir(), { recursive: true, mode: 0o700 });
  const tmp = `${file()}.tmp`;
  await writeFile(tmp, JSON.stringify(channels, null, 2), { mode: 0o600 });
  await rename(tmp, file());
}

export async function saveChannel(channel: Channel) {
  const others = (await listChannels()).filter((c) => c.id !== channel.id);
  await write([...others, channel]);
}

export async function removeChannel(id: string) {
  await write((await listChannels()).filter((c) => c.id !== id));
}
