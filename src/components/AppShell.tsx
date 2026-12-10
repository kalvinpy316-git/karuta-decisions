"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { inQueue, useCollection } from "./useCollection";
import { Icon, type IconName } from "./icons";
import { useArtProgress } from "./art";
import { lastSfxAt, sfx } from "@/lib/sfx";
import { useSettings } from "./useSettings";
import { Avatar, ImportTimer, importCooldownLeft, useNow, useProfiles } from "./useProfiles";
import { isInjured, isWorker } from "@/lib/workers";
import { useTags } from "./useTags";
import { ProfilePicker } from "./ProfilePicker";
import { ChangeDot, useDotSeen } from "./ui";
import { tagLines } from "@/lib/tags";
import { rules } from "@/rules";

/** The snapshot id whose "What changed" page you last opened, per profile (this browser). */
const seenKey = (profileId: string) => `seenChanges:${profileId}`;
export function markChangesSeen(profileId: string, snapshotId: number) {
  localStorage.setItem(seenKey(profileId), String(snapshotId));
  window.dispatchEvent(new Event("changes-seen"));
}
function useUnseenChanges(profileId: string | undefined, snapshotId: number | undefined, anyNew: boolean) {
  const [seen, setSeen] = useState<string | null>(null);
  useEffect(() => {
    if (!profileId) return;
    const read = () => setSeen(localStorage.getItem(seenKey(profileId)));
    read();
    window.addEventListener("changes-seen", read);
    return () => window.removeEventListener("changes-seen", read);
  }, [profileId]);
  return !!profileId && snapshotId !== undefined && anyNew && seen !== String(snapshotId);
}

/** Pages that live under one sidebar item, shown as tabs at the top of the page. */
export const SECTIONS: Record<string, { href: string; label: string; icon: IconName }[]> = {
  "/": [
    { href: "/", label: "Table", icon: "cards" },
    { href: "/binder", label: "Binder", icon: "binder" },
    { href: "/series", label: "Series", icon: "album" },
    { href: "/queue", label: "Decisions", icon: "queue" },
    { href: "/art", label: "Art review", icon: "image" },
  ],
  "/workers": [
    { href: "/workers", label: "Potential", icon: "worker" },
    { href: "/workers/injured", label: "Injured", icon: "bandage" },
  ],
  "/tools": [
    { href: "/tools", label: "Shop", icon: "shop" },
    { href: "/tools/convert", label: "Converters", icon: "swap" },
  ],
  "/stats": [
    { href: "/stats", label: "Overview", icon: "stats" },
    { href: "/changes", label: "What changed", icon: "changes" },
  ],
};
/** The sidebar item a page belongs to. */
const sectionOf = (path: string) => Object.keys(SECTIONS).find((k) => SECTIONS[k].some((t) => t.href === path)) ?? path;

const NAV = [
  { href: "/", label: "Cards", icon: "cards" as const },
  { href: "/favorites", label: "Favorites", icon: "star" as const },
  { href: "/protected", label: "Protected", icon: "shield" as const },
  { href: "/workers", label: "Workers", icon: "worker" as const },
  { href: "/tags", label: "Tags", icon: "tag" as const },
  { href: "/tools", label: "Tools", icon: "tools" as const },
  { href: "/stats", label: "Stats", icon: "stats" as const },
  { href: "/export", label: "Export", icon: "export" as const },
  { href: "/settings", label: "Settings", icon: "gear" as const },
];

