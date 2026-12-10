"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_SETTINGS, sanitize, type Settings } from "@/lib/settings";
import { configureSfx } from "@/lib/sfx";

interface Ctx {
  settings: Settings;
  loaded: boolean;
  update: (patch: Partial<Settings>) => void;
}

const SettingsContext = createContext<Ctx>({ settings: DEFAULT_SETTINGS, loaded: false, update: () => {} });

/** Settings are stored in the app database, so the desktop app and the browser share them. */
export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  const pending = useRef<Partial<Settings>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    fetch("/api/settings", { cache: "no-store" })
      .then((r) => r.json())
      .then((s) => setSettings(sanitize(s)))
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  useEffect(() => configureSfx({ on: settings.sfxOn, volume: settings.sfxVolume }), [settings.sfxOn, settings.sfxVolume]);

  // Palette and font live on <html>; remembered in this browser too so the next load starts with them.
  useEffect(() => {
    if (!loaded) return;
    const el = document.documentElement;
    el.dataset.theme = settings.theme;
    el.dataset.font = settings.font;
    localStorage.setItem("karutaLook", JSON.stringify({ theme: settings.theme, font: settings.font }));
  }, [loaded, settings.theme, settings.font]);

  // Apply at once; save after a short pause so dragging a slider doesn't send a request per pixel.
  const update = useCallback((patch: Partial<Settings>) => {
    setSettings((s) => sanitize({ ...s, ...patch }));
    pending.current = { ...pending.current, ...patch };
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const body = pending.current;
      pending.current = {};
      fetch("/api/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => {});
    }, 300);
  }, []);

  const value = useMemo(() => ({ settings, loaded, update }), [settings, loaded, update]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export const useSettings = () => useContext(SettingsContext);
