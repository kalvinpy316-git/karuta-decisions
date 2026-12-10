"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { sfx } from "@/lib/sfx";
import type { BannerFill } from "@/lib/bannerFill";

export interface ProfileInfo {
  id: string;
  name: string;
  createdAt: number;
  cards: number;
  /** When the newest ksheet was imported (ms), or null. */
  lastImportAt: number | null;
  look: ProfileLook;
}

/** Picture and banner (image URLs; GIFs welcome), or a colour banner. */
export interface ProfileLook {
  avatar: string | null;
  banner: string | null;
  bannerY: number;
  /** Flat colour or gradient, shown when there is no banner image. */
  bannerFill: BannerFill | null;
}

interface Ctx {
  profiles: ProfileInfo[];
  active: ProfileInfo | null;
  refresh: () => Promise<void>;
  /** Returns an error message, or null when it worked. */
  act: (body: { action: "create" | "switch" | "rename" | "delete" | "look"; id?: string; name?: string; look?: Partial<ProfileLook> }) => Promise<string | null>;
  /** The full-screen "who is playing?" profile picker. */
  pickerOpen: boolean;
  setPickerOpen: (v: boolean) => void;
}

const ProfilesContext = createContext<Ctx>({ profiles: [], active: null, refresh: async () => {}, act: async () => null, pickerOpen: false, setPickerOpen: () => {} });

export function ProfilesProvider({ children }: { children: React.ReactNode }) {
  const [profiles, setProfiles] = useState<ProfileInfo[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  const refresh = useCallback(async () => {
    const res = await fetch("/api/profiles", { cache: "no-store" });
    if (!res.ok) return;
    const body = (await res.json()) as { profiles: ProfileInfo[]; active: string };
    setProfiles(body.profiles);
    setActiveId(body.active);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const act = useCallback<Ctx["act"]>(
    async (body) => {
      const res = await fetch("/api/profiles", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const out = await res.json();
      if (!res.ok) {
        sfx.error();
        return out.error ?? "That didn't work.";
      }
      if (body.action !== "look") sfx.success();
      // Switching or creating changes every screen's data: start fresh on the Cards page.
      if (body.action === "switch" || body.action === "create") {
        setTimeout(() => (window.location.href = "/"), 250);
      } else {
        await refresh();
      }
      return null;
    },
    [refresh],
  );

  const value = useMemo(
    () => ({ profiles, active: profiles.find((p) => p.id === activeId) ?? null, refresh, act, pickerOpen, setPickerOpen }),
    [profiles, activeId, refresh, act, pickerOpen],
  );
  return <ProfilesContext.Provider value={value}>{children}</ProfilesContext.Provider>;
}

export const useProfiles = () => useContext(ProfilesContext);

/** Round avatar: the profile picture (GIFs play), or initials coloured from the name. */
export function Avatar({ name, size = 32, src, className = "" }: { name: string; size?: number; src?: string | null; className?: string }) {
  const [broken, setBroken] = useState<string | null>(null);
  if (src && broken !== src)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- user-picked image or GIF, shown as is
      <img
        src={src}
        alt={name}
        width={size}
        height={size}
        draggable={false}
        onError={() => setBroken(src)}
        className={`shrink-0 rounded-full object-cover ring-1 ring-white/15 ${className}`}
        style={{ width: size, height: size }}
      />
    );
  const hue = [...name].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 360, 11);
  const initials = name
    .split(/[\s_.-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full font-semibold text-white ring-1 ring-white/15 ${className}`}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.38,
        background: `linear-gradient(140deg, hsl(${hue} 70% 58%), hsl(${(hue + 50) % 360} 60% 32%))`,
      }}
    >
      {initials || "?"}
    </span>
  );
}

/** Karuta lets you generate a ksheet once every 24 hours. */
export const KSHEET_COOLDOWN_MS = 24 * 60 * 60 * 1000;

/** Re-renders every `ms` so countdowns stay live. */
export function useNow(ms = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/** Time left until the next ksheet can be generated, or 0 when it's ready. */
export function importCooldownLeft(lastImportAt: number | null, now: number) {
  if (!lastImportAt) return 0;
  return Math.max(0, lastImportAt + KSHEET_COOLDOWN_MS - now);
}

/** 5:07:42 (hours:minutes:seconds). */
export function fmtLeft(ms: number) {
  const secs = Math.ceil(ms / 1000);
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/**
 * "New ksheet in 5h 12m" with a thin progress bar, or a green "New ksheet ready".
 * Counted from the last import, since the app can't see when the ksheet was made in Discord.
 */
export function ImportTimer({ lastImportAt, compact, center }: { lastImportAt: number | null; compact?: boolean; center?: boolean }) {
  const now = useNow(1000);
  const left = importCooldownLeft(lastImportAt, now);
  const ready = left === 0;
  const title =
    ready || !lastImportAt
      ? "A new ksheet can be generated now (24h since the last import)."
      : `Next ksheet: ${new Date(lastImportAt + KSHEET_COOLDOWN_MS).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}`;
  const pct = ready ? 100 : 100 - (left / KSHEET_COOLDOWN_MS) * 100;
  return (
    <span className="block" title={title}>
      <span className={`flex items-center gap-1.5 ${center ? "justify-center" : ""} ${compact ? "text-[10.5px]" : "text-xs"} ${ready ? "text-emerald-300" : "text-slate-400"}`}>
        <span className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${ready ? "animate-pulse bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,.8)]" : "bg-slate-500"}`} />
        {ready ? "New ksheet ready" : <>New ksheet in <span className="font-mono tabular-nums">{fmtLeft(left)}</span></>}
      </span>
      {!ready && (
        <span className="mt-1 block h-0.5 overflow-hidden rounded-full bg-white/[0.06]">
          <span className="block h-full rounded-full bg-ice/60" style={{ width: `${pct}%` }} />
        </span>
      )}
    </span>
  );
}
