"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { inQueue, useCollection } from "@/components/useCollection";
import { BucketBadge, CardMarks, DecisionButtons, Effort, PageHeader, Segmented, SeriesName, Stars, Tag, WorkerTag, fmt } from "@/components/ui";
import type { CardView, Choice } from "@/lib/collection";
import { CardArt } from "@/components/art";
import { useCardDetails } from "@/components/CardDetails";
import { sfx } from "@/lib/sfx";

type Scope = "queue" | "all";
type Leave = Choice | "skip";

const SEG_COLOR: Record<Choice, string> = { keep: "bg-keep", use: "bg-use", trade: "bg-trade", burn: "bg-burn" };
const STAMP: Record<Choice, string> = {
  keep: "border-keep text-keep shadow-[0_0_30px_-4px_var(--color-keep)]",
  use: "border-use text-use shadow-[0_0_30px_-4px_var(--color-use)]",
  trade: "border-trade text-trade shadow-[0_0_30px_-4px_var(--color-trade)]",
  burn: "border-burn text-burn shadow-[0_0_30px_-4px_var(--color-burn)]",
};
/** How long the decided card takes to leave before the next one is drawn (matches globals.css). */
const LEAVE_MS: Record<Leave, number> = { keep: 400, use: 400, trade: 400, burn: 440, skip: 240 };

/** Up-next deck geometry: cards overlap, bottoms aligned. */
const DECK_SIZE = 8;
const DECK_W = 150;
const DECK_SPAN = 768; // max-w-3xl

