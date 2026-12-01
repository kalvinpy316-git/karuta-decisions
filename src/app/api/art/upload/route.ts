import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { cards } from "@/lib/db/schema";
import { setManual } from "@/lib/art/store";

export const runtime = "nodejs";

/** Use your own image file (or a pasted screenshot) as a card's art. */
export async function POST(req: Request) {
  const form = await req.formData();
  const file = form.get("file");
  const code = String(form.get("code") ?? "");
  if (!(file instanceof File)) return NextResponse.json({ error: "No image received." }, { status: 400 });
  const [row] = await (await getDb()).select().from(cards).where(eq(cards.code, code));
  if (!row) return NextResponse.json({ error: "Unknown card." }, { status: 404 });
  const c = JSON.parse(row.data) as { character: string; series: string };
  try {
    await setManual(c, { bytes: Buffer.from(await file.arrayBuffer()), mime: file.type.toLowerCase(), label: file.name || "your image" });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 422 });
  }
}
