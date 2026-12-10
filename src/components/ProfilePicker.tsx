"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Avatar, ImportTimer, useProfiles, type ProfileInfo } from "./useProfiles";
import { Icon } from "./icons";
import { fmt } from "./ui";
import { sfx } from "@/lib/sfx";
import { fillCss, type BannerFill } from "@/lib/bannerFill";
import { BannerFillEditor } from "./ColorPicker";

/**
 * Pick an image: upload a file (GIFs play) or paste a link to one (Tenor, GIPHY, Discord, Imgur, any https image).
 * Calls onPick with the URL to store, or null to remove it.
 */
export function MediaPicker({
  kind,
  onPick,
  onClose,
  fill,
  onPickFill,
  startOnColor,
}: {
  kind: "avatar" | "banner";
  onPick: (url: string | null) => void;
  onClose: () => void;
  /** Banners only: the current colour banner, and where a new one goes. */
  fill?: BannerFill | null;
  onPickFill?: (f: BannerFill) => void;
  /** Open on the colour tab. */
  startOnColor?: boolean;
}) {
  usePopupSound();
  const [tab, setTab] = useState<"upload" | "link" | "color">(onPickFill && (fill || startOnColor) ? "color" : "upload");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const okLink = /^https:\/\/\S+$/i.test(link.trim());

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
    <div className={`popup-in w-full rounded-3xl border border-white/10 bg-(--t-panel) p-5 shadow-2xl ${tab === "color" ? "max-w-3xl" : "max-w-2xl"}`} onKeyDown={(e) => e.stopPropagation()}>
      <div className="mb-4 flex items-center gap-2">
        <p className="text-base font-semibold text-white">{kind === "avatar" ? "Profile picture" : "Banner"}</p>
        <div className="ml-3 inline-flex gap-0.5 rounded-full border border-white/[0.08] bg-black/30 p-0.5">
          {tabBtn("upload", "Upload")}
          {tabBtn("link", "Link")}
          {onPickFill && tabBtn("color", "Colour")}
        </div>
        <button type="button" onClick={() => onPick(null)} className="ml-auto text-xs text-slate-400 hover:text-burn">
          Remove {kind === "avatar" ? "picture" : "banner"}
        </button>
        <button type="button" onClick={onClose} className="grid h-8 w-8 place-items-center rounded-full text-slate-400 hover:bg-white/[0.06] hover:text-white" aria-label="Close">
          <Icon name="close" size={16} />
        </button>
      </div>

      {tab === "upload" && (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files[0];
            if (f) void upload(f);
          }}
          className="grid h-[280px] place-items-center rounded-2xl border-2 border-dashed border-white/10 bg-black/20 text-center"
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
            if (okLink) onPick(link.trim());
            else setErr("Paste an https link to an image or GIF.");
          }}
          className="space-y-3"
        >
          <input autoFocus value={link} onChange={(e) => (setLink(e.target.value), setErr(null))} placeholder="https://media.tenor.com/…/cute.gif" className="h-10 w-full rounded-full border border-white/[0.08] bg-black/30 px-4 text-sm text-white focus:border-ice/50 focus:outline-none" />
          <p className="text-xs text-slate-500">Right-click a GIF on Tenor, GIPHY or Discord and choose “Copy image address”, then paste it here.</p>
          {okLink && (
            // eslint-disable-next-line @next/next/no-img-element -- preview of the pasted link
            <img src={link.trim()} alt="Preview" className={`mx-auto max-h-56 object-cover ${kind === "avatar" ? "aspect-square rounded-full" : "rounded-2xl"}`} />
          )}
          {err && <p className="text-xs text-burn">{err}</p>}
          <button type="submit" className="btn-flame h-10 rounded-full px-5 text-sm font-semibold text-white">
            Use this image
          </button>
        </form>
      )}

      {tab === "color" && onPickFill && <BannerFillEditor initial={fill ?? null} onSave={onPickFill} />}
    </div>
  );
}

const ZOOM_MS = 700;

