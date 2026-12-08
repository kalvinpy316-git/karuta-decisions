"use client";
import { useMemo, useState } from "react";
import { useCollection } from "@/components/useCollection";
import { useTags } from "@/components/useTags";
import { useCardDetails } from "@/components/CardDetails";
import { CmdChip } from "@/components/JobBoard";
import { CardArt } from "@/components/art";
import { CopyButton, PageHeader, fmt } from "@/components/ui";
import { Icon } from "@/components/icons";
import { buildIndex, matches } from "@/lib/search";
import { useSettings } from "@/components/useSettings";
import { cleanEmoji, cleanTagName, parseCodes, tagCreateLine, tagLines, type AppTag } from "@/lib/tags";
import type { CardView } from "@/lib/collection";
import { rules } from "@/rules";
import { sfx } from "@/lib/sfx";

const QUICK_EMOJI = ["⭐", "🔥", "💎", "❤️", "👑", "🤝", "🗑️", "🎨", "⚔️", "💤", "📦", "🌸", "🍀", "🧪", "💰", "🛡️"];

export default function TagsPage() {
  const { data } = useCollection();
  const { store, createTag, loaded, replace } = useTags();
  const cards = useMemo(() => data?.cards ?? [], [data]);
  const [open, setOpen] = useState<string | null>(null);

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
            <CopyButton text={allLines.join("\n")} label={`Copy all commands (${allLines.length})`} disabledLabel="No commands yet" primary />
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
            .sort((a, b) => a.name.localeCompare(b.name))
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
        <input
          value={emoji}
          onChange={(e) => setEmoji(cleanEmoji(e.target.value) || e.target.value.slice(0, 2))}
          aria-label="Emoji"
          className="h-11 w-14 rounded-xl border border-white/[0.08] bg-black/30 text-center text-2xl focus:border-ice/50 focus:outline-none"
        />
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

function TagRow({ tag, cards, open, onToggle }: { tag: AppTag; cards: CardView[]; open: boolean; onToggle: () => void }) {
  const { store, updateTag, deleteTag, setCards } = useTags();
  const { open: openDetails } = useCardDetails();
  const tagged = useMemo(() => cards.filter((c) => store.cards[c.code] === tag.name), [cards, store, tag.name]);
  const lines = useMemo(() => tagLines(store, tag.name, cards, rules.codesPerCommand, rules.codeSeparator), [store, tag.name, cards]);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(tag.name);
  const [emoji, setEmoji] = useState(tag.emoji);
  const [confirmDel, setConfirmDel] = useState(false);

  return (
    <section className="glass rounded-2xl">
      <div className="flex flex-wrap items-center gap-3 px-5 py-3.5">
        <button type="button" onClick={onToggle} className="flex min-w-0 flex-1 items-center gap-3 text-left">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/[0.08] bg-black/30 text-xl">{tag.emoji || "🏷️"}</span>
          <span className="min-w-0">
            <span className="block truncate text-base font-semibold text-white">{tag.name}</span>
            <span className="text-xs text-slate-500">
              {fmt(tagged.length)} card{tagged.length === 1 ? "" : "s"} · {lines.length} k!tag line{lines.length === 1 ? "" : "s"} to paste
            </span>
          </span>
          <Icon name="chevron" size={16} className={`ml-2 text-slate-500 transition-transform ${open ? "rotate-90" : ""}`} />
        </button>
        <CmdChip text={tagCreateLine(tag)} title="Create this tag in Karuta (once)" />
        <CopyButton text={lines.join("\n")} label="Copy k!tag lines" disabledLabel="Nothing to tag" />
      </div>

      {open && (
        <div className="border-t border-white/[0.06] px-5 py-4">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            {editing ? (
              <>
                <input value={emoji} onChange={(e) => setEmoji(cleanEmoji(e.target.value) || e.target.value.slice(0, 2))} className="h-8 w-12 rounded-lg border border-white/[0.08] bg-black/30 text-center text-lg focus:outline-none" />
                <input value={name} onChange={(e) => setName(e.target.value)} className="h-8 w-48 rounded-lg border border-white/[0.08] bg-black/30 px-2 font-mono text-sm text-white focus:outline-none" />
                <button
                  type="button"
                  disabled={!cleanTagName(name)}
                  onClick={() => {
                    updateTag(tag.name, { name: cleanTagName(name), emoji: cleanEmoji(emoji) });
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
                <span className="text-[11px] text-slate-500">Renaming in Karuta: k!tagrename. Changing emoji: k!tagemoji.</span>
              </>
            ) : (
              <>
                <button type="button" onClick={() => setEditing(true)} className="btn-glass h-8 rounded-full px-3 text-xs text-slate-200">
                  Rename / emoji
                </button>
                {confirmDel ? (
                  <>
                    <span className="text-xs text-burn">Delete {tag.name} and untag its {tagged.length} cards in the app?</span>
                    <button type="button" onClick={() => (deleteTag(tag.name), sfx.clear())} className="h-8 rounded-full bg-burn/90 px-3 text-xs font-semibold text-slate-950">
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
              </>
            )}
          </div>

          <AddCards tag={tag} cards={cards} />

          {tagged.length > 0 && (
            <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {tagged.map((c) => (
                <li key={c.code} className="flex items-center gap-2.5 rounded-xl border border-white/[0.06] bg-black/20 px-2.5 py-2">
                  <CardArt code={c.code} character={c.character} series={c.series} frame={c.frame} size="xs" />
                  <button type="button" onClick={() => openDetails(c.code, tagged.map((x) => x.code))} className="min-w-0 flex-1 text-left">
                    <span className="block truncate text-sm text-white hover:text-ice">{c.character}</span>
                    <span className="block truncate font-mono text-[11px] text-slate-500">
                      {c.code}
                      {c.tag === tag.name ? " · tagged in Karuta" : ""}
                    </span>
                  </button>
                  <button type="button" onClick={() => (setCards([c.code], null), sfx.clear())} className="shrink-0 rounded-full px-1.5 text-slate-500 hover:text-burn" title="Remove tag" aria-label="Remove tag">
                    <Icon name="close" size={14} />
                  </button>
                </li>
              ))}
            </ul>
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
