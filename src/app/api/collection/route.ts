import { NextResponse } from "next/server";
import { loadCollection } from "@/lib/collection";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await loadCollection());
}
