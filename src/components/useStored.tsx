"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useProfiles } from "./useProfiles";

/**
 * A JSON value saved in the database (see /api/kv), loaded once and saved shortly after each change.
 * Profile values reload when you switch profiles.
 */
export function useStored<T>(key: "jobBoard" | "wallet" | "binder" | "shopItems" | "tags" | "rates", fallback: T) {
  const { active } = useProfiles();
  const [value, setValue] = useState<T>(fallback);
  const [loaded, setLoaded] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fallbackRef = useRef(fallback);
  const profileId = key === "shopItems" || key === "rates" ? "app" : active?.id;

  useEffect(() => {
    if (!profileId) return;
    let live = true;
    setLoaded(false);
    fetch(`/api/kv?key=${key}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((b) => {
        if (!live) return;
        setValue(b.value ?? fallbackRef.current);
        setLoaded(true);
      })
      .catch(() => live && setLoaded(true));
    return () => {
      live = false;
    };
  }, [key, profileId]);

  const update = useCallback(
    (next: T | ((v: T) => T)) => {
      setValue((prev) => {
        const v = typeof next === "function" ? (next as (v: T) => T)(prev) : next;
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => {
          void fetch("/api/kv", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key, value: v }) });
        }, 300);
        return v;
      });
    },
    [key],
  );

  return { value, update, loaded };
}
