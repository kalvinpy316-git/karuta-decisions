"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type SortingState,
  type VisibilityState,
} from "@tanstack/react-table";
import type { CardView, Choice } from "@/lib/collection";
import type { Bucket } from "@/lib/scoring";
import { BucketBadge, CardMarks, DecisionButtons, Effort, Grade, Segmented, SeriesName, SeriesStar, Stars, Switch, Tag, WorkerTag, fmt } from "./ui";
import { PAGE_SIZES } from "@/lib/settings";
import { WORKER_STATS, gradeRank } from "@/lib/workers";
import { useCollection } from "./useCollection";
import { useSettings } from "./useSettings";
import { buildIndex, matches } from "@/lib/search";
import { Icon } from "./icons";
import { CardArt } from "./art";
import { useCardDetails } from "./CardDetails";
import { AppTagPill, useTags } from "./useTags";
import { sfx } from "@/lib/sfx";

const col = createColumnHelper<CardView>();

/** Score buckets, plus "trade": cards you marked Trade. */
export type BucketFilter = "all" | Bucket | "trade";

/** Columns hidden first, in this order, when the table is wider than the window. Never the card, values or decision. */
/** "compact" and "tight" are not columns: K U T B decision buttons, then narrower cells and no score bar. */
/** A column you turn on yourself in Columns is kept ("pinned") and never hidden to fit. */
const FIT_ORDER = ["reason", "obtained", "fights", "dropQuality", "code", "edition", "compact", "bucket", "number", "effort", "quality", "tight"];
/** The Workers table is about effort, so effort is never hidden there; score and burn value go instead. */
const FIT_ORDER_WORKERS = ["reason", "obtained", "fights", "dropQuality", "code", "edition", "compact", "bucket", "number", "burnValue", "quality", "score", "tight"];
const FIT_STEPS = new Set(["compact", "tight"]);
/** Last auto-fit per table variant, width and column choice (see the layout effect in CardTable). */
const FIT_CACHE = new Map<string, string[]>();

/** Small icons in the header and next to each value, so the numbers still read when you scroll. */
const VALUE_ICON: Record<string, React.ReactNode> = {
  wishlists: <Icon name="heart" size={13} filled className="text-pink-300/80" />,
  burnValue: <Icon name="flame" size={13} filled className="text-flame/90" />,
};
export type DecisionFilter = "all" | "undecided" | Choice;

