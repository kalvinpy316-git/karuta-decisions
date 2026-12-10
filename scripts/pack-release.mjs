// Builds a slim, ready-to-run copy of Karuta Decisions to share (for example on GitHub Releases).
//   npm run release   →   release/Karuta-Decisions-win64.zip   (full app, for first installs)
//                         release/Karuta-Decisions-update.zip  (app code only, for in-app updates)
//                         release/latest.json                  (tells installed copies what's new)
// Upload all three to a GitHub Release tagged v<version> (bump "version" in package.json first).
// Installed copies check that release, download only the update zip, and keep every user's data.
// It holds no profiles, decisions or card art: everyone starts fresh, and their data goes to
// %APPDATA%\Karuta Decisions. Size savings: a standalone Next.js server (only the node_modules it
// actually uses), Electron with only the English locale, and maximum zip compression.
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const ROOT = path.resolve(import.meta.dirname, "..");
const require = createRequire(import.meta.url);
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
const NAME = "Karuta Decisions";
const OUT_DIR = path.join(ROOT, "release");
const APP_OUT = path.join(OUT_DIR, NAME);
const ZIP = path.join(OUT_DIR, "Karuta-Decisions-win64.zip");
const UPDATE_ZIP = path.join(OUT_DIR, "Karuta-Decisions-update.zip");
const MANIFEST = path.join(OUT_DIR, "latest.json");
const electronVersion = JSON.parse(fs.readFileSync(require.resolve("electron/package.json", { paths: [ROOT] }), "utf8")).version;
// Where installed copies look for updates: "updateRepo" in package.json, or this checkout's GitHub remote.
const updateRepo = (() => {
  if (typeof pkg.updateRepo === "string" && pkg.updateRepo) return pkg.updateRepo;
  const r = spawnSync("git", ["remote", "get-url", "origin"], { cwd: ROOT, encoding: "utf8" });
  const m = /github\.com[/:]([\w.-]+\/[\w.-]+?)(?:\.git)?\s*$/.exec(r.stdout || "");
  return m ? m[1] : null;
})();
if (!updateRepo) console.warn("! No GitHub repo found (set \"updateRepo\" in package.json): this release will not find updates.");
// Release notes for latest.json: RELEASE_NOTES.md if there is one.
const NOTES_FILE = path.join(ROOT, "RELEASE_NOTES.md");
const notes = fs.existsSync(NOTES_FILE) ? fs.readFileSync(NOTES_FILE, "utf8").trim() : "";
const DIST = path.join(ROOT, ".next-release");

const step = (msg) => console.log(`\n> ${msg}`);
const mb = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;
function dirSize(p) {
  const st = fs.statSync(p);
  if (!st.isDirectory()) return st.size;
  return fs.readdirSync(p).reduce((n, f) => n + dirSize(path.join(p, f)), 0);
}

if (process.platform !== "win32") throw new Error("The release is a Windows app; pack it on Windows.");

// 1. Production build in standalone mode (see next.config.ts).
step("Building the app (about a minute)");
const nextBin = require.resolve("next/dist/bin/next", { paths: [ROOT] });
const build = spawnSync(process.execPath, [nextBin, "build"], { cwd: ROOT, stdio: "inherit", env: { ...process.env, KARUTA_RELEASE: "1" } });
if (build.status !== 0) process.exit(build.status ?? 1);

// 2. Electron runtime, trimmed.
step("Copying Electron");
// Empty the old folder rather than delete it: Windows refuses while a terminal or Explorer has it open.
if (fs.existsSync(APP_OUT)) for (const f of fs.readdirSync(APP_OUT)) fs.rmSync(path.join(APP_OUT, f), { recursive: true, force: true });
for (const f of [ZIP, UPDATE_ZIP, MANIFEST]) fs.rmSync(f, { force: true });
const electronDist = path.join(path.dirname(require.resolve("electron/package.json", { paths: [ROOT] })), "dist");
fs.cpSync(electronDist, APP_OUT, {
  recursive: true,
  filter: (src) => {
    const rel = path.relative(electronDist, src).replace(/\\/g, "/");
    if (rel.startsWith("locales/") && rel !== "locales/en-US.pak") return false; // ~45 MB of other languages
    if (rel === "resources/default_app.asar") return false; // Electron's demo app
    return true;
  },
});
fs.renameSync(path.join(APP_OUT, "electron.exe"), path.join(APP_OUT, `${NAME}.exe`));

