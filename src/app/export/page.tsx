"use client";
import { useMemo, useState } from "react";
import { useCollection } from "@/components/useCollection";
import { CopyButton, fmt } from "@/components/ui";
import { aiReviewText, burnCommands, burnPlan, tagCommands } from "@/lib/exports";
import { rules } from "@/rules";

export default function ExportPage() {
  const { data, error } = useCollection();
  const [confirmed, setConfirmed] = useState(false);

  const out = useMemo(() => {
    if (!data) return null;
    const plan = burnPlan(data.cards);
    return {
      tags: tagCommands(data.cards, rules.exportTags, rules.codesPerCommand),
      plan,
      burns: burnCommands(plan.burn, rules.codesPerCommand),
      burnTotal: plan.burn.reduce((s, c) => s + c.burnValue, 0),
      review: aiReviewText(data.cards, data.thresholds),
      reviewCount: data.cards.filter((c) => c.isNew || c.bucket === "review").length,
    };
  }, [data]);

  if (error) return <p className="text-rose-300">Could not load: {error}</p>;
  if (!data || !out) return <p className="text-zinc-500">Loading…</p>;
  if (!data.snapshot) return <p className="text-zinc-400">Import a ksheet first.</p>;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-xl font-semibold text-zinc-100">Export</h1>
        <p className="mt-1 text-sm text-zinc-500">
          Copy these and paste them into Discord yourself. Nothing here talks to Discord.
        </p>
      </div>

      <Section
        title="AI review"
        subtitle={`${out.reviewCount} new and borderline cards as compact text. Paste it into a Claude chat, then record the verdicts in the Decision queue.`}
        copy={out.review}
      >
        <Pre text={out.review} />
      </Section>

      <Section
        title="Tag commands"
        subtitle={`Cards you marked Keep → tag "${rules.exportTags.keep}", Use → tag "${rules.exportTags.use}". Cards already carrying that tag are skipped.`}
        copy={out.tags.join("\n")}
      >
        {out.tags.length ? <Pre text={out.tags.join("\n")} /> : <Empty>No cards marked Keep or Use yet.</Empty>}
        <p className="mt-2 text-xs text-zinc-500">
          First time: create the tags once with <span className="font-mono">k!tagcreate {rules.exportTags.keep}</span> and{" "}
          <span className="font-mono">k!tagcreate {rules.exportTags.use}</span>. Check the command format in Karuta before pasting a long list.
        </p>
      </Section>

      <Section
        title="Burn commands"
        subtitle="Cards you marked Burn. Protected cards are never included."
        copy={confirmed ? out.burns.join("\n") : ""}
        copyLabel={confirmed ? "Copy" : "Confirm first"}
      >
        {out.plan.heldBack.length > 0 && (
          <div className="mb-3 rounded-md bg-amber-500/10 p-3 text-sm text-amber-200 ring-1 ring-amber-500/30">
            Held back {out.plan.heldBack.length} protected card{out.plan.heldBack.length === 1 ? "" : "s"} you marked Burn:{" "}
            {out.plan.heldBack.map((c) => `${c.character} (${c.protectedBy.join(", ")})`).join("; ")}. Burn them by hand if you really mean it.
          </div>
        )}
        {out.plan.burn.length ? (
          <>
            <ul className="mb-3 grid gap-1 text-sm sm:grid-cols-2">
              {out.plan.burn.map((c) => (
                <li key={c.code} className="flex justify-between gap-3 rounded bg-zinc-900 px-3 py-1.5">
                  <span>
                    {c.character} <span className="text-zinc-500">· ed{c.edition} #{fmt(c.number)} · Q{c.quality}</span>
                  </span>
                  <span className="font-mono text-xs text-zinc-500">{c.code}</span>
                </li>
              ))}
            </ul>
            <label className="mb-3 flex items-center gap-2 text-sm text-zinc-300">
              <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="accent-rose-500" />
              I want to burn these {out.plan.burn.length} cards (about {fmt(out.burnTotal)} burn value). Burning can&apos;t be undone.
            </label>
            {confirmed && <Pre text={out.burns.join("\n")} />}
          </>
        ) : (
          <Empty>No cards marked Burn yet.</Empty>
        )}
      </Section>
    </div>
  );
}

function Section({
  title,
  subtitle,
  copy,
  copyLabel,
  children,
}: {
  title: string;
  subtitle: string;
  copy: string;
  copyLabel?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-lg bg-zinc-900/40 p-5 ring-1 ring-zinc-800">
      <div className="mb-3 flex items-start justify-between gap-4">
        <div>
          <h2 className="font-semibold text-zinc-100">{title}</h2>
          <p className="mt-0.5 text-sm text-zinc-500">{subtitle}</p>
        </div>
        <CopyButton text={copy} label={copyLabel} />
      </div>
      {children}
    </section>
  );
}

function Pre({ text }: { text: string }) {
  return (
    <pre className="max-h-80 overflow-auto rounded-md bg-zinc-950 p-3 font-mono text-xs leading-relaxed text-zinc-300 ring-1 ring-zinc-800">
      {text}
    </pre>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-zinc-500">{children}</p>;
}
