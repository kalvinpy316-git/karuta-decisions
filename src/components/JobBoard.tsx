"use client";
import { useMemo, useRef, useState } from "react";
import type { CardView } from "@/lib/collection";
import { JOB_SLOTS, cmd } from "@/lib/karuta";
import { EMPTY_BOARD, adviseBoard, availableWorkers, effortGrade, gradeRank, isInjured, type JobBoard as Board } from "@/lib/workers";
import { sfx } from "@/lib/sfx";
import { CardArt } from "./art";
import { CardInspect } from "./CardInspect";
import { useCardDetails } from "./CardDetails";
import { useNow } from "./useProfiles";
import { useStored } from "./useStored";
import { Grade } from "./ui";
import { Icon, type IconName } from "./icons";

/** Copy one command; the chip turns green for a moment. size "lg" is the bigger pill with its own icon. */
export function CmdChip({ text, title, icon, size = "sm", className = "" }: { text: string; title?: string; icon?: IconName; size?: "sm" | "lg"; className?: string }) {
  const [done, setDone] = useState(false);
  const lg = size === "lg";
  return (
    <button
      type="button"
      title={title ? `${title} (click to copy)` : "Copy"}
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        sfx.copy();
        setDone(true);
        setTimeout(() => setDone(false), 1200);
      }}
      className={`inline-flex max-w-full items-center truncate rounded-full border font-mono transition-colors ${
        lg ? "h-10 gap-2 pl-1.5 pr-3.5 text-[13px]" : "h-7 gap-1.5 px-2.5 text-[11px]"
      } ${done ? "border-keep/50 bg-keep/15 text-keep" : "border-white/[0.08] bg-black/30 text-slate-200 hover:border-ice/40 hover:text-white"} ${className}`}
    >
      {lg ? (
        <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${done ? "bg-keep/20" : "bg-white/[0.06] text-ice"}`}>
          <Icon name={done ? "check" : (icon ?? "copy")} size={15} />
        </span>
      ) : (
        <Icon name={done ? "check" : (icon ?? "copy")} size={12} />
      )}
      <span className="truncate">{text}</span>
      {lg && !done && <Icon name="copy" size={13} className="ml-auto text-slate-500" />}
    </button>
  );
}

/** A command as a full-width row: icon, command, what it does. Copies on click. Used stacked. */
export function CmdRow({ text, label, hint, icon, disabled }: { text: string; label?: string; hint: string; icon: IconName; disabled?: boolean }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        sfx.copy();
        setDone(true);
        setTimeout(() => setDone(false), 1200);
      }}
      title={text}
      className={`group flex h-12 w-full items-center gap-3 rounded-xl border px-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
        done ? "border-keep/50 bg-keep/10" : "border-white/[0.07] bg-black/25 hover:border-ice/40 hover:bg-white/[0.03]"
      }`}
    >
      <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${done ? "bg-keep/20 text-keep" : "bg-white/[0.05] text-ice"}`}>
        <Icon name={done ? "check" : icon} size={17} />
      </span>
      <span className={`min-w-0 truncate ${label ? "text-sm font-semibold text-white" : "font-mono text-[13.5px] text-slate-100"}`}>{label ?? text}</span>
      <span className="ml-auto truncate pl-2 text-xs text-slate-500">{done ? "Copied" : hint}</span>
      <Icon name="copy" size={14} className="shrink-0 text-slate-600 group-hover:text-slate-300" />
    </button>
  );
}

/**
 * Your job board (slots A–E) as you set it here, health of each worker, and what to change.
 * The ksheet doesn't say which cards are on the board, so you keep it in step yourself.
 */
