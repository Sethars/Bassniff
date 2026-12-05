import { NextRequest, NextResponse } from "next/server";
import { checkOrigin, missing } from "@/lib/access";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";
import { newToken, tokenHash } from "@/lib/testing";

const demoCookie = "bassniff_demo_tester";
const demoPath = "/api/demo/tester";

export async function POST(request: NextRequest) {
  try {
    if (process.env.DEMO_MODE !== "true") return missing();
    checkOrigin(request);

    const session = await db.testSession.findFirst({
      where: { id: "demo-panel", demo: true, rounds: { some: {} },
        project: { id: "demo-senja", workspace: { id: "demo-bassniff", demo: true } } },
      select: { id: true },
    });
    if (!session) return missing("Sesi Tester simulasi belum tersedia.");

    const existingToken = request.cookies.get(demoCookie)?.value;
    const existing = existingToken && /^[\w-]{43}$/.test(existingToken) && await db.testerInvite.findFirst({
      where: { sessionId: session.id, tokenHash: tokenHash(existingToken), expiresAt: { gt: new Date() } },
      select: { id: true },
    });

    const token = existing ? existingToken : newToken();
    const result = NextResponse.json({ path: "/tester/join/" + token }, { headers: {
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    } });

    if (!existing) {
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      await db.testerInvite.create({ data: { sessionId: session.id, tokenHash: tokenHash(token), limit: 3, expiresAt } });
      result.cookies.set(demoCookie, token, { httpOnly: true, sameSite: "lax", path: demoPath, expires: expiresAt,
        secure: request.nextUrl.protocol === "https:" });
    }

    return result;
  } catch (error) { return apiError(error); }
}
