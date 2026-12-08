/**
 * Scoring rules — edit these numbers to tune the buckets. The app re-scores on every
 * page load, so a saved change shows up after a refresh.
 * Plain-words version: Vault/01 Project/Scoring Rules.md.
 * Values marked PLACEHOLDER are undecided (see Vault/00 Home/Open Questions.md).
 */
export const rules = {
  /** How much each signal counts. They add up to the 0–100 score. */
  weights: {
    print: 30, // low print number
    wishlists: 30, // demand
    quality: 15, // condition 0–4
    burnValue: 15, // Karuta's burn payout
    edition: 10, // edition weight below
  },

  /** Print number at which the print signal reaches 0 (lower prints score more, on a log scale). */
  printFloor: 100_000,
  /** Wishlist count that earns the full wishlist signal (log scale). */
  wishlistsCap: 1_000,
  /** Burn value that earns the full burn-value signal (log scale). */
  burnValueCap: 300,
  /** Share of the quality weight each quality level earns: 0 damaged … 4 mint. */
  qualityCurve: [0, 0.15, 0.4, 0.75, 1],
  /** Share of the edition weight per edition. PLACEHOLDER: all equal until Kalvin sets them. */
  editionWeights: { 1: 0.5, 2: 0.5, 3: 0.5, 4: 0.5, 5: 0.5, 6: 0.5, 7: 0.5 } as Record<number, number>,
  editionDefault: 0.5,

  /** Buckets by score. Between the two = Review (borderline). PLACEHOLDER: roughly the middle third. */
  // 2026-11-30: narrowed from 50/30 on the first real ksheet (143 cards): queue 74 → 27.
  keepAtOrAbove: 45,
  burnBelow: 38,

  /** Cards that never appear in burn suggestions or burn exports. PLACEHOLDER thresholds. */
  protect: {
    printBelow: 1_000,
    wishlistsAtLeast: 100,
    framed: true,
    dyed: true,
    morphed: true,
    trimmed: true,
    tagged: true, // any Karuta tag
  },

  /** Your Karuta tag → bucket override. Tags not listed only protect from Burn. */
  tagBuckets: {} as Record<string, "keep" | "review">,

  /** Duplicates (same character + edition) do NOT change the score (decided 2026-11-30). */
  duplicatePenalty: 0,

  /** On the first import, cards obtained within this many hours of the newest card count as "new". */
  newWindowHours: 24,

  /**
   * Worker effort → letter tier, highest first. PLACEHOLDER cut-offs (2026-12-01): on Joshua's 2,203 cards
   * effort runs 0–199, and about 5% reach 75+.
   */
  effortTiers: [
    ["S", 150],
    ["A", 100],
    ["B", 75],
    ["C", 50],
    ["D", 25],
    ["F", 0],
  ] as [string, number][],
  /** Cards at or above this effort get the "Worker" tag and appear on the Workers tab. PLACEHOLDER. */
  workerEffortAtLeast: 75,

  /** Karuta tag names used by the k!tag export. Create them once in Discord with k!tagcreate. */
  exportTags: { keep: "keep", use: "use", trade: "trade", burn: "burn" },
  /** How card codes are joined in a command. Karuta takes codes separated by commas. */
  codeSeparator: ", ",
  /** Max card codes per pasted command (keeps messages short). */
  codesPerCommand: 10,
};

export type Rules = typeof rules;
