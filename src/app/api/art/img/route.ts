import fs from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { getAppDb } from "@/lib/db";
import { art } from "@/lib/db/schema";
import { CACHE_DIR, MIME } from "@/lib/art/store";

export const runtime = "nodejs";

/** Serves a cached art image by art key. Images never change under the same ?v=, so they cache well. */
export async function GET(req: Request) {
  const key = new URL(req.url).searchParams.get("key") ?? "";
  const [row] = await (await getAppDb()).select().from(art).where(eq(art.key, key));
  if (!row?.file) return new Response(null, { status: 404 });
  const file = path.join(CACHE_DIR, path.basename(row.file));
  if (!fs.existsSync(file)) return new Response(null, { status: 404 });
  const ext = path.extname(file).slice(1).toLowerCase();
  return new Response(new Uint8Array(fs.readFileSync(file)), {
    headers: { "Content-Type": MIME[ext] ?? "application/octet-stream", "Cache-Control": "private, max-age=31536000, immutable" },
  });
}
