"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useCollection } from "@/components/useCollection";
import { useSettings } from "@/components/useSettings";
import { CardArt, useArtIndex } from "@/components/art";
import { droppedImage, hasDragImage, useArtSetter, useCardDetails, type ArtScope } from "@/components/CardDetails";
import { CmdChip } from "@/components/JobBoard";
import { PageHeader, Segmented, Stat, Switch } from "@/components/ui";
import { Icon } from "@/components/icons";
import { artKey } from "@/lib/art/match";
import { buildIndex, matches } from "@/lib/search";
import type { CardView } from "@/lib/collection";
import { sfx } from "@/lib/sfx";

type Filter = "none" | "char" | "done";
const PAGE = 48;

/**
 * Optional worklist: cards that don't have their own Karuta image yet. Drop, paste or pick the real card
 * art on each one (from k!view in Discord). Turn the tab off in Settings → Card art.
 */
export default function ArtReviewPage() {
  const { data } = useCollection();
  const { settings, update } = useSettings();
  const art = useArtIndex();
  const [filter, setFilter] = useState<Filter>("none");
  const [q, setQ] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [scope, setScope] = useState<ArtScope>("card");
  const [armed, setArmed] = useState<string | null>(null);

  const status = (c: CardView): Filter => {
    if (art.get(`card:${c.code}`)?.hasFile) return "done";
    const a = art.get(artKey(c.character, c.series));
    return a?.hasFile && (a.status === "found" || a.status === "manual") ? "char" : "none";
  };
  const cards = useMemo(() => data?.cards ?? [], [data]);
  const groups = useMemo(() => {
    const g: Record<Filter, CardView[]> = { none: [], char: [], done: [] };
    for (const c of cards) g[status(c)].push(c);
    // Best cards first: those are the ones worth the real art.
    for (const k of Object.keys(g) as Filter[]) g[k].sort((a, b) => b.score - a.score);
    return g;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards, art]);
  const index = useMemo(() => new Map(cards.map((c) => [c.code, buildIndex(c, settings.aliases)])), [cards, settings.aliases]);
  const list = useMemo(() => (q.trim() ? groups[filter].filter((c) => matches(index.get(c.code)!, q)) : groups[filter]), [groups, filter, q, index]);
  useEffect(() => setShown(PAGE), [filter, q]);

  if (!settings.artReview)
    return (
      <div className="mx-auto max-w-xl pt-10 text-center">
        <PageHeader eyebrow="Optional" title="Art" accent="review" subtitle="This tab is turned off." />
        <button type="button" onClick={() => update({ artReview: true })} className="btn-flame rounded-full px-5 py-2 text-sm font-semibold text-white">
          Turn it on
        </button>
      </div>
    );
  if (!data?.snapshot) return <p className="text-slate-400">Import a ksheet first.</p>;

  const total = cards.length || 1;
  const pct = Math.round((groups.done.length / total) * 100);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Cards · optional"
        title="Art"
        accent="review"
        subtitle={
          <>
            Cards without their own Karuta image. Run <span className="font-mono text-slate-300">k!view code</span> in Discord, then drag the image onto the card here, or copy it and press Ctrl+V while
            the mouse is over the card. Turn this tab off in <Link href="/settings" className="text-ice hover:underline">Settings → Card art</Link>.
          </>
        }
      />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="No art at all" value={groups.none.length} tone="burn" onClick={() => setFilter("none")} active={filter === "none"} />
        <Stat label="Character art only" value={groups.char.length} tone="review" onClick={() => setFilter("char")} active={filter === "char"} />
        <Stat label="Real card image" value={groups.done.length} tone="keep" onClick={() => setFilter("done")} active={filter === "done"} />
        <div className="glass rounded-2xl px-4 py-3">
          <p className="eyebrow">Done</p>
          <p className="mt-1 text-[28px] font-semibold leading-none tabular-nums text-white">{pct}%</p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
            <div className="h-full rounded-full bg-keep/80" style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>

      <div className="glass flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3">
        <label className="flex h-9 w-64 items-center gap-2 rounded-full border border-white/[0.08] bg-black/25 px-3 focus-within:border-ice/50">
          <Icon name="search" size={15} className="text-slate-500" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, series, code…" className="w-full bg-transparent text-sm placeholder:text-slate-600 focus:outline-none" />
        </label>
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[
            { value: "none", label: `No art ${groups.none.length}` },
            { value: "char", label: `Character art ${groups.char.length}` },
            { value: "done", label: `Done ${groups.done.length}` },
          ]}
        />
        <Switch checked={scope === "character"} onChange={(v) => setScope(v ? "character" : "card")} label="Use each image for every copy of the character" />
        <span className="ml-auto text-xs text-slate-500">{list.length} cards · best score first</span>
      </div>

      {list.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-500">{filter === "done" ? "No real card images yet." : "Nothing left here."}</p>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(168px,1fr))] gap-3">
          {list.slice(0, shown).map((c) => (
            <ArtTile key={c.code} card={c} scope={scope} armed={armed === c.code} onArm={(on) => setArmed(on ? c.code : null)} list={list} />
          ))}
        </div>
      )}
      {shown < list.length && (
        <div className="text-center">
          <button type="button" onClick={() => setShown((n) => n + PAGE)} className="btn-glass rounded-full px-4 py-1.5 text-xs text-slate-200">
            Show {Math.min(PAGE, list.length - shown)} more
          </button>
        </div>
      )}
    </div>
  );
}

