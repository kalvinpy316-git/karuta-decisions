"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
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

type Hsl = { h: number; s: number; l: number };
const colorCache = new Map<string, Hsl>();

/** The main colour of an emoji, found by drawing it on a small canvas and averaging its colourful pixels. */
export function emojiColor(emoji: string): Hsl {
  const hit = colorCache.get(emoji);
  if (hit) return hit;
  let out: Hsl = { h: 45, s: 80, l: 62 };
  try {
    const n = 32;
    const cv = document.createElement("canvas");
    cv.width = cv.height = n;
    const ctx = cv.getContext("2d", { willReadFrequently: true });
    if (ctx) {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `${n * 0.8}px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif`;
      ctx.fillText(emoji || "🏷️", n / 2, n / 2 + 1);
      const d = ctx.getImageData(0, 0, n, n).data;
      let x = 0, y = 0, w = 0, lig = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 128) continue;
        const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        const c = mx - mn;
        if (c < 0.18) continue; // greys, outlines and highlights say nothing about the colour
        const h = 60 * (mx === r ? ((g - b) / c + 6) % 6 : mx === g ? (b - r) / c + 2 : (r - g) / c + 4);
        const rad = (h * Math.PI) / 180;
        x += Math.cos(rad) * c;
        y += Math.sin(rad) * c;
        w += c;
        lig += ((mx + mn) / 2) * c;
      }
      out =
        w > 0
          ? { h: Math.round(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360), s: 85, l: Math.round(Math.min(72, Math.max(58, (lig / w) * 100))) }
          : { h: 220, s: 15, l: 72 };
    }
  } catch {
    /* no canvas: keep the default */
  }
  colorCache.set(emoji, out);
  return out;
}

/** CSS variables for a pill coloured after an emoji (see .tag-glow in globals.css). */
export function useTagStyle(emoji: string): React.CSSProperties {
  const [c, setC] = useState<Hsl | null>(() => colorCache.get(emoji) ?? null);
  useEffect(() => setC(emojiColor(emoji)), [emoji]);
  const { h, s, l } = c ?? { h: 220, s: 20, l: 68 };
  return {
    ["--tg1" as string]: `hsl(${h} ${s}% ${l}%)`,
    ["--tg2" as string]: `hsl(${(h + 35) % 360} ${s}% ${Math.min(82, l + 10)}%)`,
    ["--tg3" as string]: `hsl(${(h + 325) % 360} ${s}% ${Math.max(50, l - 6)}%)`,
  };
}

/** A tag as an animated pill in its emoji's colours. */
export function TagChip({ tag, className = "" }: { tag: Pick<AppTag, "name" | "emoji">; className?: string }) {
  const style = useTagStyle(tag.emoji || "🏷️");
  return (
    <span className={`tag-glow inline-flex items-center gap-1 rounded-full px-1.5 py-px text-[10.5px] font-semibold ${className}`} style={style} title={`App tag: ${tag.name}`}>
      <span className="text-[11px] leading-none">{tag.emoji || "🏷️"}</span>
      {tag.name}
    </span>
  );
}

/** A card's app tag as a small emoji-coloured pill. */
export function AppTagPill({ code }: { code: string }) {
  const { tagOf } = useTags();
  const t = tagOf(code);
  if (!t) return null;
  return <TagChip tag={t} />;
}

/** The burn tag (rules.exportTags.burn) is always there on the Tags page. */
export const BURN_TAG_EMOJI = "🔥";
