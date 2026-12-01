"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { sfx } from "@/lib/sfx";

export interface ProfileInfo {
  id: string;
  name: string;
  createdAt: number;
  cards: number;
}

interface Ctx {
  profiles: ProfileInfo[];
  active: ProfileInfo | null;
  refresh: () => Promise<void>;
  /** Returns an error message, or null when it worked. */
  act: (body: { action: "create" | "switch" | "rename" | "delete"; id?: string; name?: string }) => Promise<string | null>;
}

const ProfilesContext = createContext<Ctx>({ profiles: [], active: null, refresh: async () => {}, act: async () => null });

export function ProfilesProvider({ children }: { children: React.ReactNode }) {
  const [profiles, setProfiles] = useState<ProfileInfo[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);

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
      sfx.success();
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

  const value = useMemo(() => ({ profiles, active: profiles.find((p) => p.id === activeId) ?? null, refresh, act }), [profiles, activeId, refresh, act]);
  return <ProfilesContext.Provider value={value}>{children}</ProfilesContext.Provider>;
}

export const useProfiles = () => useContext(ProfilesContext);

/** Round avatar with initials, coloured from the name. */
export function Avatar({ name, size = 32 }: { name: string; size?: number }) {
  const hue = [...name].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 360, 11);
  const initials = name
    .split(/[\s_.-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full font-semibold text-white ring-1 ring-white/15"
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
