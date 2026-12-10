"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { artKey } from "@/lib/art/match";
import { useCollection } from "./useCollection";
import { useProfiles } from "./useProfiles";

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

  // Only replace state when something changed: a new Map re-renders every card image on screen,
  // and while lookups run this polls every few seconds.
  const sig = useRef("");
  const pendingSig = useRef("");
  const refresh = useCallback(async () => {
    const res = await fetch("/api/art", { cache: "no-store" });
    if (!res.ok) return;
    const body = (await res.json()) as { art: ArtInfo[]; pending: string[] };
    const s = body.art.map((a) => `${a.key}|${a.status}|${a.updatedAt}|${a.hasFile ? 1 : 0}`).join("\n");
    if (s !== sig.current) {
      sig.current = s;
      setByKey(new Map(body.art.map((a) => [a.key, a])));
    }
    const p = body.pending.join("\n");
    if (p !== pendingSig.current) {
      pendingSig.current = p;
      setPending(new Set(body.pending));
    }
  }, []);

  // When the snapshot or profile changes: show the art we already have right away, and queue
  // lookups for cards that have none yet (the server only sends art for this profile's cards).
  const snapId = data?.snapshot?.id;
  const { active } = useProfiles();
  const profileId = active?.id;
  useEffect(() => {
    if (!snapId) return;
    void refresh();
    (async () => {
      await fetch("/api/art", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "resolve" }) });
      await refresh();
    })();
  }, [snapId, profileId, refresh]);

  useEffect(() => {
    if (!pending.size) return;
    const t = setTimeout(refresh, 3000);
    return () => clearTimeout(t);
  }, [pending, refresh]);

  const value = useMemo(() => ({ byKey, pending, refresh }), [byKey, pending, refresh]);
  return <ArtContext.Provider value={value}>{children}</ArtContext.Provider>;
}

const imgUrl = (key: string, info: ArtInfo) => `/api/art/img?key=${encodeURIComponent(key)}&v=${info.updatedAt}`;

/** Art for a character. With a card code, that card's own Karuta image (frame included) wins when you set one. */
export function useArt(character: string, series: string, code?: string) {
  const { byKey, pending, refresh } = useContext(ArtContext);
  const key = artKey(character, series);
  const info = byKey.get(key);
  const file = info?.hasFile ? imgUrl(key, info) : null;
  const cardInfo = code ? byKey.get(`card:${code}`) : undefined;
  const cardImage = cardInfo?.hasFile ? imgUrl(`card:${code}`, cardInfo) : null;
  // Unsure matches are usually the wrong character, so they're only offered as a suggestion.
  const src = cardImage ?? (info && (info.status === "found" || info.status === "manual") ? file : null);
  const suggestion = info?.status === "low" ? file : null;
  return { key, info, src, cardImage, suggestion, loading: !info && (pending.has(key) || pending.size > 0), refresh };
}

export function useArtProgress() {
  const { byKey, pending } = useContext(ArtContext);
  return { pending: pending.size, resolved: byKey.size };
}

const SIZES = {
  xs: "w-9 rounded-md text-[11px]",
  row: "w-12 rounded-lg text-sm",
  sm: "w-16 rounded-lg text-base",
  md: "w-40 rounded-2xl text-3xl",
  lg: "w-56 rounded-2xl text-4xl",
};

/**
 * Where the card sits inside a Karuta card image (k!view / drop render), in px of its 274×405 canvas.
 * The card body (frame edge to frame edge) is 245×365 with transparent padding around it; the art window
 * inside the frame is 200×277 at (38, 75). Measured from a framed card and its plain art.
 */
export const KARUTA = { w: 274, h: 405, card: { x: 15, y: 20, w: 245, h: 365 } } as const;
/** Positions a Karuta card image so its frame lines up with the tile's edges (padding hangs outside). */
export const KARUTA_FIT: React.CSSProperties = {
  position: "absolute",
  maxWidth: "none",
  left: `${(-KARUTA.card.x / KARUTA.card.w) * 100}%`,
  top: `${(-KARUTA.card.y / KARUTA.card.h) * 100}%`,
  width: `${(KARUTA.w / KARUTA.card.w) * 100}%`,
  height: `${(KARUTA.h / KARUTA.card.h) * 100}%`,
};
/** True when an image has the Karuta canvas shape (any scale), so the fit above applies. */
export const isKarutaCanvas = (w: number, h: number) => Math.abs(w / h - KARUTA.w / KARUTA.h) < 0.015;

