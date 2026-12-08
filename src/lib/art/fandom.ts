// Fandom wikis: the second art source, for characters AniList doesn't know (mostly game characters).
// Each series has a wiki such as genshin-impact.fandom.com. The app guesses it from the series name,
// or uses the one you set (Settings → Card art, or Change art → Fandom wiki). Public MediaWiki API, no login.
import { normalize, similarity } from "./match";
import { builtInWikis, isHostWiki, wikiApi } from "./wikis";

const UA = "KarutaDecisions/0.1 (local desktop app)";
const GAP_MS = 350;

export interface WikiCandidate {
  /** Page title, e.g. "Sangonomiya Kokomi". */
  name: string;
  image: string;
  wiki: string;
  nameScore: number;
  score: number;
}

const g = globalThis as unknown as { __fandom?: { chain: Promise<unknown>; last: number; wikis: Map<string, string | null> } };
g.__fandom ??= { chain: Promise.resolve(), last: 0, wikis: new Map() };
const state = g.__fandom;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One request at a time, a little apart, to be polite to Fandom. */
function schedule<T>(fn: () => Promise<T>): Promise<T> {
  const run = state.chain.then(async () => {
    const wait = state.last + GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    try {
      return await fn();
    } finally {
      state.last = Date.now();
    }
  });
  state.chain = run.catch(() => undefined);
  return run;
}

const api = (wiki: string, params: Record<string, string>) => `${wikiApi(wiki)}?${new URLSearchParams({ format: "json", ...params }).toString()}`;

/** Wiki names worth trying for a series: "Honkai: Star Rail" → honkai-star-rail, honkaistarrail, honkai… */
export function guessWikis(series: string): string[] {
  const parts = [series, ...series.split(/[:\-–(]/)].map((p) => normalize(p)).filter((p) => p.length >= 3);
  const out: string[] = [];
  for (const p of parts) {
    const words = p.split(" ").filter((w) => !["the", "a", "of", "no"].includes(w) || p.split(" ").length <= 2);
    out.push(words.join("-"), words.join(""));
    if (words.length > 2) out.push(words.slice(0, 2).join("-"), words.slice(0, 2).join(""));
  }
  return [...new Set(out)].filter((w) => /^[a-z0-9][a-z0-9-]{1,60}$/.test(w)).slice(0, 8);
}

/** The wiki's real name after redirects (honkaistarrail → honkai-star-rail), or null if it doesn't exist. */
export function resolveWiki(wiki: string): Promise<string | null> {
  if (state.wikis.has(wiki)) return Promise.resolve(state.wikis.get(wiki)!);
  return schedule(async () => {
    let found: string | null = null;
    try {
      const res = await fetch(api(wiki, { action: "query", meta: "siteinfo" }), { headers: { "User-Agent": UA }, redirect: "follow", signal: AbortSignal.timeout(12_000) });
      if (res.ok) {
        const body = (await res.json().catch(() => null)) as { query?: unknown } | null;
        if (isHostWiki(wiki)) found = body?.query ? wiki : null;
        else {
          const host = new URL(res.url).hostname.match(/^([a-z0-9-]+)\.fandom\.com$/);
          if (host && body?.query) found = host[1];
        }
      }
    } catch {
      found = null;
    }
    state.wikis.set(wiki, found);
    return found;
  });
}

/** Wikis to try, best first: yours for this series, the built-in list (src/lib/art/wikis.ts), then guesses. */
export function wikiOrder(series: string, preferred?: string): string[] {
  const builtIn = builtInWikis(normalize(series));
  return [...new Set([...(preferred ? [preferred] : []), ...builtIn, ...(builtIn.length ? [] : guessWikis(series))])];
}

/** First wiki that exists: yours for this series if set, else the built-in list, else the guesses. */
export async function findWiki(series: string, preferred?: string): Promise<string | null> {
  for (const w of wikiOrder(series, preferred)) {
    const real = await resolveWiki(w);
    if (real) return real;
  }
  return null;
}

interface PagesBody {
  query?: { pages?: Record<string, { title: string; index?: number; thumbnail?: { source: string; width: number; height: number } }> };
}

/** Pages on the wiki that match the character, with their main image, best first. */
export function searchWiki(wiki: string, character: string, query?: string): Promise<WikiCandidate[]> {
  return schedule(async () => {
    const res = await fetch(
      api(wiki, {
        action: "query",
        generator: "search",
        gsrsearch: query?.trim() || character,
        gsrlimit: "12",
        gsrnamespace: "0",
        prop: "pageimages",
        piprop: "thumbnail",
        pithumbsize: "600",
        redirects: "1",
      }),
      { headers: { "User-Agent": UA }, redirect: "follow", signal: AbortSignal.timeout(15_000) },
    );
    if (!res.ok) throw new Error(`Fandom ${res.status}`);
    const body = (await res.json()) as PagesBody;
    const pages = Object.values(body.query?.pages ?? {});
    return pages
      .filter((p) => p.thumbnail?.source)
      .map((p) => {
        const nameScore = similarity(character, p.title.replace(/\s*\(.*?\)\s*/g, " "));
        // Sub-pages ("Kokomi/Profile") and variants ("Kokomi (Avatar)") are usually icons or items, not the portrait.
        const penalty = (p.title.includes("/") ? 0.35 : 0) + (/\(.*\)/.test(p.title) ? 0.15 : 0);
        const portrait = p.thumbnail!.height > p.thumbnail!.width * 1.1 ? 0.05 : 0;
        const rank = (p.index ?? 10) * 0.01;
        return { name: p.title, image: p.thumbnail!.source, wiki, nameScore, score: nameScore - penalty + portrait - rank };
      })
      .sort((a, b) => b.score - a.score);
  });
}

/** Automatic fallback: a confident Fandom match for this character, or null. */
export async function bestFandomMatch(character: string, series: string, preferredWiki?: string): Promise<WikiCandidate | null> {
  // Up to three existing wikis, in order (e.g. the JoJo Wiki, then the JoJo Fandom wiki).
  let tried = 0;
  for (const w of wikiOrder(series, preferredWiki)) {
    const wiki = await resolveWiki(w);
    if (!wiki) continue;
    const best = (await searchWiki(wiki, character)).find((c) => closeName(character, c.name));
    if (best) return best;
    if (++tried >= 3) break;
  }
  return null;
}

/**
 * Safe for automatic use: the page is the character itself, by exact name or with one extra name word
 * ("Kokomi" → "Sangonomiya Kokomi"). Not a sub-page, variant or item ("Kokomi/Profile", "Innes' Bow").
 */
function closeName(character: string, title: string) {
  if (/[/()]/.test(title)) return false;
  const want = normalize(character).split(" ").filter(Boolean);
  const got = normalize(title).split(" ").filter(Boolean);
  if (!want.every((w) => got.includes(w))) return false;
  // Item pages like "Innes' Bow" ("innes s bow") are skipped, unless the card has the "'s" too ("Jessie's Wobbuffet").
  return got.length - want.length <= 1 && (!got.includes("s") || want.includes("s"));
}
