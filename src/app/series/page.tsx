"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useMemo, useState } from "react";
import { CardTable } from "@/components/CardTable";
import { CardArt } from "@/components/art";
import { useCardDetails } from "@/components/CardDetails";
import { CardViewer } from "@/components/CardViewer";
import { useCollection } from "@/components/useCollection";
import { Icon } from "@/components/icons";
import { PageHeader, Stat, fmt, seriesHref } from "@/components/ui";
import type { CardView } from "@/lib/collection";
import { sfx } from "@/lib/sfx";
import { buildFranchises } from "@/lib/franchise";
import { isWorker } from "@/lib/workers";

/** /series lists every franchise; /series?name=… shows one franchise (or one series inside it). */
export default function SeriesPage() {
  return (
    <Suspense fallback={<p className="text-slate-500">Loading…</p>}>
      <SeriesInner />
    </Suspense>
  );
}

function SeriesInner() {
  const name = useSearchParams().get("name");
  const { data, error } = useCollection();
  const franchises = useMemo(() => buildFranchises((data?.cards ?? []).map((c) => c.series)), [data]);
  if (error) return <p className="text-burn">Could not load: {error}</p>;
  if (!data) return <p className="text-slate-500">Loading…</p>;
  if (!data.snapshot) return <p className="text-slate-400">Import a ksheet first.</p>;
  return name ? (
    <OneFranchise key={name} name={name} cards={data.cards} franchises={franchises} />
  ) : (
    <AllSeries cards={data.cards} franchises={franchises} />
  );
}

function OneFranchise({ name, cards, franchises }: { name: string; cards: CardView[]; franchises: Map<string, string> }) {
  const { decide, favorite } = useCollection();
  const { open } = useCardDetails();
  // A link to one series ("Fate/Zero") opens its franchise ("Fate") with that series picked.
  const group = franchises.get(name) ?? name;
  const members = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of cards) if ((franchises.get(c.series) ?? c.series) === group) counts.set(c.series, (counts.get(c.series) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [cards, franchises, group]);
  const [sub, setSub] = useState<string | null>(name !== group ? name : null);

  const only = useCallback(
    (c: CardView) => (sub ? c.series === sub : (franchises.get(c.series) ?? c.series) === group),
    [sub, franchises, group],
  );
  const mine = useMemo(() => cards.filter(only).sort((a, b) => b.score - a.score), [cards, only]);
  const [viewing, setViewing] = useState<number | null>(null);

  // Favorite applies to the picked series, or to every series in the franchise.
  const favTargets = sub ? [sub] : members.map(([s]) => s);
  const favSet = new Set(cards.filter((c) => c.favoriteSeries).map((c) => c.series));
  const fav = favTargets.length > 0 && favTargets.every((s) => favSet.has(s));
  const characters = new Set(mine.map((c) => c.character)).size;
  const title = sub ?? group;

  return (
    <div className="space-y-5">
      <Link href="/series" className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white">
        <Icon name="chevron" size={13} className="rotate-180" /> All series
      </Link>
      <PageHeader
        eyebrow={`${sub ? `${group} · ` : ""}Series · ${fmt(mine.length)} card${mine.length === 1 ? "" : "s"} · ${characters} character${characters === 1 ? "" : "s"}`}
        title=""
        accent={title}
        right={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => favTargets.forEach((s) => favorite("series", s, !fav))}
              className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs ${fav ? "border-amber-300/40 bg-amber-300/10 text-amber-200" : "border-white/10 text-slate-300 hover:text-amber-200"}`}
            >
              <Icon name="star" size={14} filled={fav} /> {fav ? "Favorite series" : favTargets.length > 1 ? `Favorite all ${favTargets.length}` : "Favorite this series"}
            </button>
            <Link href={`/binder?source=series&series=${encodeURIComponent(title)}`} className="btn-glass inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs text-slate-200">
              <Icon name="binder" size={14} /> Open in binder
            </Link>
          </div>
        }
      />
      {members.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          <Chip on={!sub} onClick={() => setSub(null)} label={`All ${group}`} n={members.reduce((t, [, k]) => t + k, 0)} />
          {members.map(([s, k]) => (
            <Chip key={s} on={sub === s} onClick={() => setSub(s)} label={s} n={k} />
          ))}
        </div>
      )}
      {mine.length === 0 ? (
        <p className="text-slate-400">No cards from “{title}” in this ksheet.</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <Stat label="Cards" value={mine.length} tone="ice" />
            <Stat label="Keep" value={mine.filter((c) => c.bucket === "keep").length} tone="keep" />
            <Stat label="Review" value={mine.filter((c) => c.bucket === "review").length} tone="review" />
            <Stat label="Burn?" value={mine.filter((c) => c.bucket === "burn").length} tone="burn" />
            <Stat label="Workers" value={mine.filter((c) => isWorker(c.workerEffort)).length} />
          </div>
          {/* A strip of the cards, best first. Double-click one to flip through them all. */}
          <div className="flex gap-3 overflow-x-auto pb-2">
            {mine.slice(0, 24).map((c, idx) => (
              <button key={c.code} type="button" onDoubleClick={() => (sfx.open(), setViewing(idx))} className="shrink-0 text-left" title={`${c.character} · ${c.code} (double-click to view)`}>
                <CardArt code={c.code} character={c.character} series={c.series} frame={c.frame} size="sm" />
                <span className="mt-1 block w-16 truncate text-[10.5px] text-slate-400">{c.character}</span>
              </button>
            ))}
            {mine.length > 24 && (
              <button type="button" onClick={() => (sfx.open(), setViewing(24))} className="grid w-16 shrink-0 place-items-center self-start rounded-lg border border-white/10 text-[11px] text-slate-400 hover:text-white" style={{ aspectRatio: "2 / 3" }}>
                +{mine.length - 24}
              </button>
            )}
          </div>
          <CardTable cards={cards} only={only} onDecide={(code, c) => decide(code, c)} emptyText="No cards." />
        </>
      )}
      {viewing !== null && mine.length > 0 && <CardViewer cards={mine} start={Math.min(viewing, mine.length - 1)} onClose={() => setViewing(null)} onDetails={open} />}
    </div>
  );
}

function Chip({ on, onClick, label, n }: { on: boolean; onClick: () => void; label: string; n: number }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition-colors ${on ? "border-ice/50 bg-ice/10 text-white" : "border-white/10 text-slate-400 hover:text-white"}`}
    >
      {label} <span className="font-mono text-[10px] text-slate-500">{fmt(n)}</span>
    </button>
  );
}

