// Card art: resolves each character + series once, caches the image on disk, remembers the result.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { eq, sql } from "drizzle-orm";
import { builtInWikis, SERIES_WIKIS_VERSION } from "./wikis";
import { activeProfile, getAppDb } from "../db";
import { art } from "../db/schema";
import { searchCharacters } from "./anilist";
import { artKey, normalize, scoreCandidates, verdict } from "./match";
import { bestFandomMatch, findWiki, searchWiki, type WikiCandidate } from "./fandom";
import { loadSettings } from "../settings-server";

export const CACHE_DIR = path.join(process.cwd(), "cache", "images");
const MAX_BYTES = 8 * 1024 * 1024;
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/avif": "avif" };
export const MIME: Record<string, string> = Object.fromEntries(Object.entries(EXT).map(([m, e]) => [e, m]));

type ArtRow = typeof art.$inferSelect;
type Item = { character: string; series: string; fandomOnly?: boolean };

const g = globalThis as unknown as { __artQueue?: { queue: Map<string, Item>; running: boolean; current: string | null } };
g.__artQueue ??= { queue: new Map(), running: false, current: null };
const Q = g.__artQueue;

export async function listArt(): Promise<ArtRow[]> {
  return (await getAppDb()).select().from(art);
}

export function pendingKeys(): string[] {
  return [...(Q.current ? [Q.current] : []), ...Q.queue.keys()];
}

/** Queue every card whose art has never been resolved (or failed last time). */
export async function enqueueMissing(items: Item[]) {
  const known = new Map((await listArt()).map((r) => [r.key, r.status]));
  for (const it of items) {
    const key = artKey(it.character, it.series);
    const status = known.get(key);
    if ((!status || status === "error") && key !== Q.current) Q.queue.set(key, it);
  }
  await retryNewWikisOnce(items);
  if (!Q.running) void runQueue();
}

/**
 * When the built-in wiki list (src/lib/art/wikis.ts) grows, look again once for missing or unsure art
 * in the series it now covers. Remembered per profile in the meta table (artWikisVersion:<profile>).
 */
async function retryNewWikisOnce(items: Item[]) {
  const db = await getAppDb();
  // Per profile, since each profile has its own cards.
  const flag = `artWikisVersion:${(await activeProfile()).id}`;
  const [row] = await db.all<{ value: string }>(sql`SELECT value FROM meta WHERE key = ${flag}`);
  if (Number(row?.value ?? 0) >= SERIES_WIKIS_VERSION) return;
  await db.run(sql`INSERT OR REPLACE INTO meta (key, value) VALUES (${flag}, ${String(SERIES_WIKIS_VERSION)})`);
  const covered = items.filter((it) => builtInWikis(normalize(it.series)).length > 0);
  await retryWithFandom(covered);
}

/**
 * Look again, on Fandom wikis only, for cards that have no art or only an unsure suggestion.
 * Art you picked or set to placeholder yourself is left alone. Optionally one series only.
 */
export async function retryWithFandom(items: Item[], series?: string) {
  const known = new Map((await listArt()).map((r) => [r.key, r]));
  let n = 0;
  for (const it of items) {
    if (series && normalize(it.series) !== normalize(series)) continue;
    const key = artKey(it.character, it.series);
    const row = known.get(key);
    const missing = !row || row.status === "none" || row.status === "low" || row.status === "error";
    if (!missing || row?.matched === "set by you" || key === Q.current || Q.queue.has(key)) continue;
    Q.queue.set(key, { character: it.character, series: it.series, fandomOnly: true });
    n++;
  }
  if (!Q.running) void runQueue();
  return n;
}

/** Wiki pages for a card, for the art picker. `wiki` overrides the series' wiki. */
export async function fandomCandidatesFor(item: Item, query?: string, wiki?: string) {
  const preferred = wiki || (await loadSettings()).wikis[normalize(item.series)];
  const found = await findWiki(item.series, preferred);
  if (!found) return { wiki: null, candidates: [] };
  return { wiki: found, candidates: (await searchWiki(found, item.character, query)).slice(0, 8) };
}

