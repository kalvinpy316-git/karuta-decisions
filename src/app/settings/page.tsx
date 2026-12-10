"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { UpdateState } from "@/lib/update";
import { PageHeader, Segmented, Switch } from "@/components/ui";
import { Icon } from "@/components/icons";
import { useSettings } from "@/components/useSettings";
import { Avatar, ImportTimer, useProfiles } from "@/components/useProfiles";
import { BUILTIN_ALIASES } from "@/lib/search";
import { ACCENTS, DEFAULT_SETTINGS, FONTS, LIMITS, PAGE_SIZES, THEMES, UI_SCALES } from "@/lib/settings";
import { sfx, type SfxName } from "@/lib/sfx";

const COLUMNS: [string, string][] = [
  ["score", "Score"],
  ["bucket", "Bucket"],
  ["number", "Print"],
  ["edition", "Edition"],
  ["quality", "Quality"],
  ["wishlists", "Wishlists"],
  ["burnValue", "Burn value"],
  ["reason", "Why"],
  ["code", "Code"],
  ["obtained", "Obtained"],
  ["fights", "Fights"],
  ["dropQuality", "Drop quality"],
  ["effort", "Worker effort"],
];

const SOUNDS: [SfxName, string][] = [
  ["keep", "Keep"],
  ["use", "Use"],
  ["trade", "Trade"],
  ["burn", "Burn"],
  ["clear", "Clear"],
  ["copy", "Copy"],
  ["success", "Import / saved"],
  ["error", "Error"],
  ["open", "Open details"],
  ["close", "Close details"],
  ["tick", "Tick"],
  ["page", "Binder page"],
  ["slide", "Card out of sleeve"],
  ["flip", "Card flip"],
  ["tap", "Button tap"],
  ["nav", "Go to a page"],
  ["toggleOn", "Switch on"],
  ["toggleOff", "Switch off"],
  ["select", "Dropdown choice"],
  ["popOpen", "Popup opens"],
  ["popClose", "Popup closes"],
  ["remove", "Remove"],
  ["assign", "Assign / add"],
  ["launch", "Start a profile"],
  ["hover", "Profile hover"],
  ["seen", "Dot dismissed"],
];

