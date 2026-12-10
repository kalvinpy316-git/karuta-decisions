"use client";
import { useEffect, useState } from "react";
import { PageHeader, Stat, fmt } from "@/components/ui";
import { useCollection } from "@/components/useCollection";
import { useCardDetails } from "@/components/CardDetails";
import { CardArt } from "@/components/art";
import { markChangesSeen } from "@/components/AppShell";
import { useProfiles } from "@/components/useProfiles";
import type { ChangeCard, ChangesView, Choice, DepartureReason, GoneCard } from "@/lib/collection";

const CHOICE_TEXT: Record<Choice, string> = { keep: "text-keep", use: "text-use", trade: "text-trade", burn: "text-burn" };

const REASONS: { id: DepartureReason; label: string; on: string }[] = [
  { id: "traded", label: "Traded", on: "border-trade/60 bg-trade/15 text-trade" },
  { id: "burned", label: "Burned", on: "border-burn/60 bg-burn/15 text-burn" },
  { id: "gifted", label: "Gave away", on: "border-use/60 bg-use/15 text-use" },
  { id: "unknown", label: "Don't know", on: "border-slate-400/50 bg-white/10 text-slate-200" },
];

/** What changed between the last two ksheet imports: new cards, cards gone, and field changes. */
export default function ChangesPage() {
  const { data: collection } = useCollection();
  const [data, setData] = useState<ChangesView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { open } = useCardDetails();
  const snapId = collection?.snapshot?.id;
  const { active } = useProfiles();
  // Opening this page clears the "something changed" dots.
  useEffect(() => {
    if (active?.id && snapId !== undefined) markChangesSeen(active.id, snapId);
  }, [active?.id, snapId]);

  // Re-load whenever a new snapshot is imported.
  useEffect(() => {
    fetch("/api/changes", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`Server error ${r.status}`))))
      .then(setData)
      .catch((e) => setError(e.message));
  }, [snapId]);

  if (error) return <p className="text-burn">Could not load: {error}</p>;
  if (!data) return <p className="text-slate-500">Loading…</p>;
  if (!data.latest) return <p className="text-slate-400">Import a ksheet first.</p>;
  if (!data.previous)
    return (
      <div>
        <PageHeader eyebrow="What changed" title="Since last" accent="import" />
        <p className="text-slate-400">This profile has one import so far. After the next ksheet, this page shows what changed between the two.</p>
      </div>
    );

  const day = (t: number) => new Date(t).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const burnedAsPlanned = data.gone.filter((c) => c.decision === "burn").length;
  const explained = data.gone.filter((c) => c.departure).length;
  const toExplain = data.gone.length - explained;
  // Save a reason/note and update the list in place (no full reload).
  const setDeparture = async (code: string, reason: DepartureReason | null, note: string) => {
    const r = await fetch("/api/changes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, reason, note }) });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? `Server error ${r.status}`);
    setData((d) =>
      d && { ...d, gone: d.gone.map((g) => (g.code === code ? { ...g, departure: reason ? { reason, note, updatedAt: Date.now() } : null } : g)) },
    );
  };
  const wishUp = data.changed.filter((c) => c.changes.some((x) => x.label === "Wishlists" && x.dir > 0)).length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`Snapshot ${String(data.previous.id).padStart(2, "0")} → ${String(data.latest.id).padStart(2, "0")}`}
        title="What"
        accent="changed"
        subtitle={`${day(data.previous.importedAt)} → ${day(data.latest.importedAt)} · ${fmt(data.previous.rowCount)} → ${fmt(data.latest.rowCount)} cards`}
      />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="New cards" value={data.added.length} tone="ice" />
        <Stat label="Gone" value={data.gone.length} tone="burn" />
        <Stat label="Changed" value={data.changed.length} />
        <Stat label="Wishlists up" value={wishUp} tone="keep" />
      </div>

      <Section title="New cards" count={data.added.length} empty="No new cards since the last import.">
        {data.added.map((c) => (
          <Row key={c.code} c={c} onOpen={() => open(c.code, data.added.map((x) => x.code))} />
        ))}
      </Section>

      <Section
        title="Gone"
        count={data.gone.length}
        note={
          data.gone.length
            ? `${burnedAsPlanned} marked Burn here · ${toExplain ? `${toExplain} still to explain` : "all explained"}`
            : undefined
        }
        empty="No cards left the collection."
      >
        {data.gone.map((c) => (
          <GoneRow key={c.code} c={c} onSave={setDeparture} />
        ))}
      </Section>

      <Section title="Changed" count={data.changed.length} empty="No wishlist, quality, burn value, effort, tag, frame or dye changes.">
        {data.changed.map((c) => (
          <Row
            key={c.code}
            c={c}
            onOpen={() => open(c.code, data.changed.map((x) => x.code))}
            right={
              <span className="flex flex-wrap justify-end gap-x-3 gap-y-1 text-xs">
                {c.changes.map((x) => (
                  <span key={x.label} className="whitespace-nowrap text-slate-400">
                    {x.label}{" "}
                    <span className="tabular-nums text-slate-500">{typeof x.from === "number" ? fmt(x.from) : x.from}</span>
                    {" → "}
                    <span className={`tabular-nums font-medium ${x.dir > 0 ? "text-keep" : x.dir < 0 ? "text-burn" : "text-white"}`}>
                      {typeof x.to === "number" ? fmt(x.to) : x.to}
                      {x.dir > 0 ? " ▲" : x.dir < 0 ? " ▼" : ""}
                    </span>
                  </span>
                ))}
              </span>
            }
          />
        ))}
      </Section>
    </div>
  );
}

