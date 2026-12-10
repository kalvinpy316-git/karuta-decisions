"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Choice, CollectionView } from "@/lib/collection";
import { sfx } from "@/lib/sfx";

interface Ctx {
  data: CollectionView | null;
  error: string | null;
  reload: () => Promise<void>;
  decide: (code: string, choice: Choice | null, note?: string) => Promise<void>;
  /** Same choice (or clear) on many cards; notes are kept. */
  decideMany: (codes: string[], choice: Choice | null) => Promise<void>;
  favorite: (kind: "card" | "series", key: string, on: boolean) => Promise<void>;
}

const CollectionContext = createContext<Ctx | null>(null);

/** One shared copy of the collection for every screen, so switching screens is instant. */
export function CollectionProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<CollectionView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const dataRef = useRef(data);
  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  const reload = useCallback(async () => {
    try {
      const res = await fetch("/api/collection", { cache: "no-store" });
      if (!res.ok) throw new Error(`Server error ${res.status}`);
      setData(await res.json());
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  /** Optimistic: update the card in place, then save. */
  const decide = useCallback(
    async (code: string, choice: Choice | null, note?: string) => {
      const current = dataRef.current?.cards.find((c) => c.code === code);
      const finalNote = note ?? current?.decision?.note ?? "";
      if (choice !== (current?.decision?.choice ?? null)) sfx[choice ?? "clear"]();
      setData((d) =>
        d && {
          ...d,
          cards: d.cards.map((c) =>
            c.code !== code ? c : { ...c, decision: choice ? { choice, note: finalNote, decidedAt: Date.now() } : null },
          ),
        },
      );
      const res = await fetch("/api/decisions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, choice, note: finalNote }),
      });
      if (!res.ok) {
        sfx.error();
        setError((await res.json()).error ?? "Could not save the decision.");
        reload();
      }
    },
    [reload],
  );

  const decideMany = useCallback(
    async (codes: string[], choice: Choice | null) => {
      if (!codes.length) return;
      const set = new Set(codes);
      sfx[choice ?? "clear"]();
      setData((d) =>
        d && {
          ...d,
          cards: d.cards.map((c) =>
            !set.has(c.code) ? c : { ...c, decision: choice ? { choice, note: c.decision?.note ?? "", decidedAt: Date.now() } : null },
          ),
        },
      );
      const res = await fetch("/api/decisions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ codes, choice }),
      });
      if (!res.ok) {
        sfx.error();
        setError((await res.json()).error ?? "Could not save the decisions.");
        reload();
      }
    },
    [reload],
  );

  /** Star a card or a whole series. Reloads afterwards because favorites change protection and buckets. */
  const favorite = useCallback(
    async (kind: "card" | "series", key: string, on: boolean) => {
      setData((d) =>
        d && {
          ...d,
          cards: d.cards.map((c) =>
            kind === "card" ? (c.code === key ? { ...c, favorite: on } : c) : c.series === key ? { ...c, favoriteSeries: on } : c,
          ),
        },
      );
      if (on) sfx.keep();
      else sfx.clear();
      const res = await fetch("/api/favorites", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, key, on }) });
      if (!res.ok) sfx.error();
      await reload();
    },
    [reload],
  );

  // Stable value: screens re-render when the data changes, not whenever this provider does.
  const value = useMemo(() => ({ data, error, reload, decide, decideMany, favorite }), [data, error, reload, decide, decideMany, favorite]);
  return <CollectionContext.Provider value={value}>{children}</CollectionContext.Provider>;
}

export function useCollection(): Ctx {
  const ctx = useContext(CollectionContext);
  if (!ctx) throw new Error("useCollection must be inside CollectionProvider");
  return ctx;
}

/** Cards the decision queue offers by default: new or borderline, not yet decided. */
export function inQueue(c: CollectionView["cards"][number]) {
  return !c.decision && (c.isNew || c.bucket === "review");
}
