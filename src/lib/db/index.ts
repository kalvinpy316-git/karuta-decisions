import path from "node:path";
import fs from "node:fs";
import crypto from "node:crypto";
import { createClient, type Client } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import * as schema from "./schema";
import { cleanFill, type BannerFill } from "../bannerFill";

// Storage layout:
//   data/app.db            app-wide: profiles list, active profile, settings, card art
//   data/karuta.db         the first profile ("Main"), kept where it always was
//   data/profiles/<id>.db  every other profile: its own snapshots, cards, decisions, favorites
const DATA_DIR = path.join(process.cwd(), "data");
const APP_FILE = path.join(DATA_DIR, "app.db");
const LEGACY_FILE = path.join(DATA_DIR, "karuta.db");

export type DB = LibSQLDatabase<typeof schema>;
type Conn = { db: DB; client: Client };
const g = globalThis as unknown as { __karutaConns?: Map<string, Promise<Conn>>; __karutaCleaned?: boolean };
g.__karutaConns ??= new Map();
const conns = g.__karutaConns;

async function connect(file: string): Promise<Conn> {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const client = createClient({ url: "file:" + file.replace(/\\/g, "/") });
  for (const sql of schema.CREATE_SQL) await client.execute(sql);
  return { db: drizzle(client, { schema }), client };
}

function open(file: string): Promise<Conn> {
  let c = conns.get(file);
  if (!c) {
    c = connect(file);
    conns.set(file, c);
  }
  return c;
}

/** App-wide database. The first time it is created, the existing data becomes profile "Main". */
export async function getAppDb(): Promise<DB> {
  const fresh = !fs.existsSync(APP_FILE);
  const app = await open(APP_FILE);
  if (fresh) await migrateFromSingleProfile(app.client);
  const { rows } = await app.client.execute("SELECT COUNT(*) AS n FROM profiles");
  if (Number(rows[0].n) === 0) {
    await app.client.execute({ sql: "INSERT OR IGNORE INTO profiles (id, name, file, created_at) VALUES ('main', 'Main', 'karuta.db', ?)", args: [Date.now()] });
    await app.client.execute("INSERT OR REPLACE INTO meta (key, value) VALUES ('activeProfile', 'main')");
  }
  if (!g.__karutaCleaned) {
    g.__karutaCleaned = true;
    await cleanOrphans(app.client).catch(() => {});
  }
  return app.db;
}

/** Settings and card art used to live in karuta.db; copy them over once. */
async function migrateFromSingleProfile(app: Client) {
  if (!fs.existsSync(LEGACY_FILE)) return;
  const legacy = (await open(LEGACY_FILE)).client;
  for (const table of ["settings", "art"]) {
    const { rows, columns } = await legacy.execute(`SELECT * FROM ${table}`);
    for (const r of rows) {
      await app.execute({
        sql: `INSERT OR IGNORE INTO ${table} (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`,
        args: columns.map((c) => r[c] as string | number | null),
      });
    }
  }
}

export interface Profile {
  id: string;
  name: string;
  file: string;
  createdAt: number;
}

async function appClient() {
  await getAppDb();
  return (await open(APP_FILE)).client;
}

export async function listProfiles(): Promise<{ profiles: Profile[]; active: string }> {
  const c = await appClient();
  const { rows } = await c.execute("SELECT id, name, file, created_at FROM profiles ORDER BY created_at");
  const active = (await c.execute("SELECT value FROM meta WHERE key = 'activeProfile'")).rows[0]?.value as string | undefined;
  const profiles = rows.map((r) => ({ id: String(r.id), name: String(r.name), file: String(r.file), createdAt: Number(r.created_at) }));
  return { profiles, active: profiles.some((p) => p.id === active) ? active! : profiles[0].id };
}

export async function activeProfile(): Promise<Profile> {
  const { profiles, active } = await listProfiles();
  return profiles.find((p) => p.id === active)!;
}

const profilePath = (p: Profile) => path.join(DATA_DIR, path.normalize(p.file).replace(/^(\.\.[/\\])+/, ""));

/** The active profile's database: snapshots, cards, decisions, favorites. */
export async function getDb(): Promise<DB> {
  return (await open(profilePath(await activeProfile()))).db;
}

