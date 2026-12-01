// Karuta Decisions desktop app: runs the Next.js app inside Electron.
// On start it rebuilds the app if any source file (including src/rules.ts) changed since the last build.
const { app, BrowserWindow, Menu, dialog, shell } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const http = require("node:http");
const { spawn } = require("node:child_process");

const ROOT = path.join(__dirname, "..");
const DIST = path.join(ROOT, ".next-desktop");
const ICON = path.join(__dirname, "icon.png");
const BG = "#060a12";

process.chdir(ROOT); // data/ and cache/ are resolved from the working folder
process.env.KARUTA_DESKTOP = "1";
process.env.NODE_ENV = "production";

app.setName("Karuta Decisions");
if (process.platform === "win32") app.setAppUserModelId("Karuta Decisions");
if (!app.requestSingleInstanceLock()) app.quit();

let mainWindow = null;
app.on("second-instance", () => {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.focus();
});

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

async function startServer() {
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
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1024,
    minHeight: 640,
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
  mainWindow.on("closed", () => (mainWindow = null));
  mainWindow.loadURL(origin);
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
    createWindow(await startServer());
  } catch (err) {
    dialog.showErrorBox("Karuta Decisions could not start", String(err && err.message ? err.message : err));
    app.quit();
  }
});

app.on("window-all-closed", () => app.quit());
