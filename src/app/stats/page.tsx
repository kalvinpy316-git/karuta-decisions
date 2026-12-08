"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { PageHeader, Stat, fmt, seriesHref } from "@/components/ui";
import { useCollection } from "@/components/useCollection";

interface Snap {
  id: number;
  importedAt: number;
  rowCount: number;
}

/** Collection stats for the active profile. Every chart is one series, so no legends; hover a bar for its exact value. */
export default function StatsPage() {
  const { data, error } = useCollection();
  const [history, setHistory] = useState<Snap[]>([]);
  const snapId = data?.snapshot?.id;
  useEffect(() => {
    fetch("/api/history", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : []))
      .then(setHistory)
      .catch(() => setHistory([]));
  }, [snapId]);

  const s = useMemo(() => {
    const cards = data?.cards ?? [];
    const count = <K extends string | number>(key: (c: (typeof cards)[number]) => K) => {
      const m = new Map<K, number>();
      for (const c of cards) m.set(key(c), (m.get(key(c)) ?? 0) + 1);
      return m;
    };
    const series = [...count((c) => c.series)].sort((a, b) => b[1] - a[1]);
    const quality = count((c) => c.quality);
    const editions = [...count((c) => c.edition)].sort((a, b) => a[0] - b[0]);
    const dec = { keep: 0, use: 0, trade: 0, burn: 0, none: 0 };
    let burnPicked = 0;
    for (const c of cards) {
      dec[c.decision?.choice ?? "none"]++;
      if (c.decision?.choice === "burn") burnPicked += c.burnValue;
    }
    return {
      total: cards.length,
      seriesCount: series.length,
      topSeries: series.slice(0, 12),
      quality: [0, 1, 2, 3, 4].map((q) => [q, quality.get(q) ?? 0] as const),
      editions,
      dec,
      burnPicked,
      burnAll: cards.reduce((n, c) => n + c.burnValue, 0),
      wishlisted: cards.filter((c) => c.wishlists > 0).length,
    };
  }, [data]);

  if (error) return <p className="text-burn">Could not load: {error}</p>;
  if (!data) return <p className="text-slate-500">Loading…</p>;
  if (!data.snapshot) return <p className="text-slate-400">Import a ksheet first.</p>;

  const decided = s.total - s.dec.none;

  return (
    <div className="space-y-5">
      <PageHeader eyebrow={`Stats · snapshot ${String(data.snapshot.id).padStart(2, "0")}`} title="Your" accent="collection" subtitle="Counts from the latest import. Hover a bar for its exact value." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Cards" value={s.total} tone="ice" />
        <Stat label="Series" value={s.seriesCount} />
        <Stat label="Burn value of Burn picks" value={s.burnPicked} tone="burn" />
        <Stat label="Decided" value={decided} tone="keep" />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Cards over time" sub={history.length > 1 ? `${history.length} imports` : "One bar per import. More appear after each ksheet."}>
          <Columns
            items={history.map((h) => ({
              key: h.id,
              label: new Date(h.importedAt).toLocaleDateString([], { month: "short", day: "numeric" }),
              value: h.rowCount,
              tip: `${new Date(h.importedAt).toLocaleString()} · ${fmt(h.rowCount)} cards`,
            }))}
          />
        </Panel>

        <Panel title="Decisions" sub={`${Math.round((decided / Math.max(1, s.total)) * 100)}% of cards decided`}>
          <Bars
            items={[
              { label: "Keep", value: s.dec.keep, bar: "bg-keep" },
              { label: "Use", value: s.dec.use, bar: "bg-use" },
              { label: "Trade", value: s.dec.trade, bar: "bg-trade" },
              { label: "Burn", value: s.dec.burn, bar: "bg-burn" },
              { label: "Undecided", value: s.dec.none, bar: "bg-slate-500" },
            ]}
            total={s.total}
          />
        </Panel>

        <Panel title="Quality" sub="How many cards at each condition">
          <Bars
            items={s.quality.map(([q, n]) => ({ label: q === 0 ? "☆ 0 (damaged)" : "★".repeat(q), value: n }))}
            total={s.total}
            labelClass="text-amber-300 tracking-wider"
          />
        </Panel>

        <Panel title="Editions" sub={`${s.editions.length} editions in the collection`}>
          <Bars items={s.editions.map(([e, n]) => ({ label: `Edition ${e}`, value: n }))} total={s.total} />
        </Panel>

        <Panel title="Top series" sub={`The 12 series you own the most cards from (of ${fmt(s.seriesCount)})`} wide>
          <Bars items={s.topSeries.map(([name, n]) => ({ label: name, value: n, href: seriesHref(name) }))} total={s.total} labelWidth="w-56" />
        </Panel>
      </div>
      <p className="text-xs text-slate-500">
        All burn values: {fmt(s.burnAll)} · cards on at least one wishlist: {fmt(s.wishlisted)}
      </p>
    </div>
  );
}

