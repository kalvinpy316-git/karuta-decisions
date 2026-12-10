"use client";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Binder, type BinderLayout } from "@/components/binder/Binder";
import { useArtUrl } from "@/components/art";
import { useCardDetails } from "@/components/CardDetails";
import { useCollection } from "@/components/useCollection";
import { useStored } from "@/components/useStored";
import { Icon } from "@/components/icons";
import { PageHeader, Segmented } from "@/components/ui";
import type { CardView } from "@/lib/collection";
import { isWorker } from "@/lib/workers";
import { sfx } from "@/lib/sfx";
import { buildFranchises } from "@/lib/franchise";
import { buildIndex, matches } from "@/lib/search";
import { useSettings } from "@/components/useSettings";

const SOURCES = {
  all: { label: "All cards", test: () => true, cover: "#27406b" },
  series: { label: "One series", test: () => true, cover: "#4b2d6b" },
  favorites: { label: "Favorites", test: (c: CardView) => c.favorite || c.favoriteSeries, cover: "#7a5a12" },
  protected: { label: "Protected", test: (c: CardView) => c.protected, cover: "#1f5a4a" },
  workers: { label: "Workers", test: (c: CardView) => isWorker(c.workerEffort), cover: "#5a3a1f" },
  keep: { label: "Marked Keep", test: (c: CardView) => c.decision?.choice === "keep", cover: "#1d5a35" },
  trade: { label: "Marked Trade", test: (c: CardView) => c.decision?.choice === "trade", cover: "#4a2d7a" },
  framed: { label: "Framed & dyed", test: (c: CardView) => !!c.frame || !!c.dyeCode, cover: "#5b2150" },
  new: { label: "New", test: (c: CardView) => c.isNew, cover: "#1f4f6b" },
} as const;
type Source = keyof typeof SOURCES;

const SORTS = {
  custom: "Your order",
  score: "Score",
  series: "Series",
  character: "Character A–Z",
  print: "Lowest print",
  effort: "Worker effort",
  newest: "Newest",
  color: "Colour match",
} as const;
type Sort = keyof typeof SORTS;

const LAYOUTS: Record<string, BinderLayout> = { "3x3": { cols: 3, rows: 3 }, "4x3": { cols: 4, rows: 3 }, "4x4": { cols: 4, rows: 4 }, "5x4": { cols: 5, rows: 4 } };

/** Saved per profile: layout, sort and your own order per binder. */
interface BinderPrefs {
  layout: string;
  sort: Sort;
  order: Record<string, string[]>;
}
const DEFAULT_PREFS: BinderPrefs = { layout: "3x3", sort: "custom", order: {} };

export default function BinderPage() {
  return (
    <Suspense fallback={<p className="text-slate-500">Loading…</p>}>
      <BinderInner />
    </Suspense>
  );
}

