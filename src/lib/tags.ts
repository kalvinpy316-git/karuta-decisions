// Your own card tags: a name and an emoji, kept in the app per profile, plus the Karuta commands
// that create them and put them on cards. Shared by server and browser.
// Command syntax: `k!tagcreate {name} {emoji}` and `k!tag {name} {codes}` (same k!tag the Export tab uses).

export interface AppTag {
  name: string;
  emoji: string;
  createdAt: number;
}

export interface TagStore {
  tags: AppTag[];
  /** Card code → tag name. Karuta allows one tag per card, so the app does too. */
  cards: Record<string, string>;
}

export const EMPTY_TAGS: TagStore = { tags: [], cards: {} };

/** Karuta tag names are one word: lower case letters, digits, - and _. */
export const cleanTagName = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9_-]/g, "")
    .slice(0, 30);

/** The first emoji (or symbol) in the text, so a pasted ":)" or extra words don't end up in the command. */
export function cleanEmoji(s: string) {
  const t = s.trim();
  if (!t) return "";
  // Discord custom emoji like <:name:123> are kept whole.
  const custom = t.match(/^<a?:\w+:\d+>/);
  if (custom) return custom[0];
  const seg = typeof Intl !== "undefined" && "Segmenter" in Intl ? [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(t)][0]?.segment : [...t][0];
  return seg ?? "";
}

/** The newest emoji in the field: what the user just picked, wherever the caret was. */
export function lastEmoji(s: string) {
  const t = s.trim();
  if (!t) return "";
  const custom = t.match(/<a?:\w+:\d+>$/);
  if (custom) return custom[0];
  const segs = typeof Intl !== "undefined" && "Segmenter" in Intl ? [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(t)].map((x) => x.segment) : [...t];
  return segs.filter((g) => g.trim()).at(-1) ?? "";
}

export const tagCreateLine = (t: AppTag) => `k!tagcreate ${t.name} ${t.emoji}`.trim();

/** k!tag lines for every card with this tag in the app, skipping cards the ksheet already shows with it. */
export function tagLines(
  store: TagStore,
  name: string,
  cards: { code: string; tag: string }[],
  perCommand: number,
  sep: string,
): string[] {
  const inSheet = new Map(cards.map((c) => [c.code, c.tag]));
  const codes = Object.entries(store.cards)
    .filter(([code, t]) => t === name && inSheet.has(code) && inSheet.get(code) !== name)
    .map(([code]) => code);
  const out: string[] = [];
  for (let i = 0; i < codes.length; i += Math.max(1, perCommand)) out.push(`k!tag ${name} ${codes.slice(i, i + perCommand).join(sep)}`);
  return out;
}

/** Card codes as a user typed or pasted them: any separator, any case. */
export const parseCodes = (s: string) => [...new Set(s.toLowerCase().split(/[^a-z0-9]+/).filter((x) => x.length >= 4 && x.length <= 8))];
