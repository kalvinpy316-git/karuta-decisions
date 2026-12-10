// Karuta Decisions desktop app: runs the Next.js app inside Electron.
// On start it rebuilds the app if any source file (including src/rules.ts) changed since the last build.
// In the shared release (npm run release) the app comes prebuilt: no rebuilds, and data lives in the user's AppData folder.
const { app, BrowserWindow, Menu, Notification, Tray, dialog, screen, shell } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const http = require("node:http");
const { spawn } = require("node:child_process");

const ROOT = path.join(__dirname, "..");
const DIST = path.join(ROOT, ".next-desktop");
const ICON = path.join(__dirname, "icon.png");
const BG = "#060a12";
// Release build: a prebuilt standalone Next.js server sits next to this file (see scripts/pack-release.mjs).
const RELEASE_SERVER = path.join(ROOT, "server");
const RELEASE = fs.existsSync(path.join(RELEASE_SERVER, ".next-release"));

process.env.KARUTA_DESKTOP = "1";
process.env.NODE_ENV = "production";

app.setName("Karuta Decisions");
// setName moves userData to %APPDATA%\<name>; keep an explicit --user-data-dir (handy to try a release beside your own copy).
if (app.commandLine.hasSwitch("user-data-dir")) app.setPath("userData", path.resolve(app.commandLine.getSwitchValue("user-data-dir")));
// data/ and cache/ are resolved from the working folder: the project itself, or %APPDATA%Karuta Decisions for the release.
const HOME = RELEASE ? app.getPath("userData") : ROOT;
fs.mkdirSync(HOME, { recursive: true });
process.chdir(HOME);
if (process.platform === "win32") app.setAppUserModelId("Karuta Decisions");
if (!app.requestSingleInstanceLock()) app.quit();

let mainWindow = null;
let tray = null;
let quitting = false;
let serverPort = 0;

function showWindow() {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}
app.on("second-instance", showWindow);
app.on("before-quit", () => (quitting = true));

/** Newest modification time among the files that go into the build. */
function newestSourceTime() {
  let newest = 0;
  const visit = (p) => {
    if (!fs.existsSync(p)) return;
    const st = fs.statSync(p);
    if (st.isDirectory()) for (const f of fs.readdirSync(p)) visit(path.join(p, f));
    else newest = Math.max(newest, st.mtimeMs);
  };
  for (const p of ["src", "public", "next.config.ts", "package.json", "postcss.config.mjs", "tsconfig.json"]) visit(path.join(ROOT, p));
  return newest;
}

function needsBuild() {
  if (RELEASE) return false;
  const id = path.join(DIST, "BUILD_ID");
  return !fs.existsSync(id) || newestSourceTime() > fs.statSync(id).mtimeMs;
}

function build(onLine) {
  return new Promise((resolve, reject) => {
    const nextBin = require.resolve("next/dist/bin/next", { paths: [ROOT] });
    const child = spawn(process.execPath, [nextBin, "build"], {
      cwd: ROOT,
      env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
      windowsHide: true,
    });
    const log = [];
    const take = (d) => {
      for (const line of String(d).split(/\r?\n/)) {
        if (!line.trim()) continue;
        log.push(line);
        onLine(line);
      }
    };
    child.stdout.on("data", take);
    child.stderr.on("data", take);
    child.on("error", reject);
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(log.slice(-25).join("\n")))));
  });
}

/* ---------- Updates (shared release only; see electron/updater.cjs and electron/boot.cjs) ---------- */
const PKG = (() => {
  try {
    return JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  } catch {
    return {};
  }
})();
const BOOT = globalThis.__karutaBoot || null; // set when the release launcher started this copy
const updater = require("./updater.cjs").createUpdater({
  root: ROOT,
  version: PKG.version || "0.0.0",
  repo: typeof PKG.updateRepo === "string" && /^[\w.-]+\/[\w.-]+$/.test(PKG.updateRepo) ? PKG.updateRepo : null,
  updatesDir: BOOT ? BOOT.updatesDir : null,
  stateFile: BOOT ? BOOT.stateFile : null,
  // Only a release started by the launcher can run an installed update; a project checkout updates with git.
  enabled: RELEASE && !!BOOT,
  notify: (title, body) => notify(title, body),
});

