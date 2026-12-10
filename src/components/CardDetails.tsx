"use client";
import { wikiLabel } from "@/lib/art/wikis";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { rules } from "@/rules";
import type { CardView, Choice } from "@/lib/collection";
import { sfx } from "@/lib/sfx";
import { CardArt, useArt } from "./art";
import { CardInspect } from "./CardInspect";
import { Icon } from "./icons";
import { useCollection } from "./useCollection";
import { BucketBadge, CardMarks, DecisionButtons, Effort, Grade, Segmented, SeriesName, Stars, Tag, WorkerTag, fmt } from "./ui";
import { WORKER_STATS } from "@/lib/workers";
import { normalize } from "@/lib/art/match";
import { useSettings } from "./useSettings";
import { AppTagPill, useTags } from "./useTags";
import Link from "next/link";

/** open(code, list): list is the cards around it (e.g. the table's current order), for ← → in the drawer. */
const DetailsContext = createContext<{ open: (code: string, list?: string[]) => void }>({ open: () => {} });
export const useCardDetails = () => useContext(DetailsContext);

/** Holds which card is open and renders the drawer over every screen. */
export function DetailsProvider({ children }: { children: React.ReactNode }) {
  const [code, setCode] = useState<string | null>(null);
  const [list, setList] = useState<string[] | null>(null);
  const open = useCallback((c: string, l?: string[]) => {
    setCode(c);
    setList(l && l.includes(c) ? [...l] : null);
    sfx.open();
  }, []);
  const close = useCallback(() => {
    setCode(null);
    sfx.close();
  }, []);
  const value = useMemo(() => ({ open }), [open]);
  return (
    <DetailsContext.Provider value={value}>
      {children}
      <Drawer code={code} list={list} onStep={setCode} onClose={close} />
    </DetailsContext.Provider>
  );
}

function Drawer({ code, list, onStep, onClose }: { code: string | null; list: string[] | null; onStep: (code: string) => void; onClose: () => void }) {
  const { data, decide } = useCollection();
  const { settings } = useSettings();
  const card = data?.cards.find((c) => c.code === code) ?? null;
  const shown = !!card;
  // The cards ← → move through: the list it was opened from, else the whole collection. Ones no longer in the ksheet are skipped.
  const order = useMemo(() => {
    const have = new Set(data?.cards.map((c) => c.code) ?? []);
    return (list ?? data?.cards.map((c) => c.code) ?? []).filter((c) => have.has(c));
  }, [list, data]);
  const pos = code ? order.indexOf(code) : -1;
  const step = useCallback(
    (d: number) => {
      if (pos < 0 || order.length < 2) return;
      sfx.tick();
      onStep(order[(pos + d + order.length) % order.length]);
    },
    [pos, order, onStep],
  );

  useEffect(() => {
    if (!shown) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onClose();
      // Leave typing, the held-card view and other key owners alone.
      const t = e.target instanceof Element ? e.target : null;
      if (t?.closest("input, textarea, select, [contenteditable=true]") || document.querySelector(".held-stage")) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key.toLowerCase() === "d") {
        // D opens details everywhere, so a second D closes them (like Space flipping a card back).
        if (!e.repeat) onClose();
      } else if (e.key === "ArrowRight" || e.key === "ArrowDown") step(1);
      else if (e.key === "ArrowLeft" || e.key === "ArrowUp") step(-1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shown, onClose, step]);

  return (
    <div className={`fixed inset-0 z-50 ${shown ? "" : "pointer-events-none"}`} aria-hidden={!shown} data-drawer-open={shown}>
      <div onClick={onClose} className={`absolute inset-0 bg-black/50 backdrop-blur-[2px] transition-opacity duration-200 ${shown ? "opacity-100" : "opacity-0"}`} />
      <aside
        role="dialog"
        aria-label="Card details"
        style={{ width: settings.drawerWidth }}
        className={`glass absolute inset-y-0 right-0 flex max-w-[94vw] flex-col rounded-none border-y-0 border-r-0 bg-(--t-panel)/95 transition-transform duration-300 ease-out ${
          shown ? "translate-x-0" : "translate-x-full"
        }`}
      >
        {card && (
          <Details
            key={card.code}
            card={card}
            onClose={onClose}
            nav={order.length > 1 && pos >= 0 ? { pos, count: order.length, step } : null}
            onDecide={(c, note) => decide(card.code, c, note)}
            duplicates={data!.cards.filter((x) => x.code !== card.code && x.character === card.character && x.series === card.series)}
          />
        )}
      </aside>
    </div>
  );
}

