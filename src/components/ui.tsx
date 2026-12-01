"use client";
import { useState } from "react";
import type { Choice } from "@/lib/collection";
import type { Bucket } from "@/lib/scoring";

export const BUCKET_STYLE: Record<Bucket, string> = {
  keep: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30",
  review: "bg-amber-500/15 text-amber-300 ring-amber-500/30",
  burn: "bg-rose-500/15 text-rose-300 ring-rose-500/30",
};
export const BUCKET_LABEL: Record<Bucket, string> = { keep: "Keep", review: "Review", burn: "Burn?" };

export function BucketBadge({ bucket }: { bucket: Bucket }) {
  return (
    <span className={`inline-block rounded px-1.5 py-0.5 text-xs font-medium ring-1 ring-inset ${BUCKET_STYLE[bucket]}`}>
      {BUCKET_LABEL[bucket]}
    </span>
  );
}

export function Tag({ children, tone = "zinc" }: { children: React.ReactNode; tone?: "zinc" | "sky" | "violet" }) {
  const t = {
    zinc: "bg-zinc-700/40 text-zinc-300",
    sky: "bg-sky-500/15 text-sky-300",
    violet: "bg-violet-500/15 text-violet-300",
  }[tone];
  return <span className={`inline-block rounded px-1.5 py-0.5 text-[11px] font-medium ${t}`}>{children}</span>;
}

const CHOICE_STYLE: Record<Choice, { on: string; label: string }> = {
  keep: { on: "bg-emerald-600 text-white", label: "Keep" },
  use: { on: "bg-sky-600 text-white", label: "Use" },
  burn: { on: "bg-rose-600 text-white", label: "Burn" },
};

export function DecisionButtons({
  value,
  onChange,
  size = "sm",
}: {
  value: Choice | null;
  onChange: (c: Choice | null) => void;
  size?: "sm" | "lg";
}) {
  const pad = size === "lg" ? "px-5 py-2 text-sm" : "px-2 py-0.5 text-xs";
  return (
    <div className="inline-flex overflow-hidden rounded-md ring-1 ring-zinc-700">
      {(Object.keys(CHOICE_STYLE) as Choice[]).map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onChange(value === c ? null : c)}
          className={`${pad} font-medium transition-colors ${
            value === c ? CHOICE_STYLE[c].on : "bg-zinc-900 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          }`}
          title={value === c ? "Click again to clear" : CHOICE_STYLE[c].label}
        >
          {CHOICE_STYLE[c].label}
        </button>
      ))}
    </div>
  );
}

export function CopyButton({ text, label = "Copy", className = "" }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      disabled={!text}
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1200);
      }}
      className={`rounded-md bg-zinc-800 px-3 py-1.5 text-sm font-medium text-zinc-100 ring-1 ring-zinc-700 hover:bg-zinc-700 disabled:opacity-40 ${className}`}
    >
      {done ? "Copied" : label}
    </button>
  );
}

export const fmt = (n: number) => n.toLocaleString("en-US");
