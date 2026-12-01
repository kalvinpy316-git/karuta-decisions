"use client";
import { useMemo } from "react";
import { CardTable } from "@/components/CardTable";
import { useCollection } from "@/components/useCollection";
import { PageHeader, Stat } from "@/components/ui";
import type { CardView } from "@/lib/collection";
import { rules } from "@/rules";

const isProtected = (c: CardView) => c.protected;

/** Group a reason like "print #906" or "399 wishlists" into its kind. */
function kind(reason: string) {
  if (reason.startsWith("print")) return `Print under #${rules.protect.printBelow.toLocaleString("en-US")}`;
  if (reason.endsWith("wishlists")) return `${rules.protect.wishlistsAtLeast}+ wishlists`;
  if (reason === "favorite") return "Favorite card";
  if (reason === "favorite series") return "Favorite series";
  return reason.split(" ")[0][0].toUpperCase() + reason.split(" ")[0].slice(1); // frame, dye, morphed, trimmed, tag
}

export default function ProtectedPage() {
  const { data, error, decide } = useCollection();
  const byKind = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of data?.cards ?? []) for (const r of c.protectedBy) m.set(kind(r), (m.get(kind(r)) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [data]);

  if (error) return <p className="text-burn">Could not load: {error}</p>;
  if (!data) return <p className="text-slate-500">Loading…</p>;
  if (!data.snapshot) return <p className="text-slate-400">Import a ksheet first.</p>;

  const prot = data.cards.filter(isProtected);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Protected · guidelines recommend keeping"
        title="Protected"
        accent="cards"
        subtitle="These never go in a burn export, even if you mark them Burn. Rules are in src/rules.ts (protect) plus your favorites."
      />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Protected" value={prot.length} />
        <Stat label="Marked Burn anyway" value={prot.filter((c) => c.decision?.choice === "burn").length} tone="burn" />
        <Stat label="Undecided" value={prot.filter((c) => !c.decision).length} />
        <Stat label="Kept or used" value={prot.filter((c) => c.decision && c.decision.choice !== "burn").length} tone="keep" />
      </div>
      {byKind.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {byKind.map(([k, n]) => (
            <span key={k} className="rounded-full border border-violet-400/30 bg-violet-400/[0.07] px-3 py-1 text-xs text-violet-200">
              {k} <span className="font-mono text-violet-300/70">{n}</span>
            </span>
          ))}
        </div>
      )}
      <CardTable cards={data.cards} only={isProtected} onDecide={(code, c) => decide(code, c)} emptyText="No protected cards in this snapshot." />
    </div>
  );
}
