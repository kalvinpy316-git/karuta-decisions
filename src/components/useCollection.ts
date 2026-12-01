"use client";
import { useCallback, useEffect, useState } from "react";
import type { Choice, CollectionView } from "@/lib/collection";

export function useCollection() {
  const [data, setData] = useState<CollectionView | null>(null);
  const [error, setError] = useState<string | null>(null);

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
      setData((d) =>
        d && {
          ...d,
          cards: d.cards.map((c) =>
            c.code !== code
              ? c
              : { ...c, decision: choice ? { choice, note: note ?? c.decision?.note ?? "", decidedAt: Date.now() } : null },
          ),
        },
      );
      const current = data?.cards.find((c) => c.code === code);
      const res = await fetch("/api/decisions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, choice, note: note ?? current?.decision?.note ?? "" }),
      });
      if (!res.ok) {
        setError((await res.json()).error ?? "Could not save the decision.");
        reload();
      }
    },
    [data, reload],
  );

  return { data, error, reload, decide };
}
