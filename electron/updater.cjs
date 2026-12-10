// In-app updates for the shared release (see electron/boot.cjs for how an installed update is started).
//
// Each GitHub Release carries:
//   latest.json                    what the newest version is, its notes, and the update file's SHA-256
//   Karuta-Decisions-update.zip    only the app's code (a few tens of MB): no Electron, no data
//   Karuta-Decisions-win64.zip     the full app, for first installs (or when Electron itself changed)
// The updater downloads the update zip, checks its SHA-256, unpacks it into
// %APPDATA%\Karuta Decisions\updates\app-<version>, and the launcher runs it from the next start.
// Your data in %APPDATA%\Karuta Decisions\data and \cache is never touched.
const path = require("node:path");
const fs = require("node:fs");
const crypto = require("node:crypto");
const { spawn } = require("node:child_process");

const UA = "Karuta-Decisions-Updater";

function newer(a, b) {
  const pa = String(a).split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  const pb = String(b).split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  return false;
}
const readJson = (p) => {
  try {
    return JSON.parse(fs.readFileSync(p, "utf8"));
  } catch {
    return null;
  }
};

/** Unpack a zip with Windows' own tar.exe. */
function unzip(zip, dest) {
  return new Promise((resolve, reject) => {
    const tar = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "tar.exe");
    const child = spawn(tar, ["-x", "-f", zip, "-C", dest], { windowsHide: true });
    let err = "";
    child.stderr.on("data", (d) => (err += d));
    child.on("error", reject);
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`Could not unpack the update (tar ${code}): ${err.slice(-300)}`))));
  });
}

/**
 * @param {{ root: string, version: string, repo: string | null, updatesDir: string | null, stateFile: string | null, enabled: boolean, notify: (title: string, body: string) => void }} o
 */
