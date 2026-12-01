import type { CardView } from "./collection";

function chunk<T>(xs: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += Math.max(1, n)) out.push(xs.slice(i, i + n));
  return out;
}

/** k!tag lines for cards decided Keep / Use. */
export function tagCommands(cards: CardView[], tags: { keep: string; use: string }, perCommand: number): string[] {
  const lines: string[] = [];
  for (const choice of ["keep", "use"] as const) {
    const codes = cards.filter((c) => c.decision?.choice === choice && c.tag !== tags[choice]).map((c) => c.code);
    for (const part of chunk(codes, perCommand)) lines.push(`k!tag ${tags[choice]} ${part.join(" ")}`);
  }
  return lines;
}

/** Cards decided Burn, split into the ones safe to export and the protected ones that are held back. */
export function burnPlan(cards: CardView[]) {
  const decided = cards.filter((c) => c.decision?.choice === "burn");
  return { burn: decided.filter((c) => !c.protected), heldBack: decided.filter((c) => c.protected) };
}

export function burnCommands(burn: CardView[], perCommand: number): string[] {
  return chunk(burn.map((c) => c.code), perCommand).map((part) => `k!burn ${part.join(" ")}`);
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
