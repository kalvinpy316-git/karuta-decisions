"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { Choice } from "@/lib/collection";
import type { Bucket } from "@/lib/scoring";
import { Icon } from "./icons";
import { sfx } from "@/lib/sfx";
import { effortGrade, isGrade, isWorker } from "@/lib/workers";

export const fmt = (n: number) => n.toLocaleString("en-US");

/** A worker letter grade, colour-coded: S shines gold, A green, B blue, C lilac, D orange, F red. */
export function Grade({ g, className = "" }: { g: string; className?: string }) {
  const v = (g || "").trim().toUpperCase();
  const cls = isGrade(v) ? `grade-${v}` : "grade-none";
  return (
    <span className={`grade ${cls} ${className}`} title={v ? `Grade ${v}` : "No grade"}>
      {v || "—"}
    </span>
  );
}

/** Worker effort number, coloured by its tier (src/rules.ts effortTiers). */
export function Effort({ value, className = "" }: { value: number; className?: string }) {
  const g = effortGrade(value);
  return (
    <span className={`grade grade-${g} tabular-nums ${className}`} title={`Effort ${value} · tier ${g}`}>
      {value}
    </span>
  );
}

/** Tag for a card good enough to work (effort ≥ rules.workerEffortAtLeast), tinted by tier. */
export function WorkerTag({ effort, quiet }: { effort: number; quiet?: boolean }) {
  if (!isWorker(effort)) return null;
  const g = effortGrade(effort);
  const tint: Record<string, string> = {
    S: "border-amber-300/50 bg-amber-300/10",
    A: "border-keep/40 bg-keep/10",
    B: "border-use/40 bg-use/10",
  };
  return (
    <span
      title={`Potential worker: effort ${effort} (tier ${g}). See the Workers tab.`}
      className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-px font-mono text-[10px] uppercase tracking-wider ${tint[g] ?? "border-white/10"}`}
    >
      <span className="text-slate-300">worker</span>
      <Grade g={g} className={quiet ? "quiet" : ""} />
    </span>
  );
}

/** Series name; gold when the series is a favorite. */
/** Link to a series' own page (works for names with slashes, like Fate/Grand Order). */
export const seriesHref = (series: string) => `/series?name=${encodeURIComponent(series)}`;

/** A series name that opens the series page when clicked. */
export function SeriesName({ series, favorite, className = "" }: { series: string; favorite: boolean; className?: string }) {
  return (
    <Link
      href={seriesHref(series)}
      onClick={(e) => {
        e.stopPropagation();
        sfx.tick();
      }}
      onDoubleClick={(e) => e.stopPropagation()}
      className={`decoration-white/30 underline-offset-2 hover:underline ${favorite ? "series-gold" : ""} ${className}`}
      title={`${series}${favorite ? " · favorite series" : ""} (open series)`}
    >
      {series}
    </Link>
  );
}

const BUCKET: Record<Bucket, { label: string; dot: string; text: string }> = {
  keep: { label: "Keep", dot: "bg-keep shadow-[0_0_8px_var(--color-keep)]", text: "text-keep" },
  review: { label: "Review", dot: "bg-review shadow-[0_0_8px_var(--color-review)]", text: "text-review" },
  burn: { label: "Burn?", dot: "bg-burn shadow-[0_0_8px_var(--color-burn)]", text: "text-burn" },
};

export function BucketBadge({ bucket }: { bucket: Bucket }) {
  const b = BUCKET[bucket];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 text-xs font-medium ${b.text}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${b.dot}`} />
      {b.label}
    </span>
  );
}

export function Tag({ children, tone = "slate" }: { children: React.ReactNode; tone?: "slate" | "ice" | "violet" }) {
  const t = {
    slate: "border-white/10 text-slate-300",
    ice: "border-ice/30 bg-ice/10 text-ice",
    violet: "border-violet-400/30 bg-violet-400/10 text-violet-300",
  }[tone];
  return <span className={`inline-block rounded-full border px-1.5 py-px font-mono text-[10px] uppercase tracking-wider ${t}`}>{children}</span>;
}

