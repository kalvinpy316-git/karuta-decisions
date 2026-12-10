/**
 * A banner made of colour instead of an image: one flat colour, or a linear or radial gradient of 2–4 colours.
 * Shared by the server (which checks what it stores) and the pages (which draw it).
 */
export interface BannerFill {
  kind: "flat" | "linear" | "radial";
  /** #rrggbb colours, first to last. A flat fill uses only the first. */
  colors: string[];
  /** Linear direction in degrees (0 = up, 90 = right). */
  angle: number;
}

export const DEFAULT_FILL: BannerFill = { kind: "linear", colors: ["#5b8cff", "#c06bff"], angle: 120 };

const HEX = /^#[0-9a-f]{6}$/i;

/** A clean BannerFill, or null if the value is not one. */
export function cleanFill(v: unknown): BannerFill | null {
  if (!v || typeof v !== "object") return null;
  const f = v as Partial<BannerFill>;
  const kind = f.kind === "flat" || f.kind === "linear" || f.kind === "radial" ? f.kind : null;
  const colors = Array.isArray(f.colors) ? f.colors.filter((c): c is string => typeof c === "string" && HEX.test(c)).map((c) => c.toLowerCase()).slice(0, 4) : [];
  if (!kind || !colors.length) return null;
  const angle = typeof f.angle === "number" && Number.isFinite(f.angle) ? ((Math.round(f.angle) % 360) + 360) % 360 : 120;
  return { kind, colors: kind === "flat" ? colors.slice(0, 1) : colors.length === 1 ? [colors[0], colors[0]] : colors, angle };
}

/** The CSS background for a fill. */
export function fillCss(f: BannerFill): string {
  if (f.kind === "flat" || f.colors.length < 2) return f.colors[0];
  const stops = f.colors.join(", ");
  return f.kind === "radial" ? `radial-gradient(circle at 30% 20%, ${stops})` : `linear-gradient(${f.angle}deg, ${stops})`;
}

/* ---------- Colour maths for the picker (HSV ↔ hex) ---------- */

export interface Hsv {
  h: number; // 0–360
  s: number; // 0–1
  v: number; // 0–1
}

export function hexToHsv(hex: string): Hsv {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  return { h, s: max ? d / max : 0, v: max };
}

export function hsvToHex({ h, s, v }: Hsv): string {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255);
  };
  return "#" + [f(5), f(3), f(1)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

/** "#abc", "abc", "#aabbcc" or "aabbcc" → "#aabbcc"; anything else → null. */
export function parseHex(input: string): string | null {
  let s = input.trim().replace(/^#/, "").toLowerCase();
  if (/^[0-9a-f]{3}$/.test(s)) s = s.replace(/./g, (c) => c + c);
  return /^[0-9a-f]{6}$/.test(s) ? `#${s}` : null;
}
