// App settings: shape, defaults and limits. Shared by server and browser.
import { WIKI_HOSTS } from "./art/wikis";

export interface Settings {
  /** Max width of the main content in px; ignored when fullWidth is on. */
  contentWidth: number;
  fullWidth: boolean;
  /** Width of the card details panel in px. */
  drawerWidth: number;
  railOpen: boolean;
  sfxOn: boolean;
  sfxVolume: number;
  /** Card table columns you hid or showed (column id → visible). */
  columns: Record<string, boolean>;
  /** Your own search abbreviations: what you type → what it should find. */
  aliases: { short: string; full: string }[];
  /** Cards per page in the card tables (Cards, Favorites, Protected, Workers). */
  pageSize: number;
  /** Fandom wiki per series, for art AniList doesn't have: normalized series → wiki name (e.g. "genshin-impact"). */
  wikis: Record<string, string>;
  /** Show the Art review tab (Cards → Art review) for uploading real card images. */
  artReview: boolean;
  /** Colour palette (see THEMES). */
  theme: ThemeId;
  /** Interface font (see FONTS). */
  font: FontId;
  /** Accent colour over the palette's own ("" = the palette's). */
  accent: string;
  /** Text and spacing size, % of normal. */
  uiScale: number;
  corners: "round" | "soft" | "sharp";
  background: "glow" | "dots" | "grid" | "plain";
  motion: "full" | "calm" | "off";
  /** Panel style: see-through glass or solid. */
  panels: "glass" | "solid";
}

export const THEMES = [
  { id: "midnight", label: "Midnight", hint: "Deep navy with ice blue (the original)", swatch: ["#060a12", "#9ccbff", "#ff6a2b"] },
  { id: "lunar", label: "Lunar", hint: "Silvery violet moonlight", swatch: ["#0d0b16", "#c9b8ff", "#ff7ab6"] },
  { id: "dark", label: "Dark", hint: "Neutral greys, no tint", swatch: ["#0b0b0c", "#e4e4e7", "#f97316"] },
  { id: "light", label: "Light", hint: "Bright paper, dark text", swatch: ["#f3f5f9", "#2563eb", "#ea580c"] },
  { id: "sakura", label: "Sakura", hint: "Plum night with cherry pink", swatch: ["#140a12", "#ffb3d1", "#ff5d8f"] },
  { id: "forest", label: "Forest", hint: "Pine green with mint", swatch: ["#07110d", "#8ff0c4", "#f5b14a"] },
  { id: "ocean", label: "Ocean", hint: "Deep teal with aqua", swatch: ["#04121a", "#6ee7f2", "#ff8f5a"] },
  { id: "crimson", label: "Crimson", hint: "Dark wine with rose gold", swatch: ["#12070a", "#ff9aa8", "#ffb35c"] },
  { id: "sunset", label: "Sunset", hint: "Dusky purple to warm orange", swatch: ["#140c18", "#ffb877", "#ff5f7e"] },
  { id: "paper", label: "Paper", hint: "Warm cream, light", swatch: ["#f6f1e7", "#b45309", "#c2410c"] },
] as const;
export type ThemeId = (typeof THEMES)[number]["id"];

export const FONTS = [
  { id: "geist", label: "Geist", hint: "Clean and modern (the original)" },
  { id: "rounded", label: "Fredoka", hint: "Round, soft and bubbly" },
  { id: "grotesk", label: "Space Grotesk", hint: "Techy, a little quirky" },
  { id: "condensed", label: "Barlow Condensed", hint: "Tall and narrow, fits more" },
  { id: "hand", label: "Patrick Hand", hint: "Handwritten, casual" },
  { id: "pixel", label: "Pixelify", hint: "Retro pixel game" },
  { id: "serif", label: "Playfair", hint: "Elegant, high-contrast serif" },
  { id: "mono", label: "Mono", hint: "Everything in monospace" },
  { id: "system", label: "System", hint: "Your computer's own font" },
] as const;
export type FontId = (typeof FONTS)[number]["id"];

/** Accent swatches; "" keeps the palette's own. */
export const ACCENTS = ["", "#9ccbff", "#c9b8ff", "#ffb3d1", "#8ff0c4", "#6ee7f2", "#ffd36e", "#ff9a6b", "#ff8fa3", "#e4e4e7"];
export const UI_SCALES = [90, 100, 110, 120];