/** Page heading: mono eyebrow, title with one serif-italic accent word, optional subtitle. */
export function PageHeader({
  eyebrow,
  title,
  accent,
  subtitle,
  right,
}: {
  eyebrow: string;
  title: string;
  accent: string;
  subtitle?: React.ReactNode;
  right?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="eyebrow mb-2">{eyebrow}</p>
        <h1 className="text-[34px] font-semibold leading-none tracking-tight text-white">
          {title} <span className="font-serif text-[40px] font-normal text-ice">{accent}</span>
        </h1>
        {subtitle && <p className="mt-2 text-sm text-slate-400">{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}

const CHOICE: Record<Choice, { label: string; key: string; on: string }> = {
  keep: { label: "Keep", key: "K", on: "bg-keep/90 text-slate-950 shadow-[0_0_18px_-4px_var(--color-keep),inset_0_1px_0_rgba(255,255,255,.5)]" },
  use: { label: "Use", key: "U", on: "bg-use/90 text-slate-950 shadow-[0_0_18px_-4px_var(--color-use),inset_0_1px_0_rgba(255,255,255,.5)]" },
  trade: { label: "Trade", key: "T", on: "bg-trade/90 text-slate-950 shadow-[0_0_18px_-4px_var(--color-trade),inset_0_1px_0_rgba(255,255,255,.5)]" },
  burn: { label: "Burn", key: "B", on: "bg-burn/90 text-slate-950 shadow-[0_0_18px_-4px_var(--color-burn),inset_0_1px_0_rgba(255,255,255,.5)]" },
};

/** Tactile segmented Keep / Use / Trade / Burn. Clicking the active choice clears it. */
export function DecisionButtons({
  value,
  onChange,
  size = "sm",
  showKeys,
  compact,
}: {
  value: Choice | null;
  onChange: (c: Choice | null) => void;
  size?: "sm" | "lg";
  showKeys?: boolean;
  /** One letter per button (K U T B), for narrow windows. */
  compact?: boolean;
}) {
  const pad = size === "lg" ? "h-11 min-w-24 px-5 text-sm" : compact ? "h-7 w-7 text-xs" : "h-7 px-2.5 text-xs";
  return (
    <div className="inline-flex gap-1 rounded-full border border-white/[0.08] bg-black/30 p-1 shadow-[inset_0_2px_6px_rgba(0,0,0,.5)]">
      {(Object.keys(CHOICE) as Choice[]).map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onChange(value === c ? null : c)}
          title={value === c ? "Click again to clear" : `${CHOICE[c].label} (${CHOICE[c].key})`}
          className={`${pad} inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-all active:translate-y-px ${
            value === c ? CHOICE[c].on : "text-slate-400 hover:bg-white/[0.06] hover:text-white"
          }`}
        >
          {compact ? CHOICE[c].key : CHOICE[c].label}
          {showKeys && <kbd className={value === c ? "border-black/20 bg-black/10 text-slate-900" : ""}>{CHOICE[c].key}</kbd>}
        </button>
      ))}
    </div>
  );
}

/**
 * Status icons next to a card's decision:
 * shield = protected (our guidelines recommend keeping it; never in burn exports),
 * star = your favorite card (click to toggle), small star on the series line = favorite series.
 */
export function CardMarks({
  protectedBy,
  favorite,
  onFavorite,
  size = 16,
}: {
  protectedBy: string[];
  favorite: boolean;
  onFavorite: (on: boolean) => void;
  size?: number;
}) {
  return (
    <span className="inline-flex items-center gap-1">
      <span
        title={protectedBy.length ? `Protected: our guidelines recommend keeping this card (${protectedBy.join(", ")}). It never goes in a burn export.` : "Not protected"}
        className={`grid h-7 w-7 place-items-center rounded-full ${protectedBy.length ? "bg-violet-400/10 text-violet-300" : "text-white/10"}`}
      >
        <Icon name="shield" size={size} filled={protectedBy.length > 0} />
      </span>
      <button
        type="button"
        onClick={() => onFavorite(!favorite)}
        title={favorite ? "Favorite (click to remove)" : "Add to favorites"}
        className={`grid h-7 w-7 place-items-center rounded-full transition-colors ${
          favorite ? "bg-amber-300/10 text-amber-300" : "text-slate-600 hover:bg-white/[0.06] hover:text-amber-200"
        }`}
      >
        <Icon name="star" size={size} filled={favorite} />
      </button>
    </span>
  );
}

