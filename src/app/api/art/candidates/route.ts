import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { cards } from "@/lib/db/schema";
import { candidatesFor } from "@/lib/art/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** AniList matches for a card, best first. ?q= searches a different name. */
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const [row] = await (await getDb()).select().from(cards).where(eq(cards.code, params.get("code") ?? ""));
  if (!row) return NextResponse.json({ error: "Unknown card." }, { status: 404 });
  const c = JSON.parse(row.data) as { character: string; series: string };
  try {
    return NextResponse.json({ candidates: await candidatesFor(c, params.get("q") ?? undefined) });
  } catch (e) {
    return NextResponse.json({ error: `AniList search failed: ${(e as Error).message}` }, { status: 502 });
  }
}
