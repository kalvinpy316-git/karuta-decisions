"use client";
import { CardTable } from "@/components/CardTable";
import { ImportDrop } from "@/components/ImportDrop";
import { useCollection } from "@/components/useCollection";
import { fmt } from "@/components/ui";

export default function CardsPage() {
  const { data, error, reload, decide } = useCollection();

  if (error) return <p className="text-rose-300">Could not load: {error}</p>;
  if (!data) return <p className="text-zinc-500">Loading…</p>;

  if (!data.snapshot) {
    return (
      <div className="mx-auto max-w-xl pt-10">
        <h1 className="mb-2 text-xl font-semibold text-zinc-100">Import your first ksheet</h1>
        <p className="mb-6 text-sm text-zinc-400">
          Run <span className="font-mono">ksheet</span> in Discord, save the CSV Karuta sends you, and drop it below.
        </p>
        <ImportDrop onImported={reload} />
      </div>
    );
  }

  const c = data.cards;
  const count = (f: (x: (typeof c)[number]) => boolean) => c.filter(f).length;
  const stats = [
    ["Cards", c.length],
    ["Keep", count((x) => x.bucket === "keep")],
    ["Review", count((x) => x.bucket === "review")],
    ["Burn?", count((x) => x.bucket === "burn")],
    ["New", count((x) => x.isNew)],
    ["Undecided", count((x) => !x.decision)],
  ] as const;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start gap-6">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold text-zinc-100">Cards</h1>
          <p className="mt-1 text-sm text-zinc-500">
            Snapshot #{data.snapshot.id} · {data.snapshot.fileName} · imported {new Date(data.snapshot.importedAt).toLocaleString()} ·{" "}
            {data.snapshotCount} snapshot{data.snapshotCount === 1 ? "" : "s"} · rules {data.rulesVersion} (Keep ≥ {data.thresholds.keepAtOrAbove},
            Burn &lt; {data.thresholds.burnBelow})
          </p>
          <dl className="mt-4 flex flex-wrap gap-6">
            {stats.map(([k, v]) => (
              <div key={k}>
                <dt className="text-xs uppercase tracking-wide text-zinc-500">{k}</dt>
                <dd className="text-2xl font-semibold tabular-nums text-zinc-100">{fmt(v)}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="w-80">
          <ImportDrop onImported={reload} compact />
        </div>
      </div>
      <CardTable cards={c} onDecide={(code, choice) => decide(code, choice)} />
    </div>
  );
}
