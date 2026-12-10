"use client";
// A card binder: two pages side by side in a ring binder, pockets in a grid, pages that turn in 3D.
// Turn with the arrows, ← / →, the mouse wheel, or by dragging a page corner. Drag a card onto
// another pocket to swap them (the order is saved per binder). Click a card to lift it out of its
// sleeve; click it again to flip it over. Paper stacks on each side show how far through you are.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { CardView } from "@/lib/collection";
import { CardArt } from "../art";
import { Icon } from "../icons";
import { CardInspect } from "../CardInspect";
import { sfx } from "@/lib/sfx";

export interface BinderLayout {
  cols: number;
  rows: number;
}

type Flip = { dir: 1 | -1; progress: number; dragging: boolean } | null;

const FLIP_MS = 700;

/** Lets a pocket lift its card into the inspect view. */
const InspectContext = createContext<(c: CardView, from: HTMLElement) => void>(() => {});
const LID_MS = 900;

export function Binder({
  cards,
  layout,
  title,
  subtitle,
  onSwap,
  cover,
  highlight,
  fullscreen,
  onOpenDetails,
  closing,
  onClosed,
  viewKey,
}: {
  /** Changes when the shown cards are a new set (a search): go back to the first page. */
  viewKey?: string;
  cards: CardView[];
  layout: BinderLayout;
  title: string;
  subtitle: string;
  /** Called when you drop one card on another pocket. */
  onSwap?: (fromIndex: number, toIndex: number) => void;
  /** Binder cover colour (CSS colour). */
  cover: string;
  /** Codes to glow (search matches). */
  highlight?: Set<string>;
  /** Fills the screen: sized to the window height. */
  fullscreen?: boolean;
  onOpenDetails: (code: string) => void;
  /** Swing the cover shut; onClosed fires when it lands. */
  closing?: boolean;
  onClosed?: () => void;
}) {
  const per = layout.cols * layout.rows;
  // Card pockets are 63×88 (a real card), plus page margins.
  const ratio = (2 * (layout.cols * 63 + 40)) / (layout.rows * 88 + 70);
  const pages = Math.max(1, Math.ceil(cards.length / per));
  // Spread 0: inside cover + page 1. Spread s: page 2s (left) + page 2s+1 (right).
  const spreads = Math.floor(pages / 2) + 1;
  const [spread, setSpread] = useState(0);
  const [flip, setFlip] = useState<Flip>(null);
  const [inspect, setInspect] = useState<{ card: CardView; from: HTMLElement } | null>(null);
  // The front cover: shut on arrival, swings open, swings shut again before the binder changes.
  const [lidOpen, setLidOpen] = useState(false);
  const [lidGone, setLidGone] = useState(false);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return (setLidOpen(true), setLidGone(true));
    let t2 = 0;
    const t1 = window.setTimeout(() => {
      sfx.binderOpen();
      setLidOpen(true);
      t2 = window.setTimeout(() => setLidGone(true), LID_MS + 40);
    }, 160);
    return () => (window.clearTimeout(t1), window.clearTimeout(t2));
  }, []);
  const closedRef = useRef(onClosed);
  closedRef.current = onClosed;
  useEffect(() => {
    if (!closing) return;
    setInspect(null);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return void closedRef.current?.();
    setLidGone(false);
    let t2 = 0;
    const t1 = window.setTimeout(() => {
      sfx.binderClose();
      setLidOpen(false);
      t2 = window.setTimeout(() => closedRef.current?.(), LID_MS + 60);
    }, 30);
    return () => (window.clearTimeout(t1), window.clearTimeout(t2));
  }, [closing]);
  const busy = !lidGone;
  const flipRef = useRef<Flip>(null);
  flipRef.current = flip;
  const bookRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (spread > spreads - 1) setSpread(Math.max(0, spreads - 1));
  }, [spread, spreads]);
  // A new search shows its results from the first page.
  const firstView = useRef(true);
  useEffect(() => {
    if (firstView.current) return void (firstView.current = false);
    setFlip(null);
    setInspect(null);
    setSpread(0);
  }, [viewKey]);

  /** Page n (1-based) as card slots; 0 is the inside cover, beyond the end is blank. */
  const pageCards = useCallback((n: number) => (n < 1 ? null : cards.slice((n - 1) * per, n * per)), [cards, per]);
  const leftOf = (s: number) => (s === 0 ? 0 : 2 * s);
  const rightOf = (s: number) => 2 * s + 1;

  const finish = useCallback((dir: 1 | -1, complete: boolean) => {
    setFlip({ dir, progress: complete ? 1 : 0, dragging: false });
    window.setTimeout(() => {
      if (complete) setSpread((s) => s + dir);
      setFlip(null);
    }, FLIP_MS);
  }, []);

  const turn = useCallback(
    (dir: 1 | -1) => {
      if (flipRef.current) return;
      const next = spread + dir;
      if (next < 0 || next > spreads - 1) return;
      sfx.page();
      setFlip({ dir, progress: 0, dragging: false });
      requestAnimationFrame(() => requestAnimationFrame(() => finish(dir, true)));
    },
    [spread, spreads, finish],
  );

  const jump = useCallback(
    (s: number) => {
      if (flipRef.current) return;
      const t = Math.max(0, Math.min(spreads - 1, s));
      if (t === spread) return;
      if (Math.abs(t - spread) === 1) return turn((t - spread) as 1 | -1);
      sfx.page();
      setSpread(t);
    },
    [spread, spreads, turn],
  );

  // Keyboard and wheel.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (inspect || busy) return;
      if (document.querySelector('[data-drawer-open="true"]')) return; // details drawer has the keyboard
      if (e.key === "ArrowRight" || e.key === "PageDown") turn(1);
      else if (e.key === "ArrowLeft" || e.key === "PageUp") turn(-1);
      else if (e.key === "Home") jump(0);
      else if (e.key === "End") jump(spreads - 1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [turn, jump, spreads, inspect, busy]);
  const wheelAt = useRef(0);
  const onWheel = (e: React.WheelEvent) => {
    if (inspect || busy || Math.abs(e.deltaY) < 30 || Date.now() - wheelAt.current < 500) return;
    wheelAt.current = Date.now();
    turn(e.deltaY > 0 ? 1 : -1);
  };

  // Drag a page corner (or edge) to turn it by hand.
  const startCornerDrag = (dir: 1 | -1) => (e: React.PointerEvent) => {
    if (flipRef.current) return;
    if (spread + dir < 0 || spread + dir > spreads - 1) return;
    e.preventDefault();
    const book = bookRef.current!.getBoundingClientRect();
    const startX = e.clientX;
    const pageW = book.width / 2;
    let moved = false;
    setFlip({ dir, progress: 0, dragging: true });
    const move = (ev: PointerEvent) => {
      const dx = (ev.clientX - startX) * -dir;
      if (Math.abs(dx) > 4) moved = true;
      setFlip({ dir, progress: Math.max(0, Math.min(1, dx / (pageW * 1.6))), dragging: true });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      const p = flipRef.current?.progress ?? 0;
      // A click without dragging turns the page all the way.
      const complete = !moved || p > 0.35;
      if (complete || p > 0.04) sfx.page();
      finish(dir, complete);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  // What shows under the turning leaf.
  const base = spread;
  const target = flip ? spread + flip.dir : spread;
  const staticLeft = flip && flip.dir === -1 ? leftOf(target) : leftOf(base);
  const staticRight = flip && flip.dir === 1 ? rightOf(target) : rightOf(base);
  const angle = flip ? flip.progress * 180 * -flip.dir : 0;
  // Shadow the turning leaf casts on the page it uncovers (strongest while it's low over the page).
  const cast = flip ? Math.max(0, 1 - flip.progress) * Math.sin(Math.max(0.15, flip.progress) * Math.PI) * 0.55 : 0;
  // Light across the leaf as it lifts.
  const sheen = flip ? Math.sin(flip.progress * Math.PI) : 0;

  // Paper stacks: how many leaves are on each side (drawn as up to 8 edges).
  const leavesLeft = Math.min(8, Math.ceil(spread * 0.6));
  const leavesRight = Math.min(8, Math.ceil((spreads - 1 - spread) * 0.6));

  const pageProps = { pageCards, layout, pages, onSwap, highlight, per, title, subtitle, cards };
  const maxH = fullscreen ? "100vh - 175px" : "100vh - 250px";

  return (
    <InspectContext.Provider value={(card, from) => !busy && setInspect({ card, from })}>
      <div className={`select-none ${fullscreen ? "binder-stage" : ""}`}>
        <div
          ref={bookRef}
          onWheel={onWheel}
          className={`binder-book relative mx-auto grid grid-cols-2 ${lidOpen ? "" : "binder-shut"} ${busy ? "pointer-events-none" : ""}`}
          style={{ "--cover": cover, aspectRatio: `${ratio}`, maxWidth: `min(100%, calc((${maxH}) * ${ratio}))` } as React.CSSProperties}
        >
          {/* Cover boards behind the pages, then the paper stacks. */}
          <div className="binder-cover binder-board absolute -inset-3 rounded-[22px]" />
          <div className="binder-left pointer-events-none absolute inset-0">
            <Stack side="left" n={leavesLeft} />
          </div>
          <Stack side="right" n={leavesRight} />

          <Side side="left" className="binder-left" castOn={flip?.dir === -1 ? cast : 0}>
            <PageFace n={staticLeft} {...pageProps} />
          </Side>
          <Side side="right" castOn={flip?.dir === 1 ? cast : 0}>
            <PageFace n={staticRight} {...pageProps} />
          </Side>

          {/* The turning leaf: front is the page being turned, back is the page it reveals. */}
          {flip && (
            <div
              className="binder-leaf absolute inset-y-0 w-1/2"
              style={{
                left: flip.dir === 1 ? "50%" : 0,
                transformOrigin: flip.dir === 1 ? "left center" : "right center",
                transform: `rotateY(${angle}deg)`,
                transition: flip.dragging ? "none" : `transform ${FLIP_MS}ms cubic-bezier(.3,.7,.25,1)`,
              }}
            >
              <div className="binder-face absolute inset-0">
                <Paper side={flip.dir === 1 ? "right" : "left"}>
                  <PageFace n={flip.dir === 1 ? rightOf(base) : leftOf(base)} {...pageProps} />
                </Paper>
                <div
                  className="pointer-events-none absolute inset-0 rounded-[inherit]"
                  style={{
                    background: `linear-gradient(${flip.dir === 1 ? 90 : 270}deg, rgba(0,0,0,${0.45 * sheen}), transparent 45%, rgba(255,255,255,${0.1 * sheen}) 80%, transparent)`,
                  }}
                />
              </div>
              <div className="binder-face binder-back absolute inset-0">
                <Paper side={flip.dir === 1 ? "left" : "right"}>
                  <PageFace n={flip.dir === 1 ? leftOf(target) : rightOf(target)} {...pageProps} />
                </Paper>
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{ background: `linear-gradient(${flip.dir === 1 ? 270 : 90}deg, rgba(0,0,0,${0.35 * sheen}), transparent 55%)` }}
                />
              </div>
            </div>
          )}

          <div className="binder-rings pointer-events-none absolute inset-y-[7%] left-1/2 z-20 flex -translate-x-1/2 flex-col justify-around">
            {[0, 1, 2].map((i) => (
              <span key={i} className="binder-ring" />
            ))}
          </div>

          {/* Page edges: drag (or click) to turn. */}
          {spread > 0 && <button type="button" aria-label="Previous page" onPointerDown={startCornerDrag(-1)} className="binder-corner binder-corner-left" />}
          {spread < spreads - 1 && <button type="button" aria-label="Next page" onPointerDown={startCornerDrag(1)} className="binder-corner binder-corner-right" />}

          {/* Front cover: shut over the right page, swinging open onto the left. */}
          {!lidGone && (
            <div
              className="binder-lid absolute -bottom-3 -right-3 -top-3 left-1/2"
              style={{ transform: `rotateY(${lidOpen ? -180 : 0}deg)`, transition: `transform ${LID_MS}ms cubic-bezier(.55,.05,.3,1)` }}
            >
              <div className="binder-face binder-cover binder-lid-front absolute inset-0">
                <div className="binder-lid-plate">
                  <Icon name="binder" size={26} className="mx-auto text-white/70" />
                  <p className="mt-1.5 font-serif text-2xl italic text-white">{title}</p>
                  <p className="font-mono text-[10px] tracking-widest text-white/50">{cards.length} CARDS</p>
                </div>
              </div>
              <div className="binder-face binder-back absolute bottom-3 left-0 right-3 top-3">
                <Paper side="left">
                  <PageFace n={leftOf(spread)} {...pageProps} />
                </Paper>
              </div>
            </div>
          )}

          {inspect && <CardInspect card={inspect.card} origin={inspect.from} onClose={() => setInspect(null)} onOpenDetails={onOpenDetails} />}
        </div>

        <Controls spread={spread} spreads={spreads} pages={pages} turn={turn} jump={jump} leftOf={leftOf} rightOf={rightOf} />
      </div>
    </InspectContext.Provider>
  );
}