function Details({
  card,
  onClose,
  nav,
  onDecide,
  duplicates,
}: {
  card: CardView;
  onClose: () => void;
  nav: { pos: number; count: number; step: (d: number) => void } | null;
  onDecide: (c: Choice | null, note?: string) => void;
  duplicates: CardView[];
}) {
  const [note, setNote] = useState(card.decision?.note ?? "");
  const [picker, setPicker] = useState(false);
  const { info, cardImage } = useArt(card.character, card.series, card.code);
  // Where your own image goes: this card only (the real Karuta card, frame included) or every copy of the character.
  const [scope, setScope] = useState<ArtScope>(card.frame || card.dyeCode ? "card" : "character");
  const setArt = useArtSetter(card);
  const [dragging, setDragging] = useState(false);
  const [dropMsg, setDropMsg] = useState<string | null>(null);
  const dropOn = async (e: React.DragEvent, to: ArtScope) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    const input = droppedImage(e.dataTransfer);
    if (!input) return setDropMsg("That wasn't an image or an image link.");
    setScope(to);
    setDropMsg(await setArt(input, to));
  };
  const { favorite } = useCollection();
  const { settings } = useSettings();
  const big = settings.drawerWidth >= 700;
  const artRef = useRef<HTMLDivElement>(null);
  const [held, setHeld] = useState(false);
  const w = rules.weights as Record<string, number>;
  const labels: Record<string, string> = { print: "Low print", wishlists: "Wishlists", quality: "Quality", burnValue: "Burn value", edition: "Edition" };

  return (
    <>
      {/* Close sits on the left: the desktop window's own buttons cover the top-right corner. */}
      <div className="drag flex h-10 shrink-0 items-center gap-3 pl-4 pr-40">
        <button type="button" onClick={onClose} className="no-drag inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs text-slate-300 hover:bg-white/[0.06] hover:text-white" title="Close (Esc)">
          <Icon name="chevron" size={14} /> Close <kbd>Esc</kbd>
        </button>
        <span className="eyebrow">Card details · {card.code}</span>
        {nav && (
          <span className="no-drag ml-auto inline-flex items-center gap-1">
            <button type="button" onClick={() => nav.step(-1)} className="grid h-7 w-7 place-items-center rounded-full text-slate-400 hover:bg-white/[0.06] hover:text-white" title="Previous card (←)" aria-label="Previous card">
              <Icon name="chevron" size={14} className="rotate-180" />
            </button>
            <span className="font-mono text-[11px] tabular-nums text-slate-500">
              {nav.pos + 1} / {nav.count}
            </span>
            <button type="button" onClick={() => nav.step(1)} className="grid h-7 w-7 place-items-center rounded-full text-slate-400 hover:bg-white/[0.06] hover:text-white" title="Next card (→)" aria-label="Next card">
              <Icon name="chevron" size={14} />
            </button>
            <span className="ml-1 hidden text-[10.5px] text-slate-600 xl:inline">
              <kbd>←</kbd> <kbd>→</kbd>
            </span>
          </span>
        )}
      </div>

      <div className={`min-h-0 flex-1 overflow-y-auto pb-8 ${big ? "px-8" : "px-6"}`}>
        <div className="flex gap-6">
          <div className={`shrink-0 ${big ? "w-56" : "w-40"}`}>
            <div
              className="relative"
              onDragEnter={(e) => hasDragImage(e.dataTransfer) && (e.preventDefault(), setDragging(true))}
              onDragOver={(e) => hasDragImage(e.dataTransfer) && e.preventDefault()}
              onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setDragging(false)}
              onDrop={(e) => dropOn(e, scope)}
              title="Drag an image or image link here"
            >
              <div
                ref={artRef}
                role="button"
                tabIndex={0}
                onClick={() => setHeld(true)}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setHeld(true))}
                className="drawer-art group relative cursor-zoom-in"
                title="Click to take the card out and flip it · drag an image here to change the art"
              >
                <CardArt code={card.code} character={card.character} series={card.series} frame={card.frame} size={big ? "lg" : "md"} />
                <span className="pointer-events-none absolute inset-x-0 bottom-2 mx-auto w-fit rounded-full bg-black/65 px-2.5 py-1 text-[10.5px] text-slate-200 opacity-0 transition-opacity group-hover:opacity-100">
                  Inspect
                </span>
              </div>
              {held && <CardInspect card={card} origin={artRef.current} onClose={() => setHeld(false)} detailsBehind />}
              {dragging && (
                <div className="absolute inset-0 z-10 flex flex-col gap-1 rounded-2xl bg-black/70 p-1.5 text-center text-[11px] font-medium backdrop-blur-sm">
                  <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => dropOn(e, "card")} className="grid flex-1 place-items-center rounded-xl border-2 border-dashed border-violet-300/70 px-2 text-violet-100 hover:bg-violet-300/15">
                    <div>
                      This card only
                      <span className="block text-[10px] font-normal text-violet-200/70">real Karuta card, frame included</span>
                    </div>
                  </div>
                  <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => dropOn(e, "character")} className="grid flex-1 place-items-center rounded-xl border-2 border-dashed border-ice/70 px-2 text-ice hover:bg-ice/15">
                    <div>
                      Every {card.character}
                      <span className="block text-[10px] font-normal text-ice/70">all copies share it</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
            {dropMsg && <p className="mt-1 text-[10.5px] text-burn">{dropMsg}</p>}
            <button
              type="button"
              onClick={() => {
                setPicker((p) => !p);
                sfx.tick();
              }}
              className="btn-glass mt-2 w-full rounded-full py-1.5 text-xs text-slate-200"
            >
              {picker ? "Hide art options" : "Change art"}
            </button>
            {cardImage ? (
              <p className="mt-1.5 text-[10.5px] leading-snug text-violet-200/80">This card&apos;s own Karuta image</p>
            ) : info && (
              <p className="mt-1.5 text-[10.5px] leading-snug text-slate-500">
                {info.status === "manual" ? "Picked by you" : info.status === "found" ? (info.matched?.endsWith(" wiki") ? "Wiki match" : "AniList match") : info.status === "low" ? "Possible match, see below" : info.status === "none" ? "No art found" : "Lookup failed"}
                {info.matched && info.status !== "none" ? `: ${info.matched}` : ""}
              </p>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="mb-2 flex flex-wrap gap-1.5">
              {card.isNew && <Tag tone="ice">new</Tag>}
              <WorkerTag effort={card.workerEffort} />
              {card.tag && <Tag tone="violet">#{card.tag}</Tag>}
              <AppTagPill code={card.code} />
              {card.alias && <Tag>alias {card.alias}</Tag>}
            </div>
            <div className="flex items-start justify-between gap-3">
              <h2 className={`font-semibold leading-tight tracking-tight text-white ${big ? "text-[34px]" : "text-[28px]"}`}>{card.character}</h2>
              <CardMarks size={18} protectedBy={card.protectedBy} favorite={card.favorite} onFavorite={(on) => favorite("card", card.code, on)} />
            </div>
            <p className="flex items-center gap-2 font-serif text-lg text-slate-400">
              <SeriesName series={card.series} favorite={card.favoriteSeries} />
              <button
                type="button"
                onClick={() => favorite("series", card.series, !card.favoriteSeries)}
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-sans text-[11px] transition-colors ${
                  card.favoriteSeries ? "border-amber-300/40 bg-amber-300/10 text-amber-200" : "border-white/10 text-slate-500 hover:text-amber-200"
                }`}
                title="Favorite every card from this series (protects them from burn exports)"
              >
                <Icon name="star" size={11} filled={card.favoriteSeries} /> {card.favoriteSeries ? "Favorite series" : "Favorite series?"}
              </button>
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="rounded-lg border border-white/10 bg-black/30 px-2.5 py-1 font-mono text-sm tracking-wide text-white select-all">{card.code}</span>
              <CopyChip text={card.code} label="Copy code" />
              <CopyChip text={`k!view ${card.code}`} label="Copy k!view" />
            </div>
            <div className="mt-4 flex items-end gap-3">
              <span className="text-5xl font-semibold leading-none tabular-nums text-white">{card.score}</span>
              <div className="pb-1">
                <BucketBadge bucket={card.bucket} />
              </div>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">{card.reason}</p>
          </div>
        </div>

        {info?.status === "low" && !picker && <Suggestion card={card} />}
        {picker && <ArtPicker card={card} scope={scope} setScope={setScope} onDone={() => setPicker(false)} />}

        <Section title="Decision">
          <div className="flex flex-wrap items-center gap-3">
            <DecisionButtons value={card.decision?.choice ?? null} onChange={(c) => onDecide(c, note)} />
            <TagPicker code={card.code} />
          </div>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            onBlur={() => card.decision && note !== card.decision.note && onDecide(card.decision.choice, note)}
            placeholder="Note (saved with the decision)"
            rows={2}
            className="mt-3 w-full resize-none rounded-xl border border-white/[0.08] bg-black/25 px-3.5 py-2.5 text-sm placeholder:text-slate-600 focus:border-ice/50 focus:outline-none"
          />
        </Section>

        <Section title="Card">
          <Grid
            items={[
              ["Print", `#${fmt(card.number)}`],
              ["Edition", card.edition],
              ["Quality", <Stars key="q" q={card.quality} size={14} />],
              ["Wishlists", fmt(card.wishlists)],
              ["Burn value", fmt(card.burnValue)],
              ["Obtained", new Date(card.obtainedTimestamp).toLocaleDateString()],
              ["Drop quality", <Stars key="dq" q={card.dropQuality} size={14} />],
              ["Fights", card.fights],
            ]}
          />
        </Section>

        <Section title="Why this score">
          <div className="space-y-2">
            {Object.entries(card.parts).map(([k, v]) => (
              <div key={k} className="flex items-center gap-3 text-sm">
                <span className="w-24 text-slate-400">{labels[k] ?? k}</span>
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                  <div className="h-full rounded-full bg-ice/80" style={{ width: `${(v / (w[k] || 1)) * 100}%` }} />
                </div>
                <span className="w-20 whitespace-nowrap text-right font-mono text-xs tabular-nums text-slate-300">
                  {v.toFixed(1)} / {w[k]}
                </span>
              </div>
            ))}
          </div>
          {card.protectedBy.length > 0 && <p className="mt-3 text-xs text-violet-300">Protected from burn exports: {card.protectedBy.join(", ")}</p>}
        </Section>

        <Section title="Cosmetics">
          <Grid
            items={[
              ["Frame", card.frame || "—"],
              ["Dye", card.dyeName || card.dyeCode || "—"],
              ["Morphed", card.morphed ? "Yes" : "No"],
              ["Trimmed", card.trimmed ? "Yes" : "No"],
            ]}
          />
        </Section>

        <Section title="Worker">
          <Grid
            items={[
              ["Effort", <Effort key="e" value={card.workerEffort} />],
              ...WORKER_STATS.map((k) => [k[0].toUpperCase() + k.slice(1), <Grade key={k} g={card.workerGrades[k] ?? ""} />] as [string, React.ReactNode]),
            ]}
          />
        </Section>

        {duplicates.length > 0 && (
          <Section title={`Other copies (${duplicates.length})`}>
            <ul className="space-y-1.5 text-sm">
              {duplicates.map((d) => (
                <li key={d.code} className="flex justify-between rounded-lg border border-white/[0.06] px-3 py-1.5">
                  <span className="text-slate-300">
                    ed{d.edition} #{fmt(d.number)} · <Stars q={d.quality} size={11} />
                  </span>
                  <span className="font-mono text-xs text-slate-500">{d.code}</span>
                </li>
              ))}
            </ul>
          </Section>
        )}
      </div>
    </>
  );
}

