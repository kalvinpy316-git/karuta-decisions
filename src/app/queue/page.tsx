"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useCollection } from "@/components/useCollection";
import { BucketBadge, DecisionButtons, Tag, fmt } from "@/components/ui";
import type { Choice } from "@/lib/collection";

export default function QueuePage() {
  const { data, error, decide } = useCollection();
  const [scope, setScope] = useState<"queue" | "all">("queue");
  const [idx, setIdx] = useState(0);
  const [note, setNote] = useState("");

  // Freeze the queue order when the page loads so deciding a card doesn't reshuffle it.
  const [order, setOrder] = useState<string[] | null>(null);
  useEffect(() => {
    if (!data || order) return;
    setOrder(
      data.cards
        .filter((c) => !c.decision)
        .filter((c) => scope === "all" || c.isNew || c.bucket === "review")
        .map((c) => c.code),
    );
  }, [data, order, scope]);

  const byCode = useMemo(() => new Map(data?.cards.map((c) => [c.code, c]) ?? []), [data]);
  const queue = (order ?? []).map((code) => byCode.get(code)).filter((c) => !!c);
  const card = queue[idx];

  useEffect(() => setNote(card?.decision?.note ?? ""), [card?.code]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <p className="text-rose-300">Could not load: {error}</p>;
  if (!data || !order) return <p className="text-zinc-500">Loading…</p>;
  if (!data.snapshot) return <p className="text-zinc-400">Import a ksheet first.</p>;

  const done = queue.filter((c) => c.decision).length;

  async function choose(c: Choice | null) {
    if (!card) return;
    await decide(card.code, c, note);
    if (c && idx < queue.length - 1) setIdx(idx + 1);
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-zinc-100">Decision queue</h1>
          <p className="mt-1 text-sm text-zinc-500">
            {scope === "queue" ? "New and borderline cards" : "Every card"} without a decision · {done} of {queue.length} done this round
          </p>
        </div>
        <select
          value={scope}
          onChange={(e) => {
            setScope(e.target.value as "queue" | "all");
            setOrder(null);
            setIdx(0);
          }}
          className="rounded-md bg-zinc-900 px-2 py-1.5 text-sm text-zinc-300 ring-1 ring-zinc-700"
        >
          <option value="queue">New + borderline</option>
          <option value="all">All undecided</option>
        </select>
      </div>

      <div className="h-1.5 rounded bg-zinc-800">
        <div className="h-1.5 rounded bg-emerald-500 transition-all" style={{ width: `${queue.length ? (done / queue.length) * 100 : 100}%` }} />
      </div>

      {!card ? (
        <div className="rounded-lg p-10 text-center ring-1 ring-zinc-800">
          <p className="text-zinc-300">Nothing to decide here.</p>
          <p className="mt-1 text-sm text-zinc-500">
            Try <button className="text-sky-300 underline" onClick={() => { setScope("all"); setOrder(null); setIdx(0); }}>all undecided</button>, or go to{" "}
            <Link href="/export" className="text-sky-300 underline">Export</Link>.
          </p>
        </div>
      ) : (
        <article className="rounded-xl bg-zinc-900/50 p-6 ring-1 ring-zinc-800">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-2xl font-semibold text-zinc-100">{card.character}</h2>
                {card.isNew && <Tag tone="sky">new</Tag>}
                {card.duplicates > 0 && <Tag>×{card.duplicates + 1} copies</Tag>}
                {card.frame && <Tag tone="violet">frame: {card.frame}</Tag>}
              </div>
              <p className="text-sm text-zinc-500">{card.series}</p>
            </div>
            <div className="text-right">
              <div className="text-3xl font-semibold tabular-nums text-zinc-100">{card.score}</div>
              <BucketBadge bucket={card.bucket} />
            </div>
          </div>

          <dl className="mt-5 grid grid-cols-3 gap-3 sm:grid-cols-5">
            {[
              ["Print", `#${fmt(card.number)}`],
              ["Edition", card.edition],
              ["Quality", `${card.quality} / 4`],
              ["Wishlists", fmt(card.wishlists)],
              ["Burn value", fmt(card.burnValue)],
            ].map(([k, v]) => (
              <div key={k} className="rounded-md bg-zinc-950/60 px-3 py-2 ring-1 ring-zinc-800">
                <dt className="text-[11px] uppercase tracking-wide text-zinc-500">{k}</dt>
                <dd className="font-medium tabular-nums text-zinc-100">{v}</dd>
              </div>
            ))}
          </dl>

          <p className="mt-4 text-sm text-zinc-300">{card.reason}</p>
          <p className="mt-1 font-mono text-xs text-zinc-500">k!view {card.code}</p>

          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Note (optional), e.g. Claude's verdict"
            rows={2}
            className="mt-4 w-full rounded-md bg-zinc-950 px-3 py-2 text-sm ring-1 ring-zinc-800 placeholder:text-zinc-600 focus:outline-none focus:ring-sky-500"
          />

          <div className="mt-4 flex items-center justify-between">
            <button type="button" disabled={idx === 0} onClick={() => setIdx(idx - 1)} className="text-sm text-zinc-400 hover:text-zinc-100 disabled:opacity-30">
              ← Back
            </button>
            <DecisionButtons size="lg" value={card.decision?.choice ?? null} onChange={choose} />
            <button
              type="button"
              disabled={idx >= queue.length - 1}
              onClick={() => setIdx(idx + 1)}
              className="text-sm text-zinc-400 hover:text-zinc-100 disabled:opacity-30"
            >
              Skip →
            </button>
          </div>
          <p className="mt-3 text-center text-xs text-zinc-600">
            Card {idx + 1} of {queue.length}
          </p>
        </article>
      )}
    </div>
  );
}
