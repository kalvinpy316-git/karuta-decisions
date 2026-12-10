import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Hooks = { restart?: () => void; emoji?: () => boolean };
/** Set by electron/main.cjs, which runs this server in its own process. Missing in the browser version. */
const hooks = () => (globalThis as { __karutaDesktop?: Hooks }).__karutaDesktop;

export async function GET() {
  return NextResponse.json({ desktop: Boolean(hooks()?.restart) });
}

/** { action: "restart" }: relaunch the desktop app (it rebuilds first if the code changed). { action: "emoji" }: open the system emoji picker. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { action?: string };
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