/** Expanding icon rail (always there, takes little space) + a draggable top strip for the desktop window. */
export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { data } = useCollection();
  const { settings, update } = useSettings();
  const pinned = settings.railOpen;
  const toggle = () => {
    setPeek(false);
    update({ railOpen: !pinned });
  };
  // Hovering the collapsed rail slides the labels out over the page (a short delay so passing the mouse by does nothing).
  const [peek, setPeek] = useState(false);
  const peekTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startPeek = () => {
    if (pinned) return;
    if (peekTimer.current) clearTimeout(peekTimer.current);
    peekTimer.current = setTimeout(() => setPeek(true), 140);
  };
  const endPeek = () => {
    if (peekTimer.current) clearTimeout(peekTimer.current);
    peekTimer.current = setTimeout(() => setPeek(false), 80);
  };
  useEffect(() => () => void (peekTimer.current && clearTimeout(peekTimer.current)), []);
  const open = pinned || peek;
  const peeking = peek && !pinned;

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

  // Every button, link, switch, checkbox and dropdown makes a sound. Ones that play their own (Keep, Copy…)
  // are left alone: a short wait after the click checks whether anything already played.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0) return;
      const el = (e.target as HTMLElement)?.closest<HTMLElement>(
        "button:not(:disabled), a[href], [role=switch], [role=button], summary, label.btn-glass, input[type=checkbox], input[type=radio]",
      );
      if (!el || el.dataset.noSfx !== undefined) return;
      const at = performance.now();
      const input = el instanceof HTMLInputElement ? el : null;
      setTimeout(() => {
        if (lastSfxAt() >= at) return;
        if (input) (input.checked ? sfx.toggleOn : sfx.toggleOff)();
        else if (el.getAttribute("role") === "switch") (el.getAttribute("aria-checked") === "true" ? sfx.toggleOn : sfx.toggleOff)();
        else if (el.tagName === "A") sfx.nav();
        else sfx.tap();
      }, 40);
    };
    const onChange = (e: Event) => {
      const t = e.target as HTMLElement;
      if (t instanceof HTMLSelectElement) {
        const at = performance.now();
        setTimeout(() => lastSfxAt() < at && sfx.select(), 40);
      }
    };
    window.addEventListener("click", onClick);
    window.addEventListener("change", onChange);
    return () => {
      window.removeEventListener("click", onClick);
      window.removeEventListener("change", onChange);
    };
  }, []);

  // Every button, link and switch pops when pressed. Restarting the class replays the animation.
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const el = (e.target as HTMLElement)?.closest<HTMLElement>("button:not(:disabled), a[href], [role=switch], [role=button], summary, label.btn-glass, select");
      if (!el || el.dataset.noPop !== undefined) return;
      el.classList.remove("pop");
      void el.offsetWidth;
      el.classList.add("pop");
    };
    const onEnd = (e: AnimationEvent) => {
      if (e.animationName === "press-pop" || e.animationName === "nav-pop") (e.target as HTMLElement).classList.remove("pop");
    };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("animationend", onEnd);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("animationend", onEnd);
    };
  }, []);

  const art = useArtProgress();
  const { active: profile, setPickerOpen } = useProfiles();
  const now = useNow();
  const queueCount = data?.cards.filter(inQueue).length ?? 0;
  const { store: tagStore } = useTags();
  const unseenChanges = useUnseenChanges(profile?.id, data?.snapshot?.id, !!data?.cards.some((c) => c.isNew));
  // Dots go away when clicked (useDotSeen) and come back only when what they point at changes.
  const { seen, dismiss } = useDotSeen();
  const tagDot = (() => {
    if (!data) return { n: 0, sig: "" };
    let n = 0;
    const sigs: string[] = [];
    for (const t of tagStore.tags) {
      const l = tagLines(tagStore, t.name, data.cards, rules.codesPerCommand, rules.codeSeparator);
      if (l.length && !seen(`tag:${t.name}`, l.join("|"))) (n += l.length), sigs.push(l.join("|"));
    }
    return { n, sig: sigs.join("#") };
  })();
  const dotSig: Record<string, string> = { "/stats": String(data?.snapshot?.id ?? ""), "/tags": tagDot.sig };
  const dots: Record<string, string | null> = {
    "/stats": unseenChanges && !seen("nav:/stats", dotSig["/stats"]) ? "New ksheet: see what changed" : null,
    "/tags": tagDot.n && !seen("nav:/tags", tagDot.sig) ? `${tagDot.n} k!tag line${tagDot.n === 1 ? "" : "s"} to paste in Karuta` : null,
  };
  const counts: Record<string, number> = {
    "/tags": tagStore.tags.length,
    "/favorites": data?.cards.filter((c) => c.favorite || c.favoriteSeries).length ?? 0,
    "/protected": data?.cards.filter((c) => c.protected).length ?? 0,
    "/workers": data?.cards.filter((c) => isWorker(c.workerEffort)).length ?? 0,
  };
  const injured = data?.cards.filter((c) => isWorker(c.workerEffort) && isInjured(c, now)).length ?? 0;
  const section = sectionOf(path);
  const current = NAV.find((n) => n.href === section);
  const sub = SECTIONS[section]?.find((t) => t.href === path);
  const activeIndex = NAV.findIndex((n) => n.href === section);

  return (
    <div className="flex min-h-screen">
      {/* The rail keeps its pinned width in the layout; while peeking it widens over the page instead of pushing it. */}
      <div className={`sticky top-0 z-30 h-screen shrink-0 transition-[width] duration-200 ${pinned ? "w-52" : "w-[68px]"}`}>
      <aside
        onMouseEnter={startPeek}
        onMouseLeave={endPeek}
        onFocus={startPeek}
        onBlur={endPeek}
        className={`glass absolute inset-y-0 left-0 flex h-screen flex-col overflow-hidden rounded-none border-y-0 border-l-0 transition-[width,box-shadow] duration-200 ${
          open ? "w-52" : "w-[68px]"
        } ${peeking ? "rail-peek shadow-[12px_0_40px_rgba(0,0,0,0.55)]" : ""}`}
      >
        <div className="drag flex h-14 items-center gap-2.5 px-[18px]">
          <Logo />
          {open && (
            <span className="whitespace-nowrap text-[15px] font-semibold tracking-tight text-white">
              Karuta <span className="font-serif text-[17px] font-normal text-ice">Decisions</span>
            </span>
          )}
        </div>

        <nav className="relative mt-2 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overflow-x-hidden px-3">
          {/* One active bar that slides between items (items are 40px tall with 4px gaps). */}
          <span
            className="nav-indicator absolute left-0 h-5 w-[3px] rounded-r bg-ice shadow-[0_0_10px_var(--color-ice)]"
            style={{ top: activeIndex * 44 + 10, opacity: activeIndex < 0 ? 0 : 1 }}
          />
          {NAV.map((n) => {
            const active = section === n.href;
            const badge = n.href === "/" && queueCount > 0 ? queueCount : null;
            return (
              <Link
                key={n.href}
                href={n.href}
                onClick={() => {
                  if (!active) sfx.tick();
                  if (dots[n.href]) (dismiss(`nav:${n.href}`, dotSig[n.href]), setTimeout(sfx.seen, 60));
                }}
                aria-label={n.label}
                className={`nav-item group relative flex h-10 items-center gap-3 rounded-xl px-[11px] text-sm transition-colors duration-200 ${
                  active ? "bg-white/[0.07] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]" : "text-slate-400 hover:bg-white/[0.05] hover:text-slate-100"
                }`}
              >
                <span className="nav-icon relative inline-grid">
                  <Icon name={n.icon} className={`transition-colors ${active ? "text-ice" : ""}`} />
                  <ChangeDot show={!!dots[n.href]} title={dots[n.href] ?? undefined} className="!-right-1 !-top-1 !h-2 !w-2" />
                </span>
                {open && <span className="nav-label whitespace-nowrap">{n.label}</span>}
                {open && counts[n.href] !== undefined && <span className="ml-auto font-mono text-[10px] text-slate-500">{counts[n.href]}</span>}
                {badge !== null && (
                  <span
                    key={badge}
                    className={`badge-bump rounded-full bg-flame px-1.5 text-[10px] font-semibold leading-4 text-white ${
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
          {profile && (
            <button
              type="button"
              onClick={() => (sfx.tick(), setPickerOpen(true))}
              title={`Profile: ${profile.name} (click to switch or edit)`}
              className={`flex w-full items-center gap-2.5 rounded-xl py-1.5 text-left hover:bg-white/[0.04] ${open ? "px-2" : "justify-center"}`}
            >
              <span className="relative shrink-0">
                <Avatar name={profile.name} src={profile.look?.avatar} size={30} />
                {!open && importCooldownLeft(profile.lastImportAt, now) === 0 && (
                  <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-(--color-ink)" title="New ksheet ready" />
                )}
              </span>
              {open && (
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-white">{profile.name}</span>
                  <ImportTimer lastImportAt={profile.lastImportAt} compact />
                </span>
              )}
            </button>
          )}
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
            title={pinned ? "Collapse menu" : "Keep the menu open"}
            className="flex h-9 w-full items-center gap-3 rounded-xl px-[11px] text-slate-500 hover:bg-white/[0.04] hover:text-slate-200"
          >
            <Icon name="chevron" className={`transition-transform ${pinned ? "rotate-180" : ""}`} />
            {open && <span className="whitespace-nowrap text-xs">{pinned ? "Collapse" : "Keep open"}</span>}
          </button>
        </div>
      </aside>
      </div>

      <div className="min-w-0 flex-1">
        {/* Drag strip: room on the right for the desktop window's buttons. */}
        <div className="drag sticky top-0 z-10 flex h-10 items-center justify-between pl-8 pr-40">
          <span className="eyebrow">
            Karuta / {profile ? `${profile.name} / ` : ""}
            {current?.label ?? ""}
            {sub && sub.href !== current?.href ? ` / ${sub.label}` : ""}
          </span>
          {data?.snapshot && <span className="eyebrow">{data.cards.length} cards</span>}
        </div>
        <main className="mx-auto px-8 pb-12 pt-2" style={{ maxWidth: settings.fullWidth ? "none" : settings.contentWidth }}>
          {SECTIONS[section] && (
            <SectionTabs
              tabs={SECTIONS[section].filter((t) => t.href !== "/art" || settings.artReview)}
              path={path}
              badges={{ "/queue": { n: queueCount, tone: "bg-flame" }, "/workers/injured": { n: injured, tone: "bg-burn/80" } }}
              dots={{ "/changes": unseenChanges ? "New since you last looked" : null }}
            />
          )}
          {children}
        </main>
      </div>
      <ProfilePicker />
    </div>
  );
}

/** Quick mute. Volume and the sound list are in Settings → Sound. */
function SoundToggle({ open }: { open: boolean }) {
  const { settings, update } = useSettings();
  const on = settings.sfxOn;
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => {
          update({ sfxOn: !on });
          if (!on) setTimeout(sfx.keep, 0);
        }}
        title={on ? "Sound on (click to mute)" : "Sound off (click to unmute)"}
        className={`flex h-9 w-full items-center gap-3 rounded-xl px-[11px] hover:bg-white/[0.04] ${on ? "text-slate-300" : "text-slate-600"}`}
      >
        <Icon name={on ? "sound" : "mute"} />
        {open && <span className="text-xs">{on ? "Sound on" : "Muted"}</span>}
      </button>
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

/** Tabs for pages grouped under one sidebar item (Cards: Table · Binder · Series · Decisions). */
function SectionTabs({
  tabs,
  path,
  badges,
  dots = {},
}: {
  tabs: { href: string; label: string; icon: IconName }[];
  path: string;
  badges: Record<string, { n: number; tone: string }>;
  dots?: Record<string, string | null>;
}) {
  return (
    <nav className="mb-4 flex flex-wrap gap-1 border-b border-white/[0.06] pb-2" aria-label="Section">
      {tabs.map((t) => {
        const on = t.href === path;
        return (
          <Link
            key={t.href}
            href={t.href}
            onClick={() => !on && sfx.tick()}
            className={`relative inline-flex h-9 items-center gap-2 rounded-xl px-3 text-sm transition-colors ${on ? "bg-white/[0.07] text-white" : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-100"}`}
          >
            <Icon name={t.icon} size={16} className={on ? "text-ice" : ""} />
            {t.label}
            {badges[t.href]?.n > 0 && <span className={`rounded-full px-1.5 text-[10px] font-semibold leading-4 text-white ${badges[t.href].tone}`}>{badges[t.href].n}</span>}
            {on && <span className="absolute inset-x-3 -bottom-2 h-[2px] rounded bg-ice shadow-[0_0_8px_var(--color-ice)]" />}
            <ChangeDot show={!!dots[t.href]} title={dots[t.href] ?? undefined} />
          </Link>
        );
      })}
    </nav>
  );
}
