import { NextResponse } from "next/server";
import { checkOrigin } from "@/lib/access";
import { registerAccount } from "@/lib/accounts";
import { apiError } from "@/lib/http";

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const account = await registerAccount(await request.json());
    return NextResponse.json(account, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) { return apiError(error); }
}