export function cleanName(name: string) {
  const n = name.replace(/\s+/g, " ").trim();
  if (!n) throw new Error("Type a username.");
  if (n.length > 32) throw new Error("Usernames can be at most 32 characters.");
  if (!/^[\p{L}\p{N} _.\-']+$/u.test(n)) throw new Error("Use letters, numbers, spaces, dots, dashes or underscores.");
  return n;
}

export async function createProfile(rawName: string): Promise<Profile> {
  const name = cleanName(rawName);
  const c = await appClient();
  const { profiles } = await listProfiles();
  if (profiles.some((p) => p.name.toLowerCase() === name.toLowerCase())) throw new Error(`There is already a profile called "${name}".`);
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 20) || "profile";
  const id = `${slug}-${crypto.randomBytes(3).toString("hex")}`;
  const p = { id, name, file: `profiles/${id}.db`, createdAt: Date.now() };
  await c.execute({ sql: "INSERT INTO profiles (id, name, file, created_at) VALUES (?, ?, ?, ?)", args: [p.id, p.name, p.file, p.createdAt] });
  await open(profilePath(p)); // creates the empty database
  return p;
}

export async function switchProfile(id: string) {
  const { profiles } = await listProfiles();
  if (!profiles.some((p) => p.id === id)) throw new Error("No such profile.");
  await (await appClient()).execute({ sql: "INSERT OR REPLACE INTO meta (key, value) VALUES ('activeProfile', ?)", args: [id] });
}

export async function renameProfile(id: string, rawName: string) {
  const name = cleanName(rawName);
  const { profiles } = await listProfiles();
  if (profiles.some((p) => p.id !== id && p.name.toLowerCase() === name.toLowerCase())) throw new Error(`There is already a profile called "${name}".`);
  await (await appClient()).execute({ sql: "UPDATE profiles SET name = ? WHERE id = ?", args: [name, id] });
}

/** Deletes a profile and its database file for good. The active or last profile can't be deleted. */
export async function deleteProfile(id: string) {
  const { profiles, active } = await listProfiles();
  const p = profiles.find((x) => x.id === id);
  if (!p) throw new Error("No such profile.");
  if (id === active) throw new Error("Switch to another profile before deleting this one.");
  if (profiles.length <= 1) throw new Error("You need at least one profile.");
  const file = profilePath(p);
  const conn = conns.get(file);
  if (conn) {
    (await conn).client.close();
    conns.delete(file);
  }
  await (await appClient()).execute({ sql: "DELETE FROM profiles WHERE id = ?", args: [id] });
  await (await appClient()).execute({ sql: "DELETE FROM meta WHERE key = ?", args: [`look:${id}`] });
  removeDbFiles(file); // Windows may still hold the file; cleanOrphans() finishes the job on the next start
}

function removeDbFiles(file: string) {
  for (const f of [file, `${file}-wal`, `${file}-shm`, `${file}-journal`]) {
    try {
      fs.unlinkSync(f);
    } catch {
      /* not there, or still locked */
    }
  }
}

/** Delete database files in data/profiles that no profile points to (left over from a delete). */
async function cleanOrphans(app: Client) {
  const dir = path.join(DATA_DIR, "profiles");
  if (!fs.existsSync(dir)) return;
  const { rows } = await app.execute("SELECT file FROM profiles");
  const used = new Set(rows.map((r) => path.basename(String(r.file))));
  for (const f of fs.readdirSync(dir)) {
    const base = f.replace(/-(wal|shm|journal)$/, "");
    if (base.endsWith(".db") && !used.has(base)) removeDbFiles(path.join(dir, base));
  }
}

/** Card count of a profile's latest snapshot, for the profile list. */
export async function profileCardCount(p: Profile): Promise<number> {
  const c = (await open(profilePath(p))).client;
  const { rows } = await c.execute("SELECT row_count FROM snapshots ORDER BY id DESC LIMIT 1");
  return rows.length ? Number(rows[0].row_count) : 0;
}

/** When the profile's newest ksheet was imported (ms), or null if never. */
export async function profileLastImport(p: Profile): Promise<number | null> {
  const c = (await open(profilePath(p))).client;
  const { rows } = await c.execute("SELECT imported_at FROM snapshots ORDER BY id DESC LIMIT 1");
  return rows.length ? Number(rows[0].imported_at) : null;
}

/** A profile's picture and banner: image URLs (uploads are /api/media?f=…, GIFs can be any https link). */
export interface ProfileLook {
  avatar: string | null;
  banner: string | null;
  /** Vertical focus of the banner image, 0–100 (%). */
  bannerY: number;
  /** A colour banner (flat or gradient), used when there is no banner image. */
  bannerFill: BannerFill | null;
}
export const EMPTY_LOOK: ProfileLook = { avatar: null, banner: null, bannerY: 50, bannerFill: null };

const cleanUrl = (v: unknown) => {
  if (typeof v !== "string" || !v.trim()) return null;
  const s = v.trim().slice(0, 2000);
  return /^https:\/\/[^\s"'<>]+$/i.test(s) || /^\/api\/media\?f=[a-f0-9]{16}\.(gif|png|jpg|webp|avif)$/.test(s) ? s : null;
};

export async function getProfileLook(id: string): Promise<ProfileLook> {
  const { rows } = await (await appClient()).execute({ sql: "SELECT value FROM meta WHERE key = ?", args: [`look:${id}`] });
  if (!rows.length) return EMPTY_LOOK;
  try {
    const v = JSON.parse(String(rows[0].value)) as Partial<ProfileLook>;
    return { avatar: cleanUrl(v.avatar), banner: cleanUrl(v.banner), bannerY: typeof v.bannerY === "number" ? Math.min(100, Math.max(0, v.bannerY)) : 50, bannerFill: cleanFill(v.bannerFill) };
  } catch {
    return EMPTY_LOOK;
  }
}

export async function setProfileLook(id: string, patch: Partial<ProfileLook>) {
  const { profiles } = await listProfiles();
  if (!profiles.some((p) => p.id === id)) throw new Error("No such profile.");
  const cur = await getProfileLook(id);
  const next: ProfileLook = {
    avatar: "avatar" in patch ? cleanUrl(patch.avatar) : cur.avatar,
    banner: "banner" in patch ? cleanUrl(patch.banner) : cur.banner,
    bannerY: typeof patch.bannerY === "number" ? Math.min(100, Math.max(0, Math.round(patch.bannerY))) : cur.bannerY,
    bannerFill: "bannerFill" in patch ? cleanFill(patch.bannerFill) : cur.bannerFill,
  };
  if ("bannerFill" in patch && patch.bannerFill && !next.bannerFill) throw new Error("That colour banner could not be read.");
  if (("avatar" in patch && patch.avatar && !next.avatar) || ("banner" in patch && patch.banner && !next.banner)) throw new Error("Use an https link to an image, or upload a file.");
  await (await appClient()).execute({ sql: "INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)", args: [`look:${id}`, JSON.stringify(next)] });
  return next;
}
