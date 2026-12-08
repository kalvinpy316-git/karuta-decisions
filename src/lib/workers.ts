// Worker helpers: letter tiers for effort and the stat grades (style, purity, …). Shared by server and browser.
import { rules } from "@/rules";

export const GRADES = ["S", "A", "B", "C", "D", "F"] as const;
export type Grade = (typeof GRADES)[number];

/** The worker stats Karuta grades with a letter, in ksheet order. */
export const WORKER_STATS = ["style", "purity", "grabber", "dropper", "quickness", "toughness", "vanity"] as const;
export type WorkerStat = (typeof WORKER_STATS)[number];

export const isGrade = (g: string): g is Grade => (GRADES as readonly string[]).includes(g);

/** Effort as a letter, using the cut-offs in src/rules.ts. */
export function effortGrade(effort: number): Grade {
  for (const [g, min] of rules.effortTiers) if (effort >= min) return g as Grade;
  return "F";
}

/** A good enough worker to show the "Worker" tag and list on the Workers tab. */
export const isWorker = (effort: number) => effort >= rules.workerEffortAtLeast;

/** Sort key: S = 5 … F = 0, blank = -1. */
export const gradeRank = (g: string) => (isGrade(g) ? 5 - GRADES.indexOf(g) : -1);

// ── Job board ────────────────────────────────────────────────────────────────

/** Your job board as you set it in the app: card code and node per slot (A–E). */
export interface JobBoard {
  slots: Record<string, { code: string | null; node: string }>;
}
export const EMPTY_BOARD: JobBoard = { slots: { A: { code: null, node: "" }, B: { code: null, node: "" }, C: { code: null, node: "" }, D: { code: null, node: "" }, E: { code: null, node: "" } } };

interface WorkerCard {
  code: string;
  workerEffort: number;
  workerRecoveryAt: number | null;
  decision: { choice: string } | null;
}

export const isInjured = (c: { workerRecoveryAt: number | null }, now: number) => (c.workerRecoveryAt ?? 0) > now;

/** Cards that can work now: not injured and not marked Burn. Best effort first. */
export function availableWorkers<C extends WorkerCard>(cards: C[], now: number): C[] {
  return cards.filter((c) => !isInjured(c, now) && c.decision?.choice !== "burn").sort((a, b) => b.workerEffort - a.workerEffort);
}

export interface BoardAdvice {
  /** Best five healthy cards, in slot order. */
  best: WorkerCard[];
  /** Effort of your board now vs the best board. */
  current: number;
  bestTotal: number;
  /** Concrete changes, biggest gain first. */
  swaps: { slot: string; out: string | null; in: string; gain: number; why: string }[];
}

/**
 * What to change on the board: fill empty slots, replace injured, burned or missing cards,
 * then replace the weakest worker whenever a healthy card has more effort.
 */
export function adviseBoard<C extends WorkerCard>(cards: C[], board: JobBoard, now: number): BoardAdvice {
  const byCode = new Map(cards.map((c) => [c.code, c]));
  const pool = availableWorkers(cards, now);
  const best = pool.slice(0, 5);
  const effortOf = (code: string | null) => {
    const c = code ? byCode.get(code) : undefined;
    return c && !isInjured(c, now) ? c.workerEffort : 0;
  };
  const slots = Object.keys(board.slots).sort();
  const current = slots.reduce((s, k) => s + effortOf(board.slots[k].code), 0);
  const bestTotal = best.reduce((s, c) => s + c.workerEffort, 0);

  const onBoard = new Set(slots.map((k) => board.slots[k].code).filter(Boolean) as string[]);
  const bench = pool.filter((c) => !onBoard.has(c.code));
  const swaps: BoardAdvice["swaps"] = [];
  // Weakest slots first, each offered the best card left on the bench.
  const order = [...slots].sort((a, b) => effortOf(board.slots[a].code) - effortOf(board.slots[b].code));
  for (const slot of order) {
    const code = board.slots[slot].code;
    const card = code ? byCode.get(code) : undefined;
    const cand = bench[0];
    if (!cand) break;
    let why: string | null = null;
    if (!code) why = "Empty slot";
    else if (!card) why = "Card is no longer in your ksheet";
    else if (isInjured(card, now)) why = `Injured until ${new Date(card.workerRecoveryAt!).toLocaleDateString()}`;
    else if (card.decision?.choice === "burn") why = "Marked Burn";
    else if (cand.workerEffort > card.workerEffort) why = "Higher effort";
    if (!why) continue;
    swaps.push({ slot, out: code, in: cand.code, gain: cand.workerEffort - effortOf(code), why });
    bench.shift();
  }
  swaps.sort((a, b) => b.gain - a.gain);
  return { best, current, bestTotal, swaps };
}
