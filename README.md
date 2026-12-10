# Karuta Decision Dashboard

A local web app that turns your daily Karuta `ksheet` CSV into Keep / Use / Burn decisions. Spec and notes: `../Vault/` (start at `00 Home/Home.md`).

## Download (Windows)

1. Go to **Releases** on the right side of this GitHub page and download `Karuta-Decisions-win64.zip`.
2. Unzip it anywhere (for example your Documents folder) and open **Karuta Decisions.exe** in the unzipped folder.
3. Windows may warn that it protected your PC, because the app isn't signed. Click **More info**, then **Run anyway**.
4. Run `ksheet` in Discord and drop the CSV on the Cards page.

The app starts empty. Your profiles, decisions and card art are saved in `%APPDATA%\Karuta Decisions`, so you can replace the folder with a newer version and keep everything.

**Updates:** the app checks this repository's releases by itself (shortly after it starts, then every 6 hours) and shows a notification when a new version is out. Install it from **Settings → App → Download and install**, then restart. Only the app's code is downloaded (no Electron runtime), and your data in `%APPDATA%\Karuta Decisions` is never touched. Without internet, download `Karuta-Decisions-update.zip` from the release yourself and use **Install from a file** in the same place.

### Making a release

1. Bump `"version"` in `package.json` (for example `0.2.0` → `0.3.0`). Optional: write what changed in `RELEASE_NOTES.md`; the app shows it in the update panel.
2. Run `npm run release`. It builds three files in `release/`:
   - `Karuta-Decisions-win64.zip` (about 150 MB): the full app, for first installs.
   - `Karuta-Decisions-update.zip`: only the app's code, which installed copies download.
   - `latest.json`: version, notes and the update's checksum.
3. Make a GitHub Release tagged `v<version>` (for example `v0.3.0`) and attach all three files.

How it works: the release starts `electron/boot.cjs`, a small launcher. It runs the newest copy of the app it finds: the one in the download, or one the updater unpacked into `%APPDATA%\Karuta Decisions\updates\app-<version>`. If an update fails to open twice, the launcher goes back to the copy before it. When a new version needs a newer Electron, `latest.json` says so and the app points people to the full download instead. The repository has to be public for downloads to work without signing in. `release/` and `.next-release/` are gitignored.

## Run it

**Desktop app:** open **Karuta Decisions** from the Desktop or the Start menu. It opens in its own window.
- The shortcuts come from `npm run desktop:shortcut`. Run it again if you move this folder.
- After you change `src/` (for example `src/rules.ts`), the next start rebuilds the app first, which takes about a minute.
- F5 or Ctrl+R reloads the window.

**In a browser (for development):** double-click `Start Dashboard.cmd`, or run `npm run dev`. Then open http://localhost:3100. Edits show up live.

Both use the same `data/karuta.db`, so your decisions are shared.

**On another PC (laptop):** run `npm run laptop:pack`, copy the `laptop-package` folder over, and double-click **Install Karuta Decisions.cmd** there. Add `-- -NoData` to leave the laptop's own data alone, or `-- -NoArt` to skip the card art. Details: `Vault/01 Project/Laptop Install.md`.

## Keyboard and mouse

- **Double-click** any card (table row, queue card, up-next card) to open its details: score breakdown, cosmetics, worker grades, other copies, and **Change art**.
- Decision queue: `K` Keep · `U` Use · `B` Burn · `←` / `→` move. Clicking the active choice again clears it.
- `Esc` closes the details drawer.

## Card art

Looked up automatically on AniList by character + series, and cached in `cache/images/` (gitignored). The sidebar shows "Finding art" while lookups run, about 27 a minute. Unsure matches get a yellow **?**. To fix one, open the card's details → **Change art**: pick another AniList match, paste a link, upload a file, or paste a screenshot with Ctrl+V.

Characters AniList doesn't have (mostly from games) are looked up on the series' **Fandom wiki** next (`src/lib/art/fandom.ts`). In **Change art → Fandom wiki** you can search a wiki by hand. **Settings → Card art** retries all missing art on Fandom and lists the wikis remembered per series.

Series AniList misses use a built-in list of checked wikis (`src/lib/art/wikis.ts`). **Settings → Card art** lists series still missing art. Drag an image or image link onto a card's art to use it. Choose **This card only** to keep the real Karuta card (frame included, e.g. from `k!view`) for that one card.

## Workers

Cards with worker effort 75+ get a **Worker** tag and are listed on the **Workers** tab, with effort and grades first. Grades are colour-coded (S gold … F red). The cut-offs are `effortTiers` and `workerEffortAtLeast` in `src/rules.ts`.

The **Job board** at the top of the Workers tab holds your five working cards (slots A–E, saved per profile). It suggests better cards and has copyable `k!jw` / `k!jn` / `k!work` lines. The command text is in `src/lib/karuta.ts`.

## Binder and series

The **Binder** tab shows cards in a ring binder with 3D page turns (← →, mouse wheel, or drag a page corner). Choose the cards (all, a series, favorites, workers…), the sort (including colour match) and the pocket grid. Drag a card onto another pocket to swap them; the order is saved per binder. Click a card to take it out of its sleeve, tilt it, and flip it to read the back (code, print, quality, burn value, effort, frame, dye, decision). **F** or the Fullscreen button fills the window; Esc leaves. Paper stacks on each side show how far through you are. Binder, Series and Decisions are tabs under **Cards**; What changed is a tab under **Stats**. Code: `src/components/binder/Binder.tsx`, `src/app/binder/page.tsx`.

