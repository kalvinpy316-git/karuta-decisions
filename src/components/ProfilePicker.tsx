"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Avatar, ImportTimer, useProfiles, type ProfileInfo } from "./useProfiles";
import { useSettings } from "./useSettings";
import { Icon } from "./icons";
import { fmt } from "./ui";
import { sfx } from "@/lib/sfx";

type GifResult = { id: string; title: string; preview: string; url: string; width: number; height: number };

/**
 * Pick an image: search GIFs (GIPHY, with your own key), upload a file (GIFs play), or paste a link.
 * Calls onPick with the URL to store.
 */
export function MediaPicker({ kind, onPick, onClose }: { kind: "avatar" | "banner"; onPick: (url: string | null) => void; onClose: () => void }) {
  const { settings, update } = useSettings();
  const [tab, setTab] = useState<"gif" | "upload" | "link">("gif");
  const [q, setQ] = useState("");
  const [stickers, setStickers] = useState(false);
  const [results, setResults] = useState<GifResult[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState("");
  const [key, setKey] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const hasKey = !!settings.giphyKey;

  const search = useCallback(
    async (term: string) => {
      if (!hasKey) return;
      setBusy(true);
      setErr(null);
      try {
        const r = await fetch(`/api/gifs?q=${encodeURIComponent(term)}&kind=${stickers ? "stickers" : "gifs"}`, { cache: "no-store" });
        const b = await r.json();
        if (!r.ok) throw new Error(b.error === "no-key" ? "Add a GIPHY API key first." : b.error ?? "Search failed.");
        setResults(b.results);
      } catch (e) {
        setErr((e as Error).message);
        setResults([]);
      } finally {
        setBusy(false);
      }
    },
    [hasKey, stickers],
  );
  // Trending first, then search as you type (after a short pause).
  useEffect(() => {
    if (tab !== "gif" || !hasKey) return;
    const t = setTimeout(() => void search(q), q ? 350 : 0);
    return () => clearTimeout(t);
  }, [q, tab, hasKey, search]);

  const upload = async (file: File) => {
    setBusy(true);
    setErr(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const r = await fetch("/api/media", { method: "POST", body: fd });
      const b = await r.json();
      if (!r.ok) throw new Error(b.error ?? "Upload failed.");
      onPick(b.url);
    } catch (e) {
      setErr((e as Error).message);
      sfx.error();
    } finally {
      setBusy(false);
    }
  };

  const tabBtn = (id: typeof tab, label: string) => (
    <button
      type="button"
      onClick={() => (setTab(id), sfx.tick(), setErr(null))}
      className={`h-8 rounded-full px-3.5 text-xs font-medium transition-colors ${tab === id ? "bg-white/[0.12] text-white" : "text-slate-400 hover:text-white"}`}
    >
      {label}
    </button>
  );

  return (
    <div className="glass w-full max-w-3xl rounded-3xl border-white/10 bg-(--t-panel)/95 p-5 shadow-2xl" onKeyDown={(e) => e.stopPropagation()}>
      <div className="mb-4 flex items-center gap-2">
        <p className="text-base font-semibold text-white">{kind === "avatar" ? "Profile picture" : "Banner"}</p>
        <div className="ml-3 inline-flex gap-0.5 rounded-full border border-white/[0.08] bg-black/30 p-0.5">
          {tabBtn("gif", "GIFs")}
          {tabBtn("upload", "Upload")}
          {tabBtn("link", "Link")}
        </div>
        <button type="button" onClick={() => onPick(null)} className="ml-auto text-xs text-slate-400 hover:text-burn">
          Remove {kind === "avatar" ? "picture" : "banner"}
        </button>
        <button type="button" onClick={onClose} className="grid h-8 w-8 place-items-center rounded-full text-slate-400 hover:bg-white/[0.06] hover:text-white" aria-label="Close">
          <Icon name="close" size={16} />
        </button>
      </div>

      {tab === "gif" &&
        (hasKey ? (
          <>
            <div className="flex items-center gap-2">
              <label className="flex h-10 flex-1 items-center gap-2 rounded-full border border-white/[0.08] bg-black/30 px-3.5 focus-within:border-ice/50">
                <Icon name="search" size={15} className="text-slate-500" />
                <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search GIPHY, e.g. anime, frieren, sparkle…" className="w-full bg-transparent text-sm placeholder:text-slate-600 focus:outline-none" />
              </label>
              <button
                type="button"
                onClick={() => (setStickers((v) => !v), sfx.tick())}
                className={`h-10 rounded-full px-3.5 text-xs ${stickers ? "bg-ice/15 text-ice ring-1 ring-ice/40" : "btn-glass text-slate-300"}`}
              >
                Stickers
              </button>
            </div>
            <div className="mt-3 h-[360px] overflow-y-auto pr-1">
              {busy && !results?.length ? (
                <div className="grid grid-cols-4 gap-2">
                  {Array.from({ length: 12 }, (_, i) => (
                    <div key={i} className="h-28 animate-pulse rounded-xl bg-white/[0.05]" />
                  ))}
                </div>
              ) : results?.length ? (
                <div className="columns-4 gap-2 [&>*]:mb-2">
                  {results.map((g) => (
                    <button key={g.id} type="button" onClick={() => onPick(g.url)} className="block w-full overflow-hidden rounded-xl ring-ice/70 transition hover:ring-2" title={g.title}>
                      {/* eslint-disable-next-line @next/next/no-img-element -- remote GIF preview */}
                      <img src={g.preview} alt={g.title} loading="lazy" className="w-full" />
                    </button>
                  ))}
                </div>
              ) : (
                <p className="py-10 text-center text-sm text-slate-500">{err ?? "Nothing found."}</p>
              )}
            </div>
            <p className="mt-2 text-right text-[10px] uppercase tracking-widest text-slate-600">Powered by GIPHY</p>
          </>
        ) : (
          <div className="rounded-2xl border border-white/[0.06] bg-black/20 p-5 text-sm text-slate-300">
            <p className="font-medium text-white">GIF search needs a free GIPHY API key.</p>
            <p className="mt-1 text-slate-400">
              Make one at <span className="font-mono text-slate-300">developers.giphy.com</span> (Create an App → API), then paste it here. It&apos;s kept on this computer. You can also
              upload a GIF or paste a link to one (Tenor, Discord, Imgur, any https image).
            </p>
            <div className="mt-3 flex gap-2">
              <input value={key} onChange={(e) => setKey(e.target.value)} placeholder="GIPHY API key" className="h-10 flex-1 rounded-full border border-white/[0.08] bg-black/30 px-4 font-mono text-sm text-white focus:border-ice/50 focus:outline-none" />
              <button type="button" disabled={!key.trim()} onClick={() => (update({ giphyKey: key }), sfx.success())} className="btn-flame h-10 rounded-full px-4 text-sm font-semibold text-white disabled:opacity-40">
                Save key
              </button>
            </div>
          </div>
        ))}

      {tab === "upload" && (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files[0];
            if (f) void upload(f);
          }}
          className="grid h-[300px] place-items-center rounded-2xl border-2 border-dashed border-white/10 bg-black/20 text-center"
        >
          <div>
            <Icon name="upload" size={28} className="mx-auto text-slate-500" />
            <p className="mt-2 text-sm text-slate-300">Drop an image or GIF here</p>
            <p className="text-xs text-slate-500">GIF, PNG, JPG, WebP · up to 20 MB · {kind === "banner" ? "wide images work best" : "square works best"}</p>
            <button type="button" onClick={() => fileRef.current?.click()} disabled={busy} className="btn-glass mt-4 h-9 rounded-full px-4 text-sm text-slate-200 disabled:opacity-50">
              {busy ? "Uploading…" : "Choose a file"}
            </button>
            <input ref={fileRef} type="file" accept="image/gif,image/png,image/jpeg,image/webp,image/avif" hidden onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])} />
            {err && <p className="mt-3 text-xs text-burn">{err}</p>}
          </div>
        </div>
      )}

      {tab === "link" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (/^https:\/\/\S+$/i.test(link.trim())) onPick(link.trim());
            else setErr("Paste an https link to an image or GIF.");
          }}
          className="space-y-3"
        >
          <input autoFocus value={link} onChange={(e) => (setLink(e.target.value), setErr(null))} placeholder="https://media.tenor.com/…/cute.gif" className="h-10 w-full rounded-full border border-white/[0.08] bg-black/30 px-4 text-sm text-white focus:border-ice/50 focus:outline-none" />
          {/^https:\/\/\S+$/i.test(link.trim()) && (
            // eslint-disable-next-line @next/next/no-img-element -- preview of the pasted link
            <img src={link.trim()} alt="Preview" className={`mx-auto max-h-56 rounded-2xl object-cover ${kind === "avatar" ? "aspect-square rounded-full" : ""}`} />
          )}
          {err && <p className="text-xs text-burn">{err}</p>}
          <button type="submit" className="btn-flame h-10 rounded-full px-5 text-sm font-semibold text-white">
            Use this image
          </button>
        </form>
      )}
    </div>
  );
}