export default function SettingsPage() {
  const { settings, update, loaded } = useSettings();
  const [short, setShort] = useState("");
  const [full, setFull] = useState("");

  if (!loaded) return <p className="text-slate-500">Loading…</p>;

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <PageHeader eyebrow="Settings · saved automatically" title="Your" accent="settings" subtitle="Profiles, layout, tables, sound, search and card art. Shared by the desktop app and the browser version." />

      <ProfilesSection />

      <LookSection />

      <Section n={3} title="Layout" subtitle="How much of a big screen the app uses.">
        <Slider
          label="Page width"
          value={settings.contentWidth}
          min={LIMITS.contentWidth.min}
          max={LIMITS.contentWidth.max}
          step={20}
          unit="px"
          disabled={settings.fullWidth}
          onChange={(v) => update({ contentWidth: v })}
        />
        <div className="mt-3 flex items-center gap-6">
          <Switch checked={settings.fullWidth} onChange={(v) => update({ fullWidth: v })} label="Use the full window width" />
        </div>
        <div className="mt-6">
          <Slider
            label="Card details panel"
            value={settings.drawerWidth}
            min={LIMITS.drawerWidth.min}
            max={LIMITS.drawerWidth.max}
            step={20}
            unit="px"
            onChange={(v) => update({ drawerWidth: v })}
          />
          <p className="mt-1 text-xs text-slate-500">From 700 px the panel shows bigger art and larger text.</p>
        </div>
        <button
          type="button"
          onClick={() => update({ contentWidth: DEFAULT_SETTINGS.contentWidth, fullWidth: DEFAULT_SETTINGS.fullWidth, drawerWidth: DEFAULT_SETTINGS.drawerWidth })}
          className="mt-4 text-xs text-slate-400 hover:text-white"
        >
          Reset layout
        </button>
      </Section>

      <Section n={4} title="Card tables" subtitle="Cards per page and which columns the Cards table shows. Fewer cards per page keeps big collections fast.">
        <div className="mb-5 flex flex-wrap items-center gap-3 text-sm text-slate-300">
          Cards per page
          <Segmented
            value={String(settings.pageSize)}
            onChange={(v) => update({ pageSize: Number(v) })}
            options={(PAGE_SIZES.includes(settings.pageSize) ? PAGE_SIZES : [...PAGE_SIZES, settings.pageSize].sort((a, b) => a - b)).map((n) => ({ value: String(n), label: n }))}
          />
          <label className="flex items-center gap-2 text-xs text-slate-400">
            or
            <input
              type="number"
              min={LIMITS.pageSize.min}
              max={LIMITS.pageSize.max}
              defaultValue={settings.pageSize}
              key={settings.pageSize}
              onBlur={(e) => update({ pageSize: Number(e.target.value) })}
              onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
              className="h-8 w-20 rounded-full border border-white/[0.08] bg-black/25 px-3 text-sm text-white focus:border-ice/50 focus:outline-none"
            />
          </label>
        </div>
        <p className="eyebrow mb-2.5">Columns</p>
        <div className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3">
          {COLUMNS.map(([id, label]) => (
            <label key={id} className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-300">
              <input
                type="checkbox"
                checked={settings.columns[id] !== false}
                onChange={(e) => update({ columns: { ...settings.columns, [id]: e.target.checked } })}
                className="h-4 w-4 accent-[#9ccbff]"
              />
              {label}
            </label>
          ))}
        </div>
      </Section>

      <Section n={5} title="Sound" subtitle="Effects play when you decide, copy, import and open cards. They're generated by the app, so there are no audio files.">
        <Switch checked={settings.sfxOn} onChange={(v) => update({ sfxOn: v })} label="Sound effects" />
        <div className={`mt-4 ${settings.sfxOn ? "" : "pointer-events-none opacity-40"}`}>
          <Slider label="Volume" value={Math.round(settings.sfxVolume * 100)} min={0} max={100} step={5} unit="%" onChange={(v) => update({ sfxVolume: v / 100 })} />
          <p className="eyebrow mb-2 mt-5">Preview</p>
          <div className="flex flex-wrap gap-2">
            {SOUNDS.map(([name, label]) => (
              <button key={name} type="button" onClick={() => sfx[name]()} className="btn-glass inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs text-slate-200">
                <Icon name="sound" size={13} /> {label}
              </button>
            ))}
          </div>
        </div>
      </Section>

      <Section
        n={6}
        title="Search abbreviations"
        subtitle="The search box already handles any word order, punctuation (re:dive) and acronyms (hsr). Add your own shortcuts here."
      >
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!short.trim() || !full.trim()) return;
            update({ aliases: [...settings.aliases.filter((a) => a.short.toLowerCase() !== short.trim().toLowerCase()), { short: short.trim(), full: full.trim() }] });
            setShort("");
            setFull("");
            sfx.success();
          }}
        >
          <input value={short} onChange={(e) => setShort(e.target.value)} placeholder="You type… (e.g. goat)" className="h-9 w-48 rounded-full border border-white/[0.08] bg-black/25 px-3 text-sm placeholder:text-slate-600 focus:border-ice/50 focus:outline-none" />
          <span className="self-center text-slate-500">→</span>
          <input value={full} onChange={(e) => setFull(e.target.value)} placeholder="finds series or character (e.g. Nikke)" className="h-9 min-w-64 flex-1 rounded-full border border-white/[0.08] bg-black/25 px-3 text-sm placeholder:text-slate-600 focus:border-ice/50 focus:outline-none" />
          <button type="submit" className="btn-flame h-9 rounded-full px-4 text-sm font-semibold text-white">
            Add
          </button>
        </form>

        {settings.aliases.length > 0 && (
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {settings.aliases.map((a) => (
              <li key={a.short} className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-black/20 px-3 py-2 text-sm">
                <span>
                  <span className="font-mono text-ice">{a.short}</span> <span className="text-slate-500">→</span> {a.full}
                </span>
                <button type="button" onClick={() => update({ aliases: settings.aliases.filter((x) => x !== a) })} className="text-xs text-slate-500 hover:text-burn">
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}

        <details className="mt-5">
          <summary className="cursor-pointer text-xs text-slate-400 hover:text-white">Built-in abbreviations ({BUILTIN_ALIASES.length})</summary>
          <div className="mt-3 grid gap-x-6 gap-y-1 text-xs text-slate-400 sm:grid-cols-2">
            {BUILTIN_ALIASES.map((b) => (
              <p key={b.match}>
                <span className="font-mono text-slate-200">{b.aliases.join(", ")}</span> → {b.match}
              </p>
            ))}
          </div>
        </details>
      </Section>

      <ArtSection />

      <AppSection />
    </div>
  );
}

/** Second art source: Fandom wikis, for game characters AniList doesn't have. */
function ArtSection() {
  const { settings, update } = useSettings();
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const entries = Object.entries(settings.wikis).sort();

  async function retry() {
    setBusy(true);
    const res = await fetch("/api/art", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "fandomRetry" }) });
    const out = await res.json();
    setBusy(false);
    if (!res.ok) {
      sfx.error();
      return setMsg(out.error ?? "Could not start.");
    }
    sfx.success();
    setMsg(out.queued ? `Looking up ${out.queued} character${out.queued === 1 ? "" : "s"} on the series' wikis. Progress shows in the sidebar.` : "Nothing to look up: every card has art, or you set it yourself.");
  }

  return (
    <Section
      n={7}
      title="Card art"
      subtitle="Art comes from AniList first. Characters AniList doesn't have (Nikke, Epic Seven, Pokémon…) come from the series' own wiki: a built-in list of checked wikis (Fandom, JoJo Wiki, IOP Wiki…), or one you set."
    >
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={busy} onClick={retry} className="btn-flame inline-flex h-9 items-center gap-2 rounded-full px-4 text-sm font-semibold text-white disabled:opacity-50">
          <Icon name="image" size={15} /> Find missing art on wikis
        </button>
        <span className="text-xs text-slate-500">Retries cards with no art or a yellow “?” suggestion. Art you picked yourself is never replaced.</span>
      </div>
      {msg && <p className="mt-3 text-sm text-slate-300">{msg}</p>}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Switch checked={settings.artReview} onChange={(v) => update({ artReview: v })} label="Show the Art review tab (Cards → Art review)" />
        <span className="text-xs text-slate-500">A worklist of cards without their own Karuta image, to drop the real card art on.</span>
      </div>

      <ArtCoverage />
      <p className="mt-2 text-[11px] text-slate-500">
        For the exact Karuta art: run <span className="font-mono text-slate-300">k!lu name</span> or <span className="font-mono text-slate-300">k!view code</span> in Discord, copy the image (or its link), then open the card here → Change art → Ctrl+V.
      </p>

      <p className="eyebrow mb-2 mt-6">Wikis you set per series</p>
      {entries.length === 0 ? (
        <p className="text-xs text-slate-500">
          None yet. The app guesses the wiki from the series name. To set one, open a card → Change art → Fandom wiki, type the wiki and pick an image.
        </p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {entries.map(([series, wiki]) => (
            <li key={series} className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-black/20 px-3 py-2 text-sm">
              <span className="min-w-0 truncate">
                <span className="text-slate-300">{series}</span> <span className="text-slate-500">→</span> <span className="font-mono text-ice">{wiki}</span>
              </span>
              <button
                type="button"
                onClick={() => update({ wikis: Object.fromEntries(entries.filter(([s]) => s !== series)) })}
                className="shrink-0 text-xs text-slate-500 hover:text-burn"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

interface Coverage {
  series: string;
  characters: number;
  missing: number;
  unsure: number;
  wiki: string | null;
  wikiFrom: "yours" | "built-in" | "guess";
}

/** Series with missing or unsure art, worst first, each with a retry on its wiki. */
function ArtCoverage() {
  const [rows, setRows] = useState<Coverage[] | null>(null);
  const [all, setAll] = useState(false);
  const [queued, setQueued] = useState<Record<string, number>>({});
  const load = () =>
    fetch("/api/art", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "coverage" }) })
      .then((r) => r.json())
      .then((b) => setRows(b.series ?? []))
      .catch(() => setRows([]));
  useEffect(() => {
    void load();
  }, []);

  async function retry(series: string) {
    const res = await fetch("/api/art", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "fandomRetry", series }) });
    const out = await res.json();
    sfx.tick();
    setQueued((q) => ({ ...q, [series]: out.queued ?? 0 }));
  }

  if (!rows) return <p className="mt-6 text-xs text-slate-500">Checking art coverage…</p>;
  if (!rows.length) return <p className="mt-6 text-xs text-emerald-300">Every series has art.</p>;
  const shown = all ? rows : rows.slice(0, 12);
  const label = (w: string) => (w.includes(".") ? w : `${w}.fandom.com`);
  return (
    <div className="mt-6">
      <div className="mb-2 flex items-center justify-between">
        <p className="eyebrow">Series missing art · {rows.length}</p>
        <button type="button" onClick={() => void load()} className="text-xs text-slate-400 hover:text-white">
          Refresh
        </button>
      </div>
      <ul className="divide-y divide-white/[0.05] overflow-hidden rounded-xl border border-white/[0.06] bg-black/20 text-sm">
        {shown.map((r) => (
          <li key={r.series} className="flex items-center gap-3 px-3 py-2">
            <span className="min-w-0 flex-1 truncate text-slate-200" title={r.series}>
              {r.series}
            </span>
            <span className="w-28 shrink-0 text-right font-mono text-[11px] text-slate-400" title="No art · unsure ? · characters">
              <span className="text-burn">{r.missing}</span> · <span className="text-amber-300">{r.unsure}?</span> / {r.characters}
            </span>
            <span className="hidden w-64 shrink-0 truncate font-mono text-[11px] sm:block" title={r.wikiFrom === "guess" ? "No wiki known: the app guesses from the series name" : `${r.wikiFrom} wiki`}>
              {r.wiki ? <span className={r.wikiFrom === "yours" ? "text-ice" : "text-slate-300"}>{label(r.wiki)}</span> : <span className="text-slate-600">guessed from name</span>}
            </span>
            {queued[r.series] !== undefined ? (
              <span className="w-16 shrink-0 text-right text-[11px] text-slate-500">{queued[r.series] ? `${queued[r.series]} queued` : "nothing new"}</span>
            ) : (
              <button type="button" onClick={() => retry(r.series)} className="w-16 shrink-0 text-right text-xs text-ice hover:underline">
                Retry
              </button>
            )}
          </li>
        ))}
      </ul>
      {rows.length > 12 && (
        <button type="button" onClick={() => setAll(!all)} className="mt-2 text-xs text-slate-400 hover:text-white">
          {all ? "Show fewer" : `Show all ${rows.length}`}
        </button>
      )}
      <p className="mt-2 text-[11px] text-slate-500">
        To use a different wiki for a series, open one of its cards → Change art → Wiki, type the wiki and pick an image.
      </p>
    </div>
  );
}