function Section({ title, count, note, empty, children }: { title: string; count: number; note?: string; empty: string; children: React.ReactNode }) {
  const [all, setAll] = useState(false);
  const items = Array.isArray(children) ? children : [children];
  const shown = all ? items : items.slice(0, 30);
  return (
    <section className="glass rounded-2xl">
      <header className="flex items-baseline gap-3 border-b border-white/[0.06] px-4 py-3">
        <h2 className="text-base font-semibold text-white">{title}</h2>
        <span className="font-mono text-xs text-slate-500">{fmt(count)}</span>
        {note && <span className="text-xs text-slate-400">{note}</span>}
      </header>
      {count === 0 ? (
        <p className="px-4 py-6 text-sm text-slate-500">{empty}</p>
      ) : (
        <div className="divide-y divide-white/[0.04]">
          {shown}
          {items.length > shown.length && (
            <button type="button" onClick={() => setAll(true)} className="w-full px-4 py-2.5 text-left text-xs text-ice hover:bg-white/[0.03]">
              Show all {fmt(items.length)}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

/** A gone card with "why did it leave?" buttons and a short note (who you traded with, what for…). */
function GoneRow({ c, onSave }: { c: GoneCard; onSave: (code: string, reason: DepartureReason | null, note: string) => Promise<void> }) {
  const [note, setNote] = useState(c.departure?.note ?? "");
  const [err, setErr] = useState<string | null>(null);
  const reason = c.departure?.reason ?? null;
  // Marked Burn here but not explained yet: hint that Burned is the likely answer.
  const suggested: DepartureReason | null = !reason && c.decision === "burn" ? "burned" : null;
  const save = (r: DepartureReason | null, n = note) => onSave(c.code, r, n).then(() => setErr(null), (e: Error) => setErr(e.message));

  return (
    <div className={!reason ? "border-l-2 border-review/60" : "border-l-2 border-transparent"}>
      <Row
        c={c}
        right={
          <div className="flex flex-wrap justify-end gap-1.5">
            {REASONS.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => save(reason === o.id ? null : o.id)}
                title={reason === o.id ? "Click again to clear" : suggested === o.id ? "You marked this card Burn" : undefined}
                className={`rounded-full border px-2.5 py-0.5 text-xs transition ${
                  reason === o.id
                    ? o.on
                    : suggested === o.id
                      ? "border-dashed border-burn/50 text-burn/80 hover:bg-white/[0.04]"
                      : "border-white/10 text-slate-400 hover:bg-white/[0.04] hover:text-slate-200"
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
        }
      />
      {(reason || note) && (
        <div className="flex items-center gap-2 px-4 pb-2 pl-[3.75rem]">
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            onBlur={() => note !== (c.departure?.note ?? "") && save(reason ?? "unknown", note)}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
            maxLength={500}
            placeholder={reason === "traded" ? "Traded for what / with whom? (optional)" : "Note (optional)"}
            className="w-full rounded-md border border-white/[0.06] bg-white/[0.03] px-2 py-1 text-xs text-slate-200 placeholder:text-slate-600 focus:border-ice/40 focus:outline-none"
          />
        </div>
      )}
      {err && <p className="px-4 pb-2 pl-[3.75rem] text-xs text-burn">{err}</p>}
    </div>
  );
}

function Row({ c, right, onOpen }: { c: ChangeCard; right?: React.ReactNode; onOpen?: () => void }) {
  return (
    <div
      onDoubleClick={onOpen}
      title={onOpen ? "Double-click for details" : undefined}
      className="flex items-center gap-3 px-4 py-2 hover:bg-white/[0.025]"
    >
      <CardArt character={c.character} series={c.series} frame="" size="xs" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-white">
          {c.character}
          {c.decision && <span className={`ml-2 text-[11px] font-semibold uppercase ${CHOICE_TEXT[c.decision]}`}>{c.decision}</span>}
        </p>
        <p className="truncate text-xs text-slate-500">
          {c.series} · ed{c.edition} #{fmt(c.number)} · <span className="font-mono">{c.code}</span>
        </p>
      </div>
      {right}
    </div>
  );
}