/** Card art, or a placeholder with initials. Portrait 2:3, like a Karuta card. */
export function CardArt({
  character,
  series,
  frame,
  code,
  size = "sm",
  className = "",
}: {
  character: string;
  series: string;
  frame?: string;
  /** Shows this card's own Karuta image if you set one. */
  code?: string;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const { info, src, cardImage, loading } = useArt(character, series, code);
  const real = !!cardImage;
  const [broken, setBroken] = useState(false);
  // A real Karuta card image is framed so its own frame is the tile's border; other shapes fall back to contain.
  const [oddSrc, setOddSrc] = useState<string | null>(null);
  const show = src && !broken;
  const framed = real && !!show && oddSrc !== src;
  const hue = useMemo(() => [...artKey(character, series)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 360, 7), [character, series]);
  const initials = character
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

  return (
    <div
      className={`relative shrink-0 ${SIZES[size]} ${
        framed
          ? "overflow-visible drop-shadow-[0_6px_10px_rgba(0,0,0,.55)]"
          : `aspect-[2/3] overflow-hidden border border-white/10 shadow-[0_6px_20px_-8px_rgba(0,0,0,.8)] ${frame && !real ? "ring-2 ring-violet-300/60" : ""}`
      } ${className}`}
      style={{
        aspectRatio: framed ? `${KARUTA.card.w} / ${KARUTA.card.h}` : undefined,
        background: framed
          ? "transparent"
          : show
            ? "#0b1222"
            : `radial-gradient(circle at 30% 20%, hsl(${hue} 70% 55% / .45), transparent 60%), linear-gradient(160deg, hsl(${hue} 45% 22%), hsl(${(hue + 50) % 360} 40% 10%))`,
      }}
    >
      {show ? (
        // eslint-disable-next-line @next/next/no-img-element -- local cached files, no optimisation needed
        <img
          src={src}
          alt={character}
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => setBroken(true)}
          onLoad={(e) => real && !isKarutaCanvas(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight) && setOddSrc(src)}
          style={framed ? KARUTA_FIT : undefined}
          className={framed ? "" : `h-full w-full ${real ? "object-contain" : "object-cover"}`}
        />
      ) : (
        <div className="grid h-full w-full place-items-center font-semibold tracking-tight text-white/80">{initials || "?"}</div>
      )}
      {loading && !show && <div className="absolute inset-0 animate-pulse bg-white/[0.06]" />}
      {info?.status === "low" && !real && size !== "xs" && size !== "row" && (
        <span title={`Possible match: ${info.matched ?? ""}. Open the card's details to check it.`} className="absolute right-1 top-1 rounded-full bg-review px-1.5 text-[10px] font-bold text-slate-950">
          ?
        </span>
      )}
      {frame && !real && size !== "xs" && size !== "row" && (
        <span className="absolute inset-x-1 bottom-1 truncate rounded-md bg-black/60 px-1.5 py-0.5 text-center font-mono text-[9px] uppercase tracking-wider text-violet-200">
          {frame}
        </span>
      )}
      {!framed && <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/10 via-transparent to-transparent" />}
    </div>
  );
}

/** Image URL for a card (its own Karuta image first, then confirmed character art), or null. For lists. */
export function useArtUrl() {
  const { byKey } = useContext(ArtContext);
  return useCallback(
    (c: { code: string; character: string; series: string }) => {
      const own = byKey.get(`card:${c.code}`);
      if (own?.hasFile) return imgUrl(`card:${c.code}`, own);
      const key = artKey(c.character, c.series);
      const info = byKey.get(key);
      return info?.hasFile && (info.status === "found" || info.status === "manual") ? imgUrl(key, info) : null;
    },
    [byKey],
  );
}

/** Art status for every key ("character|series" via artKey, or "card:CODE"), for screens that sort or filter by it. */
export function useArtIndex() {
  return useContext(ArtContext).byKey;
}
