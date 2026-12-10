import { NextResponse } from "next/server";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { UpdateState } from "@/lib/update";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Hooks = {
  version?: string;
  restart?: () => void;
  emoji?: () => boolean;
  update?: { state: () => UpdateState; check: () => Promise<UpdateState>; download: () => UpdateState; installFile: (file: string) => Promise<UpdateState> };
};
/** Set by electron/main.cjs, which runs this server in its own process. Missing in the browser version. */
const hooks = () => (globalThis as { __karutaDesktop?: Hooks }).__karutaDesktop;

export async function GET() {
  const h = hooks();
  return NextResponse.json({ desktop: Boolean(h?.restart), version: h?.version ?? null, update: h?.update?.state() ?? null });
}

/**
 * { action: "restart" }: relaunch the desktop app (it rebuilds first if the code changed).
 * { action: "emoji" }: open the system emoji picker.
 * { action: "update-check" | "update-download" }: look for / fetch a new version (shared release only).
 * multipart form with an update zip ("file"): install an update you downloaded yourself.
 */
export async function POST(req: Request) {
  if ((req.headers.get("content-type") ?? "").startsWith("multipart/form-data")) return installFromFile(req);
  const body = (await req.json().catch(() => ({}))) as { action?: string };
  const update = hooks()?.update;
  if (body.action === "update-check" || body.action === "update-download") {
    if (!update) return NextResponse.json({ error: "Updates work in the desktop app." }, { status: 409 });
    return NextResponse.json({ update: body.action === "update-check" ? await update.check() : update.download() });
  }
  if (body.action === "emoji") {
    const emoji = hooks()?.emoji;
    if (!emoji) return NextResponse.json({ error: "The emoji panel opens by itself only in the desktop app." }, { status: 409 });
    return emoji() ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "This system has no emoji panel." }, { status: 409 });
  }
  if (body.action !== "restart") return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  const restart = hooks()?.restart;
  if (!restart) return NextResponse.json({ error: "Restart only works in the desktop app. Reload this tab instead." }, { status: 409 });
  // Answer first, then restart, so the page sees that it worked.
  setTimeout(restart, 300);
  return NextResponse.json({ ok: true });
}

async function installFromFile(req: Request) {
  const update = hooks()?.update;
  if (!update?.state().supported) return NextResponse.json({ error: "Installing updates works in the shared desktop release." }, { status: 409 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || !/\.zip$/i.test(file.name)) return NextResponse.json({ error: "Choose the Karuta-Decisions-update.zip file." }, { status: 400 });
  if (file.size > 400 * 1024 * 1024) return NextResponse.json({ error: "That file is too big to be an update." }, { status: 400 });
  const tmp = path.join(os.tmpdir(), `karuta-update-${Date.now()}.zip`);
  try {
    fs.writeFileSync(tmp, Buffer.from(await file.arrayBuffer()));
    const state = await update.installFile(tmp);
    return NextResponse.json({ update: state }, { status: state.status === "error" ? 400 : 200 });
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}
