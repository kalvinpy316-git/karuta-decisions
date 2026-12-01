// App settings: shape, defaults and limits. Shared by server and browser.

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
}

export const DEFAULT_SETTINGS: Settings = {
  contentWidth: 1600,
  fullWidth: false,
  drawerWidth: 760,
  railOpen: false,
  sfxOn: true,
  sfxVolume: 0.5,
  columns: { fights: false, dropQuality: false, effort: false },
  aliases: [],
};

export const LIMITS = {
  contentWidth: { min: 1100, max: 2600 },
  drawerWidth: { min: 520, max: 1200 },
};

const clamp = (n: unknown, lo: number, hi: number, d: number) => (typeof n === "number" && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d);

/** Merge stored values over defaults, dropping anything malformed. */
export function sanitize(input: Partial<Record<keyof Settings, unknown>>): Settings {
  const d = DEFAULT_SETTINGS;
  const cols = typeof input.columns === "object" && input.columns ? (input.columns as Record<string, unknown>) : {};
  const aliases = Array.isArray(input.aliases) ? input.aliases : [];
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
  };
}
