"use client";
import { useMemo, useState } from "react";
import { useCollection } from "@/components/useCollection";
import { CopyButton, CopyLines, PageHeader, Stars, fmt } from "@/components/ui";
import { aiReviewText, burnCommands, burnPlan, burnTagCommands, tagCommands, tradeCodes } from "@/lib/exports";
import { rules } from "@/rules";

export default function ExportPage() {
  const { data, error } = useCollection();
  const [confirmed, setConfirmed] = useState(false);

  const out = useMemo(() => {
    if (!data) return null;
    const plan = burnPlan(data.cards);
    return {
      tags: tagCommands(data.cards, rules.exportTags, rules.codesPerCommand, rules.codeSeparator),
      plan,
      burnTags: burnTagCommands(plan.burn, rules.exportTags.burn, rules.codesPerCommand, rules.codeSeparator),
      burnTagged: plan.burn.filter((c) => c.tag === rules.exportTags.burn).length,
      trade: tradeCodes(data.cards, rules.codeSeparator),
      tradeCount: data.cards.filter((c) => c.decision?.choice === "trade").length,
      burns: burnCommands(plan.burn, rules.codesPerCommand, rules.codeSeparator),
      burnTotal: plan.burn.reduce((s, c) => s + c.burnValue, 0),
      review: aiReviewText(data.cards, data.thresholds),
      reviewCount: data.cards.filter((c) => c.isNew || c.bucket === "review").length,
    };
  }, [data]);

  if (error) return <p className="text-burn">Could not load: {error}</p>;
  if (!data || !out) return <p className="text-slate-500">Loading…</p>;
  if (!data.snapshot) return <p className="text-slate-400">Import a ksheet first.</p>;

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <PageHeader eyebrow="Export · paste it yourself" title="Copy &" accent="paste" subtitle="Nothing here talks to Discord. You paste every command yourself." />

      <Section
        n={1}
        title="AI review"
        subtitle={`${out.reviewCount} new and borderline cards as compact text. Paste into a Claude chat, then note the verdicts in the Decision queue.`}
        action={<CopyButton text={out.review} primary />}
      >
        <Pre text={out.review} />
      </Section>

      <Section
        n={2}
        title="Tag commands"
        subtitle={`Keep → "${rules.exportTags.keep}", Use → "${rules.exportTags.use}", Trade → "${rules.exportTags.trade}", Burn → "${rules.exportTags.burn}". Cards that already carry the tag are skipped, and protected cards never get the burn tag.`}
        action={<CopyButton text={[...out.tags, ...out.burnTags].join("\n")} />}
      >
        {out.tags.length || out.burnTags.length ? (
          <div className="space-y-3">
            {out.tags.length > 0 && <CopyLines lines={out.tags} />}
            {out.burnTags.length > 0 && (
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <p className="text-xs text-slate-400">
                    Burn tag · mark the cards in Discord before you burn them (tags can be removed again)
                  </p>
                  <CopyButton text={out.burnTags.join("\n")} label="Copy all" />
                </div>
                <CopyLines lines={out.burnTags} />
              </div>
            )}
          </div>
        ) : (
          <Empty>
            {out.burnTagged ? `No Keep, Use or Trade cards to tag; all ${out.burnTagged} Burn cards already carry "${rules.exportTags.burn}".` : "No cards marked Keep, Use, Trade or Burn yet."}
          </Empty>
        )}
        <p className="mt-3 text-xs text-slate-500">
          First time: create the tags with <span className="font-mono text-slate-400">k!tagcreate {rules.exportTags.keep}</span>,{" "}
          <span className="font-mono text-slate-400">k!tagcreate {rules.exportTags.use}</span>,{" "}
          <span className="font-mono text-slate-400">k!tagcreate {rules.exportTags.trade}</span> and{" "}
          <span className="font-mono text-slate-400">k!tagcreate {rules.exportTags.burn}</span>. Try a short list first.
        </p>
      </Section>

      <Section
        n={3}
        title="Multitrade codes"
        subtitle={`${out.tradeCount} card${out.tradeCount === 1 ? "" : "s"} marked Trade, as one comma-separated list to paste into a Karuta multitrade.`}
        action={<CopyButton text={out.trade} />}
      >
        {out.trade ? <Pre text={out.trade} /> : <Empty>No cards marked Trade yet.</Empty>}
      </Section>

      <Section
        n={4}
        title="Burn commands"
        subtitle="Cards you marked Burn. Protected cards are never included."
        action={<CopyButton text={confirmed ? out.burns.join("\n") : ""} disabledLabel="Confirm first" />}
      >
        {out.plan.heldBack.length > 0 && (
          <div className="mb-4 rounded-xl border border-review/30 bg-review/[0.07] p-3 text-sm text-review">
            Held back {out.plan.heldBack.length} protected card{out.plan.heldBack.length === 1 ? "" : "s"} you marked Burn:{" "}
            {out.plan.heldBack.map((c) => `${c.character} (${c.protectedBy.join(", ")})`).join("; ")}. Burn by hand if you really mean it.
          </div>
        )}
        {out.plan.burn.length ? (
          <>
            <ul className="mb-4 grid gap-2 sm:grid-cols-2">
              {out.plan.burn.map((c) => (
                <li key={c.code} className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-black/20 px-3.5 py-2">
                  <span className="text-sm text-white">
                    {c.character} <span className="text-slate-500">· ed{c.edition} #{fmt(c.number)} · <Stars q={c.quality} size={10} /></span>
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">{c.code}</span>
                </li>
              ))}
            </ul>
            <label className="mb-4 flex cursor-pointer items-center gap-2.5 text-sm text-slate-300">
              <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="h-4 w-4 accent-[#ff6b81]" />
              I want to burn these {out.plan.burn.length} cards (about {fmt(out.burnTotal)} burn value). Burning can&apos;t be undone.
            </label>
            {confirmed && <CopyLines lines={out.burns} />}
          </>
        ) : (
          <Empty>No cards marked Burn yet.</Empty>
        )}
      </Section>
    </div>
  );
}

function Section({ n, title, subtitle, action, children }: { n: number; title: string; subtitle: string; action: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="glass rounded-2xl p-6">
      <div className="mb-4 flex items-start justify-between gap-6">
        <div className="flex gap-4">
          <span className="font-mono text-sm text-ice">{String(n).padStart(2, "0")}</span>
          <div>
            <h2 className="text-lg font-semibold text-white">{title}</h2>
            <p className="mt-0.5 text-sm text-slate-400">{subtitle}</p>
          </div>
        </div>
        <div className="shrink-0">{action}</div>
      </div>
      <div className="pl-9">{children}</div>
    </section>
  );
}

function Pre({ text }: { text: string }) {
  return (
    <pre className="max-h-80 overflow-auto rounded-xl border border-white/[0.06] bg-black/40 p-4 font-mono text-xs leading-relaxed text-slate-300">
      {text}
    </pre>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-slate-500">{children}</p>;
}