export const DEFAULT_SETTINGS: Settings = {
  contentWidth: 1600,
  fullWidth: false,
  drawerWidth: 760,
  railOpen: false,
  sfxOn: true,
  sfxVolume: 0.5,
  columns: { fights: false, dropQuality: false, effort: false },
  aliases: [],
  pageSize: 100,
  wikis: {},
  artReview: true,
  theme: "midnight",
  font: "geist",
  accent: "",
  uiScale: 100,
  corners: "round",
  background: "glow",
  motion: "full",
  panels: "glass",
};

export const PAGE_SIZES = [25, 50, 100, 200];

export const LIMITS = {
  contentWidth: { min: 1100, max: 2600 },
  drawerWidth: { min: 520, max: 1200 },
  pageSize: { min: 10, max: 500 },
};

const pick = <T extends string>(v: unknown, ok: readonly T[], d: T): T => (ok.includes(v as T) ? (v as T) : d);
const clamp = (n: unknown, lo: number, hi: number, d: number) => (typeof n === "number" && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d);

/** Merge stored values over defaults, dropping anything malformed. */
export function sanitize(input: Partial<Record<keyof Settings, unknown>>): Settings {
  const d = DEFAULT_SETTINGS;
  const cols = typeof input.columns === "object" && input.columns ? (input.columns as Record<string, unknown>) : {};
  const aliases = Array.isArray(input.aliases) ? input.aliases : [];
  const wikis = typeof input.wikis === "object" && input.wikis ? (input.wikis as Record<string, unknown>) : {};
  return {
    contentWidth: clamp(input.contentWidth, LIMITS.contentWidth.min, LIMITS.contentWidth.max, d.contentWidth),
    fullWidth: typeof input.fullWidth === "boolean" ? input.fullWidth : d.fullWidth,
    drawerWidth: clamp(input.drawerWidth, LIMITS.drawerWidth.min, LIMITS.drawerWidth.max, d.drawerWidth),
    railOpen: typeof input.railOpen === "boolean" ? input.railOpen : d.railOpen,
    sfxOn: typeof input.sfxOn === "boolean" ? input.sfxOn : d.sfxOn,
    sfxVolume: clamp(input.sfxVolume, 0, 1, d.sfxVolume),
    columns: { ...d.columns, ...Object.fromEntries(Object.entries(cols).filter(([, v]) => typeof v === "boolean")) } as Record<string, boolean>,
    aliases: aliases
      .filter((a): a is { short: string; full: string } => !!a && typeof a.short === "string" && typeof a.full === "string")
      .map((a) => ({ short: a.short.trim().slice(0, 40), full: a.full.trim().slice(0, 120) }))
      .filter((a) => a.short && a.full)
      .slice(0, 200),
    artReview: typeof input.artReview === "boolean" ? input.artReview : d.artReview,
    theme: THEMES.some((t) => t.id === input.theme) ? (input.theme as ThemeId) : d.theme,
    font: FONTS.some((f) => f.id === input.font) ? (input.font as FontId) : d.font,
    accent: typeof input.accent === "string" && ACCENTS.includes(input.accent) ? input.accent : d.accent,
    uiScale: UI_SCALES.includes(input.uiScale as number) ? (input.uiScale as number) : d.uiScale,
    corners: pick(input.corners, ["round", "soft", "sharp"], d.corners),
    background: pick(input.background, ["glow", "dots", "grid", "plain"], d.background),
    motion: pick(input.motion, ["full", "calm", "off"], d.motion),
    panels: pick(input.panels, ["glass", "solid"], d.panels),
    pageSize: Math.round(clamp(input.pageSize, LIMITS.pageSize.min, LIMITS.pageSize.max, d.pageSize)),
    wikis: Object.fromEntries(
      Object.entries(wikis)
        .filter((e): e is [string, string] => typeof e[1] === "string")
        .map(([k, v]) => [k.slice(0, 120), cleanWiki(v)] as [string, string])
        .filter(([, v]) => v),
    ),
  };
}

/**
 * "https://genshin-impact.fandom.com/wiki/X" or "Genshin-Impact" → "genshin-impact".
 * Other wiki sites the app knows keep their host: "https://jojowiki.com/Jotaro_Kujo" → "jojowiki.com".
 */
export function cleanWiki(v: string) {
  const s = v.trim().toLowerCase();
  const m = s.match(/^(?:https?:\/\/)?([a-z0-9-]+)\.fandom\.com/);
  if (m) return m[1];
  const host = s.match(/^(?:https?:\/\/)?(?:www\.)?([a-z0-9.-]+\.[a-z]{2,})(?:[/:?#]|$)/);
  if (host && host[1] in WIKI_HOSTS) return host[1];
  return s.replace(/[^a-z0-9-]/g, "").slice(0, 80);
}
