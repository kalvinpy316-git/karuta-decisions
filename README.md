# Karuta Decision Dashboard

A local web app that turns your daily Karuta `ksheet` CSV into Keep / Use / Burn decisions. Spec and notes: `../Vault/` (start at `00 Home/Home.md`).

## Run it

Double-click **`Start Dashboard.cmd`**. It opens http://localhost:3100 in your browser. Close the black window to stop the app.

(Or run `npm run dev` in this folder.)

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

To start over, stop the server and delete `data/karuta.db`.
