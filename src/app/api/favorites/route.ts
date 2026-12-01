import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { favorites } from "@/lib/db/schema";
import { normalize } from "@/lib/art/match";

export const runtime = "nodejs";

/** Star or unstar a card (key = code) or a whole series (key = series name). */
export async function POST(req: Request) {
  const body = (await req.json()) as { kind?: string; key?: string; on?: boolean };
  if ((body.kind !== "card" && body.kind !== "series") || !body.key) {
    return NextResponse.json({ error: "Need kind (card or series) and key." }, { status: 400 });
  }
  const kind = body.kind;
  const key = kind === "series" ? normalize(body.key) : body.key;
  const db = await getDb();
  if (body.on) {
    await db.insert(favorites).values({ kind, key, label: body.key.slice(0, 200), createdAt: Date.now() }).onConflictDoNothing();
  } else {
    await db.delete(favorites).where(and(eq(favorites.kind, kind), eq(favorites.key, key)));
  }
  return NextResponse.json({ ok: true });
}
