"use client";
import { useMemo } from "react";
import { useCollection } from "@/components/useCollection";
import { useCardDetails } from "@/components/CardDetails";
import { useNow } from "@/components/useProfiles";
import { useStored } from "@/components/useStored";
import { CmdChip } from "@/components/JobBoard";
import { CardArt } from "@/components/art";
import { CopyButton, Grade, PageHeader, Stat } from "@/components/ui";
import { Icon } from "@/components/icons";
import { cmd } from "@/lib/karuta";
import { EMPTY_BOARD, effortGrade, isInjured, isWorker, type JobBoard } from "@/lib/workers";
import { rules } from "@/rules";

/** "3h 12m", "2d 4h", "<1m". */
function left(ms: number) {
  if (ms <= 60_000) return "<1m";
  const m = Math.floor(ms / 60_000);
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
  return d ? `${d}d ${h}h` : h ? `${h}h ${mm}m` : `${mm}m`;
}

export default function InjuredPage() {
  const { data, error } = useCollection();
  const { open } = useCardDetails();
  const now = useNow();
  const { value: board } = useStored<JobBoard>("jobBoard", EMPTY_BOARD);
  const slotOf = useMemo(() => new Map(Object.entries(board?.slots ?? {}).map(([s, v]) => [v.code, s])), [board]);

  const hurt = useMemo(
    () => (data?.cards ?? []).filter((c) => isInjured(c, now)).sort((a, b) => (a.workerRecoveryAt ?? 0) - (b.workerRecoveryAt ?? 0)),
    [data, now],
  );

  if (error) return <p className="text-burn">Could not load: {error}</p>;
  if (!data) return <p className="text-slate-500">Loading…</p>;
  if (!data.snapshot) return <p className="text-slate-400">Import a ksheet first.</p>;

  const workers = hurt.filter((c) => isWorker(c.workerEffort));
  const onBoard = hurt.filter((c) => slotOf.has(c.code));
  const lostEffort = onBoard.reduce((s, c) => s + c.workerEffort, 0);
  const codes = hurt.map((c) => c.code);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Workers · injured"
        title="Injured"
        accent="workers"
        subtitle="Cards that got hurt working, soonest back first. Times come from your last ksheet, so a card healed since then still shows until you import again."
        right={<CmdChip text="k!use bandage" icon="bandage" size="lg" title="Heal one worker at once" />}
      />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Injured cards" value={hurt.length} tone="burn" />
        <Stat label={`Potential workers (${rules.workerEffortAtLeast}+)`} value={workers.length} />
        <Stat label="On your job board" value={onBoard.length} tone="review" />
        <Stat label="Board effort lost" value={lostEffort} />
      </div>

      {hurt.length === 0 ? (
        <div className="glass flex items-center gap-3 rounded-2xl px-5 py-6 text-sm text-emerald-300/90">
          <Icon name="check" size={18} /> No injured cards in this ksheet.
        </div>
      ) : (
        <section className="glass overflow-hidden rounded-2xl">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-3">
            <p className="eyebrow">Back to work, soonest first</p>
            <CopyButton text={codes.join(rules.codeSeparator)} label={`Copy ${codes.length} codes`} />
          </div>
          <ul className="divide-y divide-white/[0.05]">
            {hurt.map((c) => {
              const at = c.workerRecoveryAt!;
              const slot = slotOf.get(c.code);
              const g = effortGrade(c.workerEffort);
              return (
                <li key={c.code} className="flex flex-wrap items-center gap-4 px-5 py-3">
                  <CardArt code={c.code} character={c.character} series={c.series} frame={c.frame} size="xs" />
                  <button type="button" onClick={() => open(c.code, codes)} className="min-w-48 flex-1 text-left">
                    <span className="block font-medium text-white hover:text-ice">{c.character}</span>
                    <span className="block truncate text-xs text-slate-500">
                      {c.series} · <span className="font-mono">{c.code}</span>
                    </span>
                  </button>
                  {slot && <span className="rounded-full bg-review/15 px-2 py-0.5 text-[11px] font-medium text-review">Slot {slot}</span>}
                  <span className="flex items-baseline gap-1.5">
                    <Grade g={g} />
                    <span className="font-semibold tabular-nums text-white">{c.workerEffort}</span>
                    <span className="text-[11px] text-slate-500">effort</span>
                  </span>
                  <span className="w-40 text-right">
                    <span className="flex items-center justify-end gap-1.5 font-mono text-sm text-burn">
                      <Icon name="clock" size={14} /> {left(at - now)}
                    </span>
                    <span className="block text-[11px] text-slate-500">back {new Date(at).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}</span>
                  </span>
                  <CmdChip text={cmd.workerInfo(c.code)} icon="worker" title="Effort breakdown" />
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <p className="text-[11px] text-slate-500">
        Workers can get hurt each time they work; an injured worker&apos;s Wellness drops to F until it heals. A bandage (<span className="font-mono">k!use bandage</span>, UNVERIFIED syntax) heals one at once.
      </p>
    </div>
  );
}
