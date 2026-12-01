import { desc, eq, inArray, lt } from "drizzle-orm";
import { getDb } from "./db";
import { cards, decisions, favorites, rules as rulesTable, snapshotCards, snapshots } from "./db/schema";
import { normalize } from "./art/match";
import type { Card } from "./ksheet";
import { rules } from "@/rules";
import { rulesVersion, scoreCard, type Scored } from "./scoring";

export type Choice = "keep" | "use" | "burn";

/** What the browser gets per card. Private ID columns (dropper, grabber, guild) are left out. */
export interface CardView extends Omit<Card, "raw">, Scored {
  isNew: boolean;
  /** You starred this card / its whole series. Either one protects it from burn exports. */
  favorite: boolean;
  favoriteSeries: boolean;
  duplicates: number; // other copies with same character + edition
  decision: { choice: Choice; note: string; decidedAt: number } | null;
  workerGrades: Record<string, string>;
}

export interface CollectionView {
  snapshot: { id: number; importedAt: number; fileName: string; rowCount: number } | null;
  snapshotCount: number;
  rulesVersion: string;
  thresholds: { keepAtOrAbove: number; burnBelow: number };
  cards: CardView[];
}

async function loadFavorites() {
  const rows = await (await getDb()).select().from(favorites);
  return {
    cards: new Set(rows.filter((r) => r.kind === "card").map((r) => r.key)),
    series: new Set(rows.filter((r) => r.kind === "series").map((r) => r.key)),
  };
}

const favoriteReasons = (card: boolean, series: boolean) => [...(card ? ["favorite"] : []), ...(series ? ["favorite series"] : [])];

/** Store a parsed ksheet as a new dated snapshot. */
export async function saveSnapshot(fileName: string, parsed: Card[]) {
  const db = await getDb();
  const now = Date.now();
  return db.transaction(async (tx) => {
    const [snap] = await tx
      .insert(snapshots)
      .values({ importedAt: now, fileName, rowCount: parsed.length })
      .returning();
    for (const c of parsed) {
      const data = JSON.stringify(c);
      await tx.insert(snapshotCards).values({ snapshotId: snap.id, code: c.code, data });
      await tx
        .insert(cards)
        .values({ code: c.code, data, firstSeenSnapshot: snap.id, lastSeenSnapshot: snap.id })
        .onConflictDoUpdate({ target: cards.code, set: { data, lastSeenSnapshot: snap.id } });
    }
    return snap;
  });
}

async function ensureRulesRow() {
  const db = await getDb();
  const name = rulesVersion(rules);
  await db
    .insert(rulesTable)
    .values({ name, json: JSON.stringify(rules), firstUsedAt: Date.now() })
    .onConflictDoNothing();
  return name;
}

/** The latest snapshot's cards, scored with the current rules, plus saved decisions. */
export async function loadCollection(): Promise<CollectionView> {
  const db = await getDb();
  const version = await ensureRulesRow();
  const base = {
    rulesVersion: version,
    thresholds: { keepAtOrAbove: rules.keepAtOrAbove, burnBelow: rules.burnBelow },
  };
  const [latest] = await db.select().from(snapshots).orderBy(desc(snapshots.id)).limit(1);
  const snapshotCount = (await db.select({ id: snapshots.id }).from(snapshots)).length;
  if (!latest) return { ...base, snapshot: null, snapshotCount, cards: [] };

  const rows = await db.select().from(snapshotCards).where(eq(snapshotCards.snapshotId, latest.id));
  const parsed: Card[] = rows.map((r) => JSON.parse(r.data));
  const codes = parsed.map((c) => c.code);

  // "New": not in any earlier snapshot. On the very first import, use the obtained-time window.
  const isNew = new Set<string>();
  const [prev] = await db
    .select({ id: snapshots.id })
    .from(snapshots)
    .where(lt(snapshots.id, latest.id))
    .orderBy(desc(snapshots.id))
    .limit(1);
  if (prev) {
    const seenBefore = await db
      .select({ code: cards.code, first: cards.firstSeenSnapshot })
      .from(cards)
      .where(inArray(cards.code, codes));
    for (const s of seenBefore) if (s.first === latest.id) isNew.add(s.code);
  } else {
    const newest = Math.max(...parsed.map((c) => c.obtainedTimestamp));
    const cutoff = newest - rules.newWindowHours * 3600_000;
    for (const c of parsed) if (c.obtainedTimestamp >= cutoff) isNew.add(c.code);
  }

  const decided = new Map(
    (await db.select().from(decisions).where(inArray(decisions.code, codes))).map((d) => [d.code, d]),
  );
  const dupKey = (c: Card) => `${c.character}\u0000${c.series}\u0000${c.edition}`;
  const dupCount = new Map<string, number>();
  for (const c of parsed) dupCount.set(dupKey(c), (dupCount.get(dupKey(c)) ?? 0) + 1);

  const fav = await loadFavorites();

  const view = parsed.map((c): CardView => {
    const { raw, ...rest } = c;
    const favorite = fav.cards.has(c.code);
    const favoriteSeries = fav.series.has(normalize(c.series));
    const workerGrades: Record<string, string> = {};
    for (const k of ["style", "purity", "grabber", "dropper", "quickness", "toughness", "vanity"]) {
      workerGrades[k] = raw[`worker.${k}`] ?? "";
    }
    const d = decided.get(c.code);
    return {
      ...rest,
      ...scoreCard(c, rules, favoriteReasons(favorite, favoriteSeries)),
      favorite,
      favoriteSeries,
      isNew: isNew.has(c.code),
      duplicates: (dupCount.get(dupKey(c)) ?? 1) - 1,
      decision: d ? { choice: d.choice, note: d.note, decidedAt: d.decidedAt } : null,
      workerGrades,
    };
  });
  view.sort((a, b) => b.score - a.score);
  return { ...base, snapshot: latest, snapshotCount, cards: view };
}

export async function setDecision(code: string, choice: Choice | null, note: string) {
  const db = await getDb();
  if (choice === null) {
    await db.delete(decisions).where(eq(decisions.code, code));
    return;
  }
  const [row] = await db.select().from(cards).where(eq(cards.code, code));
  if (!row) throw new Error(`Unknown card ${code}`);
  const card = JSON.parse(row.data) as Card;
  const fav = await loadFavorites();
  const scored = scoreCard(card, rules, favoriteReasons(fav.cards.has(code), fav.series.has(normalize(card.series))));
  const version = await ensureRulesRow();
  const values = {
    code,
    choice,
    note,
    decidedAt: Date.now(),
    rulesVersion: version,
    bucketAtDecision: scored.bucket,
    scoreAtDecision: scored.score,
  };
  await db.insert(decisions).values(values).onConflictDoUpdate({ target: decisions.code, set: values });
}
