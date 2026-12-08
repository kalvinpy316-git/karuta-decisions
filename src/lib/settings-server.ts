// Server-side settings access (the app database). The browser goes through /api/settings.
import { getAppDb } from "./db";
import { settings } from "./db/schema";
import { sanitize, type Settings } from "./settings";

export async function loadSettings(): Promise<Settings> {
  const rows = await (await getAppDb()).select().from(settings);
  const raw: Record<string, unknown> = {};
  for (const r of rows) {
    try {
      raw[r.key] = JSON.parse(r.value);
    } catch {
      /* ignore a bad value; the default is used */
    }
  }
  return sanitize(raw);
}