// 3. The app itself: Electron entry + standalone server.
step("Copying the app");
const app = path.join(APP_OUT, "resources", "app");
fs.mkdirSync(path.join(app, "electron"), { recursive: true });
fs.writeFileSync(
  path.join(app, "package.json"),
  // main is the launcher: it runs this copy, or a newer one the in-app updater installed (see electron/boot.cjs).
  JSON.stringify({ name: pkg.name, productName: NAME, version: pkg.version, private: true, main: "electron/boot.cjs", updateRepo, karutaElectron: electronVersion }, null, 2),
);
for (const f of ["boot.cjs", "main.cjs", "updater.cjs", "icon.png"]) fs.copyFileSync(path.join(ROOT, "electron", f), path.join(app, "electron", f));

const server = path.join(app, "server");
const standalone = path.join(DIST, "standalone");
fs.cpSync(standalone, server, {
  recursive: true,
  filter: (src) => {
    const rel = path.relative(standalone, src).replace(/\\/g, "/");
    // Your own data and card art never go in. Nor build caches.
    return !/^(data|cache|release|laptop-package)(\/|$)/.test(rel) && !rel.startsWith(".next-release/cache");
  },
});
fs.cpSync(path.join(DIST, "static"), path.join(server, ".next-release", "static"), { recursive: true });
if (fs.existsSync(path.join(ROOT, "public"))) fs.cpSync(path.join(ROOT, "public"), path.join(server, "public"), { recursive: true });
fs.rmSync(path.join(server, "server.js"), { force: true }); // electron/main.cjs starts the server itself

// 4. The build writes this PC's folder path into a few files; take it out.
step("Removing local paths");
// As written plainly, inside JSON (\\), inside a JS string inside JSON (\\\\), and with forward slashes.
const once = JSON.stringify(ROOT).slice(1, -1);
const forms = [JSON.stringify(once).slice(1, -1), once, ROOT, ROOT.replace(/\\/g, "/"), encodeURIComponent(ROOT)];
let scrubbed = 0;
(function scrub(dir) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) {
      if (f !== "node_modules") scrub(p);
    } else if (/\.(json|js|html|rsc|txt|meta|body|map)$/.test(f)) {
      const text = fs.readFileSync(p, "utf8");
      if (forms.some((x) => text.includes(x))) {
        fs.writeFileSync(p, forms.reduce((t, x) => t.split(x).join("."), text));
        scrubbed++;
      }
    }
  }
})(server);
console.log(`  ${scrubbed} files cleaned`);

// 5. Short how-to next to the exe.
fs.writeFileSync(
  path.join(APP_OUT, "READ ME.txt"),
  `${NAME} ${pkg.version}

Double-click "${NAME}.exe" to start. Keep this whole folder together.

Your profiles, decisions and card art are saved in %APPDATA%\\${NAME}
(paste that into the Explorer address bar to find them), so you can replace this
folder with a newer version without losing anything.

Updates: the app checks GitHub for new versions by itself and tells you when one
is out. Install it from Settings -> App; only the changed app code is downloaded.

Windows may say it protected your PC the first time (the app is not signed):
click "More info", then "Run anyway".
`.replace(/\n/g, "\r\n"),
);

// 6. Zip at maximum compression (Windows' own tar.exe).
step("Zipping");
const tar = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "tar.exe");
const zip = spawnSync(tar, ["-a", "-c", "--options", "zip:compression-level=9", "-f", ZIP, "-C", OUT_DIR, NAME], { stdio: "inherit" });
if (zip.status !== 0) throw new Error(`tar failed with exit code ${zip.status}`);

// 7. Update package: only resources/app (no Electron), plus latest.json describing it.
step("Packing the update");
const upd = spawnSync(tar, ["-a", "-c", "--options", "zip:compression-level=9", "-f", UPDATE_ZIP, "-C", app, "."], { stdio: "inherit" });
if (upd.status !== 0) throw new Error(`tar failed with exit code ${upd.status}`);
const sha256 = crypto.createHash("sha256").update(fs.readFileSync(UPDATE_ZIP)).digest("hex");
fs.writeFileSync(
  MANIFEST,
  JSON.stringify(
    {
      version: pkg.version,
      tag: `v${pkg.version}`,
      publishedAt: new Date().toISOString(),
      electron: electronVersion,
      notes,
      update: { file: path.basename(UPDATE_ZIP), size: fs.statSync(UPDATE_ZIP).size, sha256 },
      full: { file: path.basename(ZIP), size: fs.statSync(ZIP).size },
    },
    null,
    2,
  ),
);

console.log(
  `\nDone (version ${pkg.version}${updateRepo ? `, updates from ${updateRepo}` : ""}).\n  Folder: ${APP_OUT} (${mb(dirSize(APP_OUT))})\n  Full:   ${ZIP} (${mb(fs.statSync(ZIP).size)})\n  Update: ${UPDATE_ZIP} (${mb(fs.statSync(UPDATE_ZIP).size)})\n  Info:   ${MANIFEST}\n\nPublish: make a GitHub Release tagged v${pkg.version} and attach all three files.`,
);
