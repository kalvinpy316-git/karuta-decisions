"use client";
import { useMemo, useState } from "react";
import { CardTable } from "@/components/CardTable";
import { JobBoard } from "@/components/JobBoard";
import { useCollection } from "@/components/useCollection";
import { Grade, PageHeader, Stat } from "@/components/ui";
import type { CardView } from "@/lib/collection";
import { effortGrade, isWorker } from "@/lib/workers";
import { rules } from "@/rules";

const onlyWorkers = (c: CardView) => isWorker(c.workerEffort);

export default function WorkersPage() {
  const { data, error, decide } = useCollection();
  const [pick, setPick] = useState<{ id: string; at: number; decision?: "undecided" | "burn" } | null>(null);

  // How many cards fall in each effort tier, best first.
  const tiers = useMemo(() => {
    const n = new Map<string, number>();
    for (const c of data?.cards ?? []) n.set(effortGrade(c.workerEffort), (n.get(effortGrade(c.workerEffort)) ?? 0) + 1);
    return rules.effortTiers.map(([g, min]) => ({ g, min, n: n.get(g) ?? 0 }));
  }, [data]);

  if (error) return <p className="text-burn">Could not load: {error}</p>;
  if (!data) return <p className="text-slate-500">Loading…</p>;
  if (!data.snapshot) return <p className="text-slate-400">Import a ksheet first.</p>;

  const workers = data.cards.filter(onlyWorkers);
  const best = workers.reduce((m, c) => Math.max(m, c.workerEffort), 0);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={`Workers · effort ${rules.workerEffortAtLeast}+`}
        title="Potential"
        accent="workers"
        subtitle={`Cards with enough effort to be worth putting to work. The cut-off and the letter tiers are in src/rules.ts (effortTiers, workerEffortAtLeast).`}
      />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Potential workers" value={workers.length} tone="ice" onClick={() => setPick({ id: "all", at: Date.now() })} active={pick?.id === "all"} hint="Show every potential worker" />
        <Stat label="Best effort" value={best} />
        <Stat label="Undecided" value={workers.filter((c) => !c.decision).length} onClick={() => setPick({ id: "undecided", at: Date.now(), decision: "undecided" })} active={pick?.id === "undecided"} hint="Show undecided workers" />
        <Stat label="Marked Burn" value={workers.filter((c) => c.decision?.choice === "burn").length} tone="burn" onClick={() => setPick({ id: "burn", at: Date.now(), decision: "burn" })} active={pick?.id === "burn"} hint="Show workers marked Burn" />
      </div>
      <JobBoard cards={data.cards} />
      <div className="flex flex-wrap gap-2">
        {tiers.map((t) => (
          <span
            key={t.g}
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs ${t.min >= rules.workerEffortAtLeast ? "border-white/15 bg-white/[0.04] text-slate-200" : "border-white/[0.06] text-slate-500"}`}
            title={`Effort ${t.min}+`}
          >
            <Grade g={t.g} className="text-sm" />
            {t.min}+ <span className="font-mono text-slate-500">{t.n}</span>
          </span>
        ))}
      </div>
      <CardTable variant="workers" cards={data.cards} only={onlyWorkers} onDecide={(code, c) => decide(code, c)} preset={pick ?? undefined} emptyText={`No cards with effort ${rules.workerEffortAtLeast} or more.`} />
    </div>
  );
}