/** Pick the card's app tag (Tags tab). */
function TagPicker({ code }: { code: string }) {
  const { store, setCards, tagOf } = useTags();
  const cur = tagOf(code);
  if (!store.tags.length)
    return (
      <Link href="/tags" className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-ice">
        <Icon name="tag" size={13} /> Make a tag
      </Link>
    );
  return (
    <label className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/[0.08] bg-black/30 pl-3 pr-1 text-xs text-slate-300 focus-within:border-ice/50" title="App tag (Tags tab)">
      {/* The selected option already shows the tag's emoji; the icon only stands in when there's no tag. */}
      {!cur && <Icon name="tag" size={13} className="text-slate-500" />}
      <select
        value={cur?.name ?? ""}
        onChange={(e) => {
          setCards([code], e.target.value || null);
          if (e.target.value) sfx.assign();
          else sfx.clear();
        }}
        className="h-7 rounded-full bg-transparent pr-1 text-xs text-slate-200 focus:outline-none"
      >
        <option value="">No tag</option>
        {store.tags.map((t) => (
          <option key={t.name} value={t.name}>
            {t.emoji} {t.name}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Small copy button that turns into a check for a moment. */
function CopyChip({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        sfx.copy();
        setDone(true);
        setTimeout(() => setDone(false), 1200);
      }}
      title={text}
      className={`inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs transition-colors ${done ? "bg-keep/90 text-slate-950" : "btn-glass text-slate-200"}`}
    >
      <Icon name={done ? "check" : "copy"} size={13} />
      {done ? "Copied" : label}
    </button>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <p className="eyebrow mb-2.5">{title}</p>
      {children}
    </section>
  );
}

function Grid({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-4 gap-2">
      {items.map(([k, v]) => (
        <div key={k} className="rounded-xl border border-white/[0.06] bg-black/20 px-3 py-2">
          <dt className="eyebrow text-[9.5px]!">{k}</dt>
          <dd className={`mt-0.5 text-sm font-semibold tabular-nums text-white ${typeof v === "object" ? "" : "truncate"}`}>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** An unsure AniList match: usually the right name from the wrong show, so you confirm it. */
function Suggestion({ card }: { card: CardView }) {
  const { info, suggestion, refresh } = useArt(card.character, card.series);
  const [busy, setBusy] = useState(false);
  async function act(action: "confirm" | "none") {
    setBusy(true);
    const res = await fetch("/api/art", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, code: card.code }) });
    setBusy(false);
    if (!res.ok) return sfx.error();
    if (action === "confirm") sfx.success();
    else sfx.clear();
    await refresh();
  }
  if (!suggestion) return null;
  return (
    <div className="mt-5 flex items-center gap-4 rounded-2xl border border-review/30 bg-review/[0.05] p-3">
      {/* eslint-disable-next-line @next/next/no-img-element -- cached suggestion image */}
      <img src={suggestion} alt="" className="aspect-[2/3] w-14 rounded-lg object-cover" />
      <div className="min-w-0 flex-1">
        <p className="eyebrow text-review!">Possible art match</p>
        <p className="mt-0.5 truncate text-sm text-white">{info?.matched}</p>
        <p className="text-xs text-slate-400">Same name, but the show didn&apos;t match. Is this the right character?</p>
      </div>
      <div className="flex shrink-0 flex-col gap-1.5">
        <button type="button" disabled={busy} onClick={() => act("confirm")} className="btn-flame rounded-full px-3 py-1 text-xs font-semibold text-white">
          Use it
        </button>
        <button type="button" disabled={busy} onClick={() => act("none")} className="btn-glass rounded-full px-3 py-1 text-xs text-slate-300">
          Not it
        </button>
      </div>
    </div>
  );
}

/** One pickable image from AniList or a Fandom wiki. */
interface Pick {
  key: string;
  name: string;
  image: string | null;
  sub: string;
  anilistId?: number;
}
type Source = "anilist" | "fandom";

/** Fix wrong or missing art: pick an AniList or Fandom wiki match, paste a link, upload/paste an image, or reset. */
function ArtPicker({ card, scope, setScope, onDone }: { card: CardView; scope: ArtScope; setScope: (s: ArtScope) => void; onDone: () => void }) {
  const { refresh, cardImage } = useArt(card.character, card.series, card.code);
  const setArt = useArtSetter(card);
  const [over, setOver] = useState(false);
  async function applyOwn(input: File | string) {
    setBusy(true);
    setMsg(null);
    const err = await setArt(input, scope);
    setBusy(false);
    if (err) return setMsg(err);
    onDone();
  }
  const { settings, update } = useSettings();
  const seriesKey = normalize(card.series);
  const [source, setSource] = useState<Source>("anilist");
  const [q, setQ] = useState(card.character);
  const [wiki, setWiki] = useState(settings.wikis[seriesKey] ?? "");
  const [usedWiki, setUsedWiki] = useState<string | null>(null);
  const [results, setResults] = useState<Pick[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [url, setUrl] = useState("");

  // Only the latest search may show results (a slow AniList answer must not overwrite a Fandom one).
  const latest = useRef(0);
  const search = useCallback(
    async (src: Source, query: string, wikiName?: string) => {
      const ticket = ++latest.current;
      setBusy(true);
      setMsg(null);
      setResults(null);
      const p = new URLSearchParams({ code: card.code, q: query });
      if (src === "fandom") {
        p.set("source", "fandom");
        if (wikiName) p.set("wiki", wikiName);
      }
      const res = await fetch(`/api/art/candidates?${p}`);
      const body = await res.json();
      if (ticket !== latest.current) return;
      setBusy(false);
      if (!res.ok) return setMsg(body.error);
      if (src === "fandom") {
        setUsedWiki(body.wiki);
        if (body.wiki && !wikiName) setWiki(body.wiki);
        setResults(
          (body.candidates as { name: string; image: string; wiki: string }[]).map((c) => ({ key: c.image, name: c.name, image: c.image, sub: `${c.wiki} wiki` })),
        );
      } else {
        setResults(
          (body.candidates as { id: number; name: string; image: string | null; media: string[] }[]).map((c) => ({
            key: String(c.id),
            name: c.name,
            image: c.image,
            sub: c.media[0] ?? "—",
            anilistId: c.id,
          })),
        );
      }
    },
    [card.code],
  );

  useEffect(() => {
    search(source, card.character, source === "fandom" ? settings.wikis[seriesKey] : undefined);
  }, [search, source, card.character]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Remember this series' wiki, then look for the series' other missing art there too. */
  async function rememberWiki(w: string) {
    if (settings.wikis[seriesKey] !== w) {
      const wikis = { ...settings.wikis, [seriesKey]: w };
      update({ wikis });
      await fetch("/api/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ wikis }) });
    }
    await fetch("/api/art", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "fandomRetry", series: card.series }) });
  }

  function choose(r: Pick) {
    if (!r.image) return;
    if (source === "fandom" && usedWiki) {
      void post({ action: "choose", url: r.image, label: `${r.name} · ${r.sub}` }).then((ok) => {
        if (ok) void rememberWiki(usedWiki);
      });
    } else {
      void post({ action: "choose", url: r.image, anilistId: r.anilistId, label: `${r.name}${r.sub !== "—" ? ` · ${r.sub}` : ""}` });
    }
  }

  async function post(body: object) {
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/art", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: card.code, ...body }) });
    const out = await res.json();
    setBusy(false);
    if (!res.ok) {
      sfx.error();
      setMsg(out.error);
      return false;
    }
    sfx.success();
    await refresh();
    onDone();
    return true;
  }

  const upload = (file: File) => applyOwn(file);

  return (
    <div
      className={`mt-5 rounded-2xl border p-4 transition-colors ${over ? "border-ice/70 bg-ice/[0.08]" : "border-ice/25 bg-ice/[0.03]"}`}
      onPaste={(e) => {
        const f = [...e.clipboardData.files].find((x) => x.type.startsWith("image/"));
        if (f) {
          e.preventDefault();
          upload(f);
        }
      }}
      onDragEnter={(e) => hasDragImage(e.dataTransfer) && (e.preventDefault(), setOver(true))}
      onDragOver={(e) => hasDragImage(e.dataTransfer) && e.preventDefault()}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const input = droppedImage(e.dataTransfer);
        if (input) void applyOwn(input);
        else setMsg("That wasn't an image or an image link.");
      }}
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <Segmented
          value={source}
          onChange={setSource}
          options={[
            { value: "anilist", label: "AniList" },
            { value: "fandom", label: <>Wiki <span className="text-[10px] text-slate-500">games</span></> },
          ]}
        />
        <span className="eyebrow">{busy ? "searching…" : source === "fandom" && usedWiki ? wikiLabel(usedWiki) : ""}</span>
      </div>
      <form
        className="mb-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          search(source, q, source === "fandom" ? wiki : undefined);
        }}
      >
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Character name" className="h-8 flex-1 rounded-full border border-white/[0.08] bg-black/30 px-3 text-sm focus:border-ice/50 focus:outline-none" />
        {source === "fandom" && (
          <input
            value={wiki}
            onChange={(e) => setWiki(e.target.value)}
            placeholder="wiki, e.g. genshin-impact or jojowiki.com"
            title="The part before .fandom.com, a link from the wiki, or jojowiki.com / iopwiki.com"
            className="h-8 w-48 rounded-full border border-white/[0.08] bg-black/30 px-3 font-mono text-xs placeholder:font-sans placeholder:text-slate-600 focus:border-ice/50 focus:outline-none"
          />
        )}
        <button type="submit" className="btn-glass inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs">
          <Icon name="search" size={13} /> Search
        </button>
      </form>
      {source === "fandom" && !busy && results && !usedWiki && (
        <p className="mb-3 text-xs text-slate-500">
          Couldn&apos;t find a wiki for “{card.series}”. Type its name (the part before .fandom.com) and search.
        </p>
      )}
      {results && results.length === 0 && (source === "anilist" || usedWiki) && (
        <p className="mb-3 text-xs text-slate-500">
          Nothing for “{q}”{source === "fandom" ? ` on ${usedWiki}` : " on AniList"}.{" "}
          {source === "anilist" ? (
            <button type="button" className="text-ice hover:underline" onClick={() => setSource("fandom")}>
              Try the wiki
            </button>
          ) : (
            "Try another spelling"
          )}
          , or use a link or your own image below.
        </p>
      )}
      {results && results.length > 0 && (
        <div className="mb-4 grid grid-cols-4 gap-2">
          {results.map((r) => (
            <button
              key={r.key}
              type="button"
              disabled={!r.image || busy}
              onClick={() => choose(r)}
              className="group overflow-hidden rounded-xl border border-white/[0.08] text-left transition-colors hover:border-ice/60 disabled:opacity-40"
              title={`${r.name} · ${r.sub}`}
            >
              {r.image ? (
                // eslint-disable-next-line @next/next/no-img-element -- remote thumbnails, shown only while picking
                <img src={r.image} alt={r.name} referrerPolicy="no-referrer" className="aspect-[2/3] w-full bg-black/30 object-cover transition-transform duration-300 group-hover:scale-105" />
              ) : (
                <div className="aspect-[2/3] w-full bg-white/5" />
              )}
              <div className="p-1.5">
                <p className="truncate text-[11px] font-medium text-white">{r.name}</p>
                <p className="truncate text-[10px] text-slate-500">{r.sub}</p>
              </div>
            </button>
          ))}
        </div>
      )}
      {source === "fandom" && (
        <p className="-mt-2 mb-4 text-[11px] text-slate-500">Picking an image here also remembers this wiki for {card.series} and looks up its other cards with missing art.</p>
      )}

      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="eyebrow">Or use your own</p>
        <Segmented
          value={scope}
          onChange={setScope}
          options={[
            { value: "character", label: <>Every {card.character}</> },
            { value: "card", label: <>This card only <span className="text-[10px] text-slate-500">Karuta card + frame</span></> },
          ]}
        />
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (url.trim()) void applyOwn(url.trim());
        }}
      >
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="Paste an image link…"
          className="h-8 flex-1 rounded-full border border-white/[0.08] bg-black/30 px-3 text-sm placeholder:text-slate-600 focus:border-ice/50 focus:outline-none"
        />
        <button type="submit" className="btn-glass h-8 rounded-full px-3 text-xs">
          Use link
        </button>
        <label className="btn-glass inline-flex h-8 cursor-pointer items-center rounded-full px-3 text-xs">
          Upload
          <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        </label>
      </form>
      <p className="mt-2 text-[11px] text-slate-500">
        Drag an image or image link onto this box or onto the card, or copy one and press Ctrl+V.{" "}
        {scope === "card" ? (
          <>For the real card, run <span className="font-mono text-slate-300">k!view {card.code}</span> in Discord and drag (or copy) the card image here.</>
        ) : (
          <>It replaces the art for every copy of {card.character}.</>
        )}
      </p>
      {cardImage && (
        <button type="button" onClick={() => post({ action: "clearCardImage" })} className="mt-2 text-xs text-violet-200 hover:text-white">
          Remove this card&apos;s own image (back to the character art)
        </button>
      )}

      <div className="mt-4 flex gap-3 text-xs">
        <button type="button" onClick={() => post({ action: "reset" })} className="text-slate-400 hover:text-white">
          Reset to automatic
        </button>
        <button type="button" onClick={() => post({ action: "none" })} className="text-slate-400 hover:text-white">
          Use placeholder
        </button>
      </div>
      {msg && <p className="mt-3 text-xs text-burn">{msg}</p>}
    </div>
  );
}