/** Full-screen "Who's collecting?" screen, in the style of a console's user select. */
export function ProfilePicker() {
  const { profiles, active, act, pickerOpen, setPickerOpen } = useProfiles();
  const [focus, setFocus] = useState(0);
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  /** The profile being started: its picture zooms toward you before the app loads. */
  const [launch, setLaunch] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  const items = profiles.length + 1; // + "Add profile"

  useEffect(() => {
    if (!pickerOpen) return;
    sfx.popOpen();
    setFocus(Math.max(0, profiles.findIndex((p) => p.id === active?.id)));
    setEditing(null);
    setAdding(false);
    setLaunch(null);
    const t = setInterval(() => setNow(new Date()), 10_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when it opens
  }, [pickerOpen]);

  const choose = useCallback(
    async (i: number) => {
      const p = profiles[i];
      if (!p) return (setAdding(true), sfx.tick());
      if (launch) return;
      setLaunch(p.id);
      sfx.launch();
      // Let the zoom play, then go in.
      await new Promise((r) => setTimeout(r, ZOOM_MS));
      if (p.id === active?.id) {
        setPickerOpen(false);
        setLaunch(null);
        return;
      }
      const err = await act({ action: "switch", id: p.id });
      if (err) setLaunch(null);
    },
    [profiles, active, act, setPickerOpen, launch],
  );

  useEffect(() => {
    if (!pickerOpen || editing || adding || launch) return;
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
  }, [pickerOpen, editing, adding, launch, items, focus, choose, profiles, setPickerOpen]);

  if (!pickerOpen) return null;
  const focused = profiles[focus];
  const bg = focused?.look.banner ?? (focused?.look.bannerFill ? null : focused?.look.avatar) ?? null;

  return (
    <div className={`profile-picker pp-dark fixed inset-0 z-[100] overflow-hidden bg-[#03060c] text-white ${launch ? "pp-launching" : ""}`} role="dialog" aria-label="Choose a profile">
      {launch && <div className="pp-flash pointer-events-none absolute inset-0 z-20" />}
      {/* Backdrop: the focused profile's banner, blurred and dimmed. */}
      <div key={bg ?? "none"} className="pp-fade absolute inset-0">
        {bg ? (
          // eslint-disable-next-line @next/next/no-img-element -- user-picked banner
          <img src={bg} alt="" className="h-full w-full scale-110 object-cover opacity-40 blur-2xl" />
        ) : focused?.look.bannerFill ? (
          <div className="h-full w-full opacity-45" style={{ background: fillCss(focused.look.bannerFill) }} />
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

        <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto">
          <ul className="flex max-w-full flex-wrap items-start justify-center gap-x-10 gap-y-12 px-10 py-6">
            {profiles.map((p, i) => (
              <li key={p.id}>
                <ProfileTile p={p} launching={launch === p.id} focused={i === focus} current={p.id === active?.id} onFocus={() => setFocus(i)} onChoose={() => void choose(i)} onEdit={() => setEditing(p.id)} />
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
        <div className="popup-shade absolute inset-0 grid place-items-center bg-black/60 p-6 backdrop-blur-sm" onClick={(e) => e.target === e.currentTarget && (setEditing(null), setAdding(false))}>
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

/** A popup's open and close sounds. */
function usePopupSound() {
  useEffect(() => {
    sfx.popOpen();
    return () => sfx.popClose();
  }, []);
}

function ProfileTile({
  p,
  focused,
  current,
  launching,
  onFocus,
  onChoose,
  onEdit,
}: {
  p: ProfileInfo;
  focused: boolean;
  current: boolean;
  launching: boolean;
  onFocus: () => void;
  onChoose: () => void;
  onEdit: () => void;
}) {
  return (
    <div className={`pp-tile flex flex-col items-center gap-4 ${focused ? "pp-focus" : ""} ${launching ? "pp-launch" : ""}`} onMouseEnter={() => !focused && (sfx.hover(), onFocus())}>
      <button type="button" onClick={onChoose} className="pp-ring rounded-full" aria-label={`Use ${p.name}`}>
        <Avatar name={p.name} src={p.look.avatar} size={132} className="!ring-0" />
      </button>
      <div className="flex flex-col items-center gap-1">
        <span className="max-w-44 truncate text-lg font-medium">{p.name}</span>
        <span className={`text-xs text-slate-400 transition-opacity ${focused ? "opacity-100" : "opacity-0"}`}>
          {fmt(p.cards)} cards{current ? " · signed in" : ""}
        </span>
        <span className={`w-40 transition-opacity ${focused ? "opacity-100" : "opacity-0"}`}>
          <ImportTimer lastImportAt={p.lastImportAt} compact center />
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
  usePopupSound();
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
      className="popup-in glass w-full max-w-md rounded-3xl bg-(--t-panel)/95 p-6"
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
  usePopupSound();
  const { act, profiles } = useProfiles();
  const [name, setName] = useState(p.name);
  const [msg, setMsg] = useState<string | null>(null);
  const [media, setMedia] = useState<"avatar" | "banner" | null>(null);
  const [colorFirst, setColorFirst] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const canDelete = !isActive && profiles.length > 1;
  const look = useMemo(() => p.look, [p.look]);

  if (media)
    return (
      <MediaPicker
        kind={media}
        startOnColor={colorFirst}
        onClose={() => setMedia(null)}
        // "Remove banner" clears a colour banner too.
        onPick={async (url) => {
          const err = await act({ action: "look", id: p.id, look: media === "banner" && !url ? { banner: null, bannerFill: null } : { [media]: url } });
          if (err) setMsg(err);
          else sfx.success();
          setMedia(null);
        }}
        fill={media === "banner" ? look.bannerFill : undefined}
        // A colour banner replaces the banner image (an image always shows over a colour).
        onPickFill={
          media === "banner"
            ? async (fill) => {
                const err = await act({ action: "look", id: p.id, look: { banner: null, bannerFill: fill } });
                if (err) setMsg(err);
                else sfx.success();
                setMedia(null);
              }
            : undefined
        }
      />
    );

  return (
    <div className="popup-in glass w-full max-w-lg overflow-hidden rounded-3xl bg-(--t-panel)/95" onKeyDown={(e) => (e.stopPropagation(), e.key === "Escape" && onClose())}>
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
            <button type="button" onClick={() => (setColorFirst(false), setMedia("banner"))} className="btn-glass h-8 rounded-full px-3 text-xs text-slate-200">
              Change banner
            </button>
            <button type="button" onClick={() => (setColorFirst(true), setMedia("banner"))} className="btn-glass inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs text-slate-200">
              <Icon name="palette" size={13} /> Banner colour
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

/** The banner image (GIFs play), your colour banner, or a gradient from the name when there is neither. */
export function ProfileBanner({ look, name, className = "" }: { look: { banner: string | null; bannerY: number; bannerFill?: BannerFill | null }; name: string; className?: string }) {
  const hue = [...name].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 360, 11);
  const [broken, setBroken] = useState<string | null>(null);
  if (look.banner && broken !== look.banner)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- user-picked banner
      <img src={look.banner} alt="" onError={() => setBroken(look.banner)} className={`h-full w-full object-cover ${className}`} style={{ objectPosition: `50% ${look.bannerY}%` }} />
    );
  if (look.bannerFill) return <div className={`h-full w-full ${className}`} style={{ background: fillCss(look.bannerFill) }} />;
  return (
    <div
      className={`pp-aurora h-full w-full ${className}`}
      style={{ background: `radial-gradient(600px 200px at 20% 0%, hsl(${hue} 80% 60% / .55), transparent 70%), radial-gradient(500px 220px at 85% 100%, hsl(${(hue + 60) % 360} 70% 50% / .5), transparent 70%), linear-gradient(120deg, hsl(${hue} 50% 14%), hsl(${(hue + 40) % 360} 45% 8%))` }}
    />
  );
}
