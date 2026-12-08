"use client";
import { createContext, useCallback, useContext, useMemo } from "react";
import { EMPTY_TAGS, type AppTag, type TagStore } from "@/lib/tags";
import { useStored } from "./useStored";

interface Ctx {
  store: TagStore;
  loaded: boolean;
  byName: Map<string, AppTag>;
  /** The app tag on a card, if any. */
  tagOf: (code: string) => AppTag | undefined;
  createTag: (t: Omit<AppTag, "createdAt">) => void;
  updateTag: (name: string, patch: Partial<Omit<AppTag, "createdAt">>) => void;
  deleteTag: (name: string) => void;
  /** Put a tag on cards (null takes it off). */
  setCards: (codes: string[], name: string | null) => void;
  replace: (s: TagStore) => void;
}

const TagsContext = createContext<Ctx | null>(null);

/** Your app tags for the active profile, loaded once and shared by every screen. */
export function TagsProvider({ children }: { children: React.ReactNode }) {
  const { value, update, loaded } = useStored<TagStore>("tags", EMPTY_TAGS);
  const store = useMemo(() => ({ tags: value?.tags ?? [], cards: value?.cards ?? {} }), [value]);
  const byName = useMemo(() => new Map(store.tags.map((t) => [t.name, t])), [store]);
  const tagOf = useCallback((code: string) => byName.get(store.cards[code] ?? ""), [byName, store]);

  const createTag = useCallback(
    (t: Omit<AppTag, "createdAt">) => update((s) => ({ ...s, tags: [...(s.tags ?? []).filter((x) => x.name !== t.name), { ...t, createdAt: Date.now() }] })),
    [update],
  );
  const updateTag = useCallback(
    (name: string, patch: Partial<Omit<AppTag, "createdAt">>) =>
      update((s) => {
        const to = patch.name ?? name;
        const cards = { ...(s.cards ?? {}) };
        if (to !== name) for (const k of Object.keys(cards)) if (cards[k] === name) cards[k] = to;
        return { tags: (s.tags ?? []).map((t) => (t.name === name ? { ...t, ...patch } : t)), cards };
      }),
    [update],
  );
  const deleteTag = useCallback(
    (name: string) =>
      update((s) => ({
        tags: (s.tags ?? []).filter((t) => t.name !== name),
        cards: Object.fromEntries(Object.entries(s.cards ?? {}).filter(([, t]) => t !== name)),
      })),
    [update],
  );
  const setCards = useCallback(
    (codes: string[], name: string | null) =>
      update((s) => {
        const cards = { ...(s.cards ?? {}) };
        for (const c of codes) {
          if (name) cards[c] = name;
          else delete cards[c];
        }
        return { ...s, cards };
      }),
    [update],
  );

  const value2 = useMemo(
    () => ({ store, loaded, byName, tagOf, createTag, updateTag, deleteTag, setCards, replace: update }),
    [store, loaded, byName, tagOf, createTag, updateTag, deleteTag, setCards, update],
  );
  return <TagsContext.Provider value={value2}>{children}</TagsContext.Provider>;
}

export function useTags() {
  const c = useContext(TagsContext);
  if (!c) throw new Error("useTags needs TagsProvider");
  return c;
}

/** A card's app tag as a small emoji pill. */
export function AppTagPill({ code }: { code: string }) {
  const { tagOf } = useTags();
  const t = tagOf(code);
  if (!t) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-amber-200/25 bg-amber-200/[0.07] px-1.5 py-px text-[10.5px] text-amber-100" title={`App tag: ${t.name}`}>
      <span className="text-[11px] leading-none">{t.emoji || "🏷️"}</span>
      {t.name}
    </span>
  );
}
