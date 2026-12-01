"use client";
import { CardTable } from "@/components/CardTable";
import { useCollection } from "@/components/useCollection";
import { PageHeader, Stat } from "@/components/ui";
import type { CardView } from "@/lib/collection";

const isFavorite = (c: CardView) => c.favorite || c.favoriteSeries;

export default function FavoritesPage() {
  const { data, error, decide } = useCollection();
  if (error) return <p className="text-burn">Could not load: {error}</p>;
  if (!data) return <p className="text-slate-500">Loading…</p>;
  if (!data.snapshot) return <p className="text-slate-400">Import a ksheet first.</p>;

  const favs = data.cards.filter(isFavorite);
  const series = new Set(data.cards.filter((c) => c.favoriteSeries).map((c) => c.series));

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Favorites · never in burn exports"
        title="Your"
        accent="favorites"
        subtitle="Cards you starred, plus every card from a series you starred. Star a card next to its decision, or a series from its name or the details panel."
      />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Favorite cards" value={favs.length} tone="ice" />
        <Stat label="Starred directly" value={data.cards.filter((c) => c.favorite).length} />
        <Stat label="Favorite series" value={series.size} />
        <Stat label="Undecided" value={favs.filter((c) => !c.decision).length} />
      </div>
      {series.size > 0 && (
        <div className="flex flex-wrap gap-2">
          {[...series].sort().map((s) => (
            <span key={s} className="rounded-full border border-amber-300/30 bg-amber-300/[0.07] px-3 py-1 text-xs text-amber-200">
              ★ {s}
            </span>
          ))}
        </div>
      )}
      <CardTable cards={data.cards} only={isFavorite} onDecide={(code, c) => decide(code, c)} emptyText="No favorites yet. Click the ☆ next to a card's decision buttons to add one." />
    </div>
  );
}
