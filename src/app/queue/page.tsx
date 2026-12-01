"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { inQueue, useCollection } from "@/components/useCollection";
import { BucketBadge, CardMarks, DecisionButtons, PageHeader, Segmented, Tag, fmt } from "@/components/ui";
import type { CardView, Choice } from "@/lib/collection";
import { CardArt } from "@/components/art";
import { useCardDetails } from "@/components/CardDetails";

type Scope = "queue" | "all";

const SEG_COLOR: Record<Choice, string> = { keep: "bg-keep", use: "bg-use", burn: "bg-burn" };

export default function QueuePage() {
  const { data, error, decide, favorite } = useCollection();
  const { open: openDetails } = useCardDetails();
  const [scope, setScope] = useState<Scope>("queue");
  const [idx, setIdx] = useState(0);
  const [note, setNote] = useState("");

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

  const choose = useCallback(
    async (c: Choice | null) => {
      if (!card) return;
      await decide(card.code, c, note);
      if (c && idx < queue.length - 1) setIdx(idx + 1);
    },
    [card, decide, note, idx, queue.length],
  );

  // Keyboard: K / U / B to decide, ← / → to move. Ignored while typing a note.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "TEXTAREA" || tag === "INPUT" || e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector('[data-drawer-open="true"]')) return; // details drawer has the keyboard
      const k = e.key.toLowerCase();
      if (k === "k") choose("keep");
      else if (k === "u") choose("use");
      else if (k === "b") choose("burn");
      else if (e.key === "ArrowRight") setIdx((i) => Math.min(i + 1, queue.length - 1));
      else if (e.key === "ArrowLeft") setIdx((i) => Math.max(i - 1, 0));
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [choose, queue.length]);

  if (error) return <p className="text-burn">Could not load: {error}</p>;
  if (!data || !order) return <p className="text-slate-500">Loading…</p>;
  if (!data.snapshot) return <p className="text-slate-400">Import a ksheet first.</p>;

  const done = queue.filter((c) => c.decision).length;
  const restart = (s: Scope) => {
    setScope(s);
    setOrder(null);
    setIdx(0);
  };
  const upNext = queue.slice(idx + 1, idx + 6);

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
            onClick={() => setIdx(i)}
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
        <div className="glass rounded-3xl p-12 text-center">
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
          <article className="glass spotlight rounded-3xl p-7" onDoubleClick={(e) => !(e.target as HTMLElement).closest("button, textarea") && openDetails(card.code)}>
            <div className="flex items-start justify-between gap-6">
              <CardArt character={card.character} series={card.series} frame={card.frame} size="md" className="-my-1" />
              <div className="min-w-0 flex-1">
                <div className="mb-2 flex flex-wrap items-center gap-1.5">
                  <CardMarks protectedBy={card.protectedBy} favorite={card.favorite} onFavorite={(on) => favorite("card", card.code, on)} />
                  {card.isNew && <Tag tone="ice">new</Tag>}
                  {card.duplicates > 0 && <Tag>×{card.duplicates + 1} copies</Tag>}
                  {card.frame && <Tag tone="violet">frame {card.frame}</Tag>}
                </div>
                <h2 className="truncate text-[32px] font-semibold leading-tight tracking-tight text-white">{card.character}</h2>
                <p className="font-serif text-xl text-slate-400">{card.series}</p>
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

            <dl className="mt-6 grid grid-cols-5 gap-2.5">
              {[
                ["Print", `#${fmt(card.number)}`],
                ["Edition", String(card.edition)],
                ["Quality", `${card.quality} / 4`],
                ["Wishlists", fmt(card.wishlists)],
                ["Burn value", fmt(card.burnValue)],
              ].map(([k, v]) => (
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
                onClick={() => setIdx(idx - 1)}
                className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white disabled:opacity-30"
              >
                <kbd>←</kbd> Back
              </button>
              <DecisionButtons size="lg" showKeys value={card.decision?.choice ?? null} onChange={choose} />
              <button
                type="button"
                disabled={idx >= queue.length - 1}
                onClick={() => setIdx(idx + 1)}
                className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white disabled:opacity-30"
              >
                Skip <kbd>→</kbd>
              </button>
            </div>
          </article>

          {upNext.length > 0 && (
            <div className="mt-6">
              <p className="eyebrow mb-2.5">Up next</p>
              <div className="grid grid-cols-5 gap-2.5">
                {upNext.map((c, i) => (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => setIdx(idx + 1 + i)}
                    onDoubleClick={() => openDetails(c.code)}
                    className="glass rounded-2xl p-3 text-left opacity-45 transition-opacity hover:opacity-100"
                  >
                    <CardArt character={c.character} series={c.series} size="sm" className="mb-2 w-full!" />
                    <p className="truncate text-sm font-medium text-white">{c.character}</p>
                    <p className="truncate text-[11px] text-slate-500">{c.series}</p>
                    <div className="mt-2 flex items-center justify-between">
                      <span className="text-lg font-semibold tabular-nums text-white">{c.score}</span>
                      <BucketBadge bucket={c.bucket} />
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
