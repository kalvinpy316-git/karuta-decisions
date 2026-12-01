import type { Card } from "./ksheet";
import type { Rules } from "@/rules";

export type Bucket = "keep" | "review" | "burn";

export interface Scored {
  score: number; // 0–100, rounded
  bucket: Bucket;
  protected: boolean;
  protectedBy: string[];
  reason: string;
  parts: Record<string, number>; // points per signal
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const logShare = (v: number, cap: number) => clamp01(Math.log10(Math.max(0, v) + 1) / Math.log10(cap + 1));
const fmt = (n: number) => n.toLocaleString("en-US");

/** `extraProtection`: reasons from outside the rules file, e.g. "favorite" when you starred the card or its series. */
export function scoreCard(c: Card, r: Rules, extraProtection: string[] = []): Scored {
  const w = r.weights;
  const printShare = c.number > 0 ? clamp01(1 - Math.log10(c.number) / Math.log10(r.printFloor)) : 0;
  const parts = {
    print: w.print * printShare,
    wishlists: w.wishlists * logShare(c.wishlists, r.wishlistsCap),
    quality: w.quality * (r.qualityCurve[c.quality] ?? 0),
    burnValue: w.burnValue * logShare(c.burnValue, r.burnValueCap),
    edition: w.edition * (r.editionWeights[c.edition] ?? r.editionDefault),
  };
  const total = Object.values(parts).reduce((a, b) => a + b, 0);
  const max = Object.values(w).reduce((a, b) => a + b, 0) || 1;
  const score = Math.round((total / max) * 100);

  const p = r.protect;
  const protectedBy: string[] = [];
  if (c.number > 0 && c.number < p.printBelow) protectedBy.push(`print #${fmt(c.number)}`);
  if (c.wishlists >= p.wishlistsAtLeast) protectedBy.push(`${fmt(c.wishlists)} wishlists`);
  if (p.framed && c.frame) protectedBy.push(`frame ${c.frame}`);
  if (p.dyed && (c.dyeCode || c.dyeName)) protectedBy.push(`dye ${c.dyeName || c.dyeCode}`);
  if (p.morphed && c.morphed) protectedBy.push("morphed");
  if (p.trimmed && c.trimmed) protectedBy.push("trimmed");
  if (p.tagged && c.tag) protectedBy.push(`tag ${c.tag}`);
  protectedBy.push(...extraProtection);

  let bucket: Bucket = score >= r.keepAtOrAbove ? "keep" : score < r.burnBelow ? "burn" : "review";
  const tagOverride = c.tag ? r.tagBuckets[c.tag] : undefined;
  if (tagOverride) bucket = tagOverride;
  if (bucket === "burn" && protectedBy.length) bucket = "review";

  return { score, bucket, protected: protectedBy.length > 0, protectedBy, reason: reasonLine(c, parts, w, bucket, protectedBy, tagOverride), parts };
}

function reasonLine(
  c: Card,
  parts: Record<string, number>,
  w: Rules["weights"],
  bucket: Bucket,
  protectedBy: string[],
  tagOverride: string | undefined,
): string {
  const label: Record<string, string> = {
    print: `print #${fmt(c.number)}`,
    wishlists: `${fmt(c.wishlists)} wishlist${c.wishlists === 1 ? "" : "s"}`,
    quality: `quality ${c.quality}`,
    burnValue: `burns for ${fmt(c.burnValue)}`,
    edition: `ed ${c.edition}`,
  };
  // Share of each signal's own maximum: high = strength, low = weakness.
  const share = Object.entries(parts)
    .filter(([k]) => (w as Record<string, number>)[k] > 0)
    .map(([k, v]) => [k, v / (w as Record<string, number>)[k]] as const);
  const strong = share.filter(([, s]) => s >= 0.6).sort((a, b) => b[1] - a[1]).map(([k]) => label[k]);
  const weak = share.filter(([, s]) => s < 0.35 && s >= 0).sort((a, b) => a[1] - b[1]).map(([k]) => label[k]);

  const bits: string[] = [];
  if (tagOverride) bits.push(`tag "${c.tag}" sets ${tagOverride}`);
  if (bucket === "keep") bits.push(strong.slice(0, 3).join(", ") || "solid all round");
  else if (bucket === "burn") bits.push(weak.slice(0, 3).join(", ") || "weak all round");
  else {
    if (strong.length) bits.push("+ " + strong.slice(0, 2).join(", "));
    if (weak.length) bits.push("− " + weak.slice(0, 2).join(", "));
    if (!bits.length) bits.push("middling on every signal");
  }
  if (protectedBy.length) bits.push(`protected (${protectedBy.join(", ")})`);
  return bits.join("; ");
}

/** Short stable id for a rules object, stored with each decision. */
export function rulesVersion(r: Rules): string {
  const s = JSON.stringify(r);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return "r" + (h >>> 0).toString(36);
}
