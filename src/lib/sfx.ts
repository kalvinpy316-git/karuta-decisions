// UI sound effects, synthesized with Web Audio (no audio files). Off switch and volume live in localStorage.
"use client";

type Wave = OscillatorType;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const listeners = new Set<() => void>();

export function sfxSettings() {
  if (typeof window === "undefined") return { on: false, volume: 0.5 };
  return {
    on: localStorage.getItem("sfx-on") !== "0",
    volume: Number(localStorage.getItem("sfx-volume") ?? "0.5"),
  };
}

export function setSfx(next: { on?: boolean; volume?: number }) {
  if (next.on !== undefined) localStorage.setItem("sfx-on", next.on ? "1" : "0");
  if (next.volume !== undefined) localStorage.setItem("sfx-volume", String(next.volume));
  if (master) master.gain.value = sfxSettings().volume * 0.6;
  listeners.forEach((l) => l());
}

export function onSfxChange(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

function audio() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = sfxSettings().volume * 0.6;
    // A gentle compressor keeps stacked sounds from clipping.
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp).connect(ctx.destination);
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function tone(o: { f: number; to?: number; wave?: Wave; dur?: number; gain?: number; at?: number; attack?: number }) {
  const c = audio();
  const t = c.currentTime + (o.at ?? 0);
  const dur = o.dur ?? 0.12;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = o.wave ?? "sine";
  osc.frequency.setValueAtTime(o.f, t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(o.gain ?? 0.2, t + (o.attack ?? 0.006));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(master!);
  osc.start(t);
  osc.stop(t + dur + 0.03);
}

function noise(o: { dur: number; from: number; to: number; gain?: number; at?: number; type?: BiquadFilterType; q?: number }) {
  const c = audio();
  const t = c.currentTime + (o.at ?? 0);
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * o.dur), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = o.type ?? "bandpass";
  f.Q.value = o.q ?? 1.2;
  f.frequency.setValueAtTime(o.from, t);
  f.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(o.gain ?? 0.15, t + o.dur * 0.25);
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  src.connect(f).connect(g).connect(master!);
  src.start(t);
}

const play = (fn: () => void) => () => {
  if (typeof window === "undefined" || !sfxSettings().on) return;
  try {
    fn();
  } catch {
    /* audio unavailable */
  }
};

export const sfx = {
  /** Small taps: nav, filters, switches. */
  tick: play(() => tone({ f: 2200, to: 1600, wave: "triangle", dur: 0.035, gain: 0.07 })),
  /** Keep: bright rising two-note chime. */
  keep: play(() => {
    tone({ f: 659, dur: 0.16, gain: 0.16 });
    tone({ f: 988, dur: 0.26, gain: 0.15, at: 0.07 });
    tone({ f: 1976, dur: 0.18, gain: 0.03, at: 0.07 });
  }),
  /** Use: soft mid blip with a little lift. */
  use: play(() => {
    tone({ f: 523, to: 784, wave: "triangle", dur: 0.14, gain: 0.16 });
    tone({ f: 1046, dur: 0.12, gain: 0.04, at: 0.05 });
  }),
  /** Burn: falling whoosh with a low thump. */
  burn: play(() => {
    noise({ dur: 0.32, from: 2400, to: 260, gain: 0.2, type: "lowpass", q: 0.8 });
    tone({ f: 190, to: 60, dur: 0.28, gain: 0.22 });
  }),
  /** Cleared a decision. */
  clear: play(() => tone({ f: 620, to: 380, wave: "triangle", dur: 0.1, gain: 0.08 })),
  /** Copied to clipboard: quick sparkle. */
  copy: play(() => {
    tone({ f: 1318, dur: 0.07, gain: 0.08 });
    tone({ f: 1760, dur: 0.12, gain: 0.08, at: 0.05 });
  }),
  /** Import or save worked: short rising arpeggio. */
  success: play(() => [523, 659, 784, 1047].forEach((f, i) => tone({ f, dur: 0.18, gain: 0.11, at: i * 0.06 }))),
  /** Something failed: two low buzzes. */
  error: play(() => {
    tone({ f: 196, wave: "square", dur: 0.09, gain: 0.05 });
    tone({ f: 165, wave: "square", dur: 0.14, gain: 0.05, at: 0.11 });
  }),
  /** Drawer opens / closes: airy sweep. */
  open: play(() => noise({ dur: 0.2, from: 500, to: 2600, gain: 0.07, q: 0.9 })),
  close: play(() => noise({ dur: 0.18, from: 2600, to: 500, gain: 0.06, q: 0.9 })),
};

export type SfxName = keyof typeof sfx;
