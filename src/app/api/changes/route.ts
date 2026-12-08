import { NextResponse } from "next/server";
import { loadChanges, saveDeparture, type DepartureReason } from "@/lib/collection";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await loadChanges());
}

/** Say why a gone card left: { code, reason: traded|burned|gifted|unknown|null, note? }. reason null clears it. */
export async function POST(req: Request) {
  const body = (await req.json()) as { code?: string; reason?: DepartureReason | null; note?: string };
  if (!body.code) return NextResponse.json({ error: "Need a card code." }, { status: 400 });
  try {
    await saveDeparture(body.code, body.reason ?? null, typeof body.note === "string" ? body.note : "");
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
