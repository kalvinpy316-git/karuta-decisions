import { NextResponse } from "next/server";
import { setDecision, setDecisions, type Choice } from "@/lib/collection";

export const runtime = "nodejs";

const CHOICES = new Set(["keep", "use", "trade", "burn"]);

/** One card: { code, choice, note }. Many: { codes: [...], choice } (each card keeps its note). */
export async function POST(req: Request) {
  const body = (await req.json()) as { code?: string; codes?: string[]; choice?: string | null; note?: string };
  if (body.choice !== null && !CHOICES.has(body.choice ?? "")) {
    return NextResponse.json({ error: "Choice must be keep, use, trade, burn or null." }, { status: 400 });
  }
  try {
    if (Array.isArray(body.codes)) {
      const saved = await setDecisions(body.codes.slice(0, 20000).map(String), body.choice as Choice | null);
      return NextResponse.json({ ok: true, saved });
    }
    if (!body.code) return NextResponse.json({ error: "Missing card code." }, { status: 400 });
    await setDecision(body.code, body.choice as Choice | null, (body.note ?? "").slice(0, 500));
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 404 });
  }
}