export function JobBoard({ cards }: { cards: CardView[] }) {
  const { value: board, update, loaded } = useStored<Board>("jobBoard", EMPTY_BOARD);
  const now = useNow();
  const { open: openDetails } = useCardDetails();
  // ← → in the drawer moves along the board.
  const open = (code: string) => openDetails(code, JOB_SLOTS.map((s) => board.slots[s]?.code).filter((c): c is string => !!c));
  const byCode = useMemo(() => new Map(cards.map((c) => [c.code, c])), [cards]);
  const advice = useMemo(() => adviseBoard(cards, board, now), [cards, board, now]);
  const pool = useMemo(() => availableWorkers(cards, now).slice(0, 60), [cards, now]);
  const artEls = useRef<Record<string, HTMLElement | null>>({});
  const [held, setHeld] = useState<{ card: CardView; slot: string } | null>(null);

  const setSlot = (slot: string, patch: Partial<Board["slots"][string]>) =>
    update((b) => ({ slots: { ...b.slots, [slot]: { ...(b.slots[slot] ?? { code: null, node: "" }), ...patch } } }));
  const applyBest = () => {
    sfx.success();
    update((b) => ({ slots: Object.fromEntries(JOB_SLOTS.map((s, i) => [s, { code: advice.best[i]?.code ?? null, node: b.slots[s]?.node ?? "" }])) }));
  };
  const applySwap = (slot: string, code: string) => {
    sfx.assign();
    setSlot(slot, { code });
  };

  const slotCmds = JOB_SLOTS.flatMap((s) => {
    const sl = board.slots[s];
    return [...(sl?.code ? [cmd.jobWorker(s, sl.code)] : []), ...(sl?.node ? [cmd.jobNode(s, sl.node)] : [])];
  });
  const bestCmds = advice.best.map((c, i) => cmd.jobWorker(JOB_SLOTS[i], c.code));
  const pct = advice.bestTotal ? Math.round((advice.current / advice.bestTotal) * 100) : 0;

  if (!loaded) return <div className="glass h-48 animate-pulse rounded-2xl" />;

  return (
    <section className="glass rounded-2xl p-5">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Job board · active workers</p>
          <p className="mt-1 text-sm text-slate-400">
            Set the five cards you have working. Effort decides how much a worker earns, so the board is best when its five highest-effort healthy cards are on it.
          </p>
        </div>
        <div className="text-right">
          <p className="eyebrow">Board effort</p>
          <p className="text-2xl font-semibold tabular-nums text-white">
            {advice.current} <span className="text-sm font-normal text-slate-500">/ {advice.bestTotal} best · {pct}%</span>
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {JOB_SLOTS.map((s) => {
          const sl = board.slots[s] ?? { code: null, node: "" };
          const c = sl.code ? byCode.get(sl.code) : undefined;
          const hurt = c && isInjured(c, now);
          const g = c ? effortGrade(c.workerEffort) : "";
          return (
            <div key={s} className={`job-slot ${c ? `job-slot-filled grade-tone-${g}` : "job-slot-empty"} ${hurt ? "job-slot-hurt" : ""}`}>
              <div className="mb-3 flex items-center justify-between">
                <span className="job-slot-letter">{s}</span>
                {sl.code && (
                  <button type="button" onClick={() => (sfx.clear(), setSlot(s, { code: null }))} className="rounded-full px-2 py-0.5 text-[11px] text-slate-500 hover:bg-burn/10 hover:text-burn">
                    Clear
                  </button>
                )}
              </div>
              {c ? (
                <div className="flex flex-col items-center text-center">
                  <button
                    type="button"
                    ref={(el) => void (artEls.current[s] = el)}
                    onClick={() => setHeld({ card: c, slot: s })}
                    className="job-slot-art shrink-0 cursor-zoom-in"
                    title="Click to inspect"
                  >
                    <CardArt code={c.code} character={c.character} series={c.series} frame={c.frame} size="sm" className="w-[112px]!" />
                  </button>
                  <div className="mt-3 flex w-full min-w-0 flex-col items-center">
                    <button type="button" onClick={() => open(c.code)} className="max-w-full truncate text-[15px] font-semibold leading-tight text-white hover:text-ice" title="Open details">
                      {c.character}
                    </button>
                    <span className="max-w-full truncate text-[11px] text-slate-500">{c.series}</span>
                    <span className="flex items-baseline gap-1.5 pt-2">
                      <Grade g={g} className="text-base!" />
                      <span className="text-2xl font-semibold leading-none tabular-nums text-white">{c.workerEffort}</span>
                      <span className="text-[11px] text-slate-500">effort</span>
                    </span>
                    <span className={`mt-2 inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium ${hurt ? "bg-burn/15 text-burn" : c.decision?.choice === "burn" ? "bg-amber-300/15 text-amber-200" : "bg-emerald-400/12 text-emerald-300"}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${hurt ? "bg-burn" : c.decision?.choice === "burn" ? "bg-amber-300" : "bg-emerald-300"}`} />
                      {hurt ? `Injured · back ${new Date(c.workerRecoveryAt!).toLocaleDateString()}` : c.decision?.choice === "burn" ? "Marked Burn" : "Healthy"}
                    </span>
                  </div>
                </div>
              ) : sl.code ? (
                <p className="text-xs text-amber-300">Card {sl.code} isn&apos;t in this ksheet.</p>
              ) : (
                <div className="flex flex-col items-center gap-3 text-center">
                  <div className="job-slot-ghost grid w-[112px] shrink-0 place-items-center">
                    <Icon name="worker" size={26} className="text-slate-600" />
                  </div>
                  <div className="flex w-full min-w-0 flex-col gap-1.5">
                    <span className="text-xs text-slate-500">Empty slot</span>
                    <select
                      value=""
                      onChange={(e) => e.target.value && (sfx.assign(), setSlot(s, { code: e.target.value }))}
                      className="h-8 w-full rounded-lg border border-white/[0.08] bg-black/40 px-2 text-xs text-slate-300 focus:border-ice/50 focus:outline-none"
                    >
                      <option value="">Pick a worker…</option>
                      {pool
                        .filter((p) => !Object.values(board.slots).some((x) => x.code === p.code))
                        .map((p) => (
                          <option key={p.code} value={p.code}>
                            {p.workerEffort} · {p.character} ({p.code})
                          </option>
                        ))}
                    </select>
                  </div>
                </div>
              )}
              <input
                value={sl.node}
                onChange={(e) => setSlot(s, { node: e.target.value.trim().slice(0, 40) })}
                placeholder="node (optional)"
                title="The node this slot works at, from k!nodes"
                className="mt-3 h-7 w-full rounded-lg border border-white/[0.06] bg-black/30 px-2 font-mono text-[11px] text-slate-300 placeholder:font-sans placeholder:text-slate-600 focus:border-ice/50 focus:outline-none"
              />
              {sl.code && (
                <div className="mt-2">
                  <CmdChip text={cmd.jobWorker(s, sl.code)} icon="worker" size="lg" className="w-full" title={`Put ${c?.character ?? sl.code} in slot ${s}`} />
                </div>
              )}
            </div>
          );
        })}
      </div>
      {held && <CardInspect card={held.card} origin={artEls.current[held.slot]} onClose={() => setHeld(null)} onOpenDetails={(code) => (setHeld(null), open(code))} />}

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <div>
          <p className="eyebrow mb-2">Suggested changes</p>
          {advice.swaps.length === 0 ? (
            <p className="text-sm text-emerald-300/90">Your board already has your best healthy workers.</p>
          ) : (
            <ul className="space-y-1.5">
              {advice.swaps.map((w) => {
                const inn = byCode.get(w.in)!;
                const out = w.out ? byCode.get(w.out) : undefined;
                return (
                  <li key={w.slot} className="flex flex-wrap items-center gap-2 rounded-xl border border-white/[0.06] bg-black/20 px-3 py-2 text-sm">
                    <span className="font-mono text-xs text-ice">{w.slot}</span>
                    <span className="min-w-0 flex-1 truncate text-slate-300">
                      {out ? <span className="text-slate-500 line-through">{out.character}</span> : <span className="text-slate-500">empty</span>} → <span className="text-white">{inn.character}</span>{" "}
                      <span className="font-mono text-xs text-keep">+{w.gain}</span> <span className="text-xs text-slate-500">· {w.why}</span>
                    </span>
                    <CmdChip text={cmd.jobWorker(w.slot as (typeof JOB_SLOTS)[number], w.in)} />
                    <button type="button" onClick={() => applySwap(w.slot, w.in)} className="text-xs text-ice hover:underline">
                      Done
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <button type="button" onClick={applyBest} className="btn-glass mt-3 inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs text-slate-200">
            <Icon name="worker" size={13} /> Fill the board with my best 5
          </button>
        </div>

        <div>
          <p className="eyebrow mb-2">Commands</p>
          <div className="flex flex-col gap-1.5">
            <CmdRow text={cmd.work} icon="play" hint="Send every worker to work" />
            <CmdRow text={cmd.jobBoard} icon="board" hint="Show your job board" />
            <CmdRow text={cmd.nodes} icon="node" hint="Nodes and their tax" />
            <CmdRow text={slotCmds.join("\n")} label="Copy my board" icon="worker" hint={slotCmds.length ? `${slotCmds.length} line${slotCmds.length === 1 ? "" : "s"}` : "Board is empty"} disabled={!slotCmds.length} />
            <CmdRow text={bestCmds.join("\n")} label="Copy best-5 board" icon="star" hint={`${bestCmds.length} lines · ${advice.bestTotal} effort`} disabled={!bestCmds.length} />
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            Paste one line at a time in Discord. <span className="font-mono">k!jn</span> is from the Karuta wiki; <span className="font-mono">k!jw</span>,{" "}
            <span className="font-mono">k!jobboard</span> and <span className="font-mono">k!nodes</span> still need a check (src/lib/karuta.ts).
          </p>
        </div>
      </div>

      <EffortTips cards={cards} board={board} />
    </section>
  );
}

/** Cheap effort gains: good workers whose Style or Vanity grade is low. */
function EffortTips({ cards, board }: { cards: CardView[]; board: Board }) {
  const onBoard = new Set(Object.values(board.slots).map((s) => s.code));
  const style = cards
    .filter((c) => c.quality === 4 && !c.frame && !c.dyeCode && gradeRank(c.workerGrades.style ?? "") <= 2 && c.workerEffort >= 50)
    .sort((a, b) => Number(onBoard.has(b.code)) - Number(onBoard.has(a.code)) || b.workerEffort - a.workerEffort)
    .slice(0, 6);
  return (
    <details className="mt-5">
      <summary className="cursor-pointer text-xs text-slate-400 hover:text-white">How effort works, and cheap ways to raise it</summary>
      <div className="mt-3 grid gap-4 text-xs text-slate-400 lg:grid-cols-2">
        <ul className="list-disc space-y-1 pl-4">
          <li>
            <b className="text-slate-200">Base value</b> is the biggest part. It comes from the character (how many copies exist, how many were burned), so it can&apos;t be changed.
          </li>
          <li>
            <b className="text-slate-200">Style</b> goes up with a frame and/or dye (cards must be mint). Trims and aliases don&apos;t count.
          </li>
          <li>
            <b className="text-slate-200">Purity</b> drops if you upgrade a card past the quality it dropped at. Upgrading a worker can lower its Purity grade.
          </li>
          <li>
            <b className="text-slate-200">Vanity</b> comes from the print number (low print = better). <b className="text-slate-200">Grabber, Dropper, Quickness, Toughness</b> are fixed by how the card was dropped and grabbed.
          </li>
          <li>
            <b className="text-slate-200">Wellness</b> is S when healthy, F when injured. Workers can get hurt each time they work; a bandage heals one at once.
          </li>
        </ul>
        <div>
          <p className="mb-1.5 text-slate-300">Mint workers with low Style and no frame or dye (a dye or frame should raise effort):</p>
          {style.length === 0 ? (
            <p>None right now.</p>
          ) : (
            <ul className="space-y-1">
              {style.map((c) => (
                <li key={c.code} className="flex items-center gap-2">
                  <Grade g={c.workerGrades.style} /> <span className="text-slate-200">{c.character}</span> <span className="font-mono">{c.code}</span> · {c.workerEffort} effort
                  {onBoard.has(c.code) && <span className="rounded-full bg-ice/15 px-1.5 text-[10px] text-ice">on board</span>}
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-[11px] text-slate-500">Source: karuta.wiki.gg (April 2025) and a 2023 player guide. Karuta doesn&apos;t publish the exact numbers.</p>
        </div>
      </div>
    </details>
  );
}
