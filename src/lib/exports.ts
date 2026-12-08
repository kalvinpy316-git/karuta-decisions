import type { CardView } from "./collection";

function chunk<T>(xs: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += Math.max(1, n)) out.push(xs.slice(i, i + n));
  return out;
}

/** "k!tag keep abc12, def34, ghi56": one command per chunk of codes. */
function commands(prefix: string, codes: string[], perCommand: number, sep: string): string[] {
  return chunk(codes, perCommand).map((part) => `${prefix} ${part.join(sep)}`);
}

/** k!tag lines for cards decided Keep / Use / Trade. Cards already carrying the tag are skipped. */
export function tagCommands(cards: CardView[], tags: { keep: string; use: string; trade: string }, perCommand: number, sep: string): string[] {
  const lines: string[] = [];
  for (const choice of ["keep", "use", "trade"] as const) {
    const codes = cards.filter((c) => c.decision?.choice === choice && c.tag !== tags[choice]).map((c) => c.code);
    lines.push(...commands(`k!tag ${tags[choice]}`, codes, perCommand, sep));
  }
  return lines;
}

/** k!tag burn lines for the cards in the burn plan (protected ones already left out), skipping ones already tagged. */
export function burnTagCommands(burn: CardView[], tag: string, perCommand: number, sep: string): string[] {
  return commands(`k!tag ${tag}`, burn.filter((c) => c.tag !== tag).map((c) => c.code), perCommand, sep);
}

/** Codes of cards decided Trade, for a Karuta multitrade: "code, code, ...". All on one line. */
export function tradeCodes(cards: CardView[], sep: string): string {
  return cards.filter((c) => c.decision?.choice === "trade").map((c) => c.code).join(sep);
}

/** Cards decided Burn, split into the ones safe to export and the protected ones that are held back. */
export function burnPlan(cards: CardView[]) {
  const decided = cards.filter((c) => c.decision?.choice === "burn");
  return { burn: decided.filter((c) => !c.protected), heldBack: decided.filter((c) => c.protected) };
}

export function burnCommands(burn: CardView[], perCommand: number, sep: string): string[] {
  return commands("k!burn", burn.map((c) => c.code), perCommand, sep);
}

/** New + borderline (Review) cards as compact text for a Claude chat. No Discord IDs. */
export function aiReviewText(cards: CardView[], thresholds: { keepAtOrAbove: number; burnBelow: number }): string {
  const pick = cards.filter((c) => c.isNew || c.bucket === "review");
  const lines = pick.map((c) =>
    [
      c.code,
      `${c.character} (${c.series})`,
      `ed${c.edition}`,
      `#${c.number}`,
      `Q${c.quality}`,
      `wl${c.wishlists}`,
      `burn${c.burnValue}`,
      `score${c.score}`,
      c.bucket + (c.isNew ? ",new" : "") + (c.protected ? ",protected" : ""),
      c.duplicates ? `dupes${c.duplicates}` : "",
      c.reason,
    ]
      .filter(Boolean)
      .join(" | "),
  );
  return [
    "I play the Discord card game Karuta and collect for value. For each card below, suggest Keep, Use or Burn with a short reason.",
    `My scorer (0–100) buckets Keep at ${thresholds.keepAtOrAbove}+ and Burn below ${thresholds.burnBelow}; these are the new and borderline cards.`,
    "Fields: code | character (series) | edition | print number (lower = rarer) | quality 0–4 | wishlists | burn value | score | bucket | duplicates | scorer's reason",
    "",
    ...lines,
    "",
    `(${pick.length} cards)`,
  ].join("\n");
}
