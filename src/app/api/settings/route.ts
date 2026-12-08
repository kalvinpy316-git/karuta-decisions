import { NextResponse } from "next/server";
import { getAppDb } from "@/lib/db";
import { settings } from "@/lib/db/schema";
import { sanitize, type Settings } from "@/lib/settings";
import { loadSettings as load } from "@/lib/settings-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Settings live in the database (not the browser), so the desktop app and the browser share them.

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
