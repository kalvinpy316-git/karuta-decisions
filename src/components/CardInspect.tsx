"use client";
// A card held up close: tilt it with the mouse, click to flip it over and read the back.
// Given the element it came from (a binder pocket, the details drawer art), it slides up out of
// that spot on the way in and tucks back into it on the way out.
import { createPortal } from "react-dom";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CardView } from "@/lib/collection";
import { CardArt, KARUTA_FIT, isKarutaCanvas, useArt } from "./art";
import { Icon } from "./icons";
import { Grade, Stars, fmt } from "./ui";
import { effortGrade } from "@/lib/workers";
import { sfx } from "@/lib/sfx";

const IN_MS = 520;
const OUT_MS = 440;

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Keyframes that carry the held card between its resting spot and the origin rect. */
function travel(held: DOMRect, from: DOMRect, outward: boolean): Keyframe[] {
  const s = from.width / held.width;
  const dx = from.left + from.width / 2 - (held.left + held.width / 2);
  const dy = from.top + from.height / 2 - (held.top + held.height / 2);
  const inPocket = { transform: `translate(${dx}px, ${dy}px) scale(${s})`, opacity: 1 };
  // Out of the sleeve first: straight up by most of the card's own height, a touch bigger.
  const lifted = { transform: `translate(${dx}px, ${dy - from.height * 0.75}px) scale(${s * 1.12})`, opacity: 1 };
  const held0 = { transform: "none", opacity: 1 };
  return outward
    ? [{ ...inPocket, offset: 0 }, { ...lifted, offset: 0.3 }, { ...held0, offset: 1 }]
    : [{ ...held0, offset: 0 }, { ...lifted, offset: 0.7 }, { ...inPocket, offset: 1 }];
}

export function CardInspect({
  card,
  origin,
  onClose,
  onOpenDetails,
  detailsBehind,
}: {
  card: CardView;
  /** Where the card came from; it returns there when put back. */
  origin?: HTMLElement | null;
  onClose: () => void;
  onOpenDetails?: (code: string) => void;
  /** Opened from the details drawer: D just puts the card back. */
  detailsBehind?: boolean;
}) {
  const [back, setBack] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const shade = useRef<HTMLDivElement>(null);
  const closing = useRef(false);
  const foil = isFoil(card);

  // Pull out: hide the card in its pocket and fly the held one out of that spot.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    sfx.pull();
    if (origin) origin.style.visibility = "hidden";
    if (reduced()) return;
    const ease = "cubic-bezier(.2,.8,.2,1)";
    shade.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: "ease-out" });
    if (origin && origin.isConnected) {
      el.animate(travel(el.getBoundingClientRect(), origin.getBoundingClientRect(), true), { duration: IN_MS, easing: ease });
    } else {
      el.animate([{ transform: "translateY(30px) scale(.6)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 350, easing: ease });
    }
    return () => {
      if (origin) origin.style.visibility = "";
    };
  }, [origin]);

  // Put back: reverse the trip into the pocket (wherever it is now), then hand control back.
  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    sfx.tuck();
    const el = ref.current;
    const done = () => {
      if (origin) origin.style.visibility = "";
      onClose();
    };
    if (!el || reduced()) return done();
    setBack(false);
    const ease = "cubic-bezier(.5,0,.3,1)";
    shade.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: OUT_MS, easing: "ease-in", fill: "forwards" });
    const a =
      origin && origin.isConnected
        ? el.animate(travel(el.getBoundingClientRect(), origin.getBoundingClientRect(), false), { duration: OUT_MS, easing: ease, fill: "forwards" })
        : el.animate([{ transform: "none", opacity: 1 }, { transform: "translateY(30px) scale(.6)", opacity: 0 }], { duration: 260, easing: ease, fill: "forwards" });
    a.onfinish = done;
  }, [origin, onClose]);

  // Same keys as every 3D card view (useCardKeys): Space flips, D opens details, Esc puts it back.
  useCardKeys({ onFlip: () => flip(), onDetails: () => details(), onClose: () => close() });

  // D: open the card's details (or, from the drawer, go back to them).
  const details = () => {
    if (closing.current) return;
    if (onOpenDetails) onOpenDetails(card.code);
    else if (detailsBehind) close();
  };
  const flip = () => {
    if (closing.current) return;
    sfx.flip();
    setBack((b) => !b);
  };

  const onMove = (e: React.PointerEvent) => {
    const el = ref.current;
    if (!el || closing.current) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    el.style.setProperty("--rx", `${(0.5 - y) * 18}deg`);
    el.style.setProperty("--ry", `${(x - 0.5) * 22}deg`);
    el.style.setProperty("--mx", `${x * 100}%`);
    el.style.setProperty("--my", `${y * 100}%`);
  };


  // Drawn on top of everything: into the fullscreen element when there is one, else the page body.
  return createPortal(
    <div className="binder-inspect held-stage fixed inset-0 z-[60] grid place-items-center" onClick={close}>
      <div ref={shade} className="binder-inspect-shade absolute inset-0" />
      <div className="relative flex flex-col items-center gap-4" onClick={(e) => e.stopPropagation()}>
        <div
          ref={ref}
          className={`binder-held ${back ? "is-back" : ""} ${foil ? "binder-foil" : ""}`}
          onPointerMove={onMove}
          onPointerLeave={() => (ref.current?.style.setProperty("--rx", "0deg"), ref.current?.style.setProperty("--ry", "0deg"))}
          onClick={flip}
          title="Click to flip"
        >
          <div className="binder-held-inner">
            <CardFront card={card} />
            <CardBack card={card} />
          </div>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={flip} className="btn-glass inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs text-slate-200">
            <Icon name="flip" size={13} /> Flip <kbd className="ml-0.5">Space</kbd>
          </button>
          {(onOpenDetails || detailsBehind) && (
            <button type="button" onClick={details} className="btn-glass inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs text-slate-200" title="Card details (D)">
              Details <kbd className="ml-0.5">D</kbd>
            </button>
          )}
          <button type="button" onClick={close} className="inline-flex h-8 items-center rounded-full px-3 text-xs text-slate-400 hover:text-white">
            Put back <kbd className="ml-1.5">Esc</kbd>
          </button>
        </div>
      </div>
    </div>,
    document.fullscreenElement ?? document.body,
  );
}

