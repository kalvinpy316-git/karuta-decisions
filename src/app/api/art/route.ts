import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { cards } from "@/lib/db/schema";
import { currentArtKeys, loadCollection } from "@/lib/collection";
import { artCoverage, clearCardImage, confirmSuggestion, setCardImage, enqueueMissing, listArt, pendingKeys, resetArt, retryWithFandom, setManual, setNone } from "@/lib/art/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Art status for the active profile's cards (their characters plus any card's own image), and what is
 * still being looked up. The art table is shared by every profile, so sending all of it was ~10× too much.
 */
export async function GET() {
  const [rows, keys] = await Promise.all([listArt(), currentArtKeys()]);
  return NextResponse.json({
    art: rows
      .filter((r) => !keys || keys.has(r.key))
      .map(({ key, status, file, matched, confidence, updatedAt }) => ({ key, status, hasFile: !!file, matched, confidence, updatedAt })),
    pending: pendingKeys(),
  });
}

async function cardItem(code: string) {
  const [row] = await (await getDb()).select().from(cards).where(eq(cards.code, code));
  if (!row) return null;
  const c = JSON.parse(row.data) as { character: string; series: string };
  return { character: c.character, series: c.series };
}

/** Actions: resolve (look up all missing art) · fandomRetry (missing art, Fandom wikis only; optional series) · choose (use an image link) · confirm (accept an unsure match) · reset · none. */
export async function POST(req: Request) {
  const body = (await req.json()) as { action?: string; code?: string; url?: string; label?: string; anilistId?: number; series?: string };
  try {
    if (body.action === "resolve") {
      const { cards: current } = await loadCollection();
      await enqueueMissing(current.map((c) => ({ character: c.character, series: c.series })));
      return NextResponse.json({ pending: pendingKeys().length });
    }
    if (body.action === "fandomRetry") {
      const { cards: current } = await loadCollection();
      const queued = await retryWithFandom(
        current.map((c) => ({ character: c.character, series: c.series })),
        body.series || undefined,
      );
      return NextResponse.json({ queued });
    }
    if (body.action === "coverage") {
      const { cards: current } = await loadCollection();
      return NextResponse.json({ series: await artCoverage(current.map((c) => ({ character: c.character, series: c.series }))) });
    }
    const item = body.code ? await cardItem(body.code) : null;
    if (!item) return NextResponse.json({ error: "Unknown card." }, { status: 404 });
    if (body.action === "cardImage" && body.url) {
      await setCardImage(body.code!, item, { url: body.url, label: "Karuta card image" });
    } else if (body.action === "clearCardImage") {
      await clearCardImage(body.code!);
    } else if (body.action === "choose" && body.url) {
      await setManual(item, { url: body.url, label: body.label, anilistId: body.anilistId });
    } else if (body.action === "confirm") {
      await confirmSuggestion(item);
    } else if (body.action === "reset") {
      await resetArt(item);
    } else if (body.action === "none") {
      await setNone(item);
    } else {
      return NextResponse.json({ error: "Unknown action." }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 422 });
  }
}
