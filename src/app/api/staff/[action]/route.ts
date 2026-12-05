import { NextResponse } from "next/server";
import { actor, checkOrigin, invalid, missing, needOwner } from "@/lib/access";
import { issuePerfumerInvite } from "@/lib/accounts";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";
import { staffData, staffViews, type StaffView } from "@/lib/staff";

const headers = { "Cache-Control": "no-store" };
type Context = { params: Promise<{ action: string }> };

export async function GET(request: Request, { params }: Context) {
  try {
    const query = new URL(request.url).searchParams;
    const user = await actor(request.headers, query.get("workspace") ?? undefined);
    if ((await params).action !== "data") return missing();
    const view = query.get("view") ?? "projects";
    if (!staffViews.some(item => item === view)) return invalid("Tampilan belum tersedia.");
    const data = await staffData(user, view as StaffView, query.get("project") ?? undefined);
    return NextResponse.json(data, { headers });
  } catch (error) { return apiError(error); }
}

export async function POST(request: Request, { params }: Context) {
  try {
    checkOrigin(request);
    const user = await actor(request.headers, new URL(request.url).searchParams.get("workspace") ?? undefined);
    needOwner(user);
    if ((await params).action !== "invite-perfumer") return missing();
    const payload: unknown = await request.json();
    return NextResponse.json(await db.$transaction(tx => issuePerfumerInvite(tx, user.workspaceId, payload)), { status: 201, headers });
  } catch (error) { return apiError(error); }
}
