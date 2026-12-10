import { NextResponse } from "next/server";
import { loadSettings } from "@/lib/settings-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export interface GifResult {
  id: string;
  title: string;
  /** Small animated preview for the grid. */
  preview: string;
  /** The image to keep. */
  url: string;
  width: number;
  height: number;
}

type GiphyImage = { url?: string; width?: string; height?: string };
type GiphyItem = { id: string; title: string; images: Record<string, GiphyImage | undefined> };

/**
 * GIF search through GIPHY, with your own API key (Settings → Look). Trending when there's no search.
 * The key is kept in the local app database; requests to GIPHY go from this server, not the page.
 */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const q = (u.searchParams.get("q") ?? "").trim().slice(0, 80);
  const stickers = u.searchParams.get("kind") === "stickers";
  const { giphyKey } = await loadSettings();
  if (!giphyKey) return NextResponse.json({ error: "no-key" }, { status: 400 });
  const base = `https://api.giphy.com/v1/${stickers ? "stickers" : "gifs"}/${q ? "search" : "trending"}`;
  const params = new URLSearchParams({ api_key: giphyKey, limit: "36", rating: "pg-13", bundle: "messaging_non_clips" });
  if (q) params.set("q", q);
  try {
    const res = await fetch(`${base}?${params}`, { cache: "no-store" });
    if (res.status === 401 || res.status === 403) return NextResponse.json({ error: "GIPHY didn't accept the API key." }, { status: 401 });
    if (!res.ok) return NextResponse.json({ error: `GIPHY error ${res.status}` }, { status: 502 });
    const body = (await res.json()) as { data: GiphyItem[] };
    const out: GifResult[] = body.data
      .map((g) => {
        const full = g.images.original ?? g.images.downsized_large;
        const prev = g.images.fixed_width ?? g.images.fixed_width_downsampled ?? full;
        if (!full?.url || !prev?.url) return null;
        return { id: g.id, title: g.title, preview: prev.url, url: full.url, width: Number(full.width) || 0, height: Number(full.height) || 0 };
      })
      .filter((x): x is GifResult => !!x);
    return NextResponse.json({ results: out });
  } catch (e) {
    return NextResponse.json({ error: `Couldn't reach GIPHY: ${(e as Error).message}` }, { status: 502 });
  }
}
