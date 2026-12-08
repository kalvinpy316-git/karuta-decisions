"use client";
import { useRef, useState } from "react";
import { Icon } from "./icons";
import { sfx } from "@/lib/sfx";
import { KSHEET_COOLDOWN_MS, fmtLeft, importCooldownLeft, useNow, useProfiles } from "./useProfiles";

/** The one primary action, so it gets the aurora glow border. */
export function ImportDrop({ onImported, compact }: { onImported: () => void; compact?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const { refresh: refreshProfiles, active } = useProfiles();
  const now = useNow(1000);
  const left = importCooldownLeft(active?.lastImportAt ?? null, now);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string; warnings?: string[] } | null>(null);

  async function upload(file: File) {
    setBusy(true);
    setMsg(null);
    const fd = new FormData();
    fd.append("file", file);
    try {
      const res = await fetch("/api/import", { method: "POST", body: fd });
      const body = await res.json();
      if (!res.ok) {
        sfx.error();
        setMsg({ kind: "err", text: body.error });
      } else {
        sfx.success();
        setMsg({
          kind: "ok",
          text: `Imported ${body.snapshot.rowCount} cards · snapshot ${String(body.snapshot.id).padStart(2, "0")}`,
          warnings: body.warnings,
        });
        onImported();
        refreshProfiles();
      }
    } catch (e) {
      sfx.error();
      setMsg({ kind: "err", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div
        role="button"
        tabIndex={0}
        data-active={over || busy}
        onClick={() => input.current?.click()}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          const f = e.dataTransfer.files[0];
          if (f) upload(f);
        }}
        className={`aurora glass flex cursor-pointer items-center gap-4 rounded-2xl transition-colors ${
          compact ? "px-4 py-3" : "flex-col px-8 py-14 text-center"
        } ${over ? "bg-ice/[0.06]" : ""}`}
      >
        <span className={`grid shrink-0 place-items-center rounded-full btn-flame text-white ${compact ? "h-9 w-9" : "h-14 w-14"}`}>
          <Icon name="upload" size={compact ? 17 : 24} />
        </span>
        <div className={compact ? "min-w-0" : ""}>
          <p className="text-sm font-medium text-white">
            {busy ? "Importing…" : over ? "Drop to import" : compact ? "Import today's ksheet" : "Drop your ksheet CSV here"}
          </p>
          <p className="mt-0.5 text-xs text-slate-400">{compact ? "Drop the CSV or click" : "or click to choose it · stays on this PC · saved as a dated snapshot"}</p>
        </div>
        {active?.lastImportAt != null && (
          <div
            className={`${compact ? "ml-auto border-l border-white/10 pl-4 text-right" : "mt-2"}`}
            title={left ? `Karuta allows one ksheet every 24 hours. Next: ${new Date(active.lastImportAt + KSHEET_COOLDOWN_MS).toLocaleString()}` : undefined}
          >
            <p className="eyebrow">{left ? "Next ksheet in" : "ksheet"}</p>
            <p className={`mt-0.5 whitespace-nowrap font-mono text-lg font-semibold tabular-nums leading-none ${left ? "text-white" : "text-emerald-300"}`}>
              {left ? fmtLeft(left) : "Ready now"}
            </p>
          </div>
        )}
        <input
          ref={input}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) upload(f);
            e.target.value = "";
          }}
        />
      </div>
      {msg && (
        <div className={`mt-2 text-xs ${msg.kind === "ok" ? "text-keep" : "text-burn"}`}>
          {msg.text}
          {msg.warnings?.length ? (
            <ul className="mt-1 list-disc pl-5 text-review">
              {msg.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          ) : null}
        </div>
      )}
    </div>
  );
}
