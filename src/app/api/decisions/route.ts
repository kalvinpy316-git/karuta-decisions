import { NextResponse } from "next/server";
import { setDecision, type Choice } from "@/lib/collection";

export const runtime = "nodejs";

const CHOICES = new Set(["keep", "use", "burn"]);

export async function POST(req: Request) {
  const body = (await req.json()) as { code?: string; choice?: string | null; note?: string };
  if (!body.code) return NextResponse.json({ error: "Missing card code." }, { status: 400 });
  if (body.choice !== null && !CHOICES.has(body.choice ?? "")) {
    return NextResponse.json({ error: "Choice must be keep, use, burn or null." }, { status: 400 });
  }
  try {
    await setDecision(body.code, body.choice as Choice | null, (body.note ?? "").slice(0, 500));
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 404 });
  }
}
