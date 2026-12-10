"use client";
import { useEffect, useRef, useState } from "react";
import { DEFAULT_FILL, fillCss, hexToHsv, hsvToHex, parseHex, type BannerFill, type Hsv } from "@/lib/bannerFill";
import { Icon } from "./icons";
import { sfx } from "@/lib/sfx";

const SWATCHES = ["#ffffff", "#9ca3af", "#1f2937", "#000000", "#ef4444", "#f97316", "#facc15", "#22c55e", "#14b8a6", "#38bdf8", "#3b82f6", "#8b5cf6", "#d946ef", "#ec4899", "#f43f5e", "#7c2d12"];

/** Drag inside an element: calls onMove with the pointer position as 0–1 fractions of its box. */
function useDrag(onMove: (x: number, y: number) => void) {
  const ref = useRef<HTMLDivElement>(null);
  const move = useRef(onMove);
  move.current = onMove;
  const onPointerDown = (e: React.PointerEvent) => {
    const el = ref.current;
    if (!el) return;
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    const at = (ev: { clientX: number; clientY: number }) => {
      const r = el.getBoundingClientRect();
      move.current(Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height)));
    };
    at(e);
    const onMoveEv = (ev: PointerEvent) => at(ev);
    const up = () => {
      el.removeEventListener("pointermove", onMoveEv);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
    };
    el.addEventListener("pointermove", onMoveEv);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  };
  return { ref, onPointerDown };
}

/**
 * Colour picker: a saturation/brightness box, a hue strip, a hex field, an eyedropper (where the system has one)
 * and a row of quick swatches. Arrow keys nudge the box and the strip.
 */
