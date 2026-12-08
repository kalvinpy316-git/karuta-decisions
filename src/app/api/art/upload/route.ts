import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { cards } from "@/lib/db/schema";
import { setCardImage, setManual } from "@/lib/art/store";

export const runtime = "nodejs";

/**
 * Use your own image file (uploaded, pasted or dropped) as art.
 * scope=card: for this one card only (the real Karuta card with its frame); otherwise for every copy of the character.
 */
export async function POST(req: Request) {
  const form = await req.formData();
  const file = form.get("file");
  const code = String(form.get("code") ?? "");
  const scope = String(form.get("scope") ?? "character");
  if (!(file instanceof File)) return NextResponse.json({ error: "No image received." }, { status: 400 });
  const [row] = await (await getDb()).select().from(cards).where(eq(cards.code, code));
  if (!row) return NextResponse.json({ error: "Unknown card." }, { status: 404 });
  const c = JSON.parse(row.data) as { character: string; series: string };
  try {
    const input = { bytes: Buffer.from(await file.arrayBuffer()), mime: file.type.toLowerCase(), label: file.name || "your image" };
    if (scope === "card") await setCardImage(code, c, { ...input, label: "Karuta card image" });
    else await setManual(c, input);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 422 });
  }
}