export function CardTable({
  cards: allCards,
  onDecide,
  only,
  emptyText = "No cards match these filters.",
  variant = "cards",
  preset,
}: {
  cards: CardView[];
  onDecide: (code: string, c: Choice | null) => void;
  /** Fixed filter for a tab, e.g. favorites or protected cards. */
  only?: (c: CardView) => boolean;
  emptyText?: string;
  /** "workers": effort and worker grades come first, sorted by effort. */
  variant?: "cards" | "workers";
  /** Set the filters from outside (e.g. a stat tile was clicked); a new `at` applies it again. */
  preset?: { at: number; bucket?: BucketFilter; decision?: DecisionFilter; newOnly?: boolean };
}) {
  const workers = variant === "workers";
  const cards = useMemo(() => (only ? allCards.filter(only) : allCards), [allCards, only]);
  const [sorting, setSorting] = useState<SortingState>([{ id: workers ? "effort" : "score", desc: true }]);
  const [pageIndex, setPageIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const [search, setSearch] = useState("");
  const [bucket, setBucket] = useState<BucketFilter>("all");
  const [decision, setDecision] = useState<DecisionFilter>("all");
  const [newOnly, setNewOnly] = useState(false);
  const [favOnly, setFavOnly] = useState(false);
  const [showCols, setShowCols] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const { open: openDetails } = useCardDetails();
  const { favorite, decideMany } = useCollection();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const lastClicked = useRef<string | null>(null);
  const { settings, update } = useSettings();
  // The Workers tab keeps its own columns ("workers:<id>" in the saved settings), so hiding effort on Cards doesn't hide it there.
  // "pin:<id>" marks a column you turned on yourself: auto-fit leaves it alone.
  const prefix = workers ? "workers:" : "";
  const { visibility, pinned } = useMemo(() => {
    const vis: VisibilityState = workers ? { reason: false, obtained: false } : {};
    const pins = new Set<string>();
    for (const [k, v] of Object.entries(settings.columns)) {
      if (k.startsWith(`pin:${prefix}`)) {
        const id = k.slice(4 + prefix.length);
        if (v && !id.includes(":")) pins.add(id);
      } else if (k.startsWith(prefix) && !k.slice(prefix.length).includes(":")) vis[k.slice(prefix.length)] = v;
    }
    return { visibility: vis, pinned: pins };
  }, [settings.columns, workers, prefix]);
  /** Show or hide a column from the Columns menu; turning one on pins it so auto-fit never takes it away. */
  const setColumn = (id: string, on: boolean) => {
    const next = { ...settings.columns, [`${prefix}${id}`]: on };
    if (on) next[`pin:${prefix}${id}`] = true;
    else delete next[`pin:${prefix}${id}`];
    update({ columns: next });
    sfx.tick();
  };

  // Auto-fit: when the table is wider than the window, hide low-priority columns one by one (your Columns choice is kept).
  const scrollRef = useRef<HTMLDivElement>(null);
  const [fitHidden, setFitHidden] = useState<string[]>([]);
  const compact = fitHidden.includes("compact");
  const tight = fitHidden.includes("tight");
  const cellX = tight ? "px-2" : "px-4";
  const shownVisibility = useMemo(() => ({ ...visibility, ...Object.fromEntries(fitHidden.map((id) => [id, false])) }), [visibility, fitHidden]);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    let width = el.clientWidth;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth !== width) {
        width = el.clientWidth;
        seeded.current = false;
        setFitHidden([]); // start over at the new width; the layout effect hides again as needed
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // A Columns change starts the fit over (not on mount: that would throw away the first fit and redo it).
  const visKey = useMemo(() => JSON.stringify([visibility, [...pinned].sort()]), [visibility, pinned]);
  const prevVisKey = useRef(visKey);
  useEffect(() => {
    if (prevVisKey.current === visKey) return;
    prevVisKey.current = visKey;
    seeded.current = false;
    setFitHidden([]);
  }, [visKey]);
  // Each hidden column costs a full table render, so the result is remembered per width: coming back
  // to a tab at the same window size applies it in one step instead of measuring again.
  const seeded = useRef(false);
  // No deps on purpose: re-check after every render (rows, page, data); it stops once the table fits.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const key = `${variant}|${el.clientWidth}|${visKey}`;
    if (!seeded.current) {
      seeded.current = true;
      const known = FIT_CACHE.get(key);
      if (known?.length && fitHidden.length === 0) return setFitHidden(known);
    }
    if (el.scrollWidth <= el.clientWidth + 1) {
      FIT_CACHE.set(key, fitHidden);
      return;
    }
    const next = (workers ? FIT_ORDER_WORKERS : FIT_ORDER).find(
      (id) => !fitHidden.includes(id) && !pinned.has(id) && (FIT_STEPS.has(id) || (visibility[id] !== false && table.getAllLeafColumns().some((c) => c.id === id))),
    );
    if (next) setFitHidden((h) => [...h, next]);
  });
  const pageSize = settings.pageSize;

  // Search index per card: words, acronyms, built-in and your own abbreviations.
  const index = useMemo(() => new Map(cards.map((c) => [c.code, buildIndex(c, settings.aliases)])), [cards, settings.aliases]);

  const rows = useMemo(
    () =>
      cards.filter(
        (c) =>
          (bucket === "all" || (bucket === "trade" ? c.decision?.choice === "trade" : c.bucket === bucket)) &&
          (!newOnly || c.isNew) &&
          (!favOnly || c.favorite || c.favoriteSeries) &&
          (decision === "all" || (decision === "undecided" ? !c.decision : c.decision?.choice === decision)),
      ),
    [cards, bucket, newOnly, favOnly, decision],
  );

  const counts = useMemo(() => {
    const n = { all: cards.length, keep: 0, review: 0, burn: 0, trade: 0 };
    for (const c of cards) {
      n[c.bucket]++;
      if (c.decision?.choice === "trade") n.trade++;
    }
    return n;
  }, [cards]);

  // Shift-click selects every row between the last clicked one and this one (in the current sort).
  const orderedCodes = useRef<string[]>([]);
  const toggleRow = useCallback((code: string, range: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      const on = !prev.has(code);
      const list = orderedCodes.current;
      const a = lastClicked.current ? list.indexOf(lastClicked.current) : -1;
      const b = list.indexOf(code);
      if (range && a >= 0 && b >= 0) {
        for (const c of list.slice(Math.min(a, b), Math.max(a, b) + 1)) {
          if (on) next.add(c);
          else next.delete(c);
        }
      } else if (on) next.add(code);
      else next.delete(code);
      return next;
    });
    lastClicked.current = code;
    sfx.tick();
  }, []);

  const columns = useMemo(
    () => [
      col.display({
        id: "select",
        header: () => null,
        cell: (i) => {
          const code = i.row.original.code;
          return (
            <input
              type="checkbox"
              aria-label={`Select ${i.row.original.character}`}
              checked={selected.has(code)}
              onChange={() => {}}
              onClick={(e) => toggleRow(code, e.shiftKey)}
              className="h-3.5 w-3.5 cursor-pointer accent-[#9ccbff]"
            />
          );
        },
      }),
      col.accessor("character", {
        header: "Card",
        cell: (i) => {
          const c = i.row.original;
          return (
            <div className="flex min-w-[24rem] items-center gap-4 pl-1">
              <CardArt code={c.code} character={c.character} series={c.series} frame={c.frame} size="row" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-medium text-white">{c.character}</span>
                  {c.isNew && <Tag tone="ice">new</Tag>}
                  {!workers && <WorkerTag effort={c.workerEffort} quiet />}
                  {c.duplicates > 0 && <Tag>×{c.duplicates + 1}</Tag>}
                  {c.frame && <Tag tone="violet">{c.frame}</Tag>}
                  {c.tag && <Tag tone="violet">#{c.tag}</Tag>}
                  <AppTagPill code={c.code} />
                </div>
                <div className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                  <SeriesName series={c.series} favorite={c.favoriteSeries} />
                  <SeriesStar on={c.favoriteSeries} onToggle={(on) => favorite("series", c.series, on)} />
                </div>
              </div>
            </div>
          );
        },
      }),
      col.accessor("score", {
        header: "Score",
        cell: (i) => {
          const v = i.getValue();
          const c = i.row.original;
          const bar = c.bucket === "keep" ? "bg-keep" : c.bucket === "burn" ? "bg-burn" : "bg-review";
          return (
            <div className="flex items-center gap-2.5">
              <span className="w-6 text-right text-[15px] font-semibold tabular-nums text-white">{v}</span>
              {!tight && (
                <div className="h-1 w-16 overflow-hidden rounded-full bg-white/[0.06]">
                  <div className={`h-full rounded-full ${bar} opacity-80`} style={{ width: `${v}%` }} />
                </div>
              )}
            </div>
          );
        },
      }),
      col.accessor("bucket", {
        header: "Bucket",
        sortingFn: (a, b) => order[a.original.bucket] - order[b.original.bucket],
        cell: (i) => <BucketBadge bucket={i.getValue()} />,
      }),
      col.accessor("number", { header: "Print", cell: (i) => <span className="tabular-nums text-slate-300">#{fmt(i.getValue())}</span> }),
      col.accessor("edition", { header: "Ed", cell: (i) => <span className="tabular-nums text-slate-300">{i.getValue()}</span> }),
      col.accessor("quality", { header: "Quality", cell: (i) => <Stars q={i.getValue()} /> }),
      col.accessor("wishlists", {
        header: "Wish",
        sortDescFirst: true,
        cell: (i) => (
          <span className="inline-flex items-center gap-1.5 tabular-nums text-slate-300" title={`${fmt(i.getValue())} wishlists`}>
            {VALUE_ICON.wishlists}
            {fmt(i.getValue())}
          </span>
        ),
      }),
      col.accessor("burnValue", {
        header: "Burn val",
        sortDescFirst: true,
        cell: (i) => (
          <span className="inline-flex items-center gap-1.5 tabular-nums text-slate-300" title={`Burns for ${fmt(i.getValue())}`}>
            {VALUE_ICON.burnValue}
            {fmt(i.getValue())}
          </span>
        ),
      }),
      col.accessor("reason", {
        header: "Why",
        enableSorting: false,
        cell: (i) => <div className="min-w-48 max-w-sm text-xs leading-relaxed text-slate-400">{i.getValue()}</div>,
      }),
      col.accessor("code", {
        header: "Code",
        cell: (i) => (
          <button
            type="button"
            className="rounded-md px-1.5 py-0.5 font-mono text-xs text-slate-500 hover:bg-white/[0.06] hover:text-ice"
            title="Copy k!view command"
            onClick={async () => {
              await navigator.clipboard.writeText(`k!view ${i.getValue()}`);
              sfx.copy();
              setCopied(i.getValue());
              setTimeout(() => setCopied(null), 1000);
            }}
          >
            {copied === i.getValue() ? "copied ✓" : i.getValue()}
          </button>
        ),
      }),
      col.accessor("obtainedTimestamp", {
        id: "obtained",
        header: "Obtained",
        cell: (i) => <span className="text-xs text-slate-500">{new Date(i.getValue()).toLocaleDateString()}</span>,
      }),
      col.accessor("fights", { header: "Fights" }),
      col.accessor("dropQuality", { header: "Drop Q" }),
      col.accessor("workerEffort", {
        id: "effort",
        header: "Effort",
        sortDescFirst: true,
        cell: (i) => <Effort value={i.getValue()} className="quiet text-[15px]" />,
      }),
      ...(workers
        ? WORKER_STATS.map((k) =>
            col.accessor((c) => c.workerGrades[k] ?? "", {
              id: `w_${k}`,
              header: k[0].toUpperCase() + k.slice(1),
              sortDescFirst: true,
              sortingFn: (a, b) => gradeRank(a.original.workerGrades[k] ?? "") - gradeRank(b.original.workerGrades[k] ?? ""),
              cell: (i) => <Grade g={i.getValue()} className="quiet text-[15px]" />,
            }),
          )
        : []),
      col.display({
        id: "decide",
        header: "Decision",
        cell: (i) => {
          const c = i.row.original;
          return (
            <div className="flex items-center gap-1.5">
              <CardMarks protectedBy={c.protectedBy} favorite={c.favorite} onFavorite={(on) => favorite("card", c.code, on)} />
              <DecisionButtons compact={compact} value={c.decision?.choice ?? null} onChange={(ch) => onDecide(c.code, ch)} />
            </div>
          );
        },
      }),
    ],
    [onDecide, copied, favorite, workers, selected, toggleRow, compact, tight],
  );

  // Workers tab: card, then effort and the grades, then print, wishlists and the rest.
  const columnOrder = useMemo(
    () => (workers ? ["select", "character", "effort", ...WORKER_STATS.map((k) => `w_${k}`), "score", "bucket", "number", "wishlists", "quality", "edition", "burnValue"] : []),
    [workers],
  );

  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting, globalFilter: search, columnVisibility: shownVisibility, columnOrder, pagination: { pageIndex, pageSize } },
    onSortingChange: (u) => {
      setSorting(u);
      setPageIndex(0);
    },
    onGlobalFilterChange: setSearch,
    onPaginationChange: (u) => {
      const next = typeof u === "function" ? u({ pageIndex, pageSize }) : u;
      if (next.pageSize !== pageSize) {
        update({ pageSize: next.pageSize });
        setPageIndex(0);
      } else setPageIndex(next.pageIndex);
    },
    // Deciding a card changes the data; staying on the same page is what you want then.
    autoResetPageIndex: false,
    globalFilterFn: (row, _id, q: string) => {
      const i = index.get(row.original.code);
      return i ? matches(i, q) : true;
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  // A stat tile asked for these cards: reset the other filters, apply its own, and bring the table into view.
  useEffect(() => {
    if (!preset) return;
    setSearch("");
    setFavOnly(false);
    setBucket(preset.bucket ?? "all");
    setDecision(preset.decision ?? "all");
    setNewOnly(!!preset.newOnly);
    requestAnimationFrame(() => rootRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset?.at]);

  // A new search or filter starts at page 1; a page past the end (after cards leave) snaps back.
  useEffect(() => setPageIndex(0), [search, bucket, decision, newOnly, favOnly]);
  const pageCount = Math.max(1, table.getPageCount());
  useEffect(() => {
    if (pageIndex > pageCount - 1) setPageIndex(pageCount - 1);
  }, [pageIndex, pageCount]);

  const shown = table.getRowModel().rows;
  const matchedRows = table.getPrePaginationRowModel().rows;
  const matched = table.getFilteredRowModel().rows.length;
  orderedCodes.current = matchedRows.map((r) => r.original.code);
  const pageCodes = shown.map((r) => r.original.code);
  const pageAllOn = pageCodes.length > 0 && pageCodes.every((c) => selected.has(c));
  const pageSomeOn = pageCodes.some((c) => selected.has(c));

  // Selection only ever covers cards the current search and filters show.
  useEffect(() => {
    const visible = new Set(orderedCodes.current);
    setSelected((prev) => {
      const next = new Set([...prev].filter((c) => visible.has(c)));
      return next.size === prev.size ? prev : next;
    });
  }, [matched, search, bucket, decision, newOnly, favOnly, cards]);
  const first = matched ? pageIndex * pageSize + 1 : 0;
  const last = Math.min(matched, (pageIndex + 1) * pageSize);
  const goPage = (p: number) => {
    setPageIndex(Math.max(0, Math.min(pageCount - 1, p)));
    sfx.tick();
    rootRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div ref={rootRef} className="glass scroll-mt-14 rounded-2xl">
      <div className="flex flex-wrap items-center gap-3 border-b border-white/[0.06] px-4 py-3">
        <label className="flex h-9 w-64 items-center gap-2 rounded-full border border-white/[0.08] bg-black/25 px-3 focus-within:border-ice/50">
          <Icon name="search" size={15} className="text-slate-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search: name, series, jjk, re:dive…"
            title="Any word order. Abbreviations work (jjba, jjk, hsr, fgo…). Add your own in Settings."
            className="w-full bg-transparent text-sm placeholder:text-slate-600 focus:outline-none"
          />
        </label>
        <Segmented
          value={bucket}
          onChange={setBucket}
          options={[
            { value: "all", label: <>All <Count n={counts.all} /></> },
            { value: "keep", label: <>Keep <Count n={counts.keep} /></> },
            { value: "review", label: <>Review <Count n={counts.review} /></> },
            { value: "burn", label: <>Burn? <Count n={counts.burn} /></> },
            { value: "trade", label: <>Trade <Count n={counts.trade} /></> },
          ]}
        />
        <select
          value={decision}
          onChange={(e) => setDecision(e.target.value as DecisionFilter)}
          className="h-9 rounded-full border border-white/[0.08] bg-black/25 px-3 text-xs text-slate-300 focus:border-ice/50 focus:outline-none"
        >
          <option value="all">Any decision</option>
          <option value="undecided">Undecided</option>
          <option value="keep">Marked Keep</option>
          <option value="use">Marked Use</option>
          <option value="trade">Marked Trade</option>
          <option value="burn">Marked Burn</option>
        </select>
        <Switch checked={newOnly} onChange={setNewOnly} label="New only" />
        <Switch checked={favOnly} onChange={setFavOnly} label="Favorites" />
        <div className="relative ml-auto">
          <button type="button" onClick={() => setShowCols((s) => !s)} className="btn-glass inline-flex h-9 items-center gap-2 rounded-full px-3 text-xs text-slate-300">
            <Icon name="columns" size={15} /> Columns
          </button>
          {showCols && (
            <>
              <div className="fixed inset-0 z-20" onClick={() => setShowCols(false)} />
              <div className="menu absolute right-0 z-30 mt-2 max-h-[70vh] w-60 overflow-y-auto rounded-xl p-2">
                <p className="px-2 pb-1.5 pt-0.5 text-[11px] leading-snug text-slate-400">Columns you tick stay shown. Others hide when the window is too narrow.</p>
                {table
                  .getAllLeafColumns()
                  .filter((c) => c.id !== "decide" && c.id !== "character" && c.id !== "select")
                  .map((c) => {
                    const fit = visibility[c.id] !== false && fitHidden.includes(c.id);
                    const on = visibility[c.id] !== false && !fit;
                    return (
                      <label key={c.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-sm text-slate-200 hover:bg-white/[0.07]">
                        <input type="checkbox" checked={on} onChange={() => setColumn(c.id, !on)} className="accent-[#9ccbff]" />
                        {String(c.columnDef.header)}
                        {fit && (
                          <span className="ml-auto text-[10px] text-slate-500" title="Hidden so the table fits the window. Tick it to keep it shown.">
                            hidden to fit
                          </span>
                        )}
                        {on && pinned.has(c.id) && (
                          <span className="ml-auto text-[10px] text-ice/80" title="You turned this on, so it stays shown when the window is narrow">
                            kept
                          </span>
                        )}
                      </label>
                    );
                  })}
              </div>
            </>
          )}
        </div>
      </div>

      {selected.size > 0 && (
        <BulkBar
          cards={cards.filter((c) => selected.has(c.code))}
          matched={matched}
          onSelectAll={() => {
            setSelected(new Set(orderedCodes.current));
            sfx.tick();
          }}
          onClear={() => {
            setSelected(new Set());
            sfx.tick();
          }}
          onApply={async (codes, choice) => {
            await decideMany(codes, choice);
            setSelected(new Set());
          }}
        />
      )}
      <div ref={scrollRef} className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((h) => (
                  <th key={h.id} className={`eyebrow whitespace-nowrap py-3 text-left font-normal ${h.id === "select" ? "w-8 pl-4 pr-0" : cellX}`}>
                    {h.id === "select" ? (
                      <input
                        type="checkbox"
                        aria-label="Select this page"
                        title="Select every card on this page"
                        checked={pageAllOn}
                        ref={(el) => {
                          if (el) el.indeterminate = !pageAllOn && pageSomeOn;
                        }}
                        onChange={() => {
                          setSelected((prev) => {
                            const next = new Set(prev);
                            for (const c of pageCodes) {
                              if (pageAllOn) next.delete(c);
                              else next.add(c);
                            }
                            return next;
                          });
                          sfx.tick();
                        }}
                        className="h-3.5 w-3.5 cursor-pointer accent-[#9ccbff]"
                      />
                    ) : h.column.getCanSort() ? (
                      <button type="button" onClick={h.column.getToggleSortingHandler()} className="inline-flex items-center gap-1.5 uppercase hover:text-slate-200">
                        {VALUE_ICON[h.id]}
                        {flexRender(h.column.columnDef.header, h.getContext())}
                        <span className="text-ice">{{ asc: " ↑", desc: " ↓" }[h.column.getIsSorted() as string] ?? ""}</span>
                      </button>
                    ) : (
                      flexRender(h.column.columnDef.header, h.getContext())
                    )}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr
                key={r.id}
                onDoubleClick={(e) => {
                  if ((e.target as HTMLElement).closest("button, input, select, textarea")) return;
                  openDetails(r.original.code, orderedCodes.current);
                }}
                onMouseDown={(e) => e.detail > 1 && e.preventDefault()} // no text selection on double-click
                title="Double-click for details"
                className={`group/row cursor-default border-t border-white/[0.04] transition-colors ${selected.has(r.original.code) ? "bg-ice/[0.06] hover:bg-ice/[0.08]" : "hover:bg-white/[0.025]"}`}
              >
                {r.getVisibleCells().map((c) => (
                  <td key={c.id} className={`py-2.5 align-middle ${c.column.id === "select" ? "w-8 pl-4 pr-0" : cellX}`}>
                    {flexRender(c.column.columnDef.cell, c.getContext())}
                  </td>
                ))}
              </tr>
            ))}
            {!shown.length && (
              <tr>
                <td colSpan={20} className="px-4 py-12 text-center text-slate-500">
                  {cards.length ? "No cards match these filters." : emptyText}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/[0.06] px-4 py-2.5 text-xs text-slate-500">
        <span>
          <span className="tabular-nums text-slate-300">
            {fmt(first)}–{fmt(last)}
          </span>{" "}
          of {fmt(matched)}
          {matched !== cards.length && ` (${fmt(cards.length)} total)`} · double-click a row for details · click a code to copy its{" "}
          <span className="font-mono">k!view</span>
        </span>
        <div className="ml-auto flex items-center gap-4">
          <Pager page={pageIndex} count={pageCount} onPage={goPage} />
          <label className="flex items-center gap-2">
            Per page
            <Segmented
              value={String(pageSize)}
              onChange={(v) => table.setPageSize(Number(v))}
              options={(PAGE_SIZES.includes(pageSize) ? PAGE_SIZES : [...PAGE_SIZES, pageSize].sort((a, b) => a - b)).map((n) => ({ value: String(n), label: n }))}
            />
          </label>
        </div>
      </div>
    </div>
  );
}

/** ‹ 1 … 4 5 6 … 23 › */
function Pager({ page, count, onPage }: { page: number; count: number; onPage: (p: number) => void }) {
  if (count <= 1) return null;
  const pages = [...new Set([0, page - 1, page, page + 1, count - 1].filter((p) => p >= 0 && p < count))].sort((a, b) => a - b);
  const btn = "grid h-7 min-w-7 place-items-center rounded-full px-2 tabular-nums transition-colors";
  return (
    <nav className="flex items-center gap-1" aria-label="Pages">
      <button type="button" disabled={page === 0} onClick={() => onPage(page - 1)} className={`${btn} hover:bg-white/[0.06] hover:text-white disabled:opacity-30`} title="Previous page">
        ‹
      </button>
      {pages.map((p, i) => (
        <span key={p} className="flex items-center gap-1">
          {i > 0 && p - pages[i - 1] > 1 && <span className="px-0.5">…</span>}
          <button
            type="button"
            onClick={() => onPage(p)}
            className={`${btn} ${p === page ? "bg-ice/15 font-semibold text-ice shadow-[inset_0_0_0_1px_rgba(156,203,255,.35)]" : "hover:bg-white/[0.06] hover:text-white"}`}
          >
            {p + 1}
          </button>
        </span>
      ))}
      <button type="button" disabled={page >= count - 1} onClick={() => onPage(page + 1)} className={`${btn} hover:bg-white/[0.06] hover:text-white disabled:opacity-30`} title="Next page">
        ›
      </button>
    </nav>
  );
}

const order: Record<Bucket, number> = { burn: 0, review: 1, keep: 2 };

function Count({ n }: { n: number }) {
  return <span className="font-mono text-[10px] text-slate-500">{n}</span>;
}

/** Put one of your app tags (Tags tab) on every selected card. */
function BulkTag({ codes }: { codes: string[] }) {
  const { store, setCards } = useTags();
  if (!store.tags.length) return null;
  return (
    <select
      value=""
      onChange={(e) => {
        const v = e.target.value;
        if (!v) return;
        setCards(codes, v === "-" ? null : v);
        if (v === "-") sfx.clear();
        else sfx.assign();
      }}
      className="h-7 rounded-full border border-white/[0.08] bg-black/40 px-2.5 text-xs text-slate-200 focus:border-ice/50 focus:outline-none"
      title="App tag for the selected cards"
    >
      <option value="">Tag…</option>
      {store.tags.map((t) => (
        <option key={t.name} value={t.name}>
          {t.emoji} {t.name}
        </option>
      ))}
      <option value="-">Remove tag</option>
    </select>
  );
}

/**
 * Shown while rows are selected: apply one choice to all of them.
 * Burn skips protected cards (favorites, low print, high wishlists), the same as burn exports do.
 */
function BulkBar({
  cards,
  matched,
  onSelectAll,
  onClear,
  onApply,
}: {
  cards: CardView[];
  matched: number;
  onSelectAll: () => void;
  onClear: () => void;
  onApply: (codes: string[], choice: Choice | null) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const isProtected = (c: CardView) => c.protectedBy.length > 0 || c.favorite || c.favoriteSeries;
  const burnable = cards.filter((c) => !isProtected(c));
  const skipped = cards.length - burnable.length;
  const run = async (codes: string[], choice: Choice | null) => {
    setBusy(true);
    try {
      await onApply(codes, choice);
    } finally {
      setBusy(false);
    }
  };
  const btn = "rounded-full px-3 py-1 text-xs font-semibold disabled:opacity-40";
  return (
    <div className="sticky top-10 z-20 flex flex-wrap items-center gap-2 border-b border-ice/20 bg-(--t-panel)/[0.97] px-4 py-2">
      <span className="text-sm text-white">
        <span className="tabular-nums font-semibold">{fmt(cards.length)}</span> selected
      </span>
      {cards.length < matched && (
        <button type="button" onClick={onSelectAll} className="text-xs text-ice hover:underline">
          Select all {fmt(matched)} matching
        </button>
      )}
      <span className="mx-1 h-4 w-px bg-white/10" />
      <button type="button" disabled={busy} onClick={() => run(cards.map((c) => c.code), "keep")} className={`${btn} bg-keep/90 text-slate-950`}>
        Keep all
      </button>
      <button type="button" disabled={busy} onClick={() => run(cards.map((c) => c.code), "use")} className={`${btn} bg-use/90 text-slate-950`}>
        Use all
      </button>
      <button type="button" disabled={busy} onClick={() => run(cards.map((c) => c.code), "trade")} className={`${btn} bg-trade/90 text-slate-950`}>
        Trade all
      </button>
      <button
        type="button"
        disabled={busy || !burnable.length}
        onClick={() => run(burnable.map((c) => c.code), "burn")}
        className={`${btn} bg-burn/90 text-slate-950`}
        title={skipped ? `${skipped} protected card${skipped === 1 ? "" : "s"} will be left out` : undefined}
      >
        Burn {skipped ? `${fmt(burnable.length)}` : "all"}
      </button>
      {skipped > 0 && <span className="text-[11px] text-slate-500">({fmt(skipped)} protected skipped)</span>}
      <button type="button" disabled={busy} onClick={() => run(cards.map((c) => c.code), null)} className={`${btn} btn-glass text-slate-300`}>
        Clear decisions
      </button>
      <BulkTag codes={cards.map((c) => c.code)} />
      <button type="button" onClick={onClear} className="ml-auto text-xs text-slate-400 hover:text-white">
        Deselect
      </button>
    </div>
  );
}
