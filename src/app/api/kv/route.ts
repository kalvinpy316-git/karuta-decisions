import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getAppDb, getDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Small JSON values kept in a database's meta table.
 * profile: jobBoard (Workers → Job board), wallet (Shop → what you have) · tags (Tags) · app: shopItems (Tools → your items), rates (Tools → Converters).
 */
const KEYS: Record<string, "profile" | "app"> = { jobBoard: "profile", wallet: "profile", binder: "profile", tags: "profile", shopItems: "app", rates: "app" };
const MAX = 200_000;

async function dbFor(key: string) {
  return KEYS[key] === "app" ? getAppDb() : getDb();
}

export async function GET(req: Request) {
  const key = new URL(req.url).searchParams.get("key") ?? "";
  if (!KEYS[key]) return NextResponse.json({ error: "Unknown key." }, { status: 400 });
  // .all, not .get: drizzle's .get throws on libsql when there is no row.
  const [row] = await (await dbFor(key)).all<{ value: string }>(sql`SELECT value FROM meta WHERE key = ${"kv:" + key}`);
  return NextResponse.json({ value: row ? JSON.parse(row.value) : null });
}

export async function PUT(req: Request) {
  const { key, value } = (await req.json()) as { key?: string; value?: unknown };
  if (!key || !KEYS[key]) return NextResponse.json({ error: "Unknown key." }, { status: 400 });
  const json = JSON.stringify(value ?? null);
  if (json.length > MAX) return NextResponse.json({ error: "Too large." }, { status: 413 });
  await (await dbFor(key)).run(sql`INSERT OR REPLACE INTO meta (key, value) VALUES (${"kv:" + key}, ${json})`);
  return NextResponse.json({ ok: true });
}