// The Next.js server runs in this process, so its /api/app route can call these (relaunch, emoji panel, updates).
globalThis.__karutaDesktop = {
  version: PKG.version || "0.0.0",
  update: {
    state: () => updater.state(),
    check: () => updater.check(),
    download: () => {
      void updater.download();
      return updater.state();
    },
    installFile: (file) => updater.installFile(file),
  },
  restart: () => {
    quitting = true;
    app.relaunch();
    app.exit(0);
  },
  /** Open the system emoji picker (Windows: the Win + . panel). It types into whatever field has focus. */
  emoji: () => {
    if (!app.isEmojiPanelSupported()) return false;
    app.showEmojiPanel();
    return true;
  },
};

/** A free local port. */
function freePort() {
  return new Promise((resolve, reject) => {
    const srv = require("node:net").createServer();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

/** Release build: start the standalone server in this process, the way its server.js would (without changing folder). */
async function startReleaseServer() {
  const config = JSON.parse(fs.readFileSync(path.join(RELEASE_SERVER, ".next-release", "required-server-files.json"), "utf8")).config;
  process.env.__NEXT_PRIVATE_STANDALONE_CONFIG = JSON.stringify(config);
  const port = await freePort();
  require(path.join(RELEASE_SERVER, "node_modules", "next"));
  const { startServer } = require(path.join(RELEASE_SERVER, "node_modules", "next", "dist", "server", "lib", "start-server"));
  await startServer({ dir: RELEASE_SERVER, isDev: false, config, hostname: "127.0.0.1", port, allowRetry: false });
  return port;
}

async function startServer() {
  if (RELEASE) return startReleaseServer();
  const next = require(require.resolve("next", { paths: [ROOT] }));
  const nx = next({ dev: false, dir: ROOT });
  await nx.prepare();
  const handle = nx.getRequestHandler();
  const server = http.createServer((req, res) => handle(req, res));
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  console.log(`Karuta Decisions serving on http://127.0.0.1:${server.address().port}`);
  return server.address().port;
}

function splash() {
  const win = new BrowserWindow({
    width: 420,
    height: 220,
    frame: false,
    resizable: false,
    backgroundColor: BG,
    icon: ICON,
    webPreferences: { sandbox: true, contextIsolation: true },
  });
  const html = `<!doctype html><meta charset="utf-8"><body style="margin:0;height:100vh;display:grid;place-items:center;background:
    radial-gradient(400px 160px at 50% -40px,rgba(70,140,255,.25),transparent),${BG};color:#cbd5e1;font:13px system-ui;-webkit-app-region:drag">
    <div style="text-align:center;width:340px">
      <div style="font:600 18px system-ui;color:#fff">Karuta <i style="font-family:Georgia,serif;font-weight:400;color:#9ccbff">Decisions</i></div>
      <div style="margin-top:6px;color:#94a3b8">Updating the app after a change. This takes about a minute.</div>
      <div style="margin:16px auto 0;height:3px;width:220px;border-radius:3px;background:rgba(255,255,255,.08);overflow:hidden">
        <div style="height:100%;width:40%;background:#9ccbff;border-radius:3px;animation:s 1.2s ease-in-out infinite"></div></div>
      <div id="l" style="margin-top:12px;font:11px ui-monospace,monospace;color:#64748b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></div>
    </div><style>@keyframes s{0%{transform:translateX(-100%)}100%{transform:translateX(250%)}}</style></body>`;
  win.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(html));
  return win;
}

function createWindow(port) {
  // Fit the window to the screen it opens on (a little smaller than the work area, at most 1440×920).
  const area = screen.getPrimaryDisplay().workAreaSize;
  mainWindow = new BrowserWindow({
    width: Math.max(900, Math.min(1440, area.width - 80)),
    height: Math.max(600, Math.min(920, area.height - 60)),
    center: true,
    minWidth: 860,
    minHeight: 560,
    show: false,
    title: "Karuta Decisions",
    icon: ICON,
    backgroundColor: BG,
    titleBarStyle: "hidden",
    titleBarOverlay: { color: BG, symbolColor: "#9ccbff", height: 40 },
    webPreferences: { sandbox: true, contextIsolation: true },
  });
  const origin = `http://127.0.0.1:${port}`;

  // Links to other sites open in the normal browser; the app window never leaves the app.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  mainWindow.webContents.on("will-navigate", (e, url) => {
    if (!url.startsWith(origin)) e.preventDefault();
  });
  // Keep a reload shortcut even without a menu bar.
  mainWindow.webContents.on("before-input-event", (e, input) => {
    if (input.type === "keyDown" && (input.key === "F5" || (input.control && input.key.toLowerCase() === "r"))) {
      mainWindow.webContents.reload();
      e.preventDefault();
    }
  });

  mainWindow.once("ready-to-show", () => mainWindow.show());
  // The app loaded: tell the release launcher this copy works (an update that never gets here is rolled back).
  mainWindow.webContents.once("did-finish-load", () => BOOT && BOOT.markGood());
  // Closing the window keeps the app in the tray so it can say when a new ksheet is ready.
  mainWindow.on("close", (e) => {
    if (quitting) return;
    e.preventDefault();
    mainWindow.hide();
    if (!settingsStore().trayHintShown) {
      notify("Karuta Decisions is still running", "It stays in the tray to tell you when a new ksheet is ready. Right-click the tray icon to quit.");
      settingsStore({ trayHintShown: true });
    }
  });
  mainWindow.on("closed", () => (mainWindow = null));
  mainWindow.loadURL(origin);
}

