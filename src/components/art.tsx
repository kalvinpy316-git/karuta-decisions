"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { artKey } from "@/lib/art/match";
import { useCollection } from "./useCollection";

export type ArtStatus = "found" | "low" | "manual" | "none" | "error";
export interface ArtInfo {
  key: string;
  status: ArtStatus;
  hasFile: boolean;
  matched: string | null;
  confidence: number | null;
  updatedAt: number;
}

interface Ctx {
  byKey: Map<string, ArtInfo>;
  pending: Set<string>;
  refresh: () => Promise<void>;
}

const ArtContext = createContext<Ctx>({ byKey: new Map(), pending: new Set(), refresh: async () => {} });

/** Loads art status, asks the server to look up anything missing, and polls while lookups run. */
export function ArtProvider({ children }: { children: React.ReactNode }) {
  const { data } = useCollection();
  const [byKey, setByKey] = useState<Map<string, ArtInfo>>(new Map());
  const [pending, setPending] = useState<Set<string>>(new Set());

  const refresh = useCallback(async () => {
    const res = await fetch("/api/art", { cache: "no-store" });
    if (!res.ok) return;
    const body = (await res.json()) as { art: ArtInfo[]; pending: string[] };
    setByKey(new Map(body.art.map((a) => [a.key, a])));
    setPending(new Set(body.pending));
  }, []);

  // When the snapshot changes, queue lookups for cards that have no art yet.
  const snapId = data?.snapshot?.id;
  useEffect(() => {
    if (!snapId) return;
    (async () => {
      await fetch("/api/art", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "resolve" }) });
      await refresh();
    })();
  }, [snapId, refresh]);

  useEffect(() => {
    if (!pending.size) return;
    const t = setTimeout(refresh, 3000);
    return () => clearTimeout(t);
  }, [pending, refresh]);

  const value = useMemo(() => ({ byKey, pending, refresh }), [byKey, pending, refresh]);
  return <ArtContext.Provider value={value}>{children}</ArtContext.Provider>;
}

export function useArt(character: string, series: string) {
  const { byKey, pending, refresh } = useContext(ArtContext);
  const key = artKey(character, series);
  const info = byKey.get(key);
  const file = info?.hasFile ? `/api/art/img?key=${encodeURIComponent(key)}&v=${info.updatedAt}` : null;
  // Unsure matches are usually the wrong character, so they're only offered as a suggestion.
  const src = info && (info.status === "found" || info.status === "manual") ? file : null;
  const suggestion = info?.status === "low" ? file : null;
  return { key, info, src, suggestion, loading: !info && (pending.has(key) || pending.size > 0), refresh };
}

export function useArtProgress() {
  const { byKey, pending } = useContext(ArtContext);
  return { pending: pending.size, resolved: byKey.size };
}

const SIZES = {
  xs: "w-9 rounded-md text-[11px]",
  sm: "w-16 rounded-lg text-base",
  md: "w-40 rounded-2xl text-3xl",
  lg: "w-56 rounded-2xl text-4xl",
};

/** Card art, or a placeholder with initials. Portrait 2:3, like a Karuta card. */
export function CardArt({
  character,
  series,
  frame,
  size = "sm",
  className = "",
}: {
  character: string;
  series: string;
  frame?: string;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const { info, src, loading } = useArt(character, series);
  const [broken, setBroken] = useState(false);
  const show = src && !broken;
  const hue = useMemo(() => [...artKey(character, series)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 360, 7), [character, series]);
  const initials = character
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

  return (
    <div
      className={`relative aspect-[2/3] shrink-0 overflow-hidden border border-white/10 shadow-[0_6px_20px_-8px_rgba(0,0,0,.8)] ${SIZES[size]} ${
        frame ? "ring-2 ring-violet-300/60" : ""
      } ${className}`}
      style={{
        background: show
          ? "#0b1222"
          : `radial-gradient(circle at 30% 20%, hsl(${hue} 70% 55% / .45), transparent 60%), linear-gradient(160deg, hsl(${hue} 45% 22%), hsl(${(hue + 50) % 360} 40% 10%))`,
      }}
    >
      {show ? (
        // eslint-disable-next-line @next/next/no-img-element -- local cached files, no optimisation needed
        <img src={src} alt={character} loading="lazy" draggable={false} onError={() => setBroken(true)} className="h-full w-full object-cover" />
      ) : (
        <div className="grid h-full w-full place-items-center font-semibold tracking-tight text-white/80">{initials || "?"}</div>
      )}
      {loading && !show && <div className="absolute inset-0 animate-pulse bg-white/[0.06]" />}
      {info?.status === "low" && size !== "xs" && (
        <span title={`Possible match: ${info.matched ?? ""}. Open the card's details to check it.`} className="absolute right-1 top-1 rounded-full bg-review px-1.5 text-[10px] font-bold text-slate-950">
          ?
        </span>
      )}
      {frame && size !== "xs" && (
        <span className="absolute inset-x-1 bottom-1 truncate rounded-md bg-black/60 px-1.5 py-0.5 text-center font-mono text-[9px] uppercase tracking-wider text-violet-200">
          {frame}
        </span>
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/10 via-transparent to-transparent" />
    </div>
  );
}
