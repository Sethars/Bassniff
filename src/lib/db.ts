import { PrismaClient } from "@prisma/client";

const shared = globalThis as typeof globalThis & { bassniffDb?: PrismaClient };
export const db = shared.bassniffDb ?? new PrismaClient();
if (process.env.NODE_ENV !== "production") shared.bassniffDb = db;
