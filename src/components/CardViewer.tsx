"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useArtUrl } from "./art";
import { CardBack, CardFront, isFoil, useCardKeys } from "./CardInspect";
import type { CardView } from "@/lib/collection";
import { sfx } from "@/lib/sfx";

/**
 * Full-screen viewer that cycles through a list of cards, one centred at a time.
 * Click the arrow buttons, scroll, or use the arrow keys to move; it wraps around.
 * Same keys as the held card: Space (or a click on the card) flips it, D opens its details, Esc closes.
 */
export function CardViewer({
  cards,
  start,
  onClose,
  onDetails,
}: {
  cards: CardView[];
  start: number;
  onClose: () => void;
  onDetails: (code: string) => void;
}) {
  const [i, setI] = useState(start);
  const [back, setBack] = useState(false);
  const n = cards.length;
  const card = cards[((i % n) + n) % n];

  const step = useCallback(
    (d: number) => {
      if (n < 2) return;
      sfx.tick();
      setBack(false);
      setI((x) => (((x + d) % n) + n) % n);
    },
    [n],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // The details drawer handles its own keys while it is open.
      if (document.querySelector('[data-drawer-open="true"]')) return;
      if (e.key === "ArrowRight" || e.key === "ArrowDown" || e.key === "PageDown") step(1);
      else if (e.key === "ArrowLeft" || e.key === "ArrowUp" || e.key === "PageUp") step(-1);
      else if (e.key === "Home") setI(0);
      else if (e.key === "End") setI(n - 1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step, n]);

  const drawerOpen = () => !!document.querySelector('[data-drawer-open="true"]');
  const flip = () => (sfx.flip(), setBack((b) => !b));
  useCardKeys({ onFlip: flip, onDetails: () => card && onDetails(card.code), onClose: () => (sfx.close(), onClose()), paused: drawerOpen });

  // One step per wheel gesture: trackpads send many small events, so wait for a short pause.
  const wheelAt = useRef(0);
  const onWheel = (e: React.WheelEvent) => {
    if (Math.abs(e.deltaY) < 4 && Math.abs(e.deltaX) < 4) return;
    const now = Date.now();
    const quiet = now - wheelAt.current > 180;
    wheelAt.current = now;
    if (!quiet) return;
    step((Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX) > 0 ? 1 : -1);
  };

  // Lock page scroll underneath.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  // Warm the cache for the next and previous card so stepping is instant.
  const artUrl = useArtUrl();
  useEffect(() => {
    if (n < 2) return;
    for (const c of [cards[(i + 1) % n], cards[(i - 1 + n) % n]]) {
      const u = artUrl(c);
      if (u) new Image().src = u;
    }
  }, [i, n, cards, artUrl]);

  // Same tilt as the inspect view: the card leans toward the mouse and the shine follows it.
  const tilt = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    el.style.setProperty("--rx", `${(0.5 - y) * 18}deg`);
    el.style.setProperty("--ry", `${(x - 0.5) * 22}deg`);
    el.style.setProperty("--mx", `${x * 100}%`);
    el.style.setProperty("--my", `${y * 100}%`);
  };
  const untilt = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.style.setProperty("--rx", "0deg");
    e.currentTarget.style.setProperty("--ry", "0deg");
  };

  const close = () => (sfx.close(), onClose());
  if (!card) return null;

  return createPortal(
    <div
      className="binder-inspect fixed inset-0 z-40 select-none"
      onWheel={onWheel}
      onClick={(e) => e.target === e.currentTarget && close()}
      role="dialog"
      aria-label={`${card.character}, card ${i + 1} of ${n}`}
    >
      {/* Top bar: position and close. */}
      <div className="absolute inset-x-0 top-0 flex items-center justify-between p-4 pl-6" onClick={(e) => e.stopPropagation()}>
        <span className="font-mono text-xs text-slate-400">
          {i + 1} / {n}
        </span>
        <button type="button" onClick={close} className="btn-glass inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs text-slate-200" title="Close (Esc)">
          Close <kbd className="text-[10px] text-slate-500">Esc</kbd>
        </button>
      </div>

      {n > 1 && (
        <>
          <Arrow side="left" onClick={() => step(-1)} />
          <Arrow side="right" onClick={() => step(1)} />
        </>
      )}

      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-4 px-24">
        <div
          key={card.code}
          className={`viewer-card pointer-events-auto cursor-pointer ${back ? "is-back" : ""} ${isFoil(card) ? "binder-foil" : ""}`}
          onClick={(e) => (e.stopPropagation(), flip())}
          onPointerMove={tilt}
          onPointerLeave={untilt}
          title="Click or Space to flip · D for details"
        >
          {/* Tilts toward the mouse in 3D; a card's own Karuta frame stands off the card. */}
          <div className="viewer-tilt">
            <CardFront card={card} />
            <CardBack card={card} />
          </div>
        </div>
        <div className="pointer-events-auto text-center" onClick={(e) => e.stopPropagation()}>
          <p className="text-base font-medium text-white">{card.character}</p>
          <p className="text-xs text-slate-400">
            {card.series} · <span className="font-mono">{card.code}</span> · #{card.number} · {card.score} pts
          </p>
          <div className="mt-2 flex justify-center gap-2">
            <button type="button" onClick={flip} className="btn-glass inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs text-slate-200">
              Flip <kbd className="ml-0.5">Space</kbd>
            </button>
            <button type="button" onClick={() => onDetails(card.code)} className="btn-glass inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs text-slate-200">
              Details <kbd className="ml-0.5">D</kbd>
            </button>
          </div>
        </div>
      </div>

    </div>,
    document.body,
  );
}

function Arrow({ side, onClick }: { side: "left" | "right"; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      aria-label={side === "left" ? "Previous card" : "Next card"}
      className={`absolute top-1/2 z-10 grid h-16 w-16 -translate-y-1/2 place-items-center rounded-full text-white/70 transition hover:bg-white/10 hover:text-white ${
        side === "left" ? "left-[max(1rem,calc(50%-min(24rem,40vw)))]" : "right-[max(1rem,calc(50%-min(24rem,40vw)))]"
      }`}
    >
      <svg width="30" height="34" viewBox="0 0 30 34" aria-hidden className={side === "left" ? "rotate-180" : ""}>
        <path d="M2 2 L28 17 L2 32 Z" fill="currentColor" />
      </svg>
    </button>
  );
}
