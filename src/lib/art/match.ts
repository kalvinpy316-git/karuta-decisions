// Pure helpers shared by server and browser: art keys and fuzzy matching against AniList.

export const normalize = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** One image per character + series; every edition and copy shares it. */
export const artKey = (character: string, series: string) => `${normalize(character)}|${normalize(series)}`;

// Words that differ between Karuta series names and AniList titles without changing the show.
const SERIES_NOISE = new Set([
  "the", "a", "season", "part", "movie", "film", "series", "tv", "ova", "ona", "special", "specials",
  "1st", "2nd", "3rd", "4th", "5th", "final", "new", "no", "wo", "ga", "ni", "to", "and", "of",
]);

function tokens(s: string, dropNoise: boolean): Set<string> {
  return new Set(
    normalize(s)
      .split(" ")
      .filter((t) => t && !(dropNoise && (SERIES_NOISE.has(t) || /^\d+$/.test(t)))),
  );
}

/** 0–1 similarity: exact, containment or shared words. */
export function similarity(a: string, b: string, dropNoise = false): number {
  const na = normalize(a), nb = normalize(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const ta = tokens(a, dropNoise), tb = tokens(b, dropNoise);
  if (!ta.size || !tb.size) return 0;
  let shared = 0;
  for (const t of ta) if (tb.has(t)) shared++;
  const jaccard = shared / (ta.size + tb.size - shared);
  const contains = shared === Math.min(ta.size, tb.size) ? 0.85 : 0; // every word of the shorter one appears
  return Math.max(jaccard, contains);
}

export interface AniCharacter {
  id: number;
  name: { full: string | null; native: string | null; userPreferred: string | null; alternative: (string | null)[] | null };
  image: { large: string | null; medium: string | null } | null;
  media: { nodes: { title: { romaji: string | null; english: string | null; native: string | null; userPreferred: string | null }; synonyms: (string | null)[] | null }[] } | null;
}

export interface Candidate {
  id: number;
  name: string;
  image: string | null;
  media: string[];
  nameScore: number;
  seriesScore: number;
  score: number;
}

export function scoreCandidates(character: string, series: string, found: AniCharacter[]): Candidate[] {
  return found
    .map((c) => {
      const names = [c.name.full, c.name.userPreferred, ...(c.name.alternative ?? [])].filter((x): x is string => !!x);
      const titles = (c.media?.nodes ?? []).flatMap((m) =>
        [m.title.english, m.title.romaji, m.title.userPreferred, ...(m.synonyms ?? [])].filter((x): x is string => !!x),
      );
      const nameScore = Math.max(0, ...names.map((n) => similarity(character, n)));
      const seriesScore = Math.max(0, ...titles.map((t) => similarity(series, t, true)));
      return {
        id: c.id,
        name: c.name.full ?? c.name.userPreferred ?? "?",
        image: c.image?.large ?? c.image?.medium ?? null,
        media: [...new Set((c.media?.nodes ?? []).map((m) => m.title.english ?? m.title.romaji ?? "").filter(Boolean))].slice(0, 3),
        nameScore,
        seriesScore,
        score: 0.55 * nameScore + 0.45 * seriesScore,
      };
    })
    .sort((a, b) => b.score - a.score);
}

/** found = confident; low = plausible, flagged for you to check; none = no usable match. */
export function verdict(c: Candidate | undefined): "found" | "low" | "none" {
  if (!c || !c.image) return "none";
  if (c.nameScore >= 0.85 && c.seriesScore >= 0.5) return "found";
  if (c.score >= 0.5 && c.nameScore >= 0.5) return "low";
  return "none";
}