Click any series name to open its page (`/series?name=…`), or browse every series on the **Series** tab.

## Shop

The **Shop** tab lists items with prices (edit or add them there), what you can afford from the balances you type in, a basket with copyable `k!buy` lines, and a mint dust calculator. Defaults are in `src/lib/shop.ts`.

## Big collections

Card tables show 100 cards per page by default. Change it at the bottom of any table or in **Settings → Card tables**.

## Favorites and protection

- **Shield** (next to the decision buttons): protected, meaning our guidelines recommend keeping the card. Protected cards never appear in burn exports.
- **Star**: favorite a card. The small star on a series line, or "Favorite series" in the details panel, favorites every card from that series. Favorites count as protected, and the **Favorites** switch filters the table to them.

The sidebar has **Favorites** and **Protected** tabs listing those cards. Protected cards are grouped by reason.

## Profiles

Each profile (a username) has its own ksheet, snapshots, decisions and favorites. Create, switch, rename or delete profiles in **Settings → Profiles**; the avatar at the bottom of the sidebar shows the active one. Settings and card art are shared by all profiles.

Files: `data/app.db` (profiles, settings, art), `data/karuta.db` (the "Main" profile), `data/profiles/<id>.db` (the others). A backup from before profiles was added is in `data/backups/`.

## Search

Any word order, punctuation-free (`re:dive` finds "Re: Dive"), word prefixes (`prin conn`), automatic acronyms (`hsr`) and built-in fan abbreviations (`jjba`, `jjk`, `fgo`…). Add your own in **Settings → Search abbreviations**. The logic is in `src/lib/search.ts`.

## Settings

The **Settings** tab (gear icon) has page width (or full window), the details-panel width, table columns, sound (on/off, volume, preview) and search abbreviations. Settings are stored in the database, so the desktop app and the browser share them.

## Sound

Every sound is synthesized in the app (`src/lib/sfx.ts`), so there are no audio files. The speaker icon in the sidebar is a quick mute; volume and previews are in Settings.

## Daily loop

1. Run `ksheet` in Discord and save the CSV.
2. **Cards**: drop the CSV on the import box. Each import is saved as a dated snapshot.
3. **Decision queue**: go through the new and borderline cards and mark each one Keep, Use or Burn. Notes are optional.
4. **Export**: copy the AI review text into a Claude chat if you want a second opinion, then copy the `k!tag` commands (keep, use, and burn to mark cards before burning) and the `k!burn` commands, and paste them into Discord yourself. Codes are comma-separated (`codeSeparator` in `src/rules.ts`).

## Tuning the scoring

Edit `src/rules.ts` (weights, Keep/Burn thresholds, protection rules, tag names) and refresh the page. Each decision records which rules version scored it.

## Where things are

| Path | What |
|---|---|
| `src/rules.ts` | Scoring rules you edit |
| `src/lib/ksheet.ts` | CSV parsing: every column is read as text first, and headers are validated |
| `src/lib/scoring.ts` | Score, bucket, protection, one-line reason |
| `src/lib/collection.ts` | Snapshots, "new" detection, decisions |
| `src/lib/exports.ts` | k!tag, k!burn and AI review text |
| `src/lib/db/` | SQLite (libsql + Drizzle). The database file is `data/karuta.db` |
| `data/` | ksheets and the database. Gitignored and never committed (it holds Discord IDs) |
| `electron/main.cjs` | Desktop wrapper: rebuilds when needed, runs the app, opens the window |
| `scripts/make-icon.mjs`, `scripts/make-shortcut.ps1` | Make the app icon and the Desktop / Start menu shortcuts |
| `src/app/globals.css`, `src/components/ui.tsx` | Look and feel. See `Vault/01 Project/UI Design Direction.md` |

To start over, close the app and delete `data/karuta.db`.

## ksheet timer and tray

Karuta allows one ksheet every 24 hours. Each profile shows a countdown from its last import in the sidebar and in **Settings → Profiles**. The desktop app stays in the tray when you close its window and sends a Windows notification once per import when a profile's 24 hours are up (`electron/main.cjs`, remembered in `%APPDATA%/Karuta Decisions/notifications.json`). Quit from the tray icon's menu.

## What changed and Stats

- **What changed** compares the last two imports: new cards, cards gone (and whether you'd marked them Burn), and wishlist, quality, burn value, effort, tag, frame or dye changes.
- Each gone card has **why it left** buttons: Traded · Burned · Gave away · Don't know, plus an optional note (e.g. what you traded it for). Click a chosen reason again to clear it. Cards with no reason yet have a yellow edge, and the header counts how many are still to explain. Cards you'd marked Burn show Burned as a dashed hint. Saved per card code in the profile's `departures` table.
- **Stats**: cards over time, decisions, quality, editions and top series for the active profile.

## Bulk decisions

Tick rows in any card table (Shift-click selects a range, the header box selects the page, "Select all N matching" takes every filtered card), then **Keep all / Use all / Burn / Clear decisions**. Bulk Burn skips protected and favorite cards. Each card keeps its own note.

## Restarting

**Settings → App → Restart app** relaunches the desktop app. If the code changed, it rebuilds first, which takes about a minute. In the browser version the button reloads the tab.