export function ColorPicker({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  // Kept as HSV so the hue stays put while the colour is grey or black.
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(value));
  const [text, setText] = useState(value);
  useEffect(() => {
    if (hsvToHex(hsv) !== value.toLowerCase()) setHsv(hexToHsv(value));
    setText(value);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the value comes from outside
  }, [value]);

  const set = (next: Hsv) => {
    setHsv(next);
    const hex = hsvToHex(next);
    setText(hex);
    onChange(hex);
  };
  const box = useDrag((x, y) => set({ ...hsv, s: x, v: 1 - y }));
  const hue = useDrag((x) => set({ ...hsv, h: Math.min(359.9, x * 360) }));
  const canPick = typeof window !== "undefined" && "EyeDropper" in window;

  return (
    <div className="space-y-3">
      <div
        ref={box.ref}
        onPointerDown={box.onPointerDown}
        tabIndex={0}
        role="slider"
        aria-label="Saturation and brightness"
        aria-valuenow={Math.round(hsv.s * 100)}
        aria-valuetext={`saturation ${Math.round(hsv.s * 100)}%, brightness ${Math.round(hsv.v * 100)}%`}
        onKeyDown={(e) => {
          const d = e.shiftKey ? 0.1 : 0.02;
          const k: Record<string, [number, number]> = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] };
          if (!k[e.key]) return;
          e.preventDefault();
          set({ ...hsv, s: Math.min(1, Math.max(0, hsv.s + k[e.key][0])), v: Math.min(1, Math.max(0, hsv.v + k[e.key][1])) });
        }}
        className="relative h-40 w-full cursor-crosshair touch-none rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-ice/60"
        style={{ background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${hsv.h} 100% 50%))` }}
      >
        <span
          className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,.4),0_2px_6px_rgba(0,0,0,.5)]"
          style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: hsvToHex(hsv) }}
        />
      </div>
      <div
        ref={hue.ref}
        onPointerDown={hue.onPointerDown}
        tabIndex={0}
        role="slider"
        aria-label="Hue"
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={Math.round(hsv.h)}
        onKeyDown={(e) => {
          const d = (e.shiftKey ? 15 : 3) * (e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : 0);
          if (!d) return;
          e.preventDefault();
          set({ ...hsv, h: (hsv.h + d + 360) % 360 });
        }}
        className="relative h-3.5 w-full cursor-pointer touch-none rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-ice/60"
        style={{ background: "linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)" }}
      >
        <span
          className="pointer-events-none absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,.4),0_2px_6px_rgba(0,0,0,.5)]"
          style={{ left: `${(hsv.h / 360) * 100}%`, background: `hsl(${hsv.h} 100% 50%)` }}
        />
      </div>
      <div className="flex items-center gap-2">
        <span className="h-9 w-9 shrink-0 rounded-lg border border-white/15" style={{ background: hsvToHex(hsv) }} />
        <input
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            const hex = parseHex(e.target.value);
            if (hex) {
              setHsv(hexToHsv(hex));
              onChange(hex);
            }
          }}
          onBlur={() => setText(hsvToHex(hsv))}
          spellCheck={false}
          aria-label="Hex colour"
          className="h-9 w-28 rounded-lg border border-white/[0.1] bg-black/30 px-3 font-mono text-sm uppercase text-white focus:border-ice/50 focus:outline-none"
        />
        {canPick && (
          <button
            type="button"
            title="Pick a colour from the screen"
            onClick={async () => {
              try {
                const r = await new (window as unknown as { EyeDropper: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper().open();
                const hex = parseHex(r.sRGBHex);
                if (hex) {
                  setHsv(hexToHsv(hex));
                  setText(hex);
                  onChange(hex);
                }
              } catch {}
            }}
            className="btn-glass grid h-9 w-9 place-items-center rounded-lg text-slate-200"
          >
            <Icon name="eyedropper" size={15} />
          </button>
        )}
      </div>
      <div className="grid grid-cols-8 gap-1.5">
        {SWATCHES.map((c) => (
          <button
            key={c}
            type="button"
            title={c}
            onClick={() => (setHsv(hexToHsv(c)), setText(c), onChange(c), sfx.tick())}
            className={`h-6 rounded-md border transition-transform hover:scale-110 ${c === value.toLowerCase() ? "border-white ring-2 ring-ice/60" : "border-white/15"}`}
            style={{ background: c }}
          />
        ))}
      </div>
    </div>
  );
}

const PRESETS: BannerFill[] = [
  { kind: "linear", colors: ["#5b8cff", "#c06bff"], angle: 120 },
  { kind: "linear", colors: ["#ff7eb3", "#ff758c", "#ffb199"], angle: 135 },
  { kind: "linear", colors: ["#0f2027", "#203a43", "#2c5364"], angle: 90 },
  { kind: "linear", colors: ["#11998e", "#38ef7d"], angle: 120 },
  { kind: "linear", colors: ["#f7971e", "#ffd200"], angle: 100 },
  { kind: "radial", colors: ["#fbc2eb", "#a6c1ee"], angle: 0 },
  { kind: "radial", colors: ["#3a1c71", "#d76d77", "#ffaf7b"], angle: 0 },
  { kind: "linear", colors: ["#000000", "#434343"], angle: 180 },
  { kind: "flat", colors: ["#1e293b"], angle: 0 },
  { kind: "flat", colors: ["#7c3aed"], angle: 0 },
];

/** Build a flat or gradient banner: type, up to four colour stops, direction, presets, with a live preview. */
export function BannerFillEditor({ initial, onSave }: { initial: BannerFill | null; onSave: (fill: BannerFill) => void }) {
  const [fill, setFill] = useState<BannerFill>(initial ?? DEFAULT_FILL);
  const [stop, setStop] = useState(0);
  const colors = fill.kind === "flat" ? fill.colors.slice(0, 1) : fill.colors.length >= 2 ? fill.colors : [fill.colors[0], fill.colors[0]];
  const active = Math.min(stop, colors.length - 1);
  const shown: BannerFill = { ...fill, colors };

  const setKind = (kind: BannerFill["kind"]) => {
    // Going back from flat to a gradient brings back a second colour.
    const cs = kind === "flat" ? fill.colors : fill.colors.length >= 2 ? fill.colors : [fill.colors[0], shift(fill.colors[0])];
    setFill({ ...fill, kind, colors: cs });
    sfx.tick();
  };
  const setColor = (hex: string) => setFill({ ...fill, colors: colors.map((c, i) => (i === active ? hex : c)) });

  return (
    <div className="grid gap-5 sm:grid-cols-[1fr_15rem]">
      <div className="space-y-4">
        <div className="h-28 w-full rounded-2xl border border-white/10 shadow-inner" style={{ background: fillCss(shown) }} aria-label="Preview" />
        <div className="inline-flex gap-0.5 rounded-full border border-white/[0.08] bg-black/30 p-0.5">
          {(["flat", "linear", "radial"] as const).map((k) => (
            <button key={k} type="button" onClick={() => setKind(k)} className={`h-8 rounded-full px-3.5 text-xs font-medium capitalize transition-colors ${fill.kind === k ? "bg-white/[0.12] text-white" : "text-slate-400 hover:text-white"}`}>
              {k === "flat" ? "Flat colour" : `${k} gradient`}
            </button>
          ))}
        </div>

        {fill.kind !== "flat" && (
          <div>
            <p className="eyebrow mb-2">Colours · pick one to change it</p>
            <div className="flex flex-wrap items-center gap-2">
              {colors.map((c, i) => (
                <span key={i} className="relative">
                  <button
                    type="button"
                    onClick={() => (setStop(i), sfx.tick())}
                    className={`h-10 w-10 rounded-xl border-2 transition ${i === active ? "border-white shadow-[0_0_0_3px_rgba(156,203,255,.45)]" : "border-white/15 hover:border-white/40"}`}
                    style={{ background: c }}
                    aria-label={`Colour ${i + 1}: ${c}`}
                  />
                  {colors.length > 2 && i === active && (
                    <button
                      type="button"
                      onClick={() => (setFill({ ...fill, colors: colors.filter((_, j) => j !== i) }), setStop(Math.max(0, i - 1)), sfx.clear())}
                      className="absolute -right-1.5 -top-1.5 grid h-4 w-4 place-items-center rounded-full bg-black/80 text-slate-300 hover:text-burn"
                      aria-label="Remove this colour"
                    >
                      <Icon name="close" size={9} />
                    </button>
                  )}
                </span>
              ))}
              {colors.length < 4 && (
                <button
                  type="button"
                  onClick={() => (setFill({ ...fill, colors: [...colors, shift(colors[colors.length - 1])] }), setStop(colors.length), sfx.tick())}
                  className="grid h-10 w-10 place-items-center rounded-xl border-2 border-dashed border-white/20 text-lg text-slate-400 hover:border-white/40 hover:text-white"
                  title="Add a colour"
                >
                  +
                </button>
              )}
              {colors.length >= 2 && (
                <button type="button" onClick={() => (setFill({ ...fill, colors: [...colors].reverse() }), sfx.tick())} className="ml-1 text-xs text-slate-400 hover:text-white" title="Reverse the colours">
                  ⇄ Reverse
                </button>
              )}
            </div>
          </div>
        )}

        {fill.kind === "linear" && (
          <label className="flex items-center gap-3 text-xs text-slate-400">
            Direction
            <input type="range" min={0} max={359} value={fill.angle} onChange={(e) => setFill({ ...fill, angle: Number(e.target.value) })} className="flex-1 accent-[#9ccbff]" />
            <span className="relative h-8 w-8 rounded-full border border-white/15" title={`${fill.angle}°`}>
              <span className="absolute bottom-1/2 left-[calc(50%-1px)] h-3 w-0.5 origin-bottom rounded bg-ice" style={{ transform: `rotate(${fill.angle}deg)` }} />
            </span>
            <span className="w-9 text-right tabular-nums text-slate-300">{fill.angle}°</span>
          </label>
        )}

        <div>
          <p className="eyebrow mb-2">Presets</p>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p, i) => (
              <button key={i} type="button" onClick={() => (setFill(p), setStop(0), sfx.tick())} className="h-8 w-12 rounded-lg border border-white/15 transition-transform hover:scale-105" style={{ background: fillCss(p) }} aria-label={`Preset ${i + 1}`} />
            ))}
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <ColorPicker value={colors[active]} onChange={setColor} />
        <button type="button" onClick={() => onSave(shown)} className="btn-flame h-10 w-full rounded-full text-sm font-semibold text-white">
          Use this banner
        </button>
      </div>
    </div>
  );
}

/** A neighbouring colour (hue turned a little), for a new gradient stop. */
function shift(hex: string) {
  const c = hexToHsv(hex);
  return hsvToHex({ h: (c.h + 40) % 360, s: Math.max(0.35, c.s), v: Math.max(0.45, c.v) });
}
