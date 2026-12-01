import { NextResponse } from "next/server";
import { getAppDb } from "@/lib/db";
import { settings } from "@/lib/db/schema";
import { sanitize, type Settings } from "@/lib/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Settings live in the database (not the browser), so the desktop app and the browser share them.
async function load(): Promise<Settings> {
  const rows = await (await getAppDb()).select().from(settings);
  const raw: Record<string, unknown> = {};
  for (const r of rows) {
    try {
      raw[r.key] = JSON.parse(r.value);
    } catch {
      /* ignore a bad value; the default is used */
    }
  }
  return sanitize(raw);
}

export async function GET() {
  return NextResponse.json(await load());
}

export async function PUT(req: Request) {
  const patch = (await req.json()) as Partial<Settings>;
  const next = sanitize({ ...(await load()), ...patch });
  const db = await getAppDb();
  for (const key of Object.keys(patch) as (keyof Settings)[]) {
    if (!(key in next)) continue;
    const value = JSON.stringify(next[key]);
    await db.insert(settings).values({ key, value }).onConflictDoUpdate({ target: settings.key, set: { value } });
  }
  return NextResponse.json(next);
}