/** The edges of the pages under this one: thicker the more pages are on that side. */
function Stack({ side, n }: { side: "left" | "right"; n: number }) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <div
          key={i}
          className={`binder-stack binder-stack-${side} absolute inset-y-0 w-1/2`}
          style={{ [side]: 0, transform: `translate(${(side === "left" ? -1 : 1) * (i + 1) * 2.4}px, ${(i + 1) * 1.5}px)`, zIndex: 1 - i / 10, opacity: 1 - i * 0.07 }}
        />
      ))}
    </>
  );
}

function Side({ side, castOn = 0, className = "", children }: { side: "left" | "right"; castOn?: number; className?: string; children: React.ReactNode }) {
  return (
    <div className={`relative z-10 h-full ${className}`}>
      <Paper side={side}>{children}</Paper>
      {castOn > 0 && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: `linear-gradient(${side === "right" ? 90 : 270}deg, rgba(0,0,0,${castOn}), rgba(0,0,0,${castOn * 0.25}) 50%, transparent)` }}
        />
      )}
    </div>
  );
}

/** One sheet of binder paper with its gutter shadow and punched holes. */
function Paper({ side, children }: { side: "left" | "right"; children: React.ReactNode }) {
  return (
    <div className={`binder-paper binder-paper-${side} h-full`}>
      <div className={`binder-holes binder-holes-${side}`}>
        {[0, 1, 2].map((i) => (
          <span key={i} />
        ))}
      </div>
      {children}
    </div>
  );
}

