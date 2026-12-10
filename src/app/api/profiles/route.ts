import { NextResponse } from "next/server";
import { createProfile, deleteProfile, getProfileLook, listProfiles, profileCardCount, profileLastImport, renameProfile, setProfileLook, switchProfile, type ProfileLook } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Every profile with its card count, plus which one is active. */
export async function GET() {
  const { profiles, active } = await listProfiles();
  return NextResponse.json({
    active,
    profiles: await Promise.all(profiles.map(async (p) => ({ id: p.id, name: p.name, createdAt: p.createdAt, cards: await profileCardCount(p), lastImportAt: await profileLastImport(p), look: await getProfileLook(p.id) }))),
  });
}

/** Actions: create (and switch to it) · switch · rename · delete · look (picture and banner). */
export async function POST(req: Request) {
  const body = (await req.json()) as { action?: string; id?: string; name?: string; look?: Partial<ProfileLook> };
  try {
    if (body.action === "create") {
      const p = await createProfile(body.name ?? "");
      await switchProfile(p.id);
      return NextResponse.json({ ok: true, id: p.id });
    }
    if (!body.id) return NextResponse.json({ error: "Missing profile id." }, { status: 400 });
    if (body.action === "switch") await switchProfile(body.id);
    else if (body.action === "rename") await renameProfile(body.id, body.name ?? "");
    else if (body.action === "delete") await deleteProfile(body.id);
    else if (body.action === "look") await setProfileLook(body.id, body.look ?? {});
    else return NextResponse.json({ error: "Unknown action." }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 422 });
  }
}