/** Profiles: each username has its own ksheet, snapshots, decisions and favorites. */
function ProfilesSection() {
  const { profiles, active, act } = useProfiles();
  const [name, setName] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const run = async (body: Parameters<typeof act>[0]) => {
    setMsg(null);
    const err = await act(body);
    if (err) setMsg(err);
    return !err;
  };

  return (
    <Section n={1} title="Profiles" subtitle="Each profile has its own spreadsheet, snapshots, decisions and favorites. Settings and card art are shared.">
      <div className="grid gap-2 sm:grid-cols-2">
        {profiles.map((p) => {
          const isActive = p.id === active?.id;
          return (
            <div key={p.id} className={`glass flex items-center gap-3 rounded-xl px-3 py-2.5 ${isActive ? "spotlight" : ""}`}>
              <Avatar name={p.name} src={p.look?.avatar} size={36} />
              <div className="min-w-0 flex-1">
                {renaming === p.id ? (
                  <form
                    className="flex gap-1.5"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (await run({ action: "rename", id: p.id, name: newName })) setRenaming(null);
                    }}
                  >
                    <input autoFocus value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={32} className="h-7 min-w-0 flex-1 rounded-full border border-white/10 bg-black/30 px-2.5 text-sm focus:border-ice/50 focus:outline-none" />
                    <button type="submit" className="text-xs text-ice">Save</button>
                    <button type="button" onClick={() => setRenaming(null)} className="text-xs text-slate-500">Cancel</button>
                  </form>
                ) : (
                  <>
                    <p className="truncate text-sm font-semibold text-white">
                      {p.name} {isActive && <span className="ml-1 rounded-full bg-ice/15 px-1.5 py-px font-mono text-[10px] uppercase text-ice">active</span>}
                    </p>
                    <p className="text-xs text-slate-500">{p.cards ? `${p.cards} cards` : "No ksheet yet"}</p>
                    <div className="mt-1"><ImportTimer lastImportAt={p.lastImportAt} compact /></div>
                  </>
                )}
              </div>
              {renaming !== p.id && (
                <div className="flex shrink-0 items-center gap-2 text-xs">
                  {!isActive && (
                    <button type="button" onClick={() => run({ action: "switch", id: p.id })} className="btn-flame rounded-full px-3 py-1 font-semibold text-white">
                      Switch
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setRenaming(p.id);
                      setNewName(p.name);
                    }}
                    className="text-slate-400 hover:text-white"
                  >
                    Rename
                  </button>
                  {!isActive &&
                    (confirmDelete === p.id ? (
                      <span className="flex items-center gap-1.5">
                        <button type="button" onClick={async () => (await run({ action: "delete", id: p.id })) && setConfirmDelete(null)} className="font-semibold text-burn">
                          Delete for good
                        </button>
                        <button type="button" onClick={() => setConfirmDelete(null)} className="text-slate-500">
                          Keep
                        </button>
                      </span>
                    ) : (
                      <button type="button" onClick={() => setConfirmDelete(p.id)} className="text-slate-500 hover:text-burn" title="Delete this profile and all its data">
                        Delete
                      </button>
                    ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {confirmDelete && <p className="mt-2 text-xs text-burn">Deleting removes that profile&apos;s snapshots, decisions and favorites. It can&apos;t be undone.</p>}

      <form
        className="mt-4 flex flex-wrap items-center gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await run({ action: "create", name })) setName("");
        }}
      >
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={32}
          placeholder="Type a username for a new profile"
          className="h-9 min-w-64 flex-1 rounded-full border border-white/[0.08] bg-black/25 px-3 text-sm placeholder:text-slate-600 focus:border-ice/50 focus:outline-none"
        />
        <button type="submit" disabled={!name.trim()} className="btn-flame h-9 rounded-full px-4 text-sm font-semibold text-white disabled:opacity-40">
          Create profile
        </button>
      </form>
      <p className="mt-2 text-xs text-slate-500">A new profile starts empty and becomes active. Import its ksheet on the Cards page.</p>
      {msg && <p className="mt-2 text-xs text-burn">{msg}</p>}
    </Section>
  );
}

function Section({ n, title, subtitle, children }: { n: number; title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <section className="glass rounded-2xl p-6">
      <div className="mb-5 flex gap-4">
        <span className="font-mono text-sm text-ice">{String(n).padStart(2, "0")}</span>
        <div>
          <h2 className="text-lg font-semibold text-white">{title}</h2>
          <p className="mt-0.5 text-sm text-slate-400">{subtitle}</p>
        </div>
      </div>
      <div className="pl-9">{children}</div>
    </section>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  unit,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  disabled?: boolean;
  onChange: (v: number) => void;
}) {
  return (
    <label className={`block ${disabled ? "opacity-40" : ""}`}>
      <span className="flex justify-between text-sm text-slate-300">
        {label}
        <span className="font-mono text-xs text-ice">
          {value}
          {unit}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerUp={() => sfx.tick()}
        className="mt-2 w-full accent-[#9ccbff]"
      />
    </label>
  );
}

/** Restart the desktop app, e.g. after an update. A changed app rebuilds on the way up (about a minute). */
function AppSection() {
  const [desktop, setDesktop] = useState<boolean | null>(null);
  const [state, setState] = useState<"idle" | "asking" | "restarting" | "error">("idle");
  const [msg, setMsg] = useState("");
  useEffect(() => {
    fetch("/api/app", { cache: "no-store" })
      .then((r) => r.json())
      .then((b) => setDesktop(Boolean(b.desktop)))
      .catch(() => setDesktop(false));
  }, []);

  async function restart() {
    if (!desktop) {
      sfx.tick();
      window.location.reload();
      return;
    }
    setState("restarting");
    const res = await fetch("/api/app", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "restart" }) }).catch(() => null);
    if (!res || !res.ok) {
      sfx.error();
      setState("error");
      setMsg(res ? ((await res.json()).error ?? "Restart failed.") : "Restart failed.");
    }
  }

  return (
    <Section n={8} title="App" subtitle="Restart picks up changes to the app. If the code changed, it rebuilds first, which takes about a minute.">
      <div className="flex flex-wrap items-center gap-3">
        {state === "asking" ? (
          <>
            <span className="text-sm text-slate-300">Restart now? Your decisions are already saved.</span>
            <button type="button" onClick={restart} className="btn-flame rounded-full px-4 py-1.5 text-sm font-semibold text-white">
              Restart
            </button>
            <button type="button" onClick={() => setState("idle")} className="text-sm text-slate-400 hover:text-white">
              Cancel
            </button>
          </>
        ) : (
          <button
            type="button"
            disabled={state === "restarting" || desktop === null}
            onClick={() => (desktop ? setState("asking") : restart())}
            className="btn-glass inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm text-slate-200 disabled:opacity-50"
          >
            {state === "restarting" ? "Restarting…" : desktop === false ? "Reload page" : "Restart app"}
          </button>
        )}
        {desktop === false && <span className="text-xs text-slate-500">This is the browser version, so this reloads the tab. Restart the dev server to pick up config changes.</span>}
        {state === "error" && <span className="text-xs text-burn">{msg}</span>}
      </div>
      <Updates onRestart={() => (desktop ? setState("asking") : restart())} />
    </Section>
  );
}

/**
 * Updates for the shared release: check GitHub, download only the app's code, restart to finish.
 * Your profiles, decisions, card art and settings live in %APPDATA% and are never touched.
 */
function Updates({ onRestart }: { onRestart: () => void }) {
  const [u, setU] = useState<UpdateState | null>(null);
  const [version, setVersion] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const load = useCallback(async () => {
    const b = await fetch("/api/app", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
    if (!b) return;
    setU(b.update);
    setVersion(b.version);
  }, []);
  useEffect(() => void load(), [load]);
  // Follow the download while it runs.
  const running = u?.status === "downloading" || u?.status === "installing" || u?.status === "checking";
  useEffect(() => {
    if (!running) return;
    const t = setInterval(load, 500);
    return () => clearInterval(t);
  }, [running, load]);

  const post = async (action: string) => {
    setErr(null);
    const r = await fetch("/api/app", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) }).catch(() => null);
    const b = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok) return (setErr(b.error ?? "That did not work."), sfx.error());
    setU(b.update);
    if (b.update?.status === "ready") sfx.success();
  };
  const installFile = async (file: File) => {
    setErr(null);
    setU((x) => (x ? { ...x, status: "installing" } : x));
    const fd = new FormData();
    fd.append("file", file);
    const r = await fetch("/api/app", { method: "POST", body: fd }).catch(() => null);
    const b = r ? await r.json().catch(() => ({})) : {};
    if (b.update) setU(b.update);
    if (!r?.ok) return (setErr(b.update?.error ?? b.error ?? "Could not install that file."), sfx.error());
    sfx.success();
  };

  if (!u) return version ? <p className="mt-4 text-xs text-slate-500">Version {version}</p> : null;
  if (!u.supported)
    return (
      <p className="mt-4 text-xs text-slate-500">
        Version {u.version} · this copy runs from the project folder, so it updates with <span className="font-mono">git pull</span>. Shared copies update themselves from GitHub.
      </p>
    );

  const latest = u.latest?.version;
  return (
    <div className="mt-5 rounded-2xl border border-white/[0.08] bg-black/20 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <Icon name="download" size={18} className="text-ice" />
        <div className="min-w-0">
          <p className="text-sm text-white">
            Updates <span className="text-slate-500">· you have {u.version}</span>
          </p>
          <p className="text-xs text-slate-400">
            {u.status === "uptodate" && "You have the newest version."}
            {u.status === "available" && `Version ${latest} is out.`}
            {u.status === "needs-full" && `Version ${latest} changes the app's engine, so it needs the full download once. Your data stays where it is.`}
            {u.status === "downloading" && `Downloading ${latest}… ${Math.round(u.progress * 100)}%`}
            {u.status === "installing" && "Installing…"}
            {u.status === "ready" && `Version ${latest} is installed. Restart to start using it.`}
            {u.status === "checking" && "Checking GitHub…"}
            {(u.status === "idle" || u.status === "error") && "Only the app's code is downloaded. Your profiles, decisions, card art and settings are kept."}
          </p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {u.status === "available" && (
            <button type="button" onClick={() => void post("update-download")} className="btn-flame h-9 rounded-full px-4 text-sm font-semibold text-white">
              Download and install
            </button>
          )}
          {u.status === "ready" && (
            <button type="button" onClick={onRestart} className="btn-flame h-9 rounded-full px-4 text-sm font-semibold text-white">
              Restart to update
            </button>
          )}
          {u.status === "needs-full" && u.releaseUrl && (
            <a href={u.releaseUrl} target="_blank" rel="noreferrer" className="btn-glass inline-flex h-9 items-center rounded-full px-4 text-sm text-slate-200">
              Open the release page
            </a>
          )}
          {!running && u.status !== "ready" && (
            <button type="button" onClick={() => void post("update-check")} className="btn-glass h-9 rounded-full px-4 text-sm text-slate-200">
              Check for updates
            </button>
          )}
        </div>
      </div>
      {u.status === "downloading" && (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
          <div className="h-full rounded-full bg-ice transition-[width]" style={{ width: `${Math.round(u.progress * 100)}%` }} />
        </div>
      )}
      {u.latest?.notes && (u.status === "available" || u.status === "ready" || u.status === "needs-full") && (
        <pre className="mt-3 max-h-40 overflow-auto whitespace-pre-wrap rounded-xl bg-black/25 p-3 font-sans text-xs leading-relaxed text-slate-300">{u.latest.notes}</pre>
      )}
      {(err || u.error) && <p className="mt-2 text-xs text-burn">{err ?? u.error}</p>}
      <p className="mt-3 text-[11px] text-slate-500">
        No internet, or GitHub blocked?{" "}
        <button type="button" onClick={() => fileRef.current?.click()} className="text-ice hover:underline">
          Install from a file
        </button>{" "}
        (the <span className="font-mono">Karuta-Decisions-update.zip</span> from a release).
        {u.checkedAt && ` Last checked ${new Date(u.checkedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}.`}
      </p>
      <input ref={fileRef} type="file" accept=".zip" hidden onChange={(e) => (e.target.files?.[0] && void installFile(e.target.files[0]), (e.target.value = ""))} />
    </div>
  );
}

