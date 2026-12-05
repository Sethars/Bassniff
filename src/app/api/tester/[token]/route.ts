import { NextResponse } from "next/server";
import { z } from "zod";
import { checkOrigin } from "@/lib/access";
import { apiError } from "@/lib/http";
import { respond, testerNext } from "@/lib/testing";

export const dynamic = "force-dynamic";
const paramsSchema = z.object({ assignmentId: z.string().min(1).max(100), choice: z.enum(["FIRST", "SECOND", "TIE", "ABSTAIN"]) });
type Context = { params: Promise<{ token: string }> };

export async function GET(_request: Request, { params }: Context) {
  try { return NextResponse.json(await testerNext((await params).token), { headers: { "Cache-Control": "no-store" } }); }
  catch (error) { return apiError(error); }
}
export async function POST(request: Request, { params }: Context) {
  try {
    checkOrigin(request);
    const { assignmentId, choice } = paramsSchema.parse(await request.json());
    return NextResponse.json(await respond((await params).token, assignmentId, choice), { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return apiError(error); }
}