/** Full-screen "Who's collecting?" screen, in the style of a console's user select. */
export function ProfilePicker() {
  const { profiles, active, act, pickerOpen, setPickerOpen } = useProfiles();
  const [focus, setFocus] = useState(0);
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const items = profiles.length + 1; // + "Add profile"

  useEffect(() => {
    if (!pickerOpen) return;
    setFocus(Math.max(0, profiles.findIndex((p) => p.id === active?.id)));
    setEditing(null);
    setAdding(false);
    const t = setInterval(() => setNow(new Date()), 10_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when it opens
  }, [pickerOpen]);

  const choose = useCallback(
    async (i: number) => {
      const p = profiles[i];
      if (!p) return (setAdding(true), sfx.tick());
      if (p.id === active?.id) {
        sfx.keep();
        setPickerOpen(false);
        return;
      }
      await act({ action: "switch", id: p.id });
    },
    [profiles, active, act, setPickerOpen],
  );

  useEffect(() => {
    if (!pickerOpen || editing || adding) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input,textarea")) return;
      if (e.key === "Escape") setPickerOpen(false);
      else if (e.key === "ArrowRight") (setFocus((f) => Math.min(items - 1, f + 1)), sfx.tick());
      else if (e.key === "ArrowLeft") (setFocus((f) => Math.max(0, f - 1)), sfx.tick());
      else if (e.key === "Enter") void choose(focus);
      else if (e.key.toLowerCase() === "e" && profiles[focus]) setEditing(profiles[focus].id);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pickerOpen, editing, adding, items, focus, choose, profiles, setPickerOpen]);

  if (!pickerOpen) return null;
  const focused = profiles[focus];
  const bg = focused?.look.banner ?? focused?.look.avatar ?? null;

  return (
    <div className="profile-picker pp-dark fixed inset-0 z-[100] overflow-hidden bg-[#03060c] text-white" role="dialog" aria-label="Choose a profile">
      {/* Backdrop: the focused profile's banner, blurred and dimmed. */}
      <div key={bg ?? "none"} className="pp-fade absolute inset-0">
        {bg ? (
          // eslint-disable-next-line @next/next/no-img-element -- user-picked banner
          <img src={bg} alt="" className="h-full w-full scale-110 object-cover opacity-40 blur-2xl" />
        ) : (
          <div className="pp-aurora h-full w-full" />
        )}
      </div>
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_20%,rgba(3,6,12,.85)_75%)]" />
      <div className="drag absolute inset-x-0 top-0 h-10" />

      <div className="relative flex h-full flex-col">
        <header className="flex items-start justify-between px-14 pt-14">
          <div>
            <p className="eyebrow !text-slate-300/80">Karuta Decisions</p>
            <h1 className="mt-2 text-4xl font-light tracking-tight">
              Who&apos;s <span className="font-serif italic text-ice">collecting?</span>
            </h1>
          </div>
          <div className="mr-36 text-right">
            <p className="text-3xl font-light tabular-nums">{now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</p>
            <p className="text-sm text-slate-400">{now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}</p>
          </div>
        </header>

        <div className="flex flex-1 items-center justify-center">
          <ul className="flex items-start gap-10 px-10">
            {profiles.map((p, i) => (
              <li key={p.id}>
                <ProfileTile p={p} focused={i === focus} current={p.id === active?.id} onFocus={() => setFocus(i)} onChoose={() => void choose(i)} onEdit={() => setEditing(p.id)} />
              </li>
            ))}
            <li>
              <button
                type="button"
                onMouseEnter={() => setFocus(profiles.length)}
                onClick={() => (setAdding(true), sfx.tick())}
                className={`pp-tile group flex flex-col items-center gap-4 ${focus === profiles.length ? "pp-focus" : ""}`}
              >
                <span className="pp-ring grid h-[132px] w-[132px] place-items-center rounded-full border-2 border-dashed border-white/25 bg-white/[0.04] text-5xl font-extralight text-slate-300">+</span>
                <span className="text-sm text-slate-300">Add profile</span>
              </button>
            </li>
          </ul>
        </div>

        <footer className="flex items-center justify-between px-14 pb-10 text-xs text-slate-400">
          <span className="flex gap-5">
            <span><kbd className="pp-key">←</kbd><kbd className="pp-key">→</kbd> Choose</span>
            <span><kbd className="pp-key">Enter</kbd> Start</span>
            <span><kbd className="pp-key">E</kbd> Edit</span>
            <span><kbd className="pp-key">Esc</kbd> Back</span>
          </span>
          <button type="button" onClick={() => setPickerOpen(false)} className="rounded-full px-4 py-2 text-slate-300 hover:bg-white/[0.06] hover:text-white">
            Back to the app
          </button>
        </footer>
      </div>

      {(editing || adding) && (
        <div className="absolute inset-0 grid place-items-center bg-black/60 p-6 backdrop-blur-sm" onClick={(e) => e.target === e.currentTarget && (setEditing(null), setAdding(false))}>
          {adding ? (
            <AddProfile onClose={() => setAdding(false)} />
          ) : (
            <EditProfile p={profiles.find((x) => x.id === editing)!} isActive={editing === active?.id} onClose={() => setEditing(null)} />
          )}
        </div>
      )}
    </div>
  );
}

