import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { ruleSetSchema, type IfraResult } from "./ifra";

export const defaultIfraVersion = "IFRA-51-CAT4-r1";

export async function loadIfraRules(demo: boolean, tx: Prisma.TransactionClient = db) {
  const version = process.env.IFRA_RULESET_VERSION || defaultIfraVersion;
  const row = await tx.ifraRuleSet.findUnique({ where: { version }, select: { manifest: true } });
  const parsed = ruleSetSchema.safeParse(row?.manifest);
  if (!parsed.success || parsed.data.version !== version || (parsed.data.kind === "SIMULATION" && !demo)) return null;
  return parsed.data;
}

export function ifraRecord(result: IfraResult, demoContinuation?: IfraResult["demoContinuation"]) {
  return {
    category: result.category, status: result.status, ruleSetVersion: result.ruleSetVersion,
    report: { ...result, ...(demoContinuation ? { demoContinuation } : {}) } as Prisma.InputJsonValue,
  };
}
