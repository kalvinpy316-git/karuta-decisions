import { sqliteTable, text, integer, primaryKey, real } from "drizzle-orm/sqlite-core";

/** Latest known fields for each card (JSON of the parsed Card, raw text included). */
export const cards = sqliteTable("cards", {
  code: text("code").primaryKey(),
  data: text("data").notNull(),
  firstSeenSnapshot: integer("first_seen_snapshot").notNull(),
  lastSeenSnapshot: integer("last_seen_snapshot").notNull(),
});

/** One row per import. */
export const snapshots = sqliteTable("snapshots", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  importedAt: integer("imported_at").notNull(),
  fileName: text("file_name").notNull(),
  rowCount: integer("row_count").notNull(),
});

/** Each card's fields as of an import. */
export const snapshotCards = sqliteTable(
  "snapshot_cards",
  {
    snapshotId: integer("snapshot_id").notNull(),
    code: text("code").notNull(),
    data: text("data").notNull(),
  },
  (t) => [primaryKey({ columns: [t.snapshotId, t.code] })],
);

/** Kalvin's Keep / Use / Trade / Burn choice per card. */
export const decisions = sqliteTable("decisions", {
  code: text("code").primaryKey(),
  choice: text("choice", { enum: ["keep", "use", "trade", "burn"] }).notNull(),
  decidedAt: integer("decided_at").notNull(),
  note: text("note").notNull().default(""),
  /** Which rules version (rules.name) scored the card when the choice was made. */
  rulesVersion: text("rules_version").notNull(),
  /** Bucket and score at decision time, for later comparison. */
  bucketAtDecision: text("bucket_at_decision").notNull(),
  scoreAtDecision: integer("score_at_decision").notNull(),
});

/** Every rules version that has been active (name = short hash of src/rules.ts values). */
export const rules = sqliteTable("rules", {
  name: text("name").primaryKey(),
  json: text("json").notNull(),
  firstUsedAt: integer("first_used_at").notNull(),
});

export const CREATE_SQL = [
  `CREATE TABLE IF NOT EXISTS cards (code TEXT PRIMARY KEY, data TEXT NOT NULL, first_seen_snapshot INTEGER NOT NULL, last_seen_snapshot INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS snapshots (id INTEGER PRIMARY KEY AUTOINCREMENT, imported_at INTEGER NOT NULL, file_name TEXT NOT NULL, row_count INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS snapshot_cards (snapshot_id INTEGER NOT NULL, code TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (snapshot_id, code))`,
  `CREATE TABLE IF NOT EXISTS decisions (code TEXT PRIMARY KEY, choice TEXT NOT NULL, decided_at INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '', rules_version TEXT NOT NULL, bucket_at_decision TEXT NOT NULL, score_at_decision INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS rules (name TEXT PRIMARY KEY, json TEXT NOT NULL, first_used_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS favorites (kind TEXT NOT NULL, key TEXT NOT NULL, label TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (kind, key))`,
  `CREATE TABLE IF NOT EXISTS departures (code TEXT PRIMARY KEY, reason TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', updated_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS profiles (id TEXT PRIMARY KEY, name TEXT NOT NULL, file TEXT NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS art (key TEXT PRIMARY KEY, character TEXT NOT NULL, series TEXT NOT NULL, status TEXT NOT NULL, file TEXT, source TEXT, anilist_id INTEGER, matched TEXT, confidence REAL, updated_at INTEGER NOT NULL)`,
];

/** Why a card left the collection, written by you on the What changed page. */
export const departures = sqliteTable("departures", {
  code: text("code").primaryKey(),
  reason: text("reason", { enum: ["traded", "burned", "gifted", "unknown"] }).notNull(),
  note: text("note").notNull().default(""),
  updatedAt: integer("updated_at").notNull(),
});

/** Favorites: kind "card" (key = card code) or "series" (key = normalized series name). */
export const favorites = sqliteTable(
  "favorites",
  {
    kind: text("kind", { enum: ["card", "series"] }).notNull(),
    key: text("key").notNull(),
    label: text("label").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.kind, t.key] })],
);

/** App settings as JSON values (layout, sound, columns, search abbreviations). */
export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

/**
 * Card art per character + series (all editions share one image).
 * status: found (confident AniList match) · low (match flagged for review) · manual (you picked it) · none · error
 */
export const art = sqliteTable("art", {
  key: text("key").primaryKey(),
  character: text("character").notNull(),
  series: text("series").notNull(),
  status: text("status", { enum: ["found", "low", "manual", "none", "error"] }).notNull(),
  file: text("file"),
  source: text("source"),
  anilistId: integer("anilist_id"),
  matched: text("matched"),
  confidence: real("confidence"),
  updatedAt: integer("updated_at").notNull(),
});