/* ---------- Tray and "new ksheet ready" notifications ---------- */

const COOLDOWN_MS = 24 * 60 * 60 * 1000;
const STORE = () => path.join(app.getPath("userData"), "notifications.json");

/** Small JSON file in the app's user-data folder: which imports were already announced. */
function settingsStore(patch) {
  let s = {};
  try {
    s = JSON.parse(fs.readFileSync(STORE(), "utf8"));
  } catch {}
  if (patch) {
    s = { ...s, ...patch };
    try {
      fs.writeFileSync(STORE(), JSON.stringify(s));
    } catch {}
  }
  return s;
}

function notify(title, body, onClick) {
  if (!Notification.isSupported()) return;
  const n = new Notification({ title, body, icon: ICON });
  n.on("click", () => {
    showWindow();
    if (onClick) onClick();
  });
  n.show();
}

function getJson(urlPath) {
  return new Promise((resolve, reject) => {
    http
      .get({ host: "127.0.0.1", port: serverPort, path: urlPath }, (res) => {
        let body = "";
        res.on("data", (d) => (body += d));
        res.on("end", () => {
          try {
            resolve(JSON.parse(body));
          } catch (e) {
            reject(e);
          }
        });
      })
      .on("error", reject);
  });
}

/** Once a minute: any profile whose last import is 24h old gets one notification per import. */
async function checkCooldowns() {
  try {
    const { profiles } = await getJson("/api/profiles");
    const announced = settingsStore().announced || {};
    let changed = false;
    const ready = [];
    for (const p of profiles) {
      if (!p.lastImportAt) continue;
      const isReady = Date.now() >= p.lastImportAt + COOLDOWN_MS;
      if (isReady) ready.push(p.name);
      if (isReady && announced[p.id] !== p.lastImportAt) {
        announced[p.id] = p.lastImportAt;
        changed = true;
        notify(`New ksheet ready: ${p.name}`, "24 hours have passed since the last import. Run ksheet in Discord, then drop the CSV on the Cards page.");
      }
    }
    if (changed) settingsStore({ announced });
    if (tray) tray.setToolTip(ready.length ? `Karuta Decisions · ksheet ready: ${ready.join(", ")}` : "Karuta Decisions");
  } catch {}
}

function createTray() {
  tray = new Tray(ICON);
  tray.setToolTip("Karuta Decisions");
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: "Open Karuta Decisions", click: showWindow },
      { type: "separator" },
      { label: "Quit", click: () => app.quit() },
    ]),
  );
  tray.on("click", showWindow);
}

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  try {
    if (needsBuild()) {
      const s = splash();
      try {
        await build((line) => {
          if (!s.isDestroyed()) s.webContents.executeJavaScript(`document.getElementById('l').textContent=${JSON.stringify(line.slice(0, 120))}`).catch(() => {});
        });
      } finally {
        if (!s.isDestroyed()) s.close();
      }
    }
    serverPort = await startServer();
    createWindow(serverPort);
    createTray();
    setTimeout(checkCooldowns, 5000);
    setInterval(checkCooldowns, 60 * 1000);
    // Look for a new version shortly after start, then every 6 hours (a notification says when there is one).
    setTimeout(() => void updater.check({ quiet: true }), 15 * 1000);
    setInterval(() => void updater.check({ quiet: true }), 6 * 60 * 60 * 1000);
  } catch (err) {
    dialog.showErrorBox("Karuta Decisions could not start", String(err && err.message ? err.message : err));
    app.quit();
  }
});

// The app lives on in the tray after the window closes; quit from the tray menu.
app.on("window-all-closed", () => {});
