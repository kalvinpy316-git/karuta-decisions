import Papa from "papaparse";

/** Every column the ksheet export is expected to have (sample of 2026-11-28, 32 columns). */
export const KSHEET_COLUMNS = [
  "code", "number", "edition", "character", "series", "quality",
  "obtainedDate", "obtainedTimestamp", "burnValue",
  "dye.code", "dye.name", "frame", "morphed", "trimmed", "tag", "alias",
  "wishlists", "fights", "dropQuality", "dropper", "grabber", "guild",
  "worker.effort", "worker.style", "worker.purity", "worker.grabber",
  "worker.dropper", "worker.quickness", "worker.toughness", "worker.vanity",
  "worker.recoveryDate", "worker.recoveryTimestamp",
] as const;

/** Columns the app cannot work without. Missing any of these fails the import. */
export const REQUIRED_COLUMNS = [
  "code", "number", "edition", "character", "series", "quality",
  "obtainedTimestamp", "burnValue", "wishlists",
] as const;

/** The raw row exactly as text. Nothing is type-detected (IDs and "F" grades stay intact). */
export type RawRow = Record<string, string>;

export interface Card {
  code: string;
  number: number;
  edition: number;
  character: string;
  series: string;
  quality: number;
  obtainedTimestamp: number;
  burnValue: number;
  wishlists: number;
  dyeCode: string;
  dyeName: string;
  frame: string;
  morphed: boolean;
  trimmed: boolean;
  tag: string;
  alias: string;
  fights: number;
  dropQuality: number;
  workerEffort: number;
  /** Full original row as text, including private ID columns. Stays local. */
  raw: RawRow;
}

export class KsheetError extends Error {}

export interface ParseResult {
  cards: Card[];
  warnings: string[];
}

function int(row: RawRow, col: string, warnings: string[], rowNo: number): number {
  const v = (row[col] ?? "").trim();
  if (v === "") return 0;
  const n = Number(v);
  if (!Number.isFinite(n)) {
    warnings.push(`Row ${rowNo}: "${col}" is not a number ("${v}"), used 0.`);
    return 0;
  }
  return n;
}

const yes = (v: string | undefined) => /^(yes|true|1)$/i.test((v ?? "").trim());

export function parseKsheet(text: string): ParseResult {
  const parsed = Papa.parse<RawRow>(text.replace(/^﻿/, ""), {
    header: true,
    dynamicTyping: false, // everything stays text
    skipEmptyLines: true,
  });

  const headers = parsed.meta.fields ?? [];
  const missing = REQUIRED_COLUMNS.filter((c) => !headers.includes(c));
  if (missing.length) {
    throw new KsheetError(
      `This doesn't look like a ksheet export: missing column(s) ${missing.join(", ")}. ` +
        `Found ${headers.length} column(s). Karuta may have changed the format.`,
    );
  }

  const warnings: string[] = [];
  const unknown = headers.filter((h) => !(KSHEET_COLUMNS as readonly string[]).includes(h));
  const absent = KSHEET_COLUMNS.filter((c) => !headers.includes(c));
  if (unknown.length) warnings.push(`New column(s) not in the spec, stored but unused: ${unknown.join(", ")}.`);
  if (absent.length) warnings.push(`Optional column(s) missing: ${absent.join(", ")}.`);
  for (const e of parsed.errors.slice(0, 5)) warnings.push(`CSV row ${(e.row ?? 0) + 2}: ${e.message}`);

  const seen = new Set<string>();
  const cards: Card[] = [];
  parsed.data.forEach((row, i) => {
    const rowNo = i + 2;
    const code = (row.code ?? "").trim();
    if (!code) {
      warnings.push(`Row ${rowNo}: no card code, skipped.`);
      return;
    }
    if (seen.has(code)) {
      warnings.push(`Row ${rowNo}: duplicate code ${code}, skipped.`);
      return;
    }
    seen.add(code);
    cards.push({
      code,
      number: int(row, "number", warnings, rowNo),
      edition: int(row, "edition", warnings, rowNo),
      character: (row.character ?? "").trim(),
      series: (row.series ?? "").trim(),
      quality: int(row, "quality", warnings, rowNo),
      obtainedTimestamp: int(row, "obtainedTimestamp", warnings, rowNo),
      burnValue: int(row, "burnValue", warnings, rowNo),
      wishlists: int(row, "wishlists", warnings, rowNo),
      dyeCode: (row["dye.code"] ?? "").trim(),
      dyeName: (row["dye.name"] ?? "").trim(),
      frame: (row.frame ?? "").trim(),
      morphed: yes(row.morphed),
      trimmed: yes(row.trimmed),
      tag: (row.tag ?? "").trim(),
      alias: (row.alias ?? "").trim(),
      fights: int(row, "fights", warnings, rowNo),
      dropQuality: int(row, "dropQuality", warnings, rowNo),
      workerEffort: int(row, "worker.effort", warnings, rowNo),
      raw: row,
    });
  });

  if (!cards.length) throw new KsheetError("The file has the right columns but no cards.");
  return { cards, warnings };
}