/** Small star to favorite a whole series. */
export function SeriesStar({ on, onToggle, size = 12 }: { on: boolean; onToggle: (on: boolean) => void; size?: number }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onToggle(!on);
      }}
      title={on ? "Favorite series (click to remove)" : "Favorite this whole series"}
      className={`inline-grid place-items-center rounded transition-colors ${on ? "text-amber-300" : "text-slate-600 opacity-0 group-hover/row:opacity-100 hover:text-amber-200"}`}
    >
      <Icon name="star" size={size} filled={on} />
    </button>
  );
}

/** Copy button that morphs into a check when done. */
export function CopyButton({
  text,
  label = "Copy",
  primary,
  disabledLabel,
}: {
  text: string;
  label?: string;
  primary?: boolean;
  disabledLabel?: string;
}) {
  const [done, setDone] = useState(false);
  const disabled = !text;
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        sfx.copy();
        setDone(true);
        setTimeout(() => setDone(false), 1400);
      }}
      className={`inline-flex h-9 items-center justify-center gap-2 overflow-hidden rounded-full text-sm font-semibold text-white transition-all duration-300 disabled:cursor-not-allowed disabled:opacity-40 ${
        done ? "w-9 bg-keep/90 px-0 text-slate-950" : `px-4 ${primary ? "btn-flame" : "btn-glass"}`
      }`}
    >
      {done ? <Icon name="check" size={18} /> : <><Icon name="copy" size={15} />{disabled && disabledLabel ? disabledLabel : label}</>}
    </button>
  );
}

