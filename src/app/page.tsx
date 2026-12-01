"use client";
import Link from "next/link";
import { CardTable } from "@/components/CardTable";
import { ImportDrop } from "@/components/ImportDrop";
import { inQueue, useCollection } from "@/components/useCollection";
import { PageHeader, Stat } from "@/components/ui";

export default function CardsPage() {
  const { data, error, reload, decide } = useCollection();

  if (error) return <p className="text-burn">Could not load: {error}</p>;
  if (!data) return <p className="text-slate-500">Loading…</p>;

  if (!data.snapshot) {
    return (
      <div className="mx-auto max-w-xl pt-16">
        <PageHeader eyebrow="Getting started" title="Import your first" accent="ksheet" subtitle="Run ksheet in Discord, save the CSV Karuta sends you, and drop it below." />
        <ImportDrop onImported={reload} />
      </div>
    );
  }

  const c = data.cards;
  const count = (f: (x: (typeof c)[number]) => boolean) => c.filter(f).length;
  const queue = count(inQueue);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={`Snapshot ${String(data.snapshot.id).padStart(2, "0")} · ${data.snapshot.fileName}`}
        title="Your"
        accent="cards"
        subtitle={
          <>
            Keep from {data.thresholds.keepAtOrAbove}, Burn below {data.thresholds.burnBelow} · {data.snapshotCount} snapshot
            {data.snapshotCount === 1 ? "" : "s"} so far
          </>
        }
        right={
          <div className="w-80">
            <ImportDrop onImported={reload} compact />
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="Cards" value={c.length} />
        <Stat label="Keep" value={count((x) => x.bucket === "keep")} tone="keep" />
        <Stat label="Review" value={count((x) => x.bucket === "review")} tone="review" />
        <Stat label="Burn?" value={count((x) => x.bucket === "burn")} tone="burn" />
        <Stat label="New" value={count((x) => x.isNew)} tone="ice" />
        <Stat label="Undecided" value={count((x) => !x.decision)} />
      </div>

      {queue > 0 && (
        <Link
          href="/queue"
          className="glass flex items-center justify-between rounded-2xl px-5 py-3.5 transition-colors hover:border-ice/40"
        >
          <span className="text-sm text-slate-300">
            <span className="font-semibold text-white">{queue} new or borderline cards</span> are waiting for a decision.
          </span>
          <span className="btn-flame rounded-full px-4 py-1.5 text-sm font-semibold text-white">Open queue →</span>
        </Link>
      )}

      <CardTable cards={c} onDecide={(code, choice) => decide(code, choice)} />
    </div>
  );
}