/**
 * Keys shared by every 3D card view (held card, series viewer), so they all behave the same:
 * Space flips the card, D opens its details, Esc closes. Captured first, so the page behind doesn't also react.
 */
export function useCardKeys({
  onFlip,
  onDetails,
  onClose,
  paused,
}: {
  onFlip: () => void;
  onDetails?: () => void;
  onClose: () => void;
  /** While this returns true the keys are left to someone else (e.g. the details drawer opened on top). */
  paused?: () => boolean;
}) {
  const h = useRef({ onFlip, onDetails, onClose, paused });
  h.current = { onFlip, onDetails, onClose, paused };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || h.current.paused?.()) return;
      const t = e.target instanceof Element ? e.target : null;
      if (t?.closest("input, textarea, select, [contenteditable=true]")) return;
      const k = e.key.toLowerCase();
      if (e.key === "Escape") h.current.onClose();
      else if (e.key === " " || e.code === "Space") h.current.onFlip();
      else if (k === "d" && h.current.onDetails) h.current.onDetails();
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);
}

/** The back of a card: name, code and its numbers. Rotated 180° inside a flipping card. */
export function CardBack({ card }: { card: CardView }) {
  const tiles: [string, React.ReactNode][] = [
    ["Print", `#${fmt(card.number)}`],
    ["Edition", card.edition],
    ["Quality", <Stars key="q" q={card.quality} size={0} className="held-stars" />],
    ["Wishlists", fmt(card.wishlists)],
    ["Burn value", fmt(card.burnValue)],
    ["Effort", <span key="e" className="inline-flex items-center gap-[0.35em]"><Grade g={effortGrade(card.workerEffort)} /> {card.workerEffort}</span>],
    ["Frame", card.frame || "—"],
    ["Dye", card.dyeName || "—"],
  ];
  const choice = card.decision?.choice;
  return (
    <div className="binder-held-back">
      <div className="held-head">
        <p className="held-name">{card.character}</p>
        <p className="held-series">{card.series}</p>
      </div>
      <CodePill code={card.code} />
      <dl className="held-grid">
        {tiles.map(([k, v]) => (
          <div key={k} className="held-tile">
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <div className="held-foot">
        <span className={`held-choice held-choice-${choice ?? "none"}`}>{choice ?? "undecided"}</span>
        <span className="held-score">
          {card.score}
          <small>pts</small>
        </span>
      </div>
    </div>
  );
}

/** Frame, dye or mint: these cards get the rainbow foil shine. */
export const isFoil = (card: CardView) => !!card.frame || !!card.dyeCode || card.quality === 4;

/**
 * The face of a held card, for any 3D view whose parent sets --mx/--my and tilts it (the inspect view,
 * the series card viewer). A card with its own Karuta image carries its frame, so the frame stands up
 * off the card instead of lying flat in it. Keyed on the image, not card.frame: ksheet exports often
 * leave the Frame column empty. Needs a size container (cqw) around it.
 */
export function CardFront({ card }: { card: CardView }) {
  const { cardImage } = useArt(card.character, card.series, card.code);
  const [odd, setOdd] = useState<string | null>(null);
  if (cardImage && odd !== cardImage)
    return (
      <div className="binder-held-front is-raised">
        <RaisedFrame src={cardImage} alt={card.character} onOdd={() => setOdd(cardImage)} />
      </div>
    );
  return (
    <div className="binder-held-front">
      <CardArt code={card.code} character={card.character} series={card.series} frame={card.frame} size="lg" className="h-full! w-full! rounded-[5%]!" />
      <span className="binder-shine" />
    </div>
  );
}

/**
 * Only the metal frame of a Karuta card image: the canvas with the inside of the frame cut out.
 * Inner edge measured on a framed card: x 36–238, y 44–356 of the 274×405 canvas.
 */
const FRAME_MASK = `url("data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 274 405' preserveAspectRatio='none'><path fill-rule='evenodd' d='M0 0H274V405H0Z M36 44H238V356H36Z'/></svg>",
)}") center / 100% 100% no-repeat`;
/** How far the frame stands off the card, and the darker copies between that give it a solid edge. */
const LIFT = [1, 2, 3];

/**
 * A framed card in layers: the whole card flat at the back, then the frame raised toward you, so it
 * moves apart from the art when the card tilts. Not clipped, so the frame's own overhang shows.
 */
function RaisedFrame({ src, alt, onOdd }: { src: string; alt: string; onOdd: () => void }) {
  const frame = { ...KARUTA_FIT, mask: FRAME_MASK, WebkitMask: FRAME_MASK };
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- local cached file */}
      <img
        src={src}
        alt={alt}
        draggable={false}
        className="raised-base"
        style={KARUTA_FIT}
        onLoad={(e) => !isKarutaCanvas(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight) && onOdd()}
      />
      <span className="binder-shine raised-shine" />
      {LIFT.map((z) => (
        // eslint-disable-next-line @next/next/no-img-element -- local cached file
        <img key={z} src={src} alt="" aria-hidden draggable={false} className="raised-edge" style={{ ...frame, transform: `translateZ(${z}cqw)` }} />
      ))}
      {/* eslint-disable-next-line @next/next/no-img-element -- local cached file */}
      <img src={src} alt="" aria-hidden draggable={false} className="raised-frame" style={{ ...frame, transform: `translateZ(${LIFT.length + 1}cqw)` }} />
    </>
  );
}

/** The card code as a pill: click to copy it (doesn't flip the card). */
function CodePill({ code }: { code: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async (e) => {
        e.stopPropagation();
        try {
          await navigator.clipboard.writeText(code);
        } catch {
          return sfx.error();
        }
        sfx.copy();
        setDone(true);
        setTimeout(() => setDone(false), 1200);
      }}
      className={`held-code ${done ? "is-done" : ""}`}
      title="Copy code"
    >
      <span>{code}</span>
      <Icon name={done ? "check" : "copy"} size={0} className="held-code-icon" />
      <em>{done ? "Copied" : "Copy"}</em>
    </button>
  );
}
