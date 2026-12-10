"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useCollection } from "@/components/useCollection";
import { BURN_TAG_EMOJI, useTags } from "@/components/useTags";
import { useCardDetails } from "@/components/CardDetails";
import { CmdChip } from "@/components/JobBoard";
import { CardArt } from "@/components/art";
import { ChangeDot, CopyButton, CopyLines, PageHeader, Segmented, Stars, fmt, useDotSeen, useLocalPref } from "@/components/ui";
import { Icon } from "@/components/icons";
import { buildIndex, matches } from "@/lib/search";
import { useSettings } from "@/components/useSettings";
import { cleanEmoji, lastEmoji, cleanTagName, parseCodes, tagCreateLine, tagLines, type AppTag } from "@/lib/tags";
import type { CardView } from "@/lib/collection";
import { rules } from "@/rules";
import { sfx } from "@/lib/sfx";

const QUICK_EMOJI = ["⭐", "🔥", "💎", "❤️", "👑", "🤝", "🗑️", "🎨", "⚔️", "💤", "📦", "🌸", "🍀", "🧪", "💰", "🛡️"];

export default function TagsPage() {
  const { data } = useCollection();
  const { store, createTag, loaded, replace } = useTags();
  const cards = useMemo(() => data?.cards ?? [], [data]);
  const [open, setOpen] = useState<string | null>(null);
  const burnName = rules.exportTags.burn;
  const { dismiss } = useDotSeen();
  // Copying every command clears every tag's dot.
  const dismissAll = () => {
    for (const t of store.tags) {
      const l = tagLines(store, t.name, cards, rules.codesPerCommand, rules.codeSeparator);
      if (l.length) dismiss(`tag:${t.name}`, l.join("|"));
    }
  };
  // The burn tag is always there: it is the one the Export tab marks cards with before burning.
  useEffect(() => {
    if (loaded && !store.tags.some((t) => t.name === burnName)) createTag({ name: burnName, emoji: BURN_TAG_EMOJI });
  }, [loaded, store.tags, burnName, createTag]);

  // Karuta tags already on cards (from the ksheet) that the app doesn't have yet.
  const sheetTags = useMemo(() => {
    const n = new Map<string, number>();
    for (const c of cards) if (c.tag && !store.tags.some((t) => t.name === c.tag)) n.set(c.tag, (n.get(c.tag) ?? 0) + 1);
    return [...n.entries()].sort((a, b) => b[1] - a[1]);
  }, [cards, store.tags]);
  const importSheet = () => {
    const names = new Set(sheetTags.map(([n]) => n));
    const next = { tags: [...store.tags], cards: { ...store.cards } };
    for (const name of names) next.tags.push({ name, emoji: "🏷️", createdAt: Date.now() });
    for (const c of cards) if (c.tag && names.has(c.tag) && !next.cards[c.code]) next.cards[c.code] = c.tag;
    replace(next);
    sfx.success();
  };

  const allLines = useMemo(
    () => [...store.tags.map(tagCreateLine), ...store.tags.flatMap((t) => tagLines(store, t.name, cards, rules.codesPerCommand, rules.codeSeparator))],
    [store, cards],
  );

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader
        eyebrow="Tags · your own labels"
        title="Card"
        accent="tags"
        subtitle="Make a tag with a name and an emoji, put it on cards here, then copy the Karuta commands that do the same in Discord."
        right={
          <div className="flex flex-wrap gap-2">
            <CmdChip text="k!tags" title="List your Karuta tags" />
            <span onClickCapture={dismissAll}>
              <CopyButton text={allLines.join("\n")} label={`Copy all commands (${allLines.length})`} disabledLabel="No commands yet" primary />
            </span>
          </div>
        }
      />

      <CreateTag existing={store.tags} onCreate={(t) => (createTag(t), setOpen(t.name), sfx.success())} />

      {sheetTags.length > 0 && (
        <div className="glass flex flex-wrap items-center gap-3 rounded-2xl px-5 py-3.5">
          <Icon name="tag" size={16} className="text-ice" />
          <span className="text-sm text-slate-300">
            Your ksheet has {sheetTags.length} Karuta tag{sheetTags.length === 1 ? "" : "s"} the app doesn&apos;t have yet:{" "}
            <span className="font-mono text-slate-200">{sheetTags.map(([n, k]) => `${n} (${k})`).join(", ")}</span>
          </span>
          <button type="button" onClick={importSheet} className="btn-glass ml-auto inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs text-slate-200">
            Bring them in
          </button>
        </div>
      )}

      {!loaded ? (
        <div className="glass h-32 animate-pulse rounded-2xl" />
      ) : store.tags.length === 0 ? (
        <p className="text-sm text-slate-500">No tags yet. Make one above.</p>
      ) : (
        <div className="space-y-3">
          {[...store.tags]
            .sort((a, b) => Number(b.name === burnName) - Number(a.name === burnName) || a.name.localeCompare(b.name))
            .map((t) => (
              <TagRow key={t.name} tag={t} cards={cards} open={open === t.name} onToggle={() => (sfx.tick(), setOpen((o) => (o === t.name ? null : t.name)))} />
            ))}
        </div>
      )}
      <p className="text-[11px] text-slate-500">
        Commands: <span className="font-mono">k!tagcreate name emoji</span> makes the tag once; <span className="font-mono">k!tag name code, code…</span> puts it on cards (a card holds one tag). Cards your ksheet already shows with the tag are left out of the lines.
      </p>
    </div>
  );
}