function PageFace({
  n,
  pageCards,
  layout,
  pages,
  onSwap,
  highlight,
  per,
  title,
  subtitle,
  cards,
}: {
  n: number;
  pageCards: (n: number) => CardView[] | null;
  layout: BinderLayout;
  pages: number;
  onSwap?: (a: number, b: number) => void;
  highlight?: Set<string>;
  per: number;
  title: string;
  subtitle: string;
  cards: CardView[];
}) {
  if (n === 0) return <InsideCover title={title} subtitle={subtitle} cards={cards} pages={pages} />;
  if (n > pages) return <div className="grid h-full place-items-center text-xs text-slate-500/60">{n === pages + 1 ? "End of binder" : ""}</div>;
  const list = pageCards(n) ?? [];
  const framed = list.filter((c) => c.frame).length;
  const burns = list.filter((c) => c.decision?.choice === "burn").length;
  return (
    <div className="flex h-full flex-col">
      <div className="grid flex-1 gap-[3.2%] p-[5.5%] pb-[2%]" style={{ gridTemplateColumns: `repeat(${layout.cols}, 1fr)`, gridTemplateRows: `repeat(${layout.rows}, 1fr)` }}>
        {Array.from({ length: per }, (_, i) => (
          <Pocket key={i} card={list[i]} index={(n - 1) * per + i} onSwap={onSwap} glow={!!list[i] && !!highlight?.has(list[i].code)} />
        ))}
      </div>
      <p className="pb-[2.5%] text-center font-mono text-[10px] text-slate-500">
        Page {n} · {list.length}/{per} pockets
        {framed ? ` · ${framed} framed` : ""}
        {burns ? ` · ${burns} to burn` : ""}
      </p>
    </div>
  );
}

