// Launcher for the shared release. It picks which copy of the app to run:
//   - the copy that came in the download (next to this file), or
//   - a newer copy that the in-app updater installed in %APPDATA%\Karuta Decisions\updates\app-<version>.
// Updates only replace the app's code. Electron itself, and your data (profiles, decisions, card art,
// settings in %APPDATA%\Karuta Decisions\data and \cache), are never touched.
// If an installed update fails to start twice in a row, the launcher goes back to the previous copy.
const { app } = require("electron");
const path = require("node:path");
const fs = require("node:fs");

app.setName("Karuta Decisions");
if (app.commandLine.hasSwitch("user-data-dir")) app.setPath("userData", path.resolve(app.commandLine.getSwitchValue("user-data-dir")));

const BUNDLED_ROOT = path.join(__dirname, "..");
const UPDATES = path.join(app.getPath("userData"), "updates");
const STATE = path.join(UPDATES, "state.json");
const MAX_TRIES = 2;

/** 1.2.10 > 1.2.9 */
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
const writeState = (s) => {
  try {
    fs.mkdirSync(UPDATES, { recursive: true });
    fs.writeFileSync(STATE, JSON.stringify(s, null, 2));
  } catch {}
};

const bundledVersion = (readJson(path.join(BUNDLED_ROOT, "package.json")) || {}).version || "0.0.0";
const electronMajor = String(process.versions.electron).split(".")[0];

/** A usable installed copy: newer than the download, built for this Electron, files present. */
function usable(entry) {
  return (
    entry &&
    typeof entry.version === "string" &&
    newer(entry.version, bundledVersion) &&
    String(entry.electron || "").split(".")[0] === electronMajor &&
    fs.existsSync(path.join(UPDATES, entry.dir || "-", "electron", "main.cjs"))
  );
}

let root = BUNDLED_ROOT;
const state = readJson(STATE) || {};
// "current" is the newest installed update, "previous" the one that ran before it.
while (state.current || state.previous) {
  const e = state.current;
  const bad = !usable(e) || (!e.ok && (e.tries || 0) >= MAX_TRIES);
  if (bad) {
    // Not usable here, or never started properly: set it aside and fall back to the one before it.
    if (e && usable(e)) state.failed = { version: e.version, at: Date.now() };
    state.current = state.previous || null;
    state.previous = null;
    writeState(state);
    continue;
  }
  if (!e.ok) {
    e.tries = (e.tries || 0) + 1;
    writeState(state);
  }
  root = path.join(UPDATES, e.dir);
  break;
}

// Read by electron/main.cjs and the updater: what is running, and how to report a good start.
globalThis.__karutaBoot = {
  bundledRoot: BUNDLED_ROOT,
  bundledVersion,
  root,
  updatesDir: UPDATES,
  stateFile: STATE,
  /** The window loaded: this copy works, keep using it. */
  markGood() {
    const s = readJson(STATE) || {};
    const cur = s.current;
    if (cur && root === path.join(UPDATES, cur.dir || "-") && !cur.ok) {
      cur.ok = true;
      cur.tries = 0;
      writeState(s);
    }
  },
};

require(path.join(root, "electron", "main.cjs"));
