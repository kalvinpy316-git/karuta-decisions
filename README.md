# Karuta Decision Dashboard

A local web app that turns your daily Karuta `ksheet` CSV into Keep / Use / Burn decisions. Spec and notes: `../Vault/` (start at `00 Home/Home.md`).

## Run it

**Desktop app:** open **Karuta Decisions** from the Desktop or the Start menu. It opens in its own window.
- The shortcuts come from `npm run desktop:shortcut`. Run it again if you move this folder.
- After you change `src/` (for example `src/rules.ts`), the next start rebuilds the app first, which takes about a minute.
- F5 or Ctrl+R reloads the window.

**In a browser (for development):** double-click `Start Dashboard.cmd`, or run `npm run dev`. Then open http://localhost:3100. Edits show up live.

Both use the same `data/karuta.db`, so your decisions are shared.

## Keyboard and mouse

- **Double-click** any card (table row, queue card, up-next card) to open its details: score breakdown, cosmetics, worker grades, other copies, and **Change art**.
- Decision queue: `K` Keep · `U` Use · `B` Burn · `←` / `→` move. Clicking the active choice again clears it.
- `Esc` closes the details drawer.

## Card art

Looked up automatically on AniList by character + series, and cached in `cache/images/` (gitignored). The sidebar shows "Finding art" while lookups run, about 27 a minute. Unsure matches get a yellow **?**. To fix one, open the card's details → **Change art**: pick another AniList match, paste a link, upload a file, or paste a screenshot with Ctrl+V.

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
4. **Export**: copy the AI review text into a Claude chat if you want a second opinion, then copy the `k!tag` / `k!burn` commands and paste them into Discord yourself.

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
