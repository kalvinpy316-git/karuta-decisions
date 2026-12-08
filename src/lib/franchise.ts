/**
 * Groups related series under one franchise name, so "Bleach" and "Bleach: Sennen Kessen-hen",
 * or "Fate/Grand Order" and "Fate/Zero", sit together.
 *
 * A series' root is the text before its first ": ", "/" or "! " ("Fate/Zero" → "Fate").
 * Candidate franchise names are every series name plus every root that two or more series share.
 * A series joins the shortest candidate that starts it at a word boundary
 * ("Dragon Ball Z Movie 8" → "Dragon Ball"). Series with no match stay on their own.
 */

const norm = (s: string) => s.trim().toLowerCase();

const MIN_LEN = 4;

function rootOf(series: string): string {
  const m = /^(.+?)(?::\s|:$|\/|(!)\s|(!)$)/.exec(series.trim());
  // "Love Live! Sunshine!!" keeps its "!": the root is "Love Live!".
  return (m ? m[1] + (m[2] ?? m[3] ?? "") : series).trim();
}

/**
 * True when `name` begins with `prefix` followed by a word break (space, colon, slash, !, -).
 * "X of …" is a different title ("Berserk of Gluttony" is not Berserk).
 */
function startsAtWord(name: string, prefix: string): boolean {
  if (name.length <= prefix.length || !name.startsWith(prefix)) return false;
  if (!/[\s:/!\-.,(]/.test(name[prefix.length])) return false;
  return !/^\s+of\b/.test(name.slice(prefix.length));
}

/** Maps each series name to its franchise name (itself when it has no family). */
export function buildFranchises(seriesNames: Iterable<string>): Map<string, string> {
  const names = [...new Set(seriesNames)];
  // Display name for a normalized key: an exact series name wins, else the first spelling seen.
  const display = new Map<string, string>();
  for (const s of names) display.set(norm(s), s.trim());

  const rootCount = new Map<string, number>();
  const rootSpelling = new Map<string, string>();
  for (const s of names) {
    const r = rootOf(s);
    const k = norm(r);
    rootCount.set(k, (rootCount.get(k) ?? 0) + 1);
    if (!rootSpelling.has(k)) rootSpelling.set(k, r);
  }

  const candidates = new Set<string>();
  for (const s of names) candidates.add(norm(s));
  for (const [k, n] of rootCount) if (n >= 2) candidates.add(k);
  const sorted = [...candidates].filter((c) => c.length >= MIN_LEN).sort((a, b) => a.length - b.length);

  const out = new Map<string, string>();
  for (const s of names) {
    const k = norm(s);
    const hit = sorted.find((c) => c === k || startsAtWord(k, c));
    const key = hit ?? k;
    out.set(s, display.get(key) ?? rootSpelling.get(key) ?? s);
  }
  const members = new Map<string, string[]>();
  for (const [s, f] of out) members.set(f, [...(members.get(f) ?? []), s]);
  for (const [f, list] of members) {
    // A franchise with a single member is just that series.
    if (list.length === 1) {
      out.set(list[0], list[0]);
      continue;
    }
    // When one member starts every other one, it names the group ("Sound! Euphonium", not "Sound!").
    const head = list
      .filter((m) => list.every((o) => o === m || startsAtWord(norm(o), norm(m))))
      .sort((a, b) => a.length - b.length)[0];
    if (head && head !== f) for (const s of list) out.set(s, head);
  }
  return out;
}
