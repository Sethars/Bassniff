import { NextResponse } from "next/server";
import { actor, checkOrigin, invalid, missing, needOwner } from "@/lib/access";
import { apiError } from "@/lib/http";
import { staffAction, staffData } from "@/lib/staff";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ action: string }> };
export async function GET(request: Request, { params }: Context) {
  try {
    const query = new URL(request.url).searchParams;
    const user = await actor(request.headers, query.get("workspace") ?? undefined);
    const view = query.get("view");
    if (view && !["overview", "projects", "rd", "testing", "market", "instagram", "catalog", "settings"].includes(view)) return invalid("Tampilan belum tersedia.");
    if (["catalog", "settings", "overview", "market", "instagram"].includes(view ?? "")) needOwner(user);
    if ((await params).action !== "data") return missing();
    return NextResponse.json(await staffData(user, query.get("project") ?? undefined), { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return apiError(error); }
}
export async function POST(request: Request, { params }: Context) {
  try {
    checkOrigin(request);
    const user = await actor(request.headers, new URL(request.url).searchParams.get("workspace") ?? undefined);
    const action = (await params).action;
    return NextResponse.json(await staffAction(user, action, await request.json()), { status: action === "invite-perfumer" ? 201 : 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) { return apiError(error); }
}
