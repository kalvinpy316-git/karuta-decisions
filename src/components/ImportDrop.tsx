"use client";
import { useRef, useState } from "react";

export function ImportDrop({ onImported, compact }: { onImported: () => void; compact?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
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
      if (!res.ok) setMsg({ kind: "err", text: body.error });
      else {
        setMsg({
          kind: "ok",
          text: `Imported ${body.snapshot.rowCount} cards from ${body.snapshot.fileName} (snapshot #${body.snapshot.id}).`,
          warnings: body.warnings,
        });
        onImported();
      }
    } catch (e) {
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
        className={`cursor-pointer rounded-lg border-2 border-dashed text-center transition-colors ${
          compact ? "px-4 py-3" : "px-6 py-12"
        } ${over ? "border-sky-400 bg-sky-500/10" : "border-zinc-700 hover:border-zinc-500"}`}
      >
        <p className="text-sm text-zinc-300">
          {busy ? "Importing…" : <>Drop today&apos;s <span className="font-mono">ksheet</span> CSV here, or click to choose it</>}
        </p>
        {!compact && <p className="mt-1 text-xs text-zinc-500">Stays on this PC. Each import is saved as a dated snapshot.</p>}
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
        <div className={`mt-2 text-sm ${msg.kind === "ok" ? "text-emerald-300" : "text-rose-300"}`}>
          {msg.text}
          {msg.warnings?.length ? (
            <ul className="mt-1 list-disc pl-5 text-xs text-amber-300">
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
