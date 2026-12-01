import path from "node:path";
import fs from "node:fs";
import { createClient, type Client } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import * as schema from "./schema";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_FILE = path.join(DATA_DIR, "karuta.db");

type DB = LibSQLDatabase<typeof schema>;
const g = globalThis as unknown as { __karutaDb?: Promise<{ db: DB; client: Client }> };

async function open() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const client = createClient({ url: "file:" + DB_FILE.replace(/\\/g, "/") });
  for (const sql of schema.CREATE_SQL) await client.execute(sql);
  return { db: drizzle(client, { schema }), client };
}

/** Shared connection; tables are created on first use. */
export async function getDb(): Promise<DB> {
  g.__karutaDb ??= open();
  return (await g.__karutaDb).db;
}
