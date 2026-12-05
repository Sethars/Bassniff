import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { HttpError } from "./access";
export function apiError(error: unknown) {
  if (error instanceof HttpError) return NextResponse.json({ error: error.message, ...(error.code ? { code: error.code } : {}) }, { status: error.status });
  if (error instanceof ZodError) return NextResponse.json({ error: "Periksa input. " + (error.issues[0]?.message ?? "") }, { status: 400 });
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return NextResponse.json({ error: "Data sudah ada atau kode sudah digunakan." }, { status: 409 });
  if (error instanceof SyntaxError) return NextResponse.json({ error: "Data permintaan tidak valid." }, { status: 400 });
  console.error("[Bassniff] Request failed:", error instanceof Error ? error.name : "UnknownError");
  return NextResponse.json({ error: "Permintaan belum dapat diproses." }, { status: 500 });
}
