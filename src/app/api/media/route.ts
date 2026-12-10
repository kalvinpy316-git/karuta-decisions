import { NextResponse } from "next/server";
import path from "node:path";
import fs from "node:fs";
import crypto from "node:crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Profile pictures and banners you upload (GIFs included). Kept in data/media, served back from here.
const DIR = path.join(process.cwd(), "data", "media");
const MAX = 20 * 1024 * 1024;
const TYPES: Record<string, string> = { "image/gif": "gif", "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/avif": "avif" };
const MIME = Object.fromEntries(Object.entries(TYPES).map(([m, e]) => [e, m]));

export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof Blob)) return NextResponse.json({ error: "No file." }, { status: 400 });
  const ext = TYPES[file.type];
  if (!ext) return NextResponse.json({ error: "Use a GIF, PNG, JPG, WebP or AVIF image." }, { status: 415 });
  if (file.size > MAX) return NextResponse.json({ error: "Images can be at most 20 MB." }, { status: 413 });
  fs.mkdirSync(DIR, { recursive: true });
  const name = `${crypto.randomBytes(8).toString("hex")}.${ext}`;
  fs.writeFileSync(path.join(DIR, name), Buffer.from(await file.arrayBuffer()));
  return NextResponse.json({ url: `/api/media?f=${name}` });
}

export async function GET(req: Request) {
  const f = new URL(req.url).searchParams.get("f") ?? "";
  if (!/^[a-f0-9]{16}\.(gif|png|jpg|webp|avif)$/.test(f)) return new NextResponse("Not found", { status: 404 });
  const file = path.join(DIR, f);
  if (!fs.existsSync(file)) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(fs.readFileSync(file), {
    headers: { "Content-Type": MIME[f.split(".").pop()!], "Cache-Control": "public, max-age=31536000, immutable" },
  });
}