function InsideCover({ title, subtitle, cards, pages }: { title: string; subtitle: string; cards: CardView[]; pages: number }) {
  const series = new Set(cards.map((c) => c.series)).size;
  const framed = cards.filter((c) => c.frame).length;
  return (
    <div className="binder-inside flex h-full flex-col items-center justify-center gap-3 p-[10%] text-center">
      <div className="binder-label">
        <Icon name="binder" size={30} className="mx-auto text-ice/70" />
        <p className="mt-2 font-serif text-3xl italic text-white">{title}</p>
        <p className="text-sm text-slate-400">{subtitle}</p>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-4 text-center">
        {[
          ["cards", cards.length],
          ["series", series],
          ["pages", pages],
        ].map(([l, v]) => (
          <div key={l}>
            <p className="text-xl font-semibold tabular-nums text-white">{Number(v).toLocaleString("en-US")}</p>
            <p className="eyebrow">{l}</p>
          </div>
        ))}
      </div>
      {framed > 0 && <p className="text-xs text-violet-200/80">{framed} framed</p>}
      <p className="mt-4 text-[11px] text-slate-500">→ or drag the page edge to turn · click a card to take it out</p>
    </div>
  );
}

/** A small, stable tilt per card so the binder doesn't look machine-perfect. */
const jitter = (code: string) => {
  let h = 0;
  for (const ch of code) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return { r: ((h % 100) / 100) * 1.6 - 0.8, x: (((h >> 8) % 100) / 100) * 1.4 - 0.7 };
};