async function runQueue() {
  Q.running = true;
  try {
    while (Q.queue.size) {
      const [key, item] = Q.queue.entries().next().value as [string, Item];
      Q.queue.delete(key);
      Q.current = key;
      try {
        await resolveAutomatically(key, item);
      } catch (e) {
        console.error("art:", item.character, (e as Error).message);
        await save(key, item, { status: "error", file: null, source: null, anilistId: null, matched: (e as Error).message.slice(0, 200), confidence: null });
      }
    }
  } finally {
    Q.current = null;
    Q.running = false;
  }
}

/** Fandom wiki fallback; a Fandom failure never fails the whole lookup. */
async function tryFandom(item: Item) {
  try {
    const wikis = (await loadSettings()).wikis;
    return await bestFandomMatch(item.character, item.series, wikis[normalize(item.series)]);
  } catch (e) {
    console.error("art (fandom):", item.character, (e as Error).message);
    return null;
  }
}

async function saveFandom(key: string, item: Item, m: WikiCandidate) {
  const file = await downloadTo(key, m.image);
  await save(key, item, { status: "found", file, source: m.image, anilistId: null, matched: `${m.name} · ${m.wiki} wiki`, confidence: m.score });
}

async function resolveAutomatically(key: string, item: Item) {
  // Retry of a card AniList already missed: only ask the wiki, and keep what's there if it finds nothing.
  if (item.fandomOnly) {
    const m = await tryFandom(item);
    if (m) await saveFandom(key, item, m);
    return;
  }
  const best = scoreCandidates(item.character, item.series, await searchCharacters(item.character))[0];
  const v = verdict(best);
  // Not a confident AniList match: a confident Fandom wiki match wins over an unsure suggestion.
  if (v !== "found") {
    const m = await tryFandom(item);
    if (m) return saveFandom(key, item, m);
  }
  if (v === "none" || !best?.image) {
    await save(key, item, { status: "none", file: null, source: null, anilistId: best?.id ?? null, matched: best ? describe(best) : null, confidence: best?.score ?? 0 });
    return;
  }
  const file = await downloadTo(key, best.image);
  await save(key, item, { status: v, file, source: best.image, anilistId: best.id, matched: describe(best), confidence: best.score });
}

const describe = (c: { name: string; media: string[] }) => `${c.name}${c.media[0] ? ` · ${c.media[0]}` : ""}`;

async function save(key: string, item: Item, v: Omit<ArtRow, "key" | "character" | "series" | "updatedAt">) {
  const db = await getAppDb();
  const [old] = await db.select().from(art).where(eq(art.key, key));
  if (old?.file && old.file !== v.file) removeFile(old.file);
  const row = { key, character: item.character, series: item.series, ...v, updatedAt: Date.now() };
  await db.insert(art).values(row).onConflictDoUpdate({ target: art.key, set: row });
  return row;
}

function removeFile(file: string) {
  try {
    fs.unlinkSync(path.join(CACHE_DIR, path.basename(file)));
  } catch {
    /* already gone */
  }
}

function fileBase(key: string) {
  return crypto.createHash("sha1").update(key).digest("hex").slice(0, 16) + "-" + Date.now().toString(36);
}

function store(key: string, bytes: Buffer, mime: string): string {
  const ext = EXT[mime];
  if (!ext) throw new Error("That file isn't a supported image (jpg, png, webp, gif, avif).");
  if (bytes.length > MAX_BYTES) throw new Error("Image is larger than 8 MB.");
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const name = `${fileBase(key)}.${ext}`;
  fs.writeFileSync(path.join(CACHE_DIR, name), bytes);
  return name;
}

async function downloadTo(key: string, url: string): Promise<string> {
  if (!/^https?:\/\//i.test(url)) throw new Error("Only http(s) image links work.");
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000), redirect: "follow" });
  if (!res.ok) throw new Error(`Image download failed (${res.status}).`);
  const mime = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  const len = Number(res.headers.get("content-length") ?? 0);
  if (len > MAX_BYTES) throw new Error("Image is larger than 8 MB.");
  return store(key, Buffer.from(await res.arrayBuffer()), mime);
}

