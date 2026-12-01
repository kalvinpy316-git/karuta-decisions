// AniList public GraphQL (no login needed for reads). Requests are spaced out to stay under the rate limit.
import type { AniCharacter } from "./match";

const ENDPOINT = "https://graphql.anilist.co";
const GAP_MS = 2200; // ~27 requests a minute, under AniList's limit

const QUERY = `query ($search: String) {
  Page(perPage: 12) {
    characters(search: $search, sort: [SEARCH_MATCH]) {
      id
      name { full native userPreferred alternative }
      image { large medium }
      media(perPage: 30, sort: [POPULARITY_DESC]) { nodes { title { romaji english native userPreferred } synonyms } }
    }
  }
}`;

const g = globalThis as unknown as { __anilist?: { chain: Promise<unknown>; last: number } };
g.__anilist ??= { chain: Promise.resolve(), last: 0 };
const state = g.__anilist;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Runs requests one at a time, at least GAP_MS apart. */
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

export function searchCharacters(search: string): Promise<AniCharacter[]> {
  return schedule(async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      const res = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ query: QUERY, variables: { search } }),
        signal: AbortSignal.timeout(15_000),
      });
      if (res.status === 429) {
        const retry = Number(res.headers.get("retry-after") ?? "60");
        await sleep(Math.min(90, Math.max(5, retry)) * 1000);
        continue;
      }
      if (!res.ok) throw new Error(`AniList ${res.status}`);
      const body = (await res.json()) as { data?: { Page?: { characters?: AniCharacter[] } } };
      return body.data?.Page?.characters ?? [];
    }
    throw new Error("AniList rate limit");
  });
}