function Panel({ title, sub, wide, children }: { title: string; sub?: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <section className={`glass rounded-2xl p-4 ${wide ? "lg:col-span-2" : ""}`}>
      <h2 className="text-base font-semibold text-white">{title}</h2>
      {sub && <p className="mb-4 mt-0.5 text-xs text-slate-500">{sub}</p>}
      {children}
    </section>
  );
}

/** A bar row that is a link when it has an href. */
function BarRow({ href, className, title, children }: { href?: string; className: string; title: string; children: React.ReactNode }) {
  return href ? (
    <Link href={href} className={`${className} cursor-pointer hover:bg-white/[0.03]`} title={title}>
      {children}
    </Link>
  ) : (
    <div className={className} title={title}>
      {children}
    </div>
  );
}

/** Horizontal bars, one series. Value and share sit in text colours next to the bar. */
function Bars({
  items,
  total,
  labelClass = "text-slate-300",
  labelWidth = "w-32",
}: {
  items: { label: string; value: number; bar?: string; href?: string }[];
  total: number;
  labelClass?: string;
  labelWidth?: string;
}) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div className="space-y-1.5">
      {items.map((i) => (
        <BarRow key={i.label} href={i.href} className="group flex items-center gap-3 rounded-md text-xs" title={`${i.label}: ${fmt(i.value)} cards (${pct(i.value, total)})${i.href ? " · click to open" : ""}`}>
          <span className={`${labelWidth} shrink-0 truncate ${labelClass} ${i.href ? "group-hover:text-white group-hover:underline" : ""}`}>{i.label}</span>
          <span className="relative h-3 flex-1">
            <span
              className={`absolute inset-y-0 left-0 rounded-r-[4px] ${i.bar ?? "bg-ice"} opacity-80 transition-opacity group-hover:opacity-100`}
              style={{ width: `${(i.value / max) * 100}%`, minWidth: i.value ? 2 : 0 }}
            />
          </span>
          <span className="w-24 shrink-0 text-right tabular-nums text-slate-300">
            {fmt(i.value)} <span className="text-slate-500">{pct(i.value, total)}</span>
          </span>
        </BarRow>
      ))}
    </div>
  );
}

/** Vertical bars over time, one series. Only the newest bar is labelled with its value. */
function Columns({ items }: { items: { key: number; label: string; value: number; tip: string }[] }) {
  if (!items.length) return <p className="text-sm text-slate-500">No imports yet.</p>;
  const max = Math.max(1, ...items.map((i) => i.value));
  const shown = items.slice(-30);
  return (
    <div>
      <div className="flex h-40 items-end gap-[2px] border-b border-white/10">
        {shown.map((i, n) => (
          <div key={i.key} className="group relative flex h-full max-w-12 flex-1 items-end" title={i.tip}>
            {n === shown.length - 1 && (
              <span className="absolute right-0 mb-0.5 text-[11px] tabular-nums text-slate-300" style={{ bottom: `${(i.value / max) * 100}%` }}>
                {fmt(i.value)}
              </span>
            )}
            <div className="w-full rounded-t-[4px] bg-ice opacity-75 transition-opacity group-hover:opacity-100" style={{ height: `${(i.value / max) * 100}%` }} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10.5px] text-slate-500">
        <span>{shown[0].label}</span>
        {shown.length > 1 && <span>{shown[shown.length - 1].label}</span>}
      </div>
    </div>
  );
}

const pct = (n: number, total: number) => `${Math.round((n / Math.max(1, total)) * 100)}%`;