const FONT_VAR: Record<string, string> = {
  geist: "var(--font-geist-sans)",
  rounded: "var(--font-fredoka)",
  grotesk: "var(--font-grotesk)",
  condensed: "var(--font-condensed)",
  hand: "var(--font-hand)",
  pixel: "var(--font-pixel)",
  mono: "var(--font-geist-mono)",
  serif: "var(--font-playfair)",
  system: "system-ui, 'Segoe UI', sans-serif",
};

/** Palette, font and other look options. */
function LookSection() {
  const { settings, update } = useSettings();
  return (
    <Section n={2} title="Look" subtitle="Colour palette and font for the whole app. Changes apply at once.">
      <p className="eyebrow mb-2">Palette</p>
      <div className="grid gap-2 sm:grid-cols-3">
        {THEMES.map((t) => {
          const on = settings.theme === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => (update({ theme: t.id }), sfx.tick())}
              className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors ${on ? "border-ice/60 bg-ice/[0.08]" : "border-white/[0.08] hover:border-white/20"}`}
            >
              <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-white/10" style={{ background: t.swatch[0] }}>
                <span className="absolute bottom-1.5 left-1.5 h-3.5 w-3.5 rounded-full" style={{ background: t.swatch[1] }} />
                <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full" style={{ background: t.swatch[2] }} />
              </span>
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 text-sm font-medium text-white">
                  {t.label}
                  {on && <Icon name="check" size={13} className="text-ice" />}
                </span>
                <span className="block truncate text-[11px] text-slate-500">{t.hint}</span>
              </span>
            </button>
          );
        })}
      </div>

      <p className="eyebrow mb-2 mt-6">Font</p>
      <div className="grid gap-2 sm:grid-cols-3">
        {FONTS.map((f) => {
          const on = settings.font === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => (update({ font: f.id }), sfx.tick())}
              className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${on ? "border-ice/60 bg-ice/[0.08]" : "border-white/[0.08] hover:border-white/20"}`}
              style={{ fontFamily: FONT_VAR[f.id] }}
            >
              <span className="flex items-center gap-1.5 text-lg leading-tight text-white">
                {f.label}
                {on && <Icon name="check" size={13} className="text-ice" />}
              </span>
              <span className="block text-xs text-slate-400">{f.hint}</span>
            </button>
          );
        })}
      </div>
      <p className="eyebrow mb-2 mt-6">Accent</p>
      <div className="flex flex-wrap items-center gap-2">
        {ACCENTS.map((a) => {
          const on = settings.accent === a;
          return (
            <button
              key={a || "default"}
              type="button"
              onClick={() => (update({ accent: a }), sfx.tick())}
              title={a ? a : "The palette's own accent"}
              className={`relative grid h-9 place-items-center rounded-full border transition-transform hover:scale-110 ${a ? "w-9" : "px-3 text-xs text-slate-300"} ${on ? "border-white ring-2 ring-white/40" : "border-white/15"}`}
              style={a ? { background: a } : undefined}
            >
              {!a && "Palette"}
              {on && a && <Icon name="check" size={14} className="text-slate-950" />}
            </button>
          );
        })}
      </div>

      <div className="mt-6 grid gap-x-8 gap-y-4 sm:grid-cols-2">
        <LookRow label="Size">
          <Segmented value={String(settings.uiScale)} onChange={(v) => update({ uiScale: Number(v) })} options={UI_SCALES.map((n) => ({ value: String(n), label: `${n}%` }))} />
        </LookRow>
        <LookRow label="Corners">
          <Segmented<"round" | "soft" | "sharp">
            value={settings.corners}
            onChange={(v) => update({ corners: v })}
            options={[
              { value: "round", label: "Round" },
              { value: "soft", label: "Soft" },
              { value: "sharp", label: "Sharp" },
            ]}
          />
        </LookRow>
        <LookRow label="Background">
          <Segmented<"glow" | "dots" | "grid" | "plain">
            value={settings.background}
            onChange={(v) => update({ background: v })}
            options={[
              { value: "glow", label: "Glow" },
              { value: "dots", label: "Dots" },
              { value: "grid", label: "Grid" },
              { value: "plain", label: "Plain" },
            ]}
          />
        </LookRow>
        <LookRow label="Panels">
          <Segmented<"glass" | "solid">
            value={settings.panels}
            onChange={(v) => update({ panels: v })}
            options={[
              { value: "glass", label: "Glass" },
              { value: "solid", label: "Solid" },
            ]}
          />
        </LookRow>
        <LookRow label="Motion" hint="Calm stops looping effects; Off stops all animation.">
          <Segmented<"full" | "calm" | "off">
            value={settings.motion}
            onChange={(v) => update({ motion: v })}
            options={[
              { value: "full", label: "Full" },
              { value: "calm", label: "Calm" },
              { value: "off", label: "Off" },
            ]}
          />
        </LookRow>
      </div>

      <button
        type="button"
        onClick={() =>
          update({
            theme: DEFAULT_SETTINGS.theme,
            font: DEFAULT_SETTINGS.font,
            accent: DEFAULT_SETTINGS.accent,
            uiScale: DEFAULT_SETTINGS.uiScale,
            corners: DEFAULT_SETTINGS.corners,
            background: DEFAULT_SETTINGS.background,
            motion: DEFAULT_SETTINGS.motion,
            panels: DEFAULT_SETTINGS.panels,
          })
        }
        className="mt-5 text-xs text-slate-400 hover:text-white"
      >
        Reset look
      </button>

    </Section>
  );
}

function LookRow({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="eyebrow mb-1.5">{label}</p>
      {children}
      {hint && <p className="mt-1 text-[11px] text-slate-500">{hint}</p>}
    </div>
  );
}
