// Card art: resolves each character + series once, caches the image on disk, remembers the result.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { getAppDb } from "../db";
import { art } from "../db/schema";
import { searchCharacters } from "./anilist";
import { artKey, scoreCandidates, verdict } from "./match";

export const CACHE_DIR = path.join(process.cwd(), "cache", "images");
const MAX_BYTES = 8 * 1024 * 1024;
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/avif": "avif" };
export const MIME: Record<string, string> = Object.fromEntries(Object.entries(EXT).map(([m, e]) => [e, m]));

type ArtRow = typeof art.$inferSelect;
type Item = { character: string; series: string };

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
  if (!Q.running) void runQueue();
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

async function resolveAutomatically(key: string, item: Item) {
  const best = scoreCandidates(item.character, item.series, await searchCharacters(item.character))[0];
  const v = verdict(best);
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

export async function candidatesFor(item: Item, query?: string) {
  return scoreCandidates(item.character, item.series, await searchCharacters(query?.trim() || item.character)).slice(0, 8);
}
