import { desc, eq, inArray, lt } from "drizzle-orm";
import { getDb } from "./db";
import { cards, decisions, departures, favorites, rules as rulesTable, snapshotCards, snapshots } from "./db/schema";
import { artKey, normalize } from "./art/match";
import type { Card } from "./ksheet";
import { rules } from "@/rules";
import { rulesVersion, scoreCard, type Scored } from "./scoring";

export type Choice = "keep" | "use" | "trade" | "burn";

/** What the browser gets per card. Private ID columns (dropper, grabber, guild) are left out. */
export interface CardView extends Omit<Card, "raw">, Scored {
  isNew: boolean;
  /** You starred this card / its whole series. Either one protects it from burn exports. */
  favorite: boolean;
  favoriteSeries: boolean;
  duplicates: number; // other copies with same character + edition
  decision: { choice: Choice; note: string; decidedAt: number } | null;
  workerGrades: Record<string, string>;
  /** Injured worker: recovers at this time (ms). Null when healthy or never worked. */
  workerRecoveryAt: number | null;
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
      workerRecoveryAt: Number(raw["worker.recoveryTimestamp"]) > 0 ? Number(raw["worker.recoveryTimestamp"]) : null,
    };
  });
  view.sort((a, b) => b.score - a.score);
  return { ...base, snapshot: latest, snapshotCount, cards: view };
}

/** Art keys the active profile's latest snapshot uses (character art and card:CODE), or null with no snapshot. */
export async function currentArtKeys(): Promise<Set<string> | null> {
  const db = await getDb();
  const [latest] = await db.select({ id: snapshots.id }).from(snapshots).orderBy(desc(snapshots.id)).limit(1);
  if (!latest) return null;
  const rows = await db.select({ code: snapshotCards.code, data: snapshotCards.data }).from(snapshotCards).where(eq(snapshotCards.snapshotId, latest.id));
  const keys = new Set<string>();
  for (const r of rows) {
    const c = JSON.parse(r.data) as { character: string; series: string };
    keys.add(artKey(c.character, c.series));
    keys.add(`card:${r.code}`);
  }
  return keys;
}

export async function setDecision(code: string, choice: Choice | null, note: string) {
  const done = await setDecisions([code], choice, note);
  if (!done) throw new Error(`Unknown card ${code}`);
}

/** Set (or clear, with null) the same choice on many cards in one go. Returns how many were saved. */
export async function setDecisions(codes: string[], choice: Choice | null, note?: string) {
  const db = await getDb();
  if (!codes.length) return 0;
  if (choice === null) {
    await db.delete(decisions).where(inArray(decisions.code, codes));
    return codes.length;
  }
  const rows = await db.select().from(cards).where(inArray(cards.code, codes));
  const fav = await loadFavorites();
  const version = await ensureRulesRow();
  const old = new Map((await db.select().from(decisions).where(inArray(decisions.code, codes))).map((d) => [d.code, d.note]));
  const now = Date.now();
  await db.transaction(async (tx) => {
    for (const row of rows) {
      const card = JSON.parse(row.data) as Card;
      const scored = scoreCard(card, rules, favoriteReasons(fav.cards.has(row.code), fav.series.has(normalize(card.series))));
      const values = {
        code: row.code,
        choice,
        // A bulk change keeps each card's own note.
        note: note ?? old.get(row.code) ?? "",
        decidedAt: now,
        rulesVersion: version,
        bucketAtDecision: scored.bucket,
        scoreAtDecision: scored.score,
      };
      await tx.insert(decisions).values(values).onConflictDoUpdate({ target: decisions.code, set: values });
    }
  });
  return rows.length;
}

/* ---------------- What changed between the last two imports ---------------- */