function createUpdater(o) {
  /** What the Settings page shows. */
  let s = {
    supported: o.enabled,
    reason: o.enabled ? null : "dev",
    repo: o.repo,
    version: o.version,
    status: "idle", // idle · checking · uptodate · available · needs-full · downloading · installing · ready · error
    latest: null, // { version, notes, publishedAt }
    progress: 0, // 0–1 while downloading
    error: null,
    checkedAt: null,
    releaseUrl: o.repo ? `https://github.com/${o.repo}/releases/latest` : null,
  };
  let manifest = null;
  let busy = false;
  const set = (patch) => (s = { ...s, ...patch });
  const base = () => `https://github.com/${o.repo}/releases`;

  async function check({ quiet = false } = {}) {
    if (!o.enabled || !o.repo) return s;
    if (busy) return s;
    set({ status: "checking", error: null });
    try {
      const res = await fetch(`${base()}/latest/download/latest.json`, { headers: { "User-Agent": UA }, cache: "no-store" });
      if (res.status === 404) throw new Error("No release with update info was found on GitHub yet.");
      if (!res.ok) throw new Error(`GitHub answered ${res.status}.`);
      manifest = await res.json();
      if (!manifest || typeof manifest.version !== "string" || !manifest.update || !manifest.update.file) throw new Error("The release's latest.json is not readable.");
      const latest = { version: manifest.version, notes: String(manifest.notes || ""), publishedAt: manifest.publishedAt || null };
      const installed = installedVersion();
      if (!newer(manifest.version, o.version)) set({ status: "uptodate", latest });
      else if (installed && !newer(manifest.version, installed)) set({ status: "ready", latest: { ...latest, version: installed } });
      else if (String(manifest.electron || "").split(".")[0] !== String(process.versions.electron).split(".")[0])
        set({ status: "needs-full", latest, releaseUrl: `${base()}/tag/${manifest.tag || "v" + manifest.version}` });
      else {
        const was = s.status;
        set({ status: "available", latest });
        if (quiet && was !== "available") o.notify(`Update ${manifest.version} is ready to download`, "Open Settings → App in Karuta Decisions to install it. Your data stays as it is.");
      }
    } catch (e) {
      set({ status: "error", error: quiet ? null : String(e.message || e) });
      if (quiet) set({ status: "idle" });
    }
    set({ checkedAt: Date.now() });
    return s;
  }

  /** A newer version already unpacked and waiting for a restart. */
  function installedVersion() {
    const st = o.stateFile && readJson(o.stateFile);
    const cur = st && st.current;
    if (!cur || !newer(cur.version, o.version)) return null;
    return fs.existsSync(path.join(o.updatesDir, cur.dir, "electron", "main.cjs")) ? cur.version : null;
  }

  async function download() {
    if (!o.enabled) throw new Error("Updates are only for the shared release.");
    if (busy) return s;
    if (!manifest || s.status !== "available") await check();
    if (s.status !== "available") return s;
    busy = true;
    const tmp = path.join(o.updatesDir, "download");
    fs.rmSync(tmp, { recursive: true, force: true });
    fs.mkdirSync(tmp, { recursive: true });
    const zip = path.join(tmp, manifest.update.file);
    try {
      set({ status: "downloading", progress: 0, error: null });
      const url = `${base()}/download/${manifest.tag || "v" + manifest.version}/${manifest.update.file}`;
      const res = await fetch(url, { headers: { "User-Agent": UA } });
      if (!res.ok || !res.body) throw new Error(`Download failed (${res.status}).`);
      const total = Number(res.headers.get("content-length")) || manifest.update.size || 0;
      const hash = crypto.createHash("sha256");
      const out = fs.createWriteStream(zip);
      let got = 0;
      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        hash.update(value);
        got += value.length;
        if (!out.write(value)) await new Promise((r) => out.once("drain", r));
        if (total) set({ progress: Math.min(1, got / total) });
      }
      await new Promise((r, j) => out.end((e) => (e ? j(e) : r())));
      const sum = hash.digest("hex");
      if (manifest.update.sha256 && sum !== String(manifest.update.sha256).toLowerCase()) throw new Error("The download was damaged (checksum mismatch). Try again.");
      await install(zip, manifest.version);
    } catch (e) {
      set({ status: "error", error: String(e.message || e) });
    } finally {
      busy = false;
      fs.rmSync(tmp, { recursive: true, force: true });
    }
    return s;
  }

  /** Install an update zip you downloaded yourself (Settings → App → "Install from a file"). */
  async function installFile(zip) {
    if (!o.enabled) throw new Error("Updates are only for the shared release.");
    if (busy) throw new Error("An update is already being installed.");
    busy = true;
    try {
      await install(zip, null);
    } catch (e) {
      set({ status: "error", error: String(e.message || e) });
    } finally {
      busy = false;
    }
    return s;
  }

  async function install(zip, expectVersion) {
    set({ status: "installing", progress: 1 });
    const stage = path.join(o.updatesDir, `incoming-${Date.now()}`);
    fs.mkdirSync(stage, { recursive: true });
    try {
      await unzip(zip, stage);
      const pkg = readJson(path.join(stage, "package.json"));
      if (!pkg || pkg.name !== "karuta-dashboard" || !fs.existsSync(path.join(stage, "electron", "main.cjs")) || !fs.existsSync(path.join(stage, "server")))
        throw new Error("That file is not a Karuta Decisions update.");
      if (expectVersion && pkg.version !== expectVersion) throw new Error(`The update says it is ${pkg.version}, expected ${expectVersion}.`);
      if (!newer(pkg.version, o.version)) throw new Error(`That update is ${pkg.version}; you already have ${o.version}.`);
      const electron = pkg.karutaElectron || "";
      if (String(electron).split(".")[0] !== String(process.versions.electron).split(".")[0])
        throw new Error("This version needs the full download (the app's engine changed). Get Karuta-Decisions-win64.zip from the release page.");
      const dir = `app-${pkg.version}`;
      const dest = path.join(o.updatesDir, dir);
      if (path.resolve(dest) === path.resolve(o.root)) throw new Error("That version is the one running now.");
      fs.rmSync(dest, { recursive: true, force: true });
      fs.renameSync(stage, dest);
      // Remember it; keep the copy that's running now as the fallback.
      const st = readJson(o.stateFile) || {};
      const runningDir = path.relative(o.updatesDir, o.root);
      const running = !runningDir.startsWith("..") && st.current && st.current.dir === runningDir ? st.current : null;
      const next = { current: { version: pkg.version, dir, electron, ok: false, tries: 0, installedAt: Date.now() }, previous: running };
      fs.writeFileSync(o.stateFile, JSON.stringify(next, null, 2));
      cleanup([dir, running && running.dir].filter(Boolean));
      set({ status: "ready", progress: 1, latest: { ...(s.latest || {}), version: pkg.version } });
    } finally {
      fs.rmSync(stage, { recursive: true, force: true });
    }
  }

  /** Delete old update copies, keeping the given ones and the one running now. */
  function cleanup(keep) {
    const running = path.resolve(o.root);
    for (const f of fs.readdirSync(o.updatesDir)) {
      const p = path.join(o.updatesDir, f);
      if (!/^(app-|incoming-)/.test(f) || keep.includes(f) || path.resolve(p) === running) continue;
      try {
        fs.rmSync(p, { recursive: true, force: true });
      } catch {}
    }
  }

  return {
    state: () => ({ ...s }),
    check,
    download,
    installFile,
  };
}

module.exports = { createUpdater };
