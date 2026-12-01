"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { rules } from "@/rules";
import type { CardView } from "@/lib/collection";
import { sfx } from "@/lib/sfx";
import { CardArt, useArt } from "./art";
import { Icon } from "./icons";
import { useCollection } from "./useCollection";
import { BucketBadge, CardMarks, DecisionButtons, Tag, fmt } from "./ui";
import { useSettings } from "./useSettings";

const DetailsContext = createContext<{ open: (code: string) => void }>({ open: () => {} });
export const useCardDetails = () => useContext(DetailsContext);

/** Holds which card is open and renders the drawer over every screen. */
export function DetailsProvider({ children }: { children: React.ReactNode }) {
  const [code, setCode] = useState<string | null>(null);
  const open = useCallback((c: string) => {
    setCode(c);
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
      <Drawer code={code} onClose={close} />
    </DetailsContext.Provider>
  );
}

function Drawer({ code, onClose }: { code: string | null; onClose: () => void }) {
  const { data, decide } = useCollection();
  const { settings } = useSettings();
  const card = data?.cards.find((c) => c.code === code) ?? null;
  const shown = !!card;

  useEffect(() => {
    if (!shown) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shown, onClose]);

  return (
    <div className={`fixed inset-0 z-50 ${shown ? "" : "pointer-events-none"}`} aria-hidden={!shown} data-drawer-open={shown}>
      <div onClick={onClose} className={`absolute inset-0 bg-black/50 backdrop-blur-[2px] transition-opacity duration-200 ${shown ? "opacity-100" : "opacity-0"}`} />
      <aside
        role="dialog"
        aria-label="Card details"
        style={{ width: settings.drawerWidth }}
        className={`glass absolute inset-y-0 right-0 flex max-w-[94vw] flex-col rounded-none border-y-0 border-r-0 bg-[#080d18]/95 transition-transform duration-300 ease-out ${
          shown ? "translate-x-0" : "translate-x-full"
        }`}
      >
        {card && <Details key={card.code} card={card} onClose={onClose} onDecide={(c, note) => decide(card.code, c, note)} duplicates={data!.cards.filter((x) => x.code !== card.code && x.character === card.character && x.series === card.series)} />}
      </aside>
    </div>
  );
}

function Details({
  card,
  onClose,
  onDecide,
  duplicates,
}: {
  card: CardView;
  onClose: () => void;
  onDecide: (c: "keep" | "use" | "burn" | null, note?: string) => void;
  duplicates: CardView[];
}) {
  const [note, setNote] = useState(card.decision?.note ?? "");
  const [picker, setPicker] = useState(false);
  const { info } = useArt(card.character, card.series);
  const { favorite } = useCollection();
  const { settings } = useSettings();
  const big = settings.drawerWidth >= 700;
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
      </div>

      <div className={`min-h-0 flex-1 overflow-y-auto pb-8 ${big ? "px-8" : "px-6"}`}>
        <div className="flex gap-6">
          <div className={`shrink-0 ${big ? "w-56" : "w-40"}`}>
            <CardArt character={card.character} series={card.series} frame={card.frame} size={big ? "lg" : "md"} />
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
            {info && (
              <p className="mt-1.5 text-[10.5px] leading-snug text-slate-500">
                {info.status === "manual" ? "Picked by you" : info.status === "found" ? "AniList match" : info.status === "low" ? "Possible match, see below" : info.status === "none" ? "No art found" : "Lookup failed"}
                {info.matched && info.status !== "none" ? `: ${info.matched}` : ""}
              </p>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="mb-2 flex flex-wrap gap-1.5">
              {card.isNew && <Tag tone="ice">new</Tag>}
              {card.tag && <Tag tone="violet">#{card.tag}</Tag>}
              {card.alias && <Tag>alias {card.alias}</Tag>}
            </div>
            <div className="flex items-start justify-between gap-3">
              <h2 className={`font-semibold leading-tight tracking-tight text-white ${big ? "text-[34px]" : "text-[28px]"}`}>{card.character}</h2>
              <CardMarks size={18} protectedBy={card.protectedBy} favorite={card.favorite} onFavorite={(on) => favorite("card", card.code, on)} />
            </div>
            <p className="flex items-center gap-2 font-serif text-lg text-slate-400">
              {card.series}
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
        {picker && <ArtPicker card={card} onDone={() => setPicker(false)} />}

        <Section title="Decision">
          <DecisionButtons value={card.decision?.choice ?? null} onChange={(c) => onDecide(c, note)} />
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
              ["Quality", `${card.quality} / 4`],
              ["Wishlists", fmt(card.wishlists)],
              ["Burn value", fmt(card.burnValue)],
              ["Obtained", new Date(card.obtainedTimestamp).toLocaleDateString()],
              ["Drop quality", card.dropQuality],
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
          <Grid items={[["Effort", card.workerEffort], ...Object.entries(card.workerGrades).map(([k, v]) => [k[0].toUpperCase() + k.slice(1), v || "—"] as [string, string])]} />
        </Section>

        {duplicates.length > 0 && (
          <Section title={`Other copies (${duplicates.length})`}>
            <ul className="space-y-1.5 text-sm">
              {duplicates.map((d) => (
                <li key={d.code} className="flex justify-between rounded-lg border border-white/[0.06] px-3 py-1.5">
                  <span className="text-slate-300">
                    ed{d.edition} #{fmt(d.number)} · Q{d.quality}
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

function Grid({ items }: { items: [string, string | number][] }) {
  return (
    <dl className="grid grid-cols-4 gap-2">
      {items.map(([k, v]) => (
        <div key={k} className="rounded-xl border border-white/[0.06] bg-black/20 px-3 py-2">
          <dt className="eyebrow text-[9.5px]!">{k}</dt>
          <dd className="mt-0.5 truncate text-sm font-semibold tabular-nums text-white">{v}</dd>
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

interface Candidate {
  id: number;
  name: string;
  image: string | null;
  media: string[];
  score: number;
}

/** Fix wrong or missing art: pick an AniList match, paste a link, upload/paste an image, or reset. */
function ArtPicker({ card, onDone }: { card: CardView; onDone: () => void }) {
  const { refresh } = useArt(card.character, card.series);
  const [q, setQ] = useState(card.character);
  const [results, setResults] = useState<Candidate[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [url, setUrl] = useState("");

  const search = useCallback(
    async (query: string) => {
      setBusy(true);
      setMsg(null);
      const res = await fetch(`/api/art/candidates?code=${encodeURIComponent(card.code)}&q=${encodeURIComponent(query)}`);
      const body = await res.json();
      setBusy(false);
      if (!res.ok) return setMsg(body.error);
      setResults(body.candidates);
    },
    [card.code],
  );

  useEffect(() => {
    search(card.character);
  }, [search, card.character]);

  async function post(body: object) {
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/art", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: card.code, ...body }) });
    const out = await res.json();
    setBusy(false);
    if (!res.ok) {
      sfx.error();
      return setMsg(out.error);
    }
    sfx.success();
    await refresh();
    onDone();
  }

  async function upload(file: File) {
    setBusy(true);
    const fd = new FormData();
    fd.append("code", card.code);
    fd.append("file", file);
    const res = await fetch("/api/art/upload", { method: "POST", body: fd });
    const out = await res.json();
    setBusy(false);
    if (!res.ok) {
      sfx.error();
      return setMsg(out.error);
    }
    sfx.success();
    await refresh();
    onDone();
  }

  return (
    <div
      className="mt-5 rounded-2xl border border-ice/25 bg-ice/[0.03] p-4"
      onPaste={(e) => {
        const f = [...e.clipboardData.files].find((x) => x.type.startsWith("image/"));
        if (f) {
          e.preventDefault();
          upload(f);
        }
      }}
    >
      <p className="eyebrow mb-2">AniList matches {busy && "· searching…"}</p>
      <form
        className="mb-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          search(q);
        }}
      >
        <input value={q} onChange={(e) => setQ(e.target.value)} className="h-8 flex-1 rounded-full border border-white/[0.08] bg-black/30 px-3 text-sm focus:border-ice/50 focus:outline-none" />
        <button type="submit" className="btn-glass inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs">
          <Icon name="search" size={13} /> Search
        </button>
      </form>
      {results && results.length === 0 && <p className="mb-3 text-xs text-slate-500">No AniList characters for “{q}”. Try another spelling, or use a link or your own image below.</p>}
      {results && results.length > 0 && (
        <div className="mb-4 grid grid-cols-4 gap-2">
          {results.map((r) => (
            <button
              key={r.id}
              type="button"
              disabled={!r.image || busy}
              onClick={() => r.image && post({ action: "choose", url: r.image, anilistId: r.id, label: `${r.name}${r.media[0] ? ` · ${r.media[0]}` : ""}` })}
              className="group overflow-hidden rounded-xl border border-white/[0.08] text-left transition-colors hover:border-ice/60 disabled:opacity-40"
              title={r.media.join(" · ")}
            >
              {r.image ? (
                // eslint-disable-next-line @next/next/no-img-element -- AniList thumbnails, shown only while picking
                <img src={r.image} alt={r.name} className="aspect-[2/3] w-full object-cover" />
              ) : (
                <div className="aspect-[2/3] w-full bg-white/5" />
              )}
              <div className="p-1.5">
                <p className="truncate text-[11px] font-medium text-white">{r.name}</p>
                <p className="truncate text-[10px] text-slate-500">{r.media[0] ?? "—"}</p>
              </div>
            </button>
          ))}
        </div>
      )}

      <p className="eyebrow mb-2">Or use your own</p>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (url.trim()) post({ action: "choose", url: url.trim(), label: "image link" });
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
      <p className="mt-2 text-[11px] text-slate-500">Tip: copy an image (e.g. a k!view screenshot) and press Ctrl+V here.</p>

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