/**
 * One emoji. Clicking it opens the system emoji picker (Windows: the Win + . panel) so any emoji works,
 * not just the quick ones; in a browser tab, where a page can't open it, it says which keys to press.
 */
function EmojiField({ value, onChange, big }: { value: string; onChange: (v: string) => void; big?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  const [hint, setHint] = useState(false);
  const openPanel = async () => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    el.select(); // the picked emoji replaces the old one
    const res = await fetch("/api/app", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "emoji" }) }).catch(() => null);
    setHint(!res?.ok);
  };
  const mac = typeof navigator !== "undefined" && /Mac/i.test(navigator.platform);
  return (
    <span className="relative inline-flex items-center gap-1">
      <input
        ref={ref}
        value={value}
        onChange={(e) => {
          onChange(lastEmoji(e.target.value));
          setHint(false);
        }}
        onMouseDown={(e) => {
          // A click opens the picker; keep focus handling to openPanel.
          e.preventDefault();
          void openPanel();
        }}
        aria-label="Emoji (click to pick any emoji)"
        title="Click to pick any emoji"
        className={`cursor-pointer rounded-xl border border-white/[0.08] bg-black/30 text-center caret-transparent hover:border-ice/40 focus:border-ice/50 focus:outline-none ${big ? "h-11 w-14 text-2xl" : "h-8 w-12 text-lg"}`}
      />
      <button
        type="button"
        onClick={() => void openPanel()}
        className={`grid place-items-center rounded-lg text-slate-400 hover:bg-white/[0.06] hover:text-white ${big ? "h-11 w-8" : "h-8 w-7"}`}
        title="More emoji"
        aria-label="More emoji"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M8.5 14.5a4.5 4.5 0 0 0 7 0M9.5 9.5h.01M14.5 9.5h.01" />
        </svg>
      </button>
      {hint && (
        <span className="popover-in absolute left-0 top-full z-10 mt-1 whitespace-nowrap rounded-lg border border-white/10 bg-(--t-panel) px-2.5 py-1.5 text-[11px] text-slate-300 shadow-lg">
          Press <kbd>{mac ? "Ctrl" : "Win"}</kbd> + <kbd>{mac ? "Cmd + Space" : "."}</kbd> to pick any emoji
        </span>
      )}
    </span>
  );
}