export default function QueuePage() {
  const { data, error, decide, favorite } = useCollection();
  const { open: openDetails } = useCardDetails();
  const [scope, setScope] = useState<Scope>("queue");
  const [idx, setIdx] = useState(0);
  const [note, setNote] = useState("");
  const [leaving, setLeaving] = useState<Leave | null>(null);
  const [dir, setDir] = useState<"fwd" | "back">("fwd");
  const busy = useRef(false);

  // Freeze the round's order when it starts, so deciding a card doesn't reshuffle it.
  const [order, setOrder] = useState<string[] | null>(null);
  useEffect(() => {
    if (!data || order) return;
    setOrder(data.cards.filter((c) => (scope === "all" ? !c.decision : inQueue(c))).map((c) => c.code));
  }, [data, order, scope]);

  const byCode = useMemo(() => new Map(data?.cards.map((c) => [c.code, c]) ?? []), [data]);
  const queue = useMemo(() => (order ?? []).map((code) => byCode.get(code)).filter((c): c is CardView => !!c), [order, byCode]);
  const card = queue[idx];

  useEffect(() => setNote(card?.decision?.note ?? ""), [card?.code]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Play the leave animation, then move to `to` (the next card is drawn from the deck). */
  const go = useCallback(
    (to: number, how: Leave | "back") => {
      if (busy.current || to < 0 || to >= queue.length || to === idx) return;
      if (how === "back") {
        setDir("back");
        setIdx(to);
        sfx.tick();
        return;
      }
      busy.current = true;
      setLeaving(how);
      if (how === "skip") sfx.tick();
      setTimeout(() => {
        setDir("fwd");
        setIdx(to);
        setLeaving(null);
        busy.current = false;
      }, LEAVE_MS[how]);
    },
    [idx, queue.length],
  );

  const choose = useCallback(
    (c: Choice | null) => {
      if (!card || busy.current) return;
      void decide(card.code, c, note);
      if (!c) return;
      if (idx < queue.length - 1) go(idx + 1, c);
      else {
        // Last card: stamp it but keep it on screen.
        setLeaving(c);
        setTimeout(() => setLeaving(null), 700);
      }
    },
    [card, decide, note, idx, queue.length, go],
  );

  // Keyboard: K / U / T / B to decide, D for details, ← / → to move. Ignored while typing a note.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "TEXTAREA" || tag === "INPUT" || e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector('[data-drawer-open="true"]')) return; // details drawer has the keyboard
      const k = e.key.toLowerCase();
      if (k === "k") choose("keep");
      else if (k === "u") choose("use");
      else if (k === "t") choose("trade");
      else if (k === "b") choose("burn");
      else if (k === "d" && card) openDetails(card.code); // D is details in every card view
      else if (e.key === "ArrowRight") go(idx + 1, "skip");
      else if (e.key === "ArrowLeft") go(idx - 1, "back");
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [choose, go, idx, card, openDetails]);

  if (error) return <p className="text-burn">Could not load: {error}</p>;
  if (!data || !order) return <p className="text-slate-500">Loading…</p>;
  if (!data.snapshot) return <p className="text-slate-400">Import a ksheet first.</p>;

  const done = queue.filter((c) => c.decision).length;
  const restart = (s: Scope) => {
    setScope(s);
    setOrder(null);
    setIdx(0);
  };
  const deck = queue.slice(idx + 1, idx + 1 + DECK_SIZE);
  const step = deck.length > 1 ? Math.min(DECK_W + 12, (DECK_SPAN - DECK_W) / (deck.length - 1)) : 0;
  const stamped = leaving && leaving !== "skip" ? leaving : null;
  const enter = dir === "back" ? "card-draw-back" : "card-draw";
  // The last card only gets the stamp; keeping its class unchanged stops the draw animation replaying.
  const anim = leaving && !(idx >= queue.length - 1 && leaving !== "skip") ? `card-leave-${leaving}` : enter;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        eyebrow={`Decision queue · ${String(Math.min(idx + 1, queue.length)).padStart(2, "0")} / ${String(queue.length).padStart(2, "0")}`}
        title="Decision"
        accent="queue"
        subtitle={scope === "queue" ? "New and borderline cards without a decision" : "Every card without a decision"}
        right={
          <Segmented
            value={scope}
            onChange={restart}
            options={[
              { value: "queue", label: "New + borderline" },
              { value: "all", label: "All undecided" },
            ]}
          />
        }
      />

      {/* Segmented progress: one segment per card, coloured by the choice made. */}
      <div className="mb-2 flex gap-1">
        {queue.map((c, i) => (
          <button
            key={c.code}
            type="button"
            title={`${c.character}${c.decision ? ` · ${c.decision.choice}` : ""}`}
            onClick={() => go(i, i < idx ? "back" : "skip")}
            className={`h-1.5 flex-1 rounded-full transition-all ${c.decision ? SEG_COLOR[c.decision.choice] : "bg-white/[0.08] hover:bg-white/20"} ${
              i === idx ? "outline outline-1 outline-offset-2 outline-ice/70" : ""
            }`}
          />
        ))}
      </div>
      <div className="mb-6 flex justify-between">
        <span className="eyebrow">{done} decided this round</span>
        <span className="eyebrow">{queue.length - done} to go</span>
      </div>

      {!card ? (
        <div className="glass card-draw rounded-3xl p-12 text-center">
          <p className="text-lg font-medium text-white">Nothing to decide here.</p>
          <p className="mt-2 text-sm text-slate-400">
            Try{" "}
            <button className="text-ice underline-offset-4 hover:underline" onClick={() => restart("all")}>
              all undecided
            </button>
            , or go to{" "}
            <Link href="/export" className="text-ice underline-offset-4 hover:underline">
              Export
            </Link>
            .
          </p>
        </div>
      ) : (
        <>
          <article
            key={card.code}
            className={`glass spotlight relative rounded-3xl p-7 ${anim}`}
            onDoubleClick={(e) => !(e.target as HTMLElement).closest("button, textarea") && openDetails(card.code)}
          >
            {stamped && (
              <span
                className={`stamp pointer-events-none absolute left-1/2 top-[42%] z-10 rounded-2xl border-[5px] bg-(--color-ink)/70 px-8 py-2 text-5xl font-black uppercase tracking-[0.2em] backdrop-blur-sm ${STAMP[stamped]}`}
              >
                {stamped}
              </span>
            )}
            <div className="flex items-start justify-between gap-6">
              <CardArt code={card.code} character={card.character} series={card.series} frame={card.frame} size="md" className="-my-1" />
              <div className="min-w-0 flex-1">
                <div className="mb-2 flex flex-wrap items-center gap-1.5">
                  <CardMarks protectedBy={card.protectedBy} favorite={card.favorite} onFavorite={(on) => favorite("card", card.code, on)} />
                  {card.isNew && <Tag tone="ice">new</Tag>}
                  <WorkerTag effort={card.workerEffort} />
                  {card.duplicates > 0 && <Tag>×{card.duplicates + 1} copies</Tag>}
                  {card.frame && <Tag tone="violet">frame {card.frame}</Tag>}
                </div>
                <h2 className="truncate text-[32px] font-semibold leading-tight tracking-tight text-white">{card.character}</h2>
                <p className="font-serif text-xl text-slate-400">
                  <SeriesName series={card.series} favorite={card.favoriteSeries} />
                </p>
                <p className="mt-4 text-sm leading-relaxed text-slate-300">{card.reason}</p>
                <p className="mt-1 font-mono text-xs text-slate-500">
                  k!view {card.code} ·{" "}
                  <button type="button" onClick={() => openDetails(card.code)} className="font-sans text-ice hover:underline">
                    details
                  </button>
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="eyebrow">Score</p>
                <p className="text-5xl font-semibold leading-none tabular-nums text-white">{card.score}</p>
                <div className="mt-2">
                  <BucketBadge bucket={card.bucket} />
                </div>
              </div>
            </div>

            <dl className="mt-6 grid grid-cols-6 gap-2.5">
              {(
                [
                  ["Print", `#${fmt(card.number)}`],
                  ["Edition", String(card.edition)],
                  ["Quality", <Stars key="q" q={card.quality} size={15} />],
                  ["Wishlists", fmt(card.wishlists)],
                  ["Burn value", fmt(card.burnValue)],
                  ["Effort", <Effort key="e" value={card.workerEffort} />],
                ] as [string, React.ReactNode][]
              ).map(([k, v]) => (
                <div key={k} className="rounded-xl border border-white/[0.06] bg-black/20 px-3 py-2.5">
                  <dt className="eyebrow">{k}</dt>
                  <dd className="mt-1 font-semibold tabular-nums text-white">{v}</dd>
                </div>
              ))}
            </dl>

            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Note (optional), e.g. Claude's verdict"
              rows={2}
              className="mt-5 w-full resize-none rounded-xl border border-white/[0.08] bg-black/25 px-3.5 py-2.5 text-sm placeholder:text-slate-600 focus:border-ice/50 focus:outline-none"
            />

            <div className="mt-5 flex items-center justify-between">
              <button
                type="button"
                disabled={idx === 0}
                onClick={() => go(idx - 1, "back")}
                className="inline-flex items-center gap-2 text-sm text-slate-400 transition-colors hover:text-white disabled:opacity-30"
              >
                <kbd>←</kbd> Back
              </button>
              <DecisionButtons size="lg" showKeys value={card.decision?.choice ?? null} onChange={choose} />
              <button
                type="button"
                disabled={idx >= queue.length - 1}
                onClick={() => go(idx + 1, "skip")}
                className="inline-flex items-center gap-2 text-sm text-slate-400 transition-colors hover:text-white disabled:opacity-30"
              >
                Skip <kbd>→</kbd>
              </button>
            </div>
          </article>

          {deck.length > 0 && (
            <div className="mt-6">
              <p className="eyebrow mb-2.5">
                Up next <span className="text-slate-600">· {queue.length - idx - 1} in the deck</span>
              </p>
              <div className="relative h-[316px]">
                {deck.map((c, i) => (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => go(idx + 1 + i, "skip")}
                    onDoubleClick={() => openDetails(c.code)}
                    title={`${c.character} · ${c.series}`}
                    style={{
                      left: i * step,
                      width: DECK_W,
                      zIndex: DECK_SIZE - i,
                      opacity: i === 0 ? 0.95 : Math.max(0.55, 0.85 - i * 0.04),
                      filter: i === 0 ? undefined : `brightness(${Math.max(0.55, 0.85 - i * 0.05)})`,
                    }}
                    className="deck-card deck-enter group absolute bottom-0 rounded-2xl border border-white/[0.09] bg-(--t-panel) p-3 text-left shadow-[-10px_0_24px_-12px_rgba(0,0,0,.9)]"
                  >
                    <div className="relative mb-2">
                      <CardArt code={c.code} character={c.character} series={c.series} size="sm" className="w-full!" />
                      {/* Cards behind the top one only show their right edge: the score chip sits there. */}
                      {i > 0 && (
                        <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 rounded-full bg-black/70 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-white backdrop-blur-sm transition-opacity group-hover:opacity-0">
                          <span className={`h-1.5 w-1.5 rounded-full ${c.bucket === "keep" ? "bg-keep" : c.bucket === "burn" ? "bg-burn" : "bg-review"}`} />
                          {c.score}
                        </span>
                      )}
                    </div>
                    <div className={`transition-opacity duration-200 ${i > 0 ? "opacity-0 group-hover:opacity-100" : ""}`}>
                      <p className="truncate text-sm font-medium text-white">{c.character}</p>
                      <p className="truncate text-[11px] text-slate-500">
                        <SeriesName series={c.series} favorite={c.favoriteSeries} />
                      </p>
                      <div className="mt-2 flex items-center justify-between gap-1">
                        <span className="text-lg font-semibold tabular-nums text-white">{c.score}</span>
                        <BucketBadge bucket={c.bucket} />
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