/** A clear plastic pocket. The card tilts toward the mouse and catches the light. */
function Pocket({ card, index, onSwap, glow }: { card?: CardView; index: number; onSwap?: (a: number, b: number) => void; glow: boolean }) {
  const lift = useContext(InspectContext);
  const ref = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState(false);
  const foil = !!card && (!!card.frame || !!card.dyeCode || card.quality === 4);
  const j = card ? jitter(card.code) : { r: 0, x: 0 };

  const onMove = (e: React.PointerEvent) => {
    const el = ref.current;
    if (!el || e.pointerType === "touch") return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    el.style.setProperty("--rx", `${(0.5 - y) * 14}deg`);
    el.style.setProperty("--ry", `${(x - 0.5) * 16}deg`);
    el.style.setProperty("--mx", `${x * 100}%`);
    el.style.setProperty("--my", `${y * 100}%`);
  };
  const onLeave = () => {
    ref.current?.style.setProperty("--rx", "0deg");
    ref.current?.style.setProperty("--ry", "0deg");
  };

  return (
    <div
      className={`binder-pocket relative ${over ? "binder-pocket-over" : ""}`}
      onDragOver={(e) => {
        if (!onSwap || !e.dataTransfer.types.includes("text/x-binder-index")) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        setOver(false);
        const from = Number(e.dataTransfer.getData("text/x-binder-index"));
        if (onSwap && Number.isFinite(from) && from !== index) {
          e.preventDefault();
          sfx.slide();
          onSwap(from, index);
        }
      }}
    >
      {card && (
        <div
          ref={ref}
          draggable={!!onSwap}
          onDragStart={(e) => {
            e.dataTransfer.setData("text/x-binder-index", String(index));
            e.dataTransfer.effectAllowed = "move";
          }}
          onPointerMove={onMove}
          onPointerLeave={onLeave}
          onClick={(e) => lift(card, e.currentTarget)}
          className={`binder-card ${foil ? "binder-foil" : ""} ${glow ? "binder-glow" : ""}`}
          style={{ "--jr": `${j.r}deg`, "--jx": `${j.x}%` } as React.CSSProperties}
          title={`${card.character} · ${card.series}\n${card.code} · #${card.number} · ★${card.quality}${card.frame ? ` · ${card.frame}` : ""}\nClick to take it out${onSwap ? " · drag to move" : ""}`}
        >
          <CardArt code={card.code} character={card.character} series={card.series} frame={card.frame} size="sm" className="w-full! rounded-[6%]!" />
          <span className="binder-shine" />
          <span className="binder-name">{card.character}</span>
        </div>
      )}
      <span className="binder-sleeve" />
    </div>
  );
}

function Controls({
  spread,
  spreads,
  pages,
  turn,
  jump,
  leftOf,
  rightOf,
}: {
  spread: number;
  spreads: number;
  pages: number;
  turn: (d: 1 | -1) => void;
  jump: (s: number) => void;
  leftOf: (s: number) => number;
  rightOf: (s: number) => number;
}) {
  const label = useMemo(() => {
    const l = leftOf(spread), r = Math.min(rightOf(spread), pages);
    if (spread === 0) return `Cover · 1`;
    return l > pages ? "End" : l === r ? `${l}` : `${l}–${r}`;
  }, [spread, pages, leftOf, rightOf]);
  const btn = "grid h-9 w-9 place-items-center rounded-full border border-white/[0.08] text-slate-300 hover:border-ice/40 hover:text-white disabled:opacity-30";
  return (
    <div className="mt-6 flex items-center justify-center gap-2">
      <button type="button" className={btn} disabled={spread === 0} onClick={() => jump(0)} aria-label="First page">
        «
      </button>
      <button type="button" className={btn} disabled={spread === 0} onClick={() => turn(-1)} aria-label="Previous page">
        <Icon name="chevron" size={15} className="rotate-180" />
      </button>
      <span className="min-w-36 text-center font-mono text-xs text-slate-300">
        Page {label} <span className="text-slate-500">/ {pages}</span>
      </span>
      <button type="button" className={btn} disabled={spread >= spreads - 1} onClick={() => turn(1)} aria-label="Next page">
        <Icon name="chevron" size={15} />
      </button>
      <button type="button" className={btn} disabled={spread >= spreads - 1} onClick={() => jump(spreads - 1)} aria-label="Last page">
        »
      </button>
      <input type="range" min={0} max={Math.max(0, spreads - 1)} value={spread} onChange={(e) => jump(Number(e.target.value))} className="ml-3 w-40 accent-[#9ccbff]" aria-label="Jump to page" />
    </div>
  );
}