export type ArtScope = "character" | "card";

/** True while dragging something that could be an image (a file, or a link from a browser or Discord). */
export function hasDragImage(dt: DataTransfer) {
  return [...dt.types].some((t) => t === "Files" || t === "text/uri-list" || t === "text/html" || t === "text/plain");
}

/** The dropped image file, or the image link inside a dropped link or <img>. */
export function droppedImage(dt: DataTransfer): File | string | null {
  const file = [...dt.files].find((f) => f.type.startsWith("image/"));
  if (file) return file;
  const html = dt.getData("text/html");
  const fromHtml = html.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1];
  const link = (fromHtml || dt.getData("text/uri-list").split(/\r?\n/).find((l) => l && !l.startsWith("#")) || dt.getData("text/plain")).trim();
  return /^https?:\/\//i.test(link) ? link.replace(/&amp;/g, "&") : null;
}

/** Save your own image (file or link) for this card only or for every copy of the character. Returns an error message, or null. */
export function useArtSetter(card: CardView) {
  const { refresh } = useArt(card.character, card.series, card.code);
  return useCallback(
    async (input: File | string, scope: ArtScope): Promise<string | null> => {
      let res: Response;
      if (typeof input === "string") {
        res = await fetch("/api/art", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: card.code, action: scope === "card" ? "cardImage" : "choose", url: input, label: "image link" }),
        });
      } else {
        const fd = new FormData();
        fd.append("code", card.code);
        fd.append("scope", scope);
        fd.append("file", input);
        res = await fetch("/api/art/upload", { method: "POST", body: fd });
      }
      const out = await res.json().catch(() => ({}));
      if (!res.ok) {
        sfx.error();
        return out.error ?? "Could not use that image.";
      }
      sfx.success();
      await refresh();
      return null;
    },
    [card.code, refresh],
  );
}
