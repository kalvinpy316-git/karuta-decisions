"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { inQueue, useCollection } from "./useCollection";
import { Icon } from "./icons";
import { useArtProgress } from "./art";
import { onSfxChange, setSfx, sfx, sfxSettings } from "@/lib/sfx";

const NAV = [
  { href: "/", label: "Cards", icon: "cards" as const },
  { href: "/queue", label: "Decision queue", icon: "queue" as const },
  { href: "/export", label: "Export", icon: "export" as const },
];

/** Expanding icon rail (always there, takes little space) + a draggable top strip for the desktop window. */
export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { data } = useCollection();
  const [open, setOpen] = useState(false);

  useEffect(() => setOpen(localStorage.getItem("rail-open") === "1"), []);
  const toggle = () => {
    setOpen((o) => {
      localStorage.setItem("rail-open", o ? "0" : "1");
      return !o;
    });
  };

  // Stop a CSV dropped outside the import box from replacing the page.
  useEffect(() => {
    const stop = (e: DragEvent) => e.preventDefault();
    window.addEventListener("dragover", stop);
    window.addEventListener("drop", stop);
    return () => {
      window.removeEventListener("dragover", stop);
      window.removeEventListener("drop", stop);
    };
  }, []);

  const art = useArtProgress();
  const queueCount = data?.cards.filter(inQueue).length ?? 0;
  const current = NAV.find((n) => n.href === path);

  return (
    <div className="flex min-h-screen">
      <aside
        className={`glass sticky top-0 z-20 flex h-screen shrink-0 flex-col rounded-none border-y-0 border-l-0 transition-[width] duration-200 ${
          open ? "w-52" : "w-[68px]"
        }`}
      >
        <div className="drag flex h-14 items-center gap-2.5 px-[18px]">
          <Logo />
          {open && (
            <span className="whitespace-nowrap text-[15px] font-semibold tracking-tight text-white">
              Karuta <span className="font-serif text-[17px] font-normal text-ice">Decisions</span>
            </span>
          )}
        </div>

        <nav className="mt-2 flex flex-1 flex-col gap-1 px-3">
          {NAV.map((n) => {
            const active = path === n.href;
            const badge = n.icon === "queue" && queueCount > 0 ? queueCount : null;
            return (
              <Link
                key={n.href}
                href={n.href}
                onClick={() => !active && sfx.tick()}
                title={open ? undefined : n.label}
                className={`group relative flex h-10 items-center gap-3 rounded-xl px-[11px] text-sm transition-colors ${
                  active ? "bg-white/[0.07] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]" : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-100"
                }`}
              >
                {active && <span className="absolute -left-3 h-5 w-[3px] rounded-r bg-ice" />}
                <Icon name={n.icon} className={active ? "text-ice" : ""} />
                {open && <span className="whitespace-nowrap">{n.label}</span>}
                {badge !== null && (
                  <span
                    className={`rounded-full bg-flame px-1.5 text-[10px] font-semibold leading-4 text-white ${
                      open ? "ml-auto" : "absolute right-1 top-1"
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="space-y-3 px-3 pb-4">
          {open && data?.snapshot && (
            <div className="rounded-xl border border-white/[0.06] p-3">
              <p className="eyebrow">Snapshot {String(data.snapshot.id).padStart(2, "0")}</p>
              <p className="mt-1 truncate text-xs text-slate-400">{new Date(data.snapshot.importedAt).toLocaleString()}</p>
              <p className="mt-0.5 font-mono text-[10.5px] text-slate-500">rules {data.rulesVersion}</p>
            </div>
          )}
          {art.pending > 0 && (
            <div className={`flex items-center gap-2 px-[13px] text-[11px] text-slate-400 ${open ? "" : "justify-center px-0"}`} title={`Finding card art: ${art.pending} left`}>
              <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-ice" />
              {open ? `Finding art · ${art.pending} left` : art.pending}
            </div>
          )}
          <SoundToggle open={open} />
          <button
            type="button"
            onClick={() => {
              sfx.tick();
              toggle();
            }}
            title={open ? "Collapse menu" : "Expand menu"}
            className="flex h-9 w-full items-center gap-3 rounded-xl px-[11px] text-slate-500 hover:bg-white/[0.04] hover:text-slate-200"
          >
            <Icon name="chevron" className={`transition-transform ${open ? "rotate-180" : ""}`} />
            {open && <span className="text-xs">Collapse</span>}
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        {/* Drag strip: room on the right for the desktop window's buttons. */}
        <div className="drag sticky top-0 z-10 flex h-10 items-center justify-between pl-8 pr-40">
          <span className="eyebrow">Karuta / {current?.label ?? ""}</span>
          {data?.snapshot && <span className="eyebrow">{data.cards.length} cards</span>}
        </div>
        <main className="mx-auto max-w-[1320px] px-8 pb-12 pt-2">{children}</main>
      </div>
    </div>
  );
}

/** Sound on/off, plus a volume slider when the rail is expanded. */
function SoundToggle({ open }: { open: boolean }) {
  const [s, setS] = useState({ on: true, volume: 0.5 });
  useEffect(() => {
    setS(sfxSettings());
    const off = onSfxChange(() => setS(sfxSettings()));
    return () => {
      off();
    };
  }, []);
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => {
          setSfx({ on: !s.on });
          if (!s.on) setTimeout(sfx.keep, 0);
        }}
        title={s.on ? "Sound on (click to mute)" : "Sound off"}
        className={`flex h-9 shrink-0 items-center gap-3 rounded-xl px-[11px] hover:bg-white/[0.04] ${s.on ? "text-slate-300" : "text-slate-600"}`}
      >
        <Icon name={s.on ? "sound" : "mute"} />
        {open && <span className="text-xs">{s.on ? "Sound" : "Muted"}</span>}
      </button>
      {open && s.on && (
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={s.volume}
          onChange={(e) => setSfx({ volume: Number(e.target.value) })}
          onPointerUp={() => sfx.tick()}
          aria-label="Sound volume"
          className="h-1 w-full min-w-0 accent-[#9ccbff]"
        />
      )}
    </div>
  );
}

function Logo() {
  return (
    <svg width="32" height="32" viewBox="0 0 32 32" className="shrink-0" aria-hidden>
      <defs>
        <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#9ccbff" />
          <stop offset="1" stopColor="#5f7bff" />
        </linearGradient>
      </defs>
      <rect x="9" y="4" width="15" height="21" rx="3.5" transform="rotate(12 16 16)" fill="none" stroke="rgba(156,203,255,.45)" strokeWidth="1.5" />
      <rect x="7" y="7" width="15" height="21" rx="3.5" fill="url(#lg)" />
      <path d="M11.5 12.5v10M11.5 17.5l5-5M13.3 15.7l3.7 6.8" stroke="#060a12" strokeWidth="2" strokeLinecap="round" fill="none" />
    </svg>
  );
}