function ArtTile({ card, scope, armed, onArm, list }: { card: CardView; scope: ArtScope; armed: boolean; onArm: (on: boolean) => void; list: CardView[] }) {
  const setArt = useArtSetter(card);
  const { open } = useCardDetails();
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);

  const save = async (input: File | string | null) => {
    if (!input) return setMsg("That wasn't an image or an image link.");
    setBusy(true);
    setMsg(null);
    const err = await setArt(input, scope);
    setBusy(false);
    if (err) {
      setMsg(err);
      sfx.error();
    } else sfx.success();
  };

  // Ctrl+V while the mouse is over this card.
  useEffect(() => {
    if (!armed) return;
    const onPaste = (e: ClipboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t?.closest("input, textarea")) return;
      const dt = e.clipboardData;
      if (!dt) return;
      const img = [...dt.files].find((f) => f.type.startsWith("image/"));
      const link = dt.getData("text").trim();
      if (!img && !/^https?:\/\//i.test(link)) return;
      e.preventDefault();
      void save(img ?? link);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  });

  return (
    <div
      onMouseEnter={() => onArm(true)}
      onMouseLeave={() => onArm(false)}
      onDragEnter={(e) => hasDragImage(e.dataTransfer) && (e.preventDefault(), setOver(true))}
      onDragOver={(e) => hasDragImage(e.dataTransfer) && e.preventDefault()}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        void save(droppedImage(e.dataTransfer));
      }}
      className={`glass relative flex flex-col items-center gap-2 rounded-2xl p-3 text-center transition-colors ${over ? "border-ice/70! bg-ice/[0.08]" : armed ? "border-ice/30!" : ""}`}
    >
      <button type="button" onClick={() => file.current?.click()} className="relative" title="Choose an image file">
        <CardArt code={card.code} character={card.character} series={card.series} frame={card.frame} size="md" className="w-28!" />
        {(over || busy) && (
          <span className="absolute inset-0 grid place-items-center rounded-2xl bg-black/70 text-[11px] font-medium text-ice">{busy ? "Saving…" : scope === "card" ? "Drop: this card" : `Drop: every ${card.character}`}</span>
        )}
      </button>
      <input
        ref={file}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void save(f);
        }}
      />
      <button type="button" onClick={() => open(card.code, list.map((c) => c.code))} className="w-full min-w-0" title="Open details">
        <span className="block truncate text-sm font-medium text-white hover:text-ice">{card.character}</span>
        <span className="block truncate text-[11px] text-slate-500">{card.series}</span>
      </button>
      <CmdChip text={`k!view ${card.code}`} icon="image" title="Show this card in Discord" />
      <p className={`min-h-4 text-[10.5px] ${msg ? "text-burn" : "text-slate-600"}`}>{msg ?? (armed ? "Ctrl+V to paste an image" : "drop · paste · click")}</p>
    </div>
  );
}
