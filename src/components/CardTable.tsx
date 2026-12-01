"use client";
import { useMemo, useState } from "react";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
  type SortingState,
  type VisibilityState,
} from "@tanstack/react-table";
import type { CardView, Choice } from "@/lib/collection";
import type { Bucket } from "@/lib/scoring";
import { BucketBadge, CardMarks, DecisionButtons, Segmented, SeriesStar, Switch, Tag, fmt } from "./ui";
import { useCollection } from "./useCollection";
import { useSettings } from "./useSettings";
import { buildIndex, matches } from "@/lib/search";
import { Icon } from "./icons";
import { CardArt } from "./art";
import { useCardDetails } from "./CardDetails";
import { sfx } from "@/lib/sfx";

const col = createColumnHelper<CardView>();

type BucketFilter = "all" | Bucket;
type DecisionFilter = "all" | "undecided" | Choice;

export function CardTable({
  cards: allCards,
  onDecide,
  only,
  emptyText = "No cards match these filters.",
}: {
  cards: CardView[];
  onDecide: (code: string, c: Choice | null) => void;
  /** Fixed filter for a tab, e.g. favorites or protected cards. */
  only?: (c: CardView) => boolean;
  emptyText?: string;
}) {
  const cards = useMemo(() => (only ? allCards.filter(only) : allCards), [allCards, only]);
  const [sorting, setSorting] = useState<SortingState>([{ id: "score", desc: true }]);
  const [search, setSearch] = useState("");
  const [bucket, setBucket] = useState<BucketFilter>("all");
  const [decision, setDecision] = useState<DecisionFilter>("all");
  const [newOnly, setNewOnly] = useState(false);
  const [favOnly, setFavOnly] = useState(false);
  const [showCols, setShowCols] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const { open: openDetails } = useCardDetails();
  const { favorite } = useCollection();
  const { settings, update } = useSettings();
  const visibility: VisibilityState = settings.columns;

  // Search index per card: words, acronyms, built-in and your own abbreviations.
  const index = useMemo(() => new Map(cards.map((c) => [c.code, buildIndex(c, settings.aliases)])), [cards, settings.aliases]);

  const rows = useMemo(
    () =>
      cards.filter(
        (c) =>
          (bucket === "all" || c.bucket === bucket) &&
          (!newOnly || c.isNew) &&
          (!favOnly || c.favorite || c.favoriteSeries) &&
          (decision === "all" || (decision === "undecided" ? !c.decision : c.decision?.choice === decision)),
      ),
    [cards, bucket, newOnly, favOnly, decision],
  );

  const counts = useMemo(() => {
    const n = { all: cards.length, keep: 0, review: 0, burn: 0 };
    for (const c of cards) n[c.bucket]++;
    return n;
  }, [cards]);

  const columns = useMemo(
    () => [
      col.accessor("character", {
        header: "Card",
        cell: (i) => {
          const c = i.row.original;
          return (
            <div className="flex min-w-60 items-center gap-3">
              <CardArt character={c.character} series={c.series} frame={c.frame} size="xs" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-medium text-white">{c.character}</span>
                  {c.isNew && <Tag tone="ice">new</Tag>}
                  {c.duplicates > 0 && <Tag>×{c.duplicates + 1}</Tag>}
                  {c.frame && <Tag tone="violet">{c.frame}</Tag>}
                  {c.tag && <Tag tone="violet">#{c.tag}</Tag>}
                </div>
                <div className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                  {c.series}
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
              <div className="h-1 w-16 overflow-hidden rounded-full bg-white/[0.06]">
                <div className={`h-full rounded-full ${bar} opacity-80`} style={{ width: `${v}%` }} />
              </div>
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
      col.accessor("quality", { header: "Quality", cell: (i) => <Quality q={i.getValue()} /> }),
      col.accessor("wishlists", { header: "Wish", cell: (i) => <span className="tabular-nums text-slate-300">{fmt(i.getValue())}</span> }),
      col.accessor("burnValue", { header: "Burn val", cell: (i) => <span className="tabular-nums text-slate-300">{fmt(i.getValue())}</span> }),
      col.accessor("reason", {
        header: "Why",
        enableSorting: false,
        cell: (i) => <div className="min-w-64 max-w-sm text-xs leading-relaxed text-slate-400">{i.getValue()}</div>,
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
      col.accessor("workerEffort", { id: "effort", header: "Effort" }),
      col.display({
        id: "decide",
        header: "Decision",
        cell: (i) => {
          const c = i.row.original;
          return (
            <div className="flex items-center gap-1.5">
              <CardMarks protectedBy={c.protectedBy} favorite={c.favorite} onFavorite={(on) => favorite("card", c.code, on)} />
              <DecisionButtons value={c.decision?.choice ?? null} onChange={(ch) => onDecide(c.code, ch)} />
            </div>
          );
        },
      }),
    ],
    [onDecide, copied, favorite],
  );

  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting, globalFilter: search, columnVisibility: visibility },
    onSortingChange: setSorting,
    onGlobalFilterChange: setSearch,
    onColumnVisibilityChange: (updater) => {
      const next = typeof updater === "function" ? updater(visibility) : updater;
      update({ columns: next as Record<string, boolean> });
    },
    globalFilterFn: (row, _id, q: string) => {
      const i = index.get(row.original.code);
      return i ? matches(i, q) : true;
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  const shown = table.getRowModel().rows;

  return (
    <div className="glass rounded-2xl">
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
          <option value="burn">Marked Burn</option>
        </select>
        <Switch checked={newOnly} onChange={setNewOnly} label="New only" />
        <Switch checked={favOnly} onChange={setFavOnly} label="Favorites" />
        <div className="relative ml-auto">
          <button type="button" onClick={() => setShowCols((s) => !s)} className="btn-glass inline-flex h-9 items-center gap-2 rounded-full px-3 text-xs text-slate-300">
            <Icon name="columns" size={15} /> Columns
          </button>
          {showCols && (
            <div className="glass absolute right-0 z-30 mt-2 w-48 rounded-xl bg-slate-950/90 p-2">
              {table
                .getAllLeafColumns()
                .filter((c) => c.id !== "decide" && c.id !== "character")
                .map((c) => (
                  <label key={c.id} className="flex items-center gap-2 rounded-lg px-2 py-1 text-sm text-slate-300 hover:bg-white/[0.05]">
                    <input type="checkbox" checked={c.getIsVisible()} onChange={c.getToggleVisibilityHandler()} className="accent-[#9ccbff]" />
                    {String(c.columnDef.header)}
                  </label>
                ))}
            </div>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((h) => (
                  <th key={h.id} className="eyebrow whitespace-nowrap px-4 py-3 text-left font-normal">
                    {h.column.getCanSort() ? (
                      <button type="button" onClick={h.column.getToggleSortingHandler()} className="uppercase hover:text-slate-200">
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
                  openDetails(r.original.code);
                }}
                onMouseDown={(e) => e.detail > 1 && e.preventDefault()} // no text selection on double-click
                title="Double-click for details"
                className="group/row cursor-default border-t border-white/[0.04] transition-colors hover:bg-white/[0.025]"
              >
                {r.getVisibleCells().map((c) => (
                  <td key={c.id} className="px-4 py-2.5 align-middle">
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
      <p className="border-t border-white/[0.06] px-4 py-2.5 text-xs text-slate-500">
        {shown.length} of {cards.length} cards · double-click a row for details · click a code to copy its{" "}
        <span className="font-mono">k!view</span> command
      </p>
    </div>
  );
}

const order: Record<Bucket, number> = { burn: 0, review: 1, keep: 2 };

function Count({ n }: { n: number }) {
  return <span className="font-mono text-[10px] text-slate-500">{n}</span>;
}

function Quality({ q }: { q: number }) {
  return (
    <span className="inline-flex gap-0.5" title={`Quality ${q} of 4`}>
      {[1, 2, 3, 4].map((n) => (
        <span key={n} className={`h-2.5 w-1.5 rounded-sm ${n <= q ? "bg-ice shadow-[0_0_6px_rgba(156,203,255,.6)]" : "bg-white/[0.08]"}`} />
      ))}
    </span>
  );
}
