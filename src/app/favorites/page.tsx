"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CardTable } from "@/components/CardTable";
import { useCollection } from "@/components/useCollection";
import { PageHeader, Stat, seriesHref } from "@/components/ui";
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
      {series.size > 0 && <SeriesChips series={[...series].sort()} />}
      <CardTable cards={data.cards} only={isFavorite} onDecide={(code, c) => decide(code, c)} emptyText="No favorites yet. Click the ☆ next to a card's decision buttons to add one." />
    </div>
  );
}

const COLLAPSED = 8;

/** Favorite series as links to their page. Collapsed to a few by default; the choice is remembered. */
function SeriesChips({ series }: { series: string[] }) {
  const [mode, setMode] = useState<"less" | "more" | "hidden">("less");
  useEffect(() => {
    const v = localStorage.getItem("favSeriesChips");
    if (v === "more" || v === "hidden" || v === "less") setMode(v);
  }, []);
  const set = (m: "less" | "more" | "hidden") => {
    setMode(m);
    localStorage.setItem("favSeriesChips", m);
  };
  const shown = mode === "more" ? series : mode === "less" ? series.slice(0, COLLAPSED) : [];
  const btn = "rounded-full px-3 py-1 text-xs text-slate-400 hover:bg-white/[0.05] hover:text-white";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="eyebrow mr-1">Favorite series · {series.length}</span>
      {shown.map((s) => (
        <Link key={s} href={seriesHref(s)} className="rounded-full border border-amber-300/30 bg-amber-300/[0.07] px-3 py-1 text-xs text-amber-200 transition-colors hover:border-amber-300/60 hover:bg-amber-300/15" title={`Open ${s}`}>
          ★ {s}
        </Link>
      ))}
      {mode === "less" && series.length > COLLAPSED && (
        <button type="button" onClick={() => set("more")} className={btn}>
          Show {series.length - COLLAPSED} more
        </button>
      )}
      {mode === "more" && series.length > COLLAPSED && (
        <button type="button" onClick={() => set("less")} className={btn}>
          Show less
        </button>
      )}
      {mode === "hidden" ? (
        <button type="button" onClick={() => set("less")} className={btn}>
          Show series
        </button>
      ) : (
        <button type="button" onClick={() => set("hidden")} className={btn}>
          Hide
        </button>
      )}
    </div>
  );
}