/** You picked an image: from an AniList candidate, a pasted link or an uploaded file. */
export async function setManual(item: Item, input: { url: string; label?: string; anilistId?: number } | { bytes: Buffer; mime: string; label?: string }) {
  const key = artKey(item.character, item.series);
  const file = "url" in input ? await downloadTo(key, input.url) : store(key, input.bytes, input.mime);
  return save(key, item, {
    status: "manual",
    file,
    source: "url" in input ? input.url : "upload",
    anilistId: "anilistId" in input ? (input.anilistId ?? null) : null,
    matched: input.label ?? null,
    confidence: 1,
  });
}

/** Art key for one card's own image (the real Karuta card, frame and dye included). */
export const cardArtKey = (code: string) => `card:${code}`;

/** Use an image for this one card only, e.g. a k!view of a framed card. Other copies keep the character art. */
export async function setCardImage(code: string, item: Item, input: { url: string; label?: string } | { bytes: Buffer; mime: string; label?: string }) {
  const key = cardArtKey(code);
  const file = "url" in input ? await downloadTo(key, input.url) : store(key, input.bytes, input.mime);
  return save(key, item, { status: "manual", file, source: "url" in input ? input.url : "upload", anilistId: null, matched: input.label ?? "Karuta card image", confidence: 1 });
}

/** Go back to the character art for this card. */
export async function clearCardImage(code: string) {
  const key = cardArtKey(code);
  const db = await getAppDb();
  const [old] = await db.select().from(art).where(eq(art.key, key));
  if (old?.file) removeFile(old.file);
  await db.delete(art).where(eq(art.key, key));
}

/** Forget the art (and its file) and look it up again automatically. */
export async function resetArt(item: Item) {
  const key = artKey(item.character, item.series);
  const db = await getAppDb();
  const [old] = await db.select().from(art).where(eq(art.key, key));
  if (old?.file) removeFile(old.file);
  await db.delete(art).where(eq(art.key, key));
  await enqueueMissing([item]);
}

/** You confirmed an unsure ("low") match: keep its image and stop flagging it. */
export async function confirmSuggestion(item: Item) {
  const key = artKey(item.character, item.series);
  const db = await getAppDb();
  const [row] = await db.select().from(art).where(eq(art.key, key));
  if (!row?.file) throw new Error("There is no suggested image to confirm.");
  await db.update(art).set({ status: "manual", confidence: 1, updatedAt: Date.now() }).where(eq(art.key, key));
}

/** Mark "no art" by hand so it shows the placeholder and stops being flagged. */
export async function setNone(item: Item) {
  return save(artKey(item.character, item.series), item, { status: "none", file: null, source: null, anilistId: null, matched: "set by you", confidence: 1 });
}

export interface SeriesCoverage {
  series: string;
  characters: number;
  missing: number;
  unsure: number;
  /** The wiki the app tries first, and where that choice came from. */
  wiki: string | null;
  wikiFrom: "yours" | "built-in" | "guess";
}

/** Per series: how many characters have no art or only an unsure match, worst first. */
export async function artCoverage(items: Item[]): Promise<SeriesCoverage[]> {
  const rows = new Map((await listArt()).map((r) => [r.key, r]));
  const wikis = (await loadSettings()).wikis;
  const by = new Map<string, { series: string; keys: Set<string> }>();
  for (const it of items) {
    const s = normalize(it.series);
    if (!by.has(s)) by.set(s, { series: it.series, keys: new Set() });
    by.get(s)!.keys.add(artKey(it.character, it.series));
  }
  const out: SeriesCoverage[] = [];
  for (const [norm, { series, keys }] of by) {
    let missing = 0, unsure = 0;
    for (const k of keys) {
      const st = rows.get(k)?.status;
      if (st === "none" || st === "error") missing++;
      else if (st === "low") unsure++;
    }
    if (!missing && !unsure) continue;
    const builtIn = builtInWikis(norm);
    out.push({
      series,
      characters: keys.size,
      missing,
      unsure,
      wiki: wikis[norm] ?? builtIn[0] ?? null,
      wikiFrom: wikis[norm] ? "yours" : builtIn.length ? "built-in" : "guess",
    });
  }
  return out.sort((a, b) => b.missing + b.unsure - (a.missing + a.unsure));
}

export async function candidatesFor(item: Item, query?: string) {
  return scoreCandidates(item.character, item.series, await searchCharacters(query?.trim() || item.character)).slice(0, 8);
}
