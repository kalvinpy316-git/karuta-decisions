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
import { BucketBadge, DecisionButtons, Tag, fmt } from "./ui";

const col = createColumnHelper<CardView>();

type BucketFilter = "all" | Bucket;
type DecisionFilter = "all" | "undecided" | Choice;

export function CardTable({ cards, onDecide }: { cards: CardView[]; onDecide: (code: string, c: Choice | null) => void }) {
  const [sorting, setSorting] = useState<SortingState>([{ id: "score", desc: true }]);
  const [search, setSearch] = useState("");
  const [bucket, setBucket] = useState<BucketFilter>("all");
  const [decision, setDecision] = useState<DecisionFilter>("all");
  const [newOnly, setNewOnly] = useState(false);
  const [visibility, setVisibility] = useState<VisibilityState>({ fights: false, dropQuality: false, effort: false });
  const [showCols, setShowCols] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  const rows = useMemo(
    () =>
      cards.filter(
        (c) =>
          (bucket === "all" || c.bucket === bucket) &&
          (!newOnly || c.isNew) &&
          (decision === "all" || (decision === "undecided" ? !c.decision : c.decision?.choice === decision)),
      ),
    [cards, bucket, newOnly, decision],
  );

  const columns = useMemo(
    () => [
      col.display({
        id: "decide",
        header: "Decision",
        cell: (i) => (
          <DecisionButtons value={i.row.original.decision?.choice ?? null} onChange={(c) => onDecide(i.row.original.code, c)} />
        ),
      }),
      col.accessor("character", {
        header: "Card",
        cell: (i) => {
          const c = i.row.original;
          return (
            <div className="min-w-48">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-medium text-zinc-100">{c.character}</span>
                {c.isNew && <Tag tone="sky">new</Tag>}
                {c.duplicates > 0 && <Tag>×{c.duplicates + 1}</Tag>}
                {c.frame && <Tag tone="violet">frame: {c.frame}</Tag>}
                {c.tag && <Tag tone="violet">#{c.tag}</Tag>}
              </div>
              <div className="text-xs text-zinc-500">{c.series}</div>
            </div>
          );
        },
      }),
      col.accessor("code", {
        header: "Code",
        cell: (i) => (
          <button
            type="button"
            className="font-mono text-xs text-zinc-400 hover:text-sky-300"
            title="Copy k!view command"
            onClick={async () => {
              await navigator.clipboard.writeText(`k!view ${i.getValue()}`);
              setCopied(i.getValue());
              setTimeout(() => setCopied(null), 1000);
            }}
          >
            {copied === i.getValue() ? "copied" : i.getValue()}
          </button>
        ),
      }),
      col.accessor("edition", { header: "Ed", cell: (i) => i.getValue() }),
      col.accessor("number", { header: "Print", cell: (i) => <span className="tabular-nums">#{fmt(i.getValue())}</span> }),
      col.accessor("quality", { header: "Q", cell: (i) => <Quality q={i.getValue()} /> }),
      col.accessor("wishlists", { header: "Wish", cell: (i) => <span className="tabular-nums">{fmt(i.getValue())}</span> }),
      col.accessor("burnValue", { header: "Burn val", cell: (i) => <span className="tabular-nums">{fmt(i.getValue())}</span> }),
      col.accessor("score", {
        header: "Score",
        cell: (i) => (
          <div className="flex items-center gap-2">
            <span className="w-6 text-right font-semibold tabular-nums text-zinc-100">{i.getValue()}</span>
            <div className="h-1.5 w-14 rounded bg-zinc-800">
              <div className="h-1.5 rounded bg-zinc-400" style={{ width: `${i.getValue()}%` }} />
            </div>
          </div>
        ),
      }),
      col.accessor("bucket", {
        header: "Bucket",
        sortingFn: (a, b) => order[a.original.bucket] - order[b.original.bucket],
        cell: (i) => <BucketBadge bucket={i.getValue()} />,
      }),
      col.accessor("reason", {
        header: "Why",
        enableSorting: false,
        cell: (i) => <div className="min-w-72 max-w-md text-xs text-zinc-400">{i.getValue()}</div>,
      }),
      col.accessor("obtainedTimestamp", {
        id: "obtained",
        header: "Obtained",
        cell: (i) => <span className="text-xs text-zinc-500">{new Date(i.getValue()).toLocaleDateString()}</span>,
      }),
      col.accessor("fights", { header: "Fights" }),
      col.accessor("dropQuality", { header: "Drop Q" }),
      col.accessor("workerEffort", { id: "effort", header: "Effort" }),
    ],
    [onDecide, copied],
  );

  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting, globalFilter: search, columnVisibility: visibility },
    onSortingChange: setSorting,
    onGlobalFilterChange: setSearch,
    onColumnVisibilityChange: setVisibility,
    globalFilterFn: (row, _id, q: string) => {
      const c = row.original;
      return `${c.character} ${c.series} ${c.code} ${c.tag} ${c.alias}`.toLowerCase().includes(q.toLowerCase());
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  const shown = table.getRowModel().rows;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search character, series, code…"
          className="w-64 rounded-md bg-zinc-900 px-3 py-1.5 text-sm ring-1 ring-zinc-700 placeholder:text-zinc-600 focus:outline-none focus:ring-sky-500"
        />
        <Select value={bucket} onChange={(v) => setBucket(v as BucketFilter)} options={[["all", "All buckets"], ["keep", "Keep"], ["review", "Review"], ["burn", "Burn?"]]} />
        <Select
          value={decision}
          onChange={(v) => setDecision(v as DecisionFilter)}
          options={[["all", "Any decision"], ["undecided", "Undecided"], ["keep", "Marked Keep"], ["use", "Marked Use"], ["burn", "Marked Burn"]]}
        />
        <label className="flex items-center gap-1.5 text-sm text-zinc-400">
          <input type="checkbox" checked={newOnly} onChange={(e) => setNewOnly(e.target.checked)} className="accent-sky-500" />
          New only
        </label>
        <div className="relative ml-auto">
          <button type="button" onClick={() => setShowCols((s) => !s)} className="rounded-md px-3 py-1.5 text-sm text-zinc-400 ring-1 ring-zinc-700 hover:text-zinc-100">
            Columns
          </button>
          {showCols && (
            <div className="absolute right-0 z-10 mt-1 w-44 rounded-md bg-zinc-900 p-2 shadow-xl ring-1 ring-zinc-700">
              {table
                .getAllLeafColumns()
                .filter((c) => c.id !== "decide" && c.id !== "character")
                .map((c) => (
                  <label key={c.id} className="flex items-center gap-2 px-1 py-0.5 text-sm text-zinc-300">
                    <input type="checkbox" checked={c.getIsVisible()} onChange={c.getToggleVisibilityHandler()} className="accent-sky-500" />
                    {String(c.columnDef.header)}
                  </label>
                ))}
            </div>
          )}
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg ring-1 ring-zinc-800">
        <table className="w-full text-sm">
          <thead className="bg-zinc-900/80 text-left text-xs uppercase tracking-wide text-zinc-500">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((h) => (
                  <th key={h.id} className="whitespace-nowrap px-3 py-2 font-medium">
                    {h.column.getCanSort() ? (
                      <button type="button" onClick={h.column.getToggleSortingHandler()} className="hover:text-zinc-200">
                        {flexRender(h.column.columnDef.header, h.getContext())}
                        {{ asc: " ↑", desc: " ↓" }[h.column.getIsSorted() as string] ?? ""}
                      </button>
                    ) : (
                      flexRender(h.column.columnDef.header, h.getContext())
                    )}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-zinc-800/70">
            {shown.map((r) => (
              <tr key={r.id} className="hover:bg-zinc-900/60">
                {r.getVisibleCells().map((c) => (
                  <td key={c.id} className="px-3 py-2 align-middle">
                    {flexRender(c.column.columnDef.cell, c.getContext())}
                  </td>
                ))}
              </tr>
            ))}
            {!shown.length && (
              <tr>
                <td colSpan={20} className="px-3 py-8 text-center text-zinc-500">
                  No cards match these filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-zinc-500">
        {shown.length} of {cards.length} cards · click a code to copy its <span className="font-mono">k!view</span> command
      </p>
    </div>
  );
}

const order: Record<Bucket, number> = { burn: 0, review: 1, keep: 2 };

function Quality({ q }: { q: number }) {
  return (
    <span className="tracking-tight" title={`Quality ${q} of 4`}>
      {[1, 2, 3, 4].map((n) => (
        <span key={n} className={n <= q ? "text-amber-300" : "text-zinc-700"}>
          ★
        </span>
      ))}
    </span>
  );
}

function Select({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="rounded-md bg-zinc-900 px-2 py-1.5 text-sm text-zinc-300 ring-1 ring-zinc-700 focus:outline-none focus:ring-sky-500"
    >
      {options.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </select>
  );
}