export interface ChangeCard {
  code: string;
  character: string;
  series: string;
  edition: number;
  number: number;
  quality: number;
  decision: Choice | null;
}
export type DepartureReason = "traded" | "burned" | "gifted" | "unknown";
/** A gone card plus what you wrote about why it left (null = not explained yet). */
export interface GoneCard extends ChangeCard {
  departure: { reason: DepartureReason; note: string; updatedAt: number } | null;
}
export interface FieldChange {
  label: string;
  from: string | number;
  to: string | number;
  /** +1 better, -1 worse, 0 neither (text fields). */
  dir: 1 | -1 | 0;
}
export interface ChangesView {
  latest: { id: number; importedAt: number; rowCount: number } | null;
  previous: { id: number; importedAt: number; rowCount: number } | null;
  added: ChangeCard[];
  gone: GoneCard[];
  changed: (ChangeCard & { changes: FieldChange[] })[];
}

const NUM_FIELDS: [keyof Card, string][] = [
  ["wishlists", "Wishlists"],
  ["quality", "Quality"],
  ["burnValue", "Burn value"],
  ["workerEffort", "Effort"],
];
const TEXT_FIELDS: [keyof Card, string][] = [
  ["tag", "Tag"],
  ["frame", "Frame"],
  ["dyeName", "Dye"],
  ["alias", "Alias"],
];

export async function loadChanges(): Promise<ChangesView> {
  const db = await getDb();
  const [latest, previous] = await db.select().from(snapshots).orderBy(desc(snapshots.id)).limit(2);
  const empty = { added: [], gone: [], changed: [] };
  if (!latest) return { latest: null, previous: null, ...empty };
  if (!previous) return { latest, previous: null, ...empty };

  const load = async (id: number) =>
    new Map((await db.select().from(snapshotCards).where(eq(snapshotCards.snapshotId, id))).map((r) => [r.code, JSON.parse(r.data) as Card]));
  const [now, before] = await Promise.all([load(latest.id), load(previous.id)]);
  const decided = new Map((await db.select().from(decisions)).map((d) => [d.code, d.choice as Choice]));
  const brief = (c: Card): ChangeCard => ({
    code: c.code,
    character: c.character,
    series: c.series,
    edition: c.edition,
    number: c.number,
    quality: c.quality,
    decision: decided.get(c.code) ?? null,
  });

  const added: ChangeCard[] = [];
  const changed: ChangesView["changed"] = [];
  for (const [code, c] of now) {
    const old = before.get(code);
    if (!old) {
      added.push(brief(c));
      continue;
    }
    const changes: FieldChange[] = [];
    for (const [k, label] of NUM_FIELDS) {
      const a = Number(old[k]), b = Number(c[k]);
      if (a !== b) changes.push({ label, from: a, to: b, dir: b > a ? 1 : -1 });
    }
    for (const [k, label] of TEXT_FIELDS) {
      const a = String(old[k] ?? ""), b = String(c[k] ?? "");
      if (a !== b) changes.push({ label, from: a || "none", to: b || "none", dir: 0 });
    }
    if (changes.length) changed.push({ ...brief(c), changes });
  }
  const why = new Map((await db.select().from(departures)).map((d) => [d.code, d]));
  const gone: GoneCard[] = [...before.values()]
    .filter((c) => !now.has(c.code))
    .map((c) => {
      const d = why.get(c.code);
      return { ...brief(c), departure: d ? { reason: d.reason, note: d.note, updatedAt: d.updatedAt } : null };
    });
  added.sort((a, b) => a.number - b.number);
  return { latest, previous, added, gone, changed };
}

const REASONS: DepartureReason[] = ["traded", "burned", "gifted", "unknown"];

/** Save (or clear, with reason null) why a card left the collection. */
export async function saveDeparture(code: string, reason: DepartureReason | null, note = "") {
  const db = await getDb();
  if (!reason) {
    await db.delete(departures).where(eq(departures.code, code));
    return;
  }
  if (!REASONS.includes(reason)) throw new Error("Unknown reason.");
  const values = { code, reason, note: note.slice(0, 500), updatedAt: Date.now() };
  await db.insert(departures).values(values).onConflictDoUpdate({ target: departures.code, set: values });
}

/** Every import, oldest first, for the stats page. */
export async function loadHistory() {
  const db = await getDb();
  return db.select().from(snapshots).orderBy(snapshots.id);
}