function ProfileTile({ p, focused, current, onFocus, onChoose, onEdit }: { p: ProfileInfo; focused: boolean; current: boolean; onFocus: () => void; onChoose: () => void; onEdit: () => void }) {
  return (
    <div className={`pp-tile flex flex-col items-center gap-4 ${focused ? "pp-focus" : ""}`} onMouseEnter={onFocus}>
      <button type="button" onClick={onChoose} className="pp-ring rounded-full" aria-label={`Use ${p.name}`}>
        <Avatar name={p.name} src={p.look.avatar} size={132} className="!ring-0" />
      </button>
      <div className="flex flex-col items-center gap-1">
        <span className="max-w-44 truncate text-lg font-medium">{p.name}</span>
        <span className={`text-xs text-slate-400 transition-opacity ${focused ? "opacity-100" : "opacity-0"}`}>
          {fmt(p.cards)} cards{current ? " · signed in" : ""}
        </span>
        <span className={`w-40 transition-opacity ${focused ? "opacity-100" : "opacity-0"}`}>
          <ImportTimer lastImportAt={p.lastImportAt} compact />
        </span>
        <button
          type="button"
          onClick={onEdit}
          tabIndex={focused ? 0 : -1}
          className={`mt-2 inline-flex h-8 items-center gap-1.5 rounded-full bg-white/[0.08] px-3.5 text-xs text-slate-200 transition-opacity hover:bg-white/[0.14] ${focused ? "opacity-100" : "pointer-events-none opacity-0"}`}
        >
          <Icon name="gear" size={13} /> Edit profile
        </button>
      </div>
    </div>
  );
}