function CreateTag({ existing, onCreate }: { existing: AppTag[]; onCreate: (t: { name: string; emoji: string }) => void }) {
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("⭐");
  const clean = cleanTagName(name);
  const taken = existing.some((t) => t.name === clean);
  const ok = clean && !taken;
  const submit = () => {
    if (!ok) return;
    onCreate({ name: clean, emoji: cleanEmoji(emoji) });
    setName("");
  };
  return (
    <section className="glass rounded-2xl p-5">
      <p className="eyebrow mb-3">New tag</p>
      <div className="flex flex-wrap items-center gap-2">
        <EmojiField value={emoji} onChange={setEmoji} big />
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          placeholder="Tag name, e.g. waifu or trade-bait"
          className="h-11 min-w-64 flex-1 rounded-xl border border-white/[0.08] bg-black/30 px-3.5 text-sm text-white placeholder:text-slate-600 focus:border-ice/50 focus:outline-none"
        />
        <button type="button" disabled={!ok} onClick={submit} className="btn-flame inline-flex h-11 items-center gap-2 rounded-xl px-5 text-sm font-semibold text-white disabled:opacity-40">
          <Icon name="tag" size={15} /> Create
        </button>
      </div>
      <div className="mt-3 flex flex-wrap gap-1">
        {QUICK_EMOJI.map((e) => (
          <button
            key={e}
            type="button"
            onClick={() => (setEmoji(e), sfx.tick())}
            className={`grid h-8 w-8 place-items-center rounded-lg text-lg transition-colors ${emoji === e ? "bg-ice/15 ring-1 ring-ice/50" : "hover:bg-white/[0.06]"}`}
          >
            {e}
          </button>
        ))}
      </div>
      <p className="mt-3 text-xs text-slate-500">
        {taken ? (
          <span className="text-amber-300">You already have a tag called {clean}.</span>
        ) : clean ? (
          <>
            Will create: <span className="font-mono text-slate-300">{tagCreateLine({ name: clean, emoji: cleanEmoji(emoji), createdAt: 0 })}</span>
          </>
        ) : (
          "One word: letters, digits, - and _. Spaces become -."
        )}
      </p>
    </section>
  );
}

type TagView = "gallery" | "grid" | "list";
type TagSort = "added" | "name" | "series" | "score" | "print" | "wish" | "quality";
const SORTS: { value: TagSort; label: string }[] = [
  { value: "added", label: "Recently added" },
  { value: "name", label: "Name" },
  { value: "series", label: "Series" },
  { value: "score", label: "Score" },
  { value: "print", label: "Print number" },
  { value: "wish", label: "Wishlists" },
  { value: "quality", label: "Quality" },
];

function sortCards(list: CardView[], by: TagSort, desc: boolean, addedOrder: Map<string, number>) {
  const cmp: Record<TagSort, (a: CardView, b: CardView) => number> = {
    added: (a, b) => (addedOrder.get(a.code) ?? 0) - (addedOrder.get(b.code) ?? 0),
    name: (a, b) => a.character.localeCompare(b.character),
    series: (a, b) => a.series.localeCompare(b.series) || a.character.localeCompare(b.character),
    score: (a, b) => a.score - b.score,
    print: (a, b) => a.number - b.number,
    wish: (a, b) => a.wishlists - b.wishlists,
    quality: (a, b) => a.quality - b.quality,
  };
  const out = [...list].sort(cmp[by]);
  return desc ? out.reverse() : out;
}

/** Copies one card's k!tag command. */
function CardCopy({ text, compact }: { text: string; compact?: boolean }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async (e) => {
        e.stopPropagation();
        await navigator.clipboard.writeText(text);
        sfx.copy();
        setDone(true);
        setTimeout(() => setDone(false), 1100);
      }}
      title={`Copy: ${text}`}
      aria-label={`Copy ${text}`}
      className={`inline-flex shrink-0 items-center justify-center gap-1 rounded-full transition-colors ${compact ? "h-7 w-7" : "h-7 px-2.5 text-[11px] font-semibold"} ${
        done ? "bg-keep/90 text-slate-950" : "btn-glass text-slate-300 hover:text-white"
      }`}
    >
      <Icon name={done ? "check" : "copy"} size={13} />
      {!compact && (done ? "Copied" : "k!tag")}
    </button>
  );
}

