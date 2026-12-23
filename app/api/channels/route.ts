import { forbidden, isLocal } from "../../../lib/local";
import { removeChannel } from "../../../lib/store";

export async function DELETE(request: Request) {
  if (!isLocal(request)) return forbidden();
  await removeChannel(new URL(request.url).searchParams.get("id") ?? "");
  return Response.json({ ok: true });
}