function AddProfile({ onClose }: { onClose: () => void }) {
  const { act } = useProfiles();
  const [name, setName] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const err = await act({ action: "create", name });
        if (err) setMsg(err);
      }}
      className="glass w-full max-w-md rounded-3xl bg-(--t-panel)/95 p-6"
      onKeyDown={(e) => e.key === "Escape" && onClose()}
    >
      <p className="text-lg font-semibold text-white">New profile</p>
      <p className="mt-1 text-sm text-slate-400">Its own ksheet, snapshots, decisions and tags. You can add a picture after.</p>
      <input autoFocus value={name} onChange={(e) => (setName(e.target.value), setMsg(null))} placeholder="Your Karuta username" className="mt-4 h-11 w-full rounded-xl border border-white/[0.08] bg-black/30 px-4 text-white focus:border-ice/50 focus:outline-none" />
      {msg && <p className="mt-2 text-xs text-burn">{msg}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" onClick={onClose} className="h-10 rounded-full px-4 text-sm text-slate-400 hover:text-white">
          Cancel
        </button>
        <button type="submit" disabled={!name.trim()} className="btn-flame h-10 rounded-full px-5 text-sm font-semibold text-white disabled:opacity-40">
          Create and start
        </button>
      </div>
    </form>
  );
}

/** Rename, change picture and banner, or delete. Shared by the picker and the Stats profile page. */
export function EditProfile({ p, isActive, onClose }: { p: ProfileInfo; isActive: boolean; onClose: () => void }) {
  const { act, profiles } = useProfiles();
  const [name, setName] = useState(p.name);
  const [msg, setMsg] = useState<string | null>(null);
  const [media, setMedia] = useState<"avatar" | "banner" | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  const canDelete = !isActive && profiles.length > 1;
  const look = useMemo(() => p.look, [p.look]);

  if (media)
    return (
      <MediaPicker
        kind={media}
        onClose={() => setMedia(null)}
        onPick={async (url) => {
          const err = await act({ action: "look", id: p.id, look: { [media]: url } });
          if (err) setMsg(err);
          else sfx.success();
          setMedia(null);
        }}
      />
    );

  return (
    <div className="glass w-full max-w-lg overflow-hidden rounded-3xl bg-(--t-panel)/95" onKeyDown={(e) => (e.stopPropagation(), e.key === "Escape" && onClose())}>
      <button type="button" onClick={() => setMedia("banner")} className="group relative block h-36 w-full overflow-hidden" title="Change banner">
        <ProfileBanner look={look} name={p.name} />
        <span className="absolute inset-0 grid place-items-center bg-black/0 text-sm font-medium text-white opacity-0 transition group-hover:bg-black/45 group-hover:opacity-100">Change banner</span>
      </button>
      <div className="relative px-6 pb-6">
        <button type="button" onClick={() => setMedia("avatar")} className="group relative -mt-12 block rounded-full ring-4 ring-(--t-panel)" title="Change picture">
          <Avatar name={p.name} src={look.avatar} size={96} />
          <span className="absolute inset-0 grid place-items-center rounded-full bg-black/0 text-xs font-medium text-white opacity-0 transition group-hover:bg-black/50 group-hover:opacity-100">Change</span>
        </button>
        <form
          className="mt-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (name.trim() === p.name) return onClose();
            const err = await act({ action: "rename", id: p.id, name });
            if (err) setMsg(err);
            else onClose();
          }}
        >
          <label className="eyebrow">Name</label>
          <input autoFocus value={name} onChange={(e) => (setName(e.target.value), setMsg(null))} className="mt-1.5 h-11 w-full rounded-xl border border-white/[0.08] bg-black/30 px-4 text-white focus:border-ice/50 focus:outline-none" />
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => setMedia("avatar")} className="btn-glass h-8 rounded-full px-3 text-xs text-slate-200">
              Change picture
            </button>
            <button type="button" onClick={() => setMedia("banner")} className="btn-glass h-8 rounded-full px-3 text-xs text-slate-200">
              Change banner
            </button>
          </div>
          {look.banner && (
            <label className="mt-4 flex items-center gap-3 text-xs text-slate-400">
              Banner position
              <input type="range" min={0} max={100} defaultValue={look.bannerY} onPointerUp={(e) => void act({ action: "look", id: p.id, look: { bannerY: Number(e.currentTarget.value) } })} onKeyUp={(e) => void act({ action: "look", id: p.id, look: { bannerY: Number(e.currentTarget.value) } })} className="flex-1 accent-[#9ccbff]" />
            </label>
          )}
          {msg && <p className="mt-2 text-xs text-burn">{msg}</p>}
          <div className="mt-6 flex items-center gap-2">
            {canDelete &&
              (confirmDel ? (
                <>
                  <span className="text-xs text-burn">Delete {p.name} and all its data for good?</span>
                  <button type="button" onClick={async () => { const err = await act({ action: "delete", id: p.id }); if (err) setMsg(err); else onClose(); }} className="h-8 rounded-full bg-burn/90 px-3 text-xs font-semibold text-slate-950">
                    Delete
                  </button>
                </>
              ) : (
                <button type="button" onClick={() => setConfirmDel(true)} className="text-xs text-slate-500 hover:text-burn">
                  Delete profile
                </button>
              ))}
            <button type="button" onClick={onClose} className="ml-auto h-10 rounded-full px-4 text-sm text-slate-400 hover:text-white">
              Close
            </button>
            <button type="submit" className="btn-flame h-10 rounded-full px-5 text-sm font-semibold text-white">
              Save
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/** The banner image (GIFs play), or a gradient from the name when there is none. */
export function ProfileBanner({ look, name, className = "" }: { look: { banner: string | null; bannerY: number }; name: string; className?: string }) {
  const hue = [...name].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 360, 11);
  const [broken, setBroken] = useState<string | null>(null);
  if (look.banner && broken !== look.banner)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- user-picked banner
      <img src={look.banner} alt="" onError={() => setBroken(look.banner)} className={`h-full w-full object-cover ${className}`} style={{ objectPosition: `50% ${look.bannerY}%` }} />
    );
  return (
    <div
      className={`pp-aurora h-full w-full ${className}`}
      style={{ background: `radial-gradient(600px 200px at 20% 0%, hsl(${hue} 80% 60% / .55), transparent 70%), radial-gradient(500px 220px at 85% 100%, hsl(${(hue + 60) % 360} 70% 50% / .5), transparent 70%), linear-gradient(120deg, hsl(${hue} 50% 14%), hsl(${(hue + 40) % 360} 45% 8%))` }}
    />
  );
}