function BinderInner() {
  const params = useSearchParams();
  const { data, error } = useCollection();
  const { value: prefs, update, loaded } = useStored<BinderPrefs>("binder", DEFAULT_PREFS);
  const [source, setSource] = useState<Source>((params.get("source") as Source) in SOURCES ? (params.get("source") as Source) : "all");
  const [series, setSeries] = useState(params.get("series") ?? "");
  const [q, setQ] = useState("");
  const { settings } = useSettings();
  const artUrl = useArtUrl();
  const hues = useHues();
  // Changing which binder (or its layout) shuts the cover first, then opens the new one.
  const pendingRef = useRef<(() => void) | null>(null);
  const [closing, setClosing] = useState(false);
  const switchBinder = useCallback((apply: () => void) => {
    const prev = pendingRef.current;
    if (prev) return void (pendingRef.current = () => (prev(), apply()));
    pendingRef.current = apply;
    setClosing(true);
  }, []);
  const onClosed = useCallback(() => {
    pendingRef.current?.();
    pendingRef.current = null;
    setClosing(false);
  }, []);
  const { open: openDetails } = useCardDetails();
  // Fullscreen: the toolbar and binder cover the whole window (F, or the button; Esc leaves).
  // It also asks the browser for real fullscreen where that's allowed.
  const stageRef = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  const leaveFull = useCallback(() => {
    setFull(false);
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  }, []);
  const toggleFull = useCallback(() => {
    if (full) return leaveFull();
    setFull(true);
    void stageRef.current?.requestFullscreen?.().catch(() => {});
  }, [full, leaveFull]);
  useEffect(() => {
    // Leaving browser fullscreen (Esc) leaves the binder's too.
    const on = () => !document.fullscreenElement && setFull(false);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "f" || e.key === "F") toggleFull();
      // Esc puts a held card back first; only then does it leave fullscreen.
      else if (e.key === "Escape" && full && !document.querySelector(".binder-inspect")) leaveFull();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleFull, leaveFull, full]);
  // The details drawer lives outside the fullscreen element, so leave fullscreen first.
  const onOpenDetails = useCallback(
    (code: string) => {
      leaveFull();
      openDetails(code);
    },
    [openDetails, leaveFull],
  );

  const layout = LAYOUTS[prefs.layout] ?? LAYOUTS["3x3"];
  const sort = prefs.sort ?? "custom";
  const binderKey = source === "series" ? `series:${series}` : source;

  const franchises = useMemo(() => buildFranchises((data?.cards ?? []).map((c) => c.series)), [data]);
  // One entry per franchise (related series grouped); a single series picked elsewhere stays listed too.
  const allSeries = useMemo(() => [...new Set([...franchises.values(), ...(series ? [series] : [])])].sort((x, y) => x.localeCompare(y)), [franchises, series]);
  useEffect(() => {
    if (source === "series" && !series && allSeries.length) setSeries(allSeries[0]);
  }, [source, series, allSeries]);

  // Colour match needs each card's main colour; measure the ones in this binder.
  const inBinder = useMemo(() => {
    if (!data) return [];
    const test = SOURCES[source].test as (c: CardView) => boolean;
    return data.cards.filter((c) => (source === "series" ? c.series === series || franchises.get(c.series) === series : test(c)));
  }, [data, source, series, franchises]);
  useEffect(() => {
    if (sort === "color") hues.measure(inBinder.map((c) => artUrl(c)).filter(Boolean) as string[]);
  }, [sort, inBinder, artUrl, hues]);

  const cards = useMemo(() => {
    const list = [...inBinder];
    const by = (f: (c: CardView) => number | string) => list.sort((a, b) => {
      const x = f(a), y = f(b);
      return typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
    });
    if (sort === "score") list.sort((a, b) => b.score - a.score);
    else if (sort === "series") by((c) => `${c.series}\u0000${c.character}`);
    else if (sort === "character") by((c) => c.character);
    else if (sort === "print") by((c) => c.number);
    else if (sort === "effort") list.sort((a, b) => b.workerEffort - a.workerEffort);
    else if (sort === "newest") list.sort((a, b) => b.obtainedTimestamp - a.obtainedTimestamp);
    else if (sort === "color") by((c) => hues.sortKey(artUrl(c)));
    else {
      // Your order: cards you placed keep their pocket; new cards go at the end by score.
      const order = prefs.order[binderKey] ?? [];
      const pos = new Map(order.map((code, i) => [code, i]));
      list.sort((a, b) => (pos.get(a.code) ?? 1e9 + (100 - a.score)) - (pos.get(b.code) ?? 1e9 + (100 - b.score)));
    }
    return list;
  }, [inBinder, sort, prefs.order, binderKey, hues, artUrl]);

  const onSwap = useCallback(
    (from: number, to: number) => {
      const codes = cards.map((c) => c.code);
      if (to >= codes.length) {
        // Dropped on an empty pocket: move it to the end.
        const [m] = codes.splice(from, 1);
        codes.push(m);
      } else [codes[from], codes[to]] = [codes[to], codes[from]];
      update((p) => ({ ...p, sort: "custom", order: { ...p.order, [binderKey]: codes } }));
    },
    [cards, binderKey, update],
  );

  // Search: the binder shows only the matching cards, in the binder's order (same smart search as the tables:
  // any word order, abbreviations, your own aliases).
  const query = q.trim();
  const searchIndex = useMemo(() => new Map(inBinder.map((c) => [c.code, buildIndex(c, settings.aliases)])), [inBinder, settings.aliases]);
  const shown = useMemo(() => {
    if (!query) return cards;
    const code = query.toLowerCase();
    return cards.filter((c) => c.code.toLowerCase() === code || matches(searchIndex.get(c.code)!, query));
  }, [query, cards, searchIndex]);

  // Swapping two search results swaps them in the full binder too.
  const onSwapShown = useCallback(
    (from: number, to: number) => {
      if (shown === cards) return onSwap(from, to);
      const a = cards.indexOf(shown[from]);
      const b = to < shown.length ? cards.indexOf(shown[to]) : cards.length;
      if (a >= 0 && b >= 0) onSwap(a, b);
    },
    [shown, cards, onSwap],
  );

  if (error) return <p className="text-burn">Could not load: {error}</p>;
  if (!data || !loaded) return <p className="text-slate-500">Loading…</p>;
  if (!data.snapshot) return <p className="text-slate-400">Import a ksheet first.</p>;

  const title = source === "series" ? series : SOURCES[source].label;
  const sel = "h-8 rounded-full border border-white/[0.08] bg-black/40 px-3 text-xs text-slate-200 focus:border-ice/50 focus:outline-none";

  return (
    <div className="space-y-4">
      <PageHeader eyebrow={`Binder · ${cards.length} cards`} title="Card" accent="binder" subtitle="Turn pages with ← → or by dragging a page edge. Click a card to take it out and flip it; drag it onto another pocket to swap. F for fullscreen." />

      <div ref={stageRef} className={full ? "binder-fullscreen fixed inset-0 z-50 flex flex-col gap-4 overflow-hidden p-5" : "space-y-4"}>
      <div className="glass flex flex-wrap items-center gap-2 rounded-2xl px-3 py-2">
        <Icon name="binder" size={16} className="text-ice" />
        <select value={source} onChange={(e) => {
          const v = e.target.value as Source;
          sfx.tick();
          if (cards.length) switchBinder(() => setSource(v));
          else setSource(v);
        }} className={sel} aria-label="Which cards">
          {Object.entries(SOURCES).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
        {source === "series" && (
          <select value={series} onChange={(e) => {
            const v = e.target.value;
            sfx.tick();
            if (cards.length) switchBinder(() => setSeries(v));
            else setSeries(v);
          }} className={`${sel} max-w-64`} aria-label="Series">
            {allSeries.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        )}
        <select value={sort} onChange={(e) => update((p) => ({ ...p, sort: e.target.value as Sort }))} className={sel} aria-label="Sort">
          {Object.entries(SORTS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <Segmented value={prefs.layout in LAYOUTS ? prefs.layout : "3x3"} onChange={(v) => (cards.length ? switchBinder(() => update((p) => ({ ...p, layout: v }))) : update((p) => ({ ...p, layout: v })))} options={Object.keys(LAYOUTS).map((k) => ({ value: k, label: k.replace("x", "×") }))} />
        <label className={`${sel} flex w-56 items-center gap-1.5 focus-within:border-ice/50`}>
          <Icon name="search" size={13} className="shrink-0 text-slate-500" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && q && (e.stopPropagation(), setQ(""))}
            placeholder="Search this binder…"
            title="Shows only the matching cards. Any word order; abbreviations work (jjk, hsr…)."
            className="w-full bg-transparent placeholder:text-slate-600 focus:outline-none"
          />
          {q && (
            <button type="button" onClick={() => setQ("")} className="shrink-0 text-slate-500 hover:text-white" aria-label="Clear search">
              <Icon name="close" size={12} />
            </button>
          )}
        </label>
        {query && <span className="text-xs text-slate-400">{shown.length ? `${shown.length} of ${cards.length} cards` : "no matches"}</span>}
        {sort === "custom" && prefs.order[binderKey] && (
          <button type="button" onClick={() => update((p) => ({ ...p, order: Object.fromEntries(Object.entries(p.order).filter(([k]) => k !== binderKey)) }))} className="ml-auto text-xs text-slate-500 hover:text-white">
            Reset my order
          </button>
        )}
        {sort === "color" && hues.pending > 0 && <span className="ml-auto text-xs text-slate-400">Matching colours… {hues.pending}</span>}
        <button type="button" onClick={toggleFull} className={`btn-glass inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs text-slate-200 ${sort === "color" && hues.pending > 0 ? "" : sort === "custom" && prefs.order[binderKey] ? "" : "ml-auto"}`} title="Fullscreen (F)">
          <Icon name={full ? "close" : "expand"} size={13} /> {full ? "Exit fullscreen" : "Fullscreen"}
        </button>
      </div>

      {cards.length === 0 ? (
        <p className="text-slate-400">No cards here.</p>
      ) : query && !shown.length ? (
        <div className="glass grid h-64 place-items-center rounded-2xl text-center">
          <div>
            <p className="text-slate-300">No cards in this binder match “{query}”.</p>
            <button type="button" onClick={() => setQ("")} className="btn-glass mt-3 h-8 rounded-full px-3 text-xs text-slate-200">
              Clear search
            </button>
          </div>
        </div>
      ) : (
        <Binder
          key={binderKey + prefs.layout}
          viewKey={query}
          cards={shown}
          layout={layout}
          title={query ? `${title} · “${query}”` : title}
          subtitle={`${data.snapshot ? "Snapshot " + data.snapshot.id : ""}`}
          onSwap={onSwapShown}
          cover={SOURCES[source].cover}
          fullscreen={full}
          onOpenDetails={onOpenDetails}
          closing={closing}
          onClosed={onClosed}
        />
      )}
      </div>
    </div>
  );
}

/**
 * Main colour of each art image, for "Colour match". Measured once in a tiny canvas and kept for the session.
 * Grey or missing art sorts last.
 */
const hueCache = new Map<string, number>();
const hueLoading = new Set<string>();
function useHues() {
  const [pending, setPending] = useState(0);
  const [, bump] = useState(0);
  const measure = useCallback((urls: string[]) => {
    const todo = [...new Set(urls)].filter((u) => !hueCache.has(u) && !hueLoading.has(u));
    if (!todo.length) return;
    setPending(todo.length);
    let left = todo.length;
    const done = () => {
      left--;
      setPending(left);
      if (left % 20 === 0 || left === 0) bump((n) => n + 1);
    };
    for (const u of todo) {
      hueLoading.add(u);
      const img = new Image();
      img.onload = () => {
        hueCache.set(u, dominantHue(img));
        done();
      };
      img.onerror = () => {
        hueCache.set(u, 999);
        done();
      };
      img.src = u;
    }
  }, []);
  const sortKey = useCallback((url: string | null) => (url ? (hueCache.get(url) ?? 999) : 1000), []);
  return useMemo(() => ({ measure, sortKey, pending }), [measure, sortKey, pending]);
}

function dominantHue(img: HTMLImageElement): number {
  const c = document.createElement("canvas");
  c.width = c.height = 24;
  const g = c.getContext("2d", { willReadFrequently: true });
  if (!g) return 999;
  g.drawImage(img, 0, 0, 24, 24);
  const d = g.getImageData(0, 0, 24, 24).data;
  // Hue histogram weighted by saturation, so backgrounds of grey don't win.
  const bins = new Array(36).fill(0);
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] / 255, gr = d[i + 1] / 255, b = d[i + 2] / 255;
    const max = Math.max(r, gr, b), min = Math.min(r, gr, b), l = (max + min) / 2, delta = max - min;
    if (delta < 0.08 || l < 0.08 || l > 0.95) continue;
    const s = delta / (1 - Math.abs(2 * l - 1));
    let h = max === r ? ((gr - b) / delta) % 6 : max === gr ? (b - r) / delta + 2 : (r - gr) / delta + 4;
    h = (h * 60 + 360) % 360;
    bins[Math.floor(h / 10)] += s;
  }
  const best = bins.indexOf(Math.max(...bins));
  return bins[best] > 2 ? best * 10 : 999;
}