function AllSeries({ cards, franchises }: { cards: CardView[]; franchises: Map<string, string> }) {
  const [q, setQ] = useState("");
  const rows = useMemo(() => {
    const m = new Map<string, { n: number; fav: boolean; sample: CardView; series: Set<string> }>();
    for (const c of cards) {
      const f = franchises.get(c.series) ?? c.series;
      const r = m.get(f);
      if (r) {
        r.n++;
        r.fav ||= c.favoriteSeries;
        r.series.add(c.series);
      } else m.set(f, { n: 1, fav: c.favoriteSeries, sample: c, series: new Set([c.series]) });
    }
    return [...m.entries()].sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0]));
  }, [cards, franchises]);
  const needle = q.trim().toLowerCase();
  const shown = rows.filter(([f, r]) => f.toLowerCase().includes(needle) || [...r.series].some((s) => s.toLowerCase().includes(needle)));
  const seriesCount = new Set(cards.map((c) => c.series)).size;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={`Series · ${rows.length}${rows.length !== seriesCount ? ` (${seriesCount} before grouping)` : ""}`}
        title="Every"
        accent="series"
        subtitle="Related series are grouped under one name. Click one to see its cards."
      />
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Find a series…"
        className="h-9 w-72 rounded-full border border-white/[0.08] bg-black/25 px-4 text-sm placeholder:text-slate-600 focus:border-ice/50 focus:outline-none"
      />
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map(([f, r]) => (
          <Link key={f} href={seriesHref(f)} className="glass flex items-center gap-3 rounded-xl p-2.5 hover:border-ice/40">
            <CardArt character={r.sample.character} series={r.sample.series} size="xs" />
            <span className="min-w-0 flex-1">
              <span className={`block truncate text-sm ${r.fav ? "series-gold" : "text-slate-200"}`}>
                {r.fav && "★ "}
                {f}
              </span>
              {r.series.size > 1 && <span className="block text-[10.5px] text-slate-500">{r.series.size} series</span>}
            </span>
            <span className="font-mono text-xs text-slate-400">{fmt(r.n)}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