function TagRow({ tag, cards, open, onToggle }: { tag: AppTag; cards: CardView[]; open: boolean; onToggle: () => void }) {
  const { store, updateTag, deleteTag, setCards } = useTags();
  const { open: openDetails } = useCardDetails();
  const isBurn = tag.name === rules.exportTags.burn;
  const addedOrder = useMemo(() => new Map(Object.keys(store.cards).map((code, i) => [code, i])), [store.cards]);
  const [view, setView] = useLocalPref<TagView>(`tagView:${tag.name}`, "grid");
  const [sort, setSort] = useLocalPref<TagSort>(`tagSort:${tag.name}`, "added");
  const [dir, setDir] = useLocalPref<"asc" | "desc">(`tagSortDir:${tag.name}`, "desc");
  const tagged = useMemo(
    () => sortCards(cards.filter((c) => store.cards[c.code] === tag.name), sort, dir === "desc", addedOrder),
    [cards, store, tag.name, sort, dir, addedOrder],
  );
  const lines = useMemo(() => tagLines(store, tag.name, cards, rules.codesPerCommand, rules.codeSeparator), [store, tag.name, cards]);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(tag.name);
  const [emoji, setEmoji] = useState(tag.emoji);
  const [confirmDel, setConfirmDel] = useState(false);
  const [showLines, setShowLines] = useState(false);
  // The dot on "Copy k!tag lines" goes away once you copy (or click it), until the lines change.
  const { seen, dismiss } = useDotSeen();
  const dotKey = `tag:${tag.name}`;
  const dotSig = lines.join("|");
  const clearDot = () => lines.length > 0 && dismiss(dotKey, dotSig);
  // Burn tag: cards you decided Burn (protected ones never) that aren't in it yet.
  const burnMissing = useMemo(
    () => (isBurn ? cards.filter((c) => c.decision?.choice === "burn" && !c.protected && store.cards[c.code] !== tag.name) : []),
    [isBurn, cards, store, tag.name],
  );
  const burnReplaces = burnMissing.filter((c) => store.cards[c.code]).length;
  const ids = tagged.map((x) => x.code);
  const line = (c: CardView) => `k!tag ${tag.name} ${c.code}`;
  const inKaruta = (c: CardView) => c.tag === tag.name;

  return (
    <section className="glass rounded-2xl">
      <div className="flex flex-wrap items-center gap-3 px-5 py-3.5">
        <button type="button" onClick={onToggle} className="flex min-w-0 flex-1 items-center gap-3 text-left">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/[0.08] bg-black/30 text-xl">{tag.emoji || "🏷️"}</span>
          <span className="min-w-0">
            <span className="flex items-center gap-2">
              <span className="truncate text-base font-semibold text-white">{tag.name}</span>
              {isBurn && <span className="rounded-full border border-burn/40 bg-burn/10 px-1.5 text-[10px] font-medium uppercase tracking-wider text-burn">Export tag</span>}
            </span>
            <span className="text-xs text-slate-500">
              {fmt(tagged.length)} card{tagged.length === 1 ? "" : "s"} · {lines.length} k!tag line{lines.length === 1 ? "" : "s"} to paste
              {burnMissing.length > 0 && <span className="text-burn"> · {burnMissing.length} Burn pick{burnMissing.length === 1 ? "" : "s"} not in it</span>}
            </span>
          </span>
          <Icon name="chevron" size={16} className={`ml-2 text-slate-500 transition-transform ${open ? "rotate-90" : ""}`} />
        </button>
        <CmdChip text={tagCreateLine(tag)} title="Create this tag in Karuta (once)" />
        <span className="relative" onClickCapture={clearDot}>
          <CopyButton text={lines.join("\n")} label="Copy k!tag lines" disabledLabel="Nothing to tag" />
          <ChangeDot show={lines.length > 0 && !seen(dotKey, dotSig)} title={`${lines.length} line${lines.length === 1 ? "" : "s"} not pasted in Karuta yet`} />
        </span>
      </div>

      {open && (
        <div className="border-t border-white/[0.06] px-5 py-4">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            {editing ? (
              <>
                <EmojiField value={emoji} onChange={setEmoji} />
                <input value={name} onChange={(e) => setName(e.target.value)} disabled={isBurn} className="h-8 w-48 rounded-lg border border-white/[0.08] bg-black/30 px-2 font-mono text-sm text-white focus:outline-none disabled:opacity-50" />
                <button
                  type="button"
                  disabled={!cleanTagName(name)}
                  onClick={() => {
                    updateTag(tag.name, { name: isBurn ? tag.name : cleanTagName(name), emoji: cleanEmoji(emoji) });
                    setEditing(false);
                    sfx.success();
                  }}
                  className="btn-flame h-8 rounded-full px-3 text-xs font-semibold text-white disabled:opacity-40"
                >
                  Save
                </button>
                <button type="button" onClick={() => setEditing(false)} className="text-xs text-slate-400 hover:text-white">
                  Cancel
                </button>
                <span className="text-[11px] text-slate-500">
                  {isBurn ? "The burn tag keeps its name (the Export tab uses it). " : "Renaming in Karuta: k!tagrename. "}Changing emoji: k!tagemoji.
                </span>
              </>
            ) : (
              <>
                <button type="button" onClick={() => setEditing(true)} className="btn-glass h-8 rounded-full px-3 text-xs text-slate-200">
                  {isBurn ? "Emoji" : "Rename / emoji"}
                </button>
                {isBurn ? null : confirmDel ? (
                  <>
                    <span className="text-xs text-burn">Delete {tag.name} and untag its {tagged.length} cards in the app?</span>
                    <button type="button" onClick={() => (deleteTag(tag.name), sfx.remove())} className="h-8 rounded-full bg-burn/90 px-3 text-xs font-semibold text-slate-950">
                      Delete
                    </button>
                    <button type="button" onClick={() => setConfirmDel(false)} className="text-xs text-slate-400 hover:text-white">
                      Keep
                    </button>
                  </>
                ) : (
                  <button type="button" onClick={() => setConfirmDel(true)} className="text-xs text-slate-500 hover:text-burn">
                    Delete tag
                  </button>
                )}
                <span className="ml-auto flex flex-wrap items-center gap-2">
                  <Segmented<TagView>
                    value={view}
                    onChange={setView}
                    options={[
                      { value: "gallery", label: <><Icon name="binder" size={13} />Gallery</> },
                      { value: "grid", label: <><Icon name="cards" size={13} />Grid</> },
                      { value: "list", label: <><Icon name="columns" size={13} />List</> },
                    ]}
                  />
                  <label className="inline-flex h-9 items-center gap-1 rounded-full border border-white/[0.08] bg-black/25 pl-3 pr-1 text-xs text-slate-400">
                    Sort
                    <select value={sort} onChange={(e) => (setSort(e.target.value as TagSort), sfx.tick())} className="h-7 bg-transparent pr-1 text-xs text-slate-200 focus:outline-none">
                      {SORTS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => (setDir(dir === "desc" ? "asc" : "desc"), sfx.tick())}
                      title={dir === "desc" ? "Descending (click for ascending)" : "Ascending (click for descending)"}
                      className="grid h-7 w-7 place-items-center rounded-full text-slate-300 hover:bg-white/[0.06] hover:text-white"
                    >
                      {dir === "desc" ? "↓" : "↑"}
                    </button>
                  </label>
                </span>
              </>
            )}
          </div>

          {isBurn && burnMissing.length > 0 && (
            <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-burn/30 bg-burn/[0.07] px-4 py-2.5 text-sm text-slate-200">
              <span>
                {burnMissing.length} card{burnMissing.length === 1 ? "" : "s"} you marked Burn {burnMissing.length === 1 ? "isn't" : "aren't"} in this tag yet
                {burnReplaces > 0 && <span className="text-slate-400"> ({burnReplaces} would leave another tag)</span>}. Protected cards are never added.
              </span>
              <button type="button" onClick={() => (setCards(burnMissing.map((c) => c.code), tag.name), sfx.assign())} className="ml-auto h-8 rounded-full bg-burn/90 px-3 text-xs font-semibold text-slate-950">
                Add {burnMissing.length}
              </button>
            </div>
          )}

          <AddCards tag={tag} cards={cards} />

          {lines.length > 0 && (
            <div className="mt-4">
              <button type="button" onClick={() => (setShowLines((v) => !v), sfx.tick())} className="mb-2 inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white">
                <Icon name="chevron" size={13} className={`transition-transform ${showLines ? "rotate-90" : ""}`} />
                {showLines ? "Hide" : "Show"} the {lines.length} k!tag line{lines.length === 1 ? "" : "s"}, each with its own copy button
              </button>
              {showLines && (
                <div onClickCapture={(e) => (e.target as HTMLElement).closest("button") && clearDot()}>
                  <CopyLines lines={lines} />
                </div>
              )}
            </div>
          )}

          {tagged.length > 0 && view === "gallery" && (
            <ul className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-4">
              {tagged.map((c) => (
                <li key={c.code} className="group/card relative flex flex-col items-center gap-2 rounded-2xl border border-white/[0.05] bg-black/20 p-3 transition-colors hover:border-ice/30">
                  <button type="button" onClick={() => openDetails(c.code, ids)} className="w-full" title="Open details">
                    <CardArt code={c.code} character={c.character} series={c.series} frame={c.frame} size="md" className="!w-full transition-transform group-hover/card:-translate-y-0.5" />
                  </button>
                  <div className="w-full min-w-0 text-center">
                    <p className="truncate text-sm font-medium text-white">{c.character}</p>
                    <p className="truncate text-[11px] text-slate-500">{c.series}</p>
                    <p className="mt-0.5 font-mono text-[10.5px] text-slate-500">{c.code}{inKaruta(c) ? " · in Karuta" : ""}</p>
                  </div>
                  <div className="absolute right-2 top-2 flex gap-1 opacity-0 transition-opacity group-hover/card:opacity-100 focus-within:opacity-100">
                    <CardCopy text={line(c)} compact />
                    <button type="button" onClick={() => (setCards([c.code], null), sfx.remove())} className="grid h-7 w-7 place-items-center rounded-full bg-black/60 text-slate-300 hover:text-burn" title="Remove tag" aria-label="Remove tag">
                      <Icon name="close" size={13} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {tagged.length > 0 && view === "grid" && (
            <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {tagged.map((c) => (
                <li key={c.code} className="flex items-center gap-2.5 rounded-xl border border-white/[0.06] bg-black/20 px-2.5 py-2">
                  <CardArt code={c.code} character={c.character} series={c.series} frame={c.frame} size="xs" />
                  <button type="button" onClick={() => openDetails(c.code, ids)} className="min-w-0 flex-1 text-left">
                    <span className="block truncate text-sm text-white hover:text-ice">{c.character}</span>
                    <span className="block truncate font-mono text-[11px] text-slate-500">
                      {c.code}
                      {inKaruta(c) ? " · tagged in Karuta" : ""}
                    </span>
                  </button>
                  <CardCopy text={line(c)} compact />
                  <button type="button" onClick={() => (setCards([c.code], null), sfx.remove())} className="shrink-0 rounded-full px-1.5 text-slate-500 hover:text-burn" title="Remove tag" aria-label="Remove tag">
                    <Icon name="close" size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {tagged.length > 0 && view === "list" && (
            <div className="mt-4 overflow-hidden rounded-xl border border-white/[0.06]">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/[0.06] bg-black/20">
                    <th className="eyebrow py-2 pl-3 text-left font-normal">Card</th>
                    <th className="eyebrow px-3 py-2 text-right font-normal">Score</th>
                    <th className="eyebrow px-3 py-2 text-right font-normal">Print</th>
                    <th className="eyebrow px-3 py-2 text-left font-normal">Quality</th>
                    <th className="eyebrow px-3 py-2 text-right font-normal">Wish</th>
                    <th className="eyebrow px-3 py-2 text-left font-normal">Code</th>
                    <th className="w-24" />
                  </tr>
                </thead>
                <tbody>
                  {tagged.map((c) => (
                    <tr key={c.code} className="border-b border-white/[0.04] last:border-0 hover:bg-white/[0.025]">
                      <td className="py-2 pl-3">
                        <button type="button" onClick={() => openDetails(c.code, ids)} className="flex min-w-0 items-center gap-3 text-left">
                          <CardArt code={c.code} character={c.character} series={c.series} frame={c.frame} size="xs" />
                          <span className="min-w-0">
                            <span className="block truncate text-white hover:text-ice">{c.character}</span>
                            <span className="block truncate text-xs text-slate-500">{c.series}</span>
                          </span>
                        </button>
                      </td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums text-white">{c.score}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-slate-300">#{fmt(c.number)}</td>
                      <td className="px-3 py-2"><Stars q={c.quality} size={11} /></td>
                      <td className="px-3 py-2 text-right tabular-nums text-slate-300">{fmt(c.wishlists)}</td>
                      <td className="px-3 py-2 font-mono text-xs text-slate-500">{c.code}{inKaruta(c) ? " ✓" : ""}</td>
                      <td className="py-2 pr-3">
                        <span className="flex items-center justify-end gap-1">
                          <CardCopy text={line(c)} />
                          <button type="button" onClick={() => (setCards([c.code], null), sfx.remove())} className="rounded-full px-1.5 text-slate-500 hover:text-burn" title="Remove tag" aria-label="Remove tag">
                            <Icon name="close" size={14} />
                          </button>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/** Find cards by name, series or code (or paste a list of codes) and tag them. */
function AddCards({ tag, cards }: { tag: AppTag; cards: CardView[] }) {
  const { store, setCards } = useTags();
  const { settings } = useSettings();
  const [q, setQ] = useState("");
  const index = useMemo(() => new Map(cards.map((c) => [c.code, buildIndex(c, settings.aliases)])), [cards, settings.aliases]);
  const pasted = parseCodes(q).filter((code) => index.has(code));
  const results = useMemo(() => {
    if (q.trim().length < 2) return [];
    return cards.filter((c) => store.cards[c.code] !== tag.name && (c.code === q.trim().toLowerCase() || matches(index.get(c.code)!, q))).slice(0, 12);
  }, [q, cards, index, store, tag.name]);
  const add = (codes: string[]) => {
    setCards(codes, tag.name);
    sfx.assign();
  };
  return (
    <div>
      <label className="flex h-9 items-center gap-2 rounded-full border border-white/[0.08] bg-black/25 px-3 focus-within:border-ice/50">
        <Icon name="search" size={15} className="text-slate-500" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={`Add cards to ${tag.name}: search a name or series, or paste codes`}
          className="w-full bg-transparent text-sm placeholder:text-slate-600 focus:outline-none"
        />
      </label>
      {pasted.length > 1 && (
        <button type="button" onClick={() => (add(pasted), setQ(""))} className="btn-glass mt-2 h-8 rounded-full px-3 text-xs text-slate-200">
          Tag {pasted.length} pasted codes
        </button>
      )}
      {results.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {results.map((c) => (
            <li key={c.code}>
              <button
                type="button"
                onClick={() => add([c.code])}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-black/30 px-2.5 py-1 text-xs text-slate-200 hover:border-ice/40"
                title={store.cards[c.code] ? `Now tagged ${store.cards[c.code]}; this replaces it` : "Add"}
              >
                <span className="text-ice">+</span> {c.character} <span className="font-mono text-slate-500">{c.code}</span>
                {store.cards[c.code] && <span className="text-amber-300">({store.cards[c.code]})</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
