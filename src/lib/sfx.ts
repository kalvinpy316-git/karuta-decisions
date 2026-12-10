// UI sound effects, synthesized with Web Audio (no audio files).
// On/off and volume come from the app settings (Settings → Sound) via configureSfx.

type Wave = OscillatorType;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const state = { on: true, volume: 0.5 };

export function configureSfx(next: { on: boolean; volume: number }) {
  state.on = next.on;
  state.volume = next.volume;
  if (master) master.gain.value = state.volume * 0.6;
}

function audio() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = state.volume * 0.6;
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

/** When the last sound was asked for (ms, performance.now), so the global click sound can stay out of the way. */
let lastAt = 0;
export const lastSfxAt = () => lastAt;

const play = (fn: () => void) => () => {
  if (typeof window === "undefined") return;
  lastAt = performance.now();
  if (!state.on || state.volume <= 0) return;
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
  /** Trade: quick two-note swap, down then up. */
  trade: play(() => {
    tone({ f: 784, to: 587, wave: "triangle", dur: 0.1, gain: 0.14 });
    tone({ f: 587, to: 880, wave: "triangle", dur: 0.14, gain: 0.14, at: 0.09 });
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
  /** Binder page turning: a papery swish and a soft landing. */
  page: play(() => {
    noise({ dur: 0.34, from: 900, to: 4200, gain: 0.09, type: "bandpass", q: 0.6 });
    noise({ dur: 0.12, from: 1800, to: 600, gain: 0.05, type: "lowpass", q: 0.7, at: 0.3 });
  }),
  /** Card slid out of / back into a sleeve. */
  slide: play(() => noise({ dur: 0.16, from: 3000, to: 1400, gain: 0.05, type: "highpass", q: 0.5 })),
  /** Card pulled up out of its sleeve: rising swish with a light tick at the end. */
  pull: play(() => {
    noise({ dur: 0.22, from: 1200, to: 5200, gain: 0.07, type: "bandpass", q: 0.7 });
    tone({ f: 1400, to: 1900, wave: "triangle", dur: 0.06, gain: 0.04, at: 0.18 });
  }),
  /** Card tucked back into its sleeve: falling swish and a soft tap. */
  tuck: play(() => {
    noise({ dur: 0.22, from: 4800, to: 1100, gain: 0.07, type: "bandpass", q: 0.7 });
    tone({ f: 420, to: 300, wave: "triangle", dur: 0.07, gain: 0.07, at: 0.2 });
  }),
  /** Card flipped over in the hand: quick flick. */
  flip: play(() => {
    noise({ dur: 0.1, from: 2600, to: 6000, gain: 0.06, type: "highpass", q: 0.6 });
    tone({ f: 900, to: 1300, wave: "triangle", dur: 0.05, gain: 0.04, at: 0.06 });
  }),
  /** Binder cover swinging open: low creak-swish and a soft landing thump. */
  binderOpen: play(() => {
    noise({ dur: 0.6, from: 300, to: 1600, gain: 0.08, type: "bandpass", q: 0.5 });
    tone({ f: 140, to: 90, dur: 0.22, gain: 0.14, at: 0.62 });
    noise({ dur: 0.1, from: 900, to: 300, gain: 0.05, type: "lowpass", q: 0.7, at: 0.62 });
  }),
  /** Binder cover swinging shut: swish down and a firmer clap. */
  binderClose: play(() => {
    noise({ dur: 0.55, from: 1600, to: 300, gain: 0.08, type: "bandpass", q: 0.5 });
    tone({ f: 120, to: 70, dur: 0.2, gain: 0.18, at: 0.58 });
    noise({ dur: 0.08, from: 2000, to: 400, gain: 0.09, type: "lowpass", q: 0.8, at: 0.58 });
  }),
  /** Any button without a sound of its own: a soft, rounded tap. */
  tap: play(() => {
    tone({ f: 1100, to: 760, wave: "sine", dur: 0.05, gain: 0.07 });
    noise({ dur: 0.025, from: 4000, to: 2500, gain: 0.025, type: "highpass", q: 0.6 });
  }),
  /** Following a link to another page: a light upward swish. */
  nav: play(() => {
    tone({ f: 880, to: 1320, wave: "triangle", dur: 0.06, gain: 0.05 });
    noise({ dur: 0.08, from: 1800, to: 4200, gain: 0.025, q: 0.8 });
  }),
  /** Switch or checkbox turned on: rising click. */
  toggleOn: play(() => {
    tone({ f: 700, to: 1050, wave: "triangle", dur: 0.06, gain: 0.08 });
    tone({ f: 1400, dur: 0.05, gain: 0.03, at: 0.04 });
  }),
  /** Switch or checkbox turned off: falling click. */
  toggleOff: play(() => tone({ f: 900, to: 560, wave: "triangle", dur: 0.06, gain: 0.07 })),
  /** A dropdown choice made. */
  select: play(() => {
    tone({ f: 1046, dur: 0.04, gain: 0.05 });
    tone({ f: 1318, dur: 0.07, gain: 0.05, at: 0.035 });
  }),
  /** A popup or dialog appears: bubbly pop. */
  popOpen: play(() => {
    tone({ f: 420, to: 880, wave: "sine", dur: 0.09, gain: 0.1 });
    noise({ dur: 0.12, from: 800, to: 3200, gain: 0.04, q: 0.9 });
  }),
  /** A popup or dialog goes away. */
  popClose: play(() => {
    tone({ f: 760, to: 380, wave: "sine", dur: 0.08, gain: 0.08 });
    noise({ dur: 0.1, from: 3000, to: 700, gain: 0.03, q: 0.9 });
  }),
  /** Something removed (a tag off a card, an item from a list): soft downward plip. */
  remove: play(() => {
    tone({ f: 520, to: 260, wave: "triangle", dur: 0.09, gain: 0.08 });
    noise({ dur: 0.06, from: 1500, to: 500, gain: 0.03, type: "lowpass", q: 0.7, at: 0.02 });
  }),
  /** Starting a profile: a rising whoosh into a warm chord. */
  launch: play(() => {
    noise({ dur: 0.55, from: 300, to: 5000, gain: 0.09, q: 0.6 });
    [392, 523, 659, 784].forEach((f, i) => tone({ f, dur: 0.5, gain: 0.07, at: 0.35 + i * 0.03, attack: 0.03 }));
  }),
  /** Hovering a focused profile in the picker: a tiny glassy ping. */
  hover: play(() => tone({ f: 2600, to: 2900, wave: "sine", dur: 0.03, gain: 0.025 })),
  /** A change dot dismissed or something marked as seen. */
  seen: play(() => tone({ f: 1567, to: 2093, wave: "sine", dur: 0.06, gain: 0.04 })),
  /** A worker placed on the job board: solid two-note clunk. */
  assign: play(() => {
    tone({ f: 330, to: 440, wave: "triangle", dur: 0.1, gain: 0.14 });
    tone({ f: 660, dur: 0.16, gain: 0.08, at: 0.07 });
  }),
};

export type SfxName = keyof typeof sfx;