/** Pill segmented control. */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: React.ReactNode }[];
}) {
  return (
    <div className="inline-flex gap-0.5 rounded-full border border-white/[0.08] bg-black/25 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => {
            if (o.value !== value) sfx.tick();
            onChange(o.value);
          }}
          className={`inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors ${
            value === o.value ? "bg-white/[0.1] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]" : "text-slate-400 hover:text-slate-100"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => {
        sfx.tick();
        onChange(!checked);
      }}
      className="inline-flex items-center gap-2 text-xs text-slate-300">
      <span className={`relative h-5 w-9 rounded-full border transition-colors ${checked ? "border-flame/60 bg-flame" : "border-white/10 bg-white/[0.06]"}`}>
        <span
          className={`absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full bg-white shadow transition-all ${checked ? "left-[18px]" : "left-[2px] opacity-70"}`}
        />
      </span>
      {label}
    </button>
  );
}

/** A number tile. With onClick it is a button (e.g. show those cards in the table); active outlines it. */
export function Stat({ label, value, tone, onClick, active, hint }: { label: string; value: number; tone?: Bucket | "ice"; onClick?: () => void; active?: boolean; hint?: string }) {
  const color = tone === "ice" ? "text-ice" : tone ? BUCKET[tone].text : "text-white";
  const body = (
    <>
      <p className="eyebrow flex items-center gap-1.5">
        {tone && tone !== "ice" && <span className={`h-1.5 w-1.5 rounded-full ${BUCKET[tone].dot}`} />}
        {label}
        {onClick && <Icon name="chevron" size={11} className={`ml-auto transition-transform ${active ? "rotate-90 text-ice" : "opacity-0 group-hover/stat:opacity-100"}`} />}
      </p>
      <p className={`mt-1 text-[28px] font-semibold leading-none tabular-nums tracking-tight ${color}`}>{fmt(value)}</p>
    </>
  );
  if (onClick)
    return (
      <button
        type="button"
        onClick={() => (sfx.tick(), onClick())}
        title={hint}
        className={`glass group/stat rounded-2xl px-4 py-3 text-left transition-colors hover:border-ice/40 ${active ? "border-ice/50! bg-ice/[0.05]" : ""}`}
      >
        {body}
      </button>
    );
  return (
    <div className="glass rounded-2xl px-4 py-3">
      <p className="eyebrow flex items-center gap-1.5">
        {tone && tone !== "ice" && <span className={`h-1.5 w-1.5 rounded-full ${BUCKET[tone].dot}`} />}
        {label}
      </p>
      <p className={`mt-1 text-[28px] font-semibold leading-none tabular-nums tracking-tight ${color}`}>{fmt(value)}</p>
    </div>
  );
}

/** Card quality (0–4) as stars. `size` is the star height in px. */
export function Stars({ q, size = 12, className = "" }: { q: number; size?: number; className?: string }) {
  return (
    <span className={`inline-flex gap-px align-middle ${className}`} title={`Quality ${q} of 4`} aria-label={`Quality ${q} of 4`}>
      {[1, 2, 3, 4].map((n) => (
        <svg key={n} viewBox="0 0 20 20" width={size} height={size} className={n <= q ? "text-amber-300 drop-shadow-[0_0_4px_rgba(252,211,77,.55)]" : "text-white/[0.12]"} aria-hidden>
          <path fill="currentColor" d="M10 1.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.6 7.7l5.8-.8z" />
        </svg>
      ))}
    </span>
  );
}

/**
 * Commands one per line, each with its own copy button. A copied line is marked done (until the text changes),
 * so you can work down the list pasting one message at a time.
 */
export function CopyLines({ lines, className = "", maxHeight = 320 }: { lines: string[]; className?: string; maxHeight?: number }) {
  const [done, setDone] = useState<Set<number>>(new Set());
  const [flash, setFlash] = useState<number | null>(null);
  const key = lines.join("\n");
  useEffect(() => setDone(new Set()), [key]);
  if (!lines.length) return null;
  const copy = async (i: number) => {
    await navigator.clipboard.writeText(lines[i]);
    sfx.copy();
    setDone((d) => new Set(d).add(i));
    setFlash(i);
    setTimeout(() => setFlash((f) => (f === i ? null : f)), 900);
  };
  return (
    <div className={`overflow-auto rounded-xl border border-white/[0.06] bg-black/40 p-1.5 ${className}`} style={{ maxHeight }}>
      <ol className="space-y-0.5">
        {lines.map((l, i) => (
          <li key={i} className={`group/line flex items-center gap-2 rounded-lg px-2 py-1 transition-colors hover:bg-white/[0.04] ${done.has(i) ? "opacity-55" : ""}`}>
            <span className="w-5 shrink-0 text-right font-mono text-[10px] tabular-nums text-slate-600">{i + 1}</span>
            <code className={`min-w-0 flex-1 truncate font-mono text-xs leading-relaxed text-slate-300 ${done.has(i) ? "line-through decoration-slate-600" : ""}`} title={l}>
              {l}
            </code>
            <button
              type="button"
              onClick={() => copy(i)}
              title="Copy this line"
              aria-label={`Copy line ${i + 1}`}
              className={`grid h-7 shrink-0 place-items-center rounded-full px-2 text-[11px] font-semibold transition-all ${
                flash === i ? "bg-keep/90 text-slate-950" : done.has(i) ? "text-keep hover:bg-white/[0.06]" : "btn-glass text-slate-200"
              }`}
            >
              {flash === i ? <Icon name="check" size={14} /> : done.has(i) ? <Icon name="check" size={14} /> : <span className="inline-flex items-center gap-1"><Icon name="copy" size={12} />Copy</span>}
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** A small glowing dot for the top-right corner of a pill or icon: "something here changed". Parent needs `relative`. */
export function ChangeDot({ show = true, title, className = "" }: { show?: boolean; title?: string; className?: string }) {
  if (!show) return null;
  return <span title={title} aria-label={title ?? "Changed"} className={`change-dot pointer-events-none absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full ${className}`} />;
}

/** A small preference kept in this browser (view mode, sort order). */
export function useLocalPref<T extends string>(key: string, fallback: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(fallback);
  useEffect(() => {
    const s = localStorage.getItem(key);
    if (s) setV(s as T);
  }, [key]);
  return [
    v,
    (next: T) => {
      setV(next);
      localStorage.setItem(key, next);
    },
  ];
}

const DOT_EVENT = "dot-seen";
/**
 * Remembers which change dots you've dismissed (this browser). A dot is a key plus a signature of what it's
 * about; clicking it stores the signature, so it comes back only when that changes.
 */
export function useDotSeen() {
  const [ready, setReady] = useState(false);
  const [, bump] = useState(0);
  useEffect(() => {
    setReady(true);
    const f = () => bump((x) => x + 1);
    window.addEventListener(DOT_EVENT, f);
    return () => window.removeEventListener(DOT_EVENT, f);
  }, []);
  return {
    /** True until mounted, so the server render and the first client render agree (no dot). */
    seen: (key: string, sig: string) => !ready || localStorage.getItem(`dotSeen:${key}`) === sig,
    dismiss: (key: string, sig: string) => {
      localStorage.setItem(`dotSeen:${key}`, sig);
      window.dispatchEvent(new Event(DOT_EVENT));
    },
  };
}
