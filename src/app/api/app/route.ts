import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Hooks = { restart?: () => void };
/** Set by electron/main.cjs, which runs this server in its own process. Missing in the browser version. */
const hooks = () => (globalThis as { __karutaDesktop?: Hooks }).__karutaDesktop;

export async function GET() {
  return NextResponse.json({ desktop: Boolean(hooks()?.restart) });
}

/** { action: "restart" }: relaunch the desktop app. It rebuilds first if the code changed. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { action?: string };
  if (body.action !== "restart") return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  const restart = hooks()?.restart;
  if (!restart) return NextResponse.json({ error: "Restart only works in the desktop app. Reload this tab instead." }, { status: 409 });
  // Answer first, then restart, so the page sees that it worked.
  setTimeout(restart, 300);
  return NextResponse.json({ ok: true });
}
