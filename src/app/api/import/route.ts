import { NextResponse } from "next/server";
import { KsheetError, parseKsheet } from "@/lib/ksheet";
import { saveSnapshot } from "@/lib/collection";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "No file received." }, { status: 400 });
  if (file.size > 20 * 1024 * 1024) return NextResponse.json({ error: "File is over 20 MB." }, { status: 400 });

  try {
    const { cards, warnings } = parseKsheet(await file.text());
    const snap = await saveSnapshot(file.name, cards);
    return NextResponse.json({ snapshot: snap, warnings });
  } catch (e) {
    if (e instanceof KsheetError) return NextResponse.json({ error: e.message }, { status: 422 });
    console.error(e);
    return NextResponse.json({ error: "Import failed: " + (e as Error).message }, { status: 500 });
  }
}
