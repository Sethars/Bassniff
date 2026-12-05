import { randomBytes, randomInt, createHash } from "node:crypto";
import { Prisma, Choice } from "@prisma/client";
import { z } from "zod";
import { db } from "./db";
import { allocate, preferences } from "./models";
import { HttpError, missing } from "./access";

export function tokenHash(token: string) { return createHash("sha256").update(token).digest("hex"); }
export function newToken() { return randomBytes(32).toString("base64url"); }
type Tx = Prisma.TransactionClient;

export async function lockSession(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT id FROM test_sessions WHERE id = ${id} FOR UPDATE`;
}
export const testingInclude = {
  samples: { include: { formula: { select: { id: true, label: true, version: true } } }, orderBy: { code: "asc" } },
  rounds: {
    include: { pairs: { include: { assignments: { select: {
      firstId: true, secondId: true, response: { select: { choice: true } }, invite: { select: { expiresAt: true,
        assignments: { where: { response: { is: { choice: "ABSTAIN" } } }, take: 1, select: { id: true } },
      } },
    } } } } },
    orderBy: { number: "asc" },
  },
  recommendations: { orderBy: { createdAt: "desc" }, take: 8 },
  _count: { select: { invites: true } },
} satisfies Prisma.TestSessionInclude;
type Session = Prisma.TestSessionGetPayload<{ include: typeof testingInclude }>;

type Evidence = { responses: number; committed: number; samples: { id: string }[] };
const evidenceSchema = z.object({ responses: z.number(), committed: z.number(), sampleIds: z.array(z.string()) });
export function sameAllocationEvidence(input: unknown, evidence: Evidence) {
  const prior = evidenceSchema.safeParse(input);
  return prior.success && prior.data.responses === evidence.responses && prior.data.committed === evidence.committed
    && prior.data.sampleIds.length === evidence.samples.length
    && evidence.samples.every(s => prior.data.sampleIds.includes(s.id));
}

export function sessionSummary(session: Session) {
  const pairs = session.rounds.flatMap(r => r.pairs);
  const responses = pairs.flatMap(p => p.assignments.flatMap(a =>
    a.response ? [{ firstId: a.firstId, secondId: a.secondId, choice: a.response.choice }] : []));
  const model = preferences(session.samples.map(s => s.id), responses);
  const committed = pairs.reduce((sum, p) => sum + p.quota, 0);
  const remaining = session.budget - committed;
  const awaiting = pairs.map(p => ({
    sampleAId: p.sampleAId, sampleBId: p.sampleBId, quota: p.quota - p.assignments.filter(a => a.response).length,
  }));
  const now = new Date();
  const reservedCount = (pair: typeof pairs[number]) => pair.assignments.filter(a => a.response ||
    (a.invite.expiresAt > now && !a.invite.assignments.length)).length;
  const available = pairs.reduce((sum, pair) => sum + Math.max(0, pair.quota - reservedCount(pair)), 0);
  const latest = session.recommendations[0];
  const recommendation = latest ? {
    ...latest,
    stale: latest.state === "PENDING" && !sameAllocationEvidence(latest.input, { responses: responses.length, committed, samples: session.samples }),
  } : null;
  const suggestion = allocate(session.samples.map(s => s.id), responses, Math.max(0, Math.min(remaining, 8)), awaiting);
  return { id: session.id, title: session.title, demo: session.demo, budget: session.budget,
    responses: responses.length, ...model, remaining, committed, available, awaiting: committed - responses.length, suggestion,
    samples: session.samples, invitations: session._count.invites, recommendation,
    rounds: session.rounds.map(r => ({ number: r.number, recommendationId: r.recommendationId, pairs: r.pairs.map(p => ({
      sampleAId: p.sampleAId, sampleBId: p.sampleBId, quota: p.quota,
      assigned: reservedCount(p), answered: p.assignments.filter(a => a.response).length,
    })) })),
  };
}
async function findInvite(tx: Tx, token: string) {
  if (!/^[\w-]{30,100}$/.test(token)) return missing("Undangan tidak berlaku.");
  const entry = await tx.testerInvite.findFirst({
    where: { tokenHash: tokenHash(token), expiresAt: { gt: new Date() } },
    select: { id: true, sessionId: true, limit: true, expiresAt: true },
  });
  if (!entry) return missing("Undangan tidak berlaku atau sudah kedaluwarsa.");
  return entry;
}
type Invite = Awaited<ReturnType<typeof findInvite>>;
async function lockInviteSession(tx: Tx, invite: Invite) {
  await lockSession(tx, invite.sessionId);
  if (invite.expiresAt <= new Date()) return missing("Undangan tidak berlaku atau sudah kedaluwarsa.");
}
const blindPair = { id: true, first: { select: { code: true } }, second: { select: { code: true } } } as const;

async function nextPair(tx: Tx, invite: Invite) {
  const completed = await tx.pairAssignment.count({ where: { inviteId: invite.id, response: { isNot: null } } });
  const progress = { completed, total: invite.limit };
  if (await stoppedInvite(tx, invite)) return { status: "ineligible" as const, progress };
  if (completed >= invite.limit) return { status: "complete" as const, progress };
  let pair = await tx.pairAssignment.findFirst({ where: { inviteId: invite.id, response: null }, select: blindPair });
  if (!pair) {
    const now = new Date();
    // Expired or stopped invitations keep their history without holding unanswered slots.
    const plans = await tx.roundPair.findMany({
      where: { round: { sessionId: invite.sessionId }, assignments: { none: { inviteId: invite.id } } },
      orderBy: [{ round: { number: "asc" } }, { id: "asc" }],
      select: { id: true, roundId: true, sampleAId: true, sampleBId: true, quota: true, _count: { select: { assignments: { where: { OR: [{ response: { isNot: null } }, { invite: {
        expiresAt: { gt: now }, assignments: { none: { response: { is: { choice: "ABSTAIN" } } } },
      } }] } } } } },
    });
    const plan = plans.find(p => p._count.assignments < p.quota);
    if (!plan) return { status: "waiting" as const, progress };
    const reverse = randomInt(2) === 1;
    pair = await tx.pairAssignment.create({ data: { inviteId: invite.id, roundId: plan.roundId, pairId: plan.id,
      firstId: reverse ? plan.sampleBId : plan.sampleAId, secondId: reverse ? plan.sampleAId : plan.sampleBId }, select: blindPair });
  }
  return { status: "pair" as const, progress, pair: { id: pair.id, firstCode: pair.first.code, secondCode: pair.second.code } };
}
async function stoppedInvite(tx: Tx, invite: Invite) {
  return Boolean(await tx.testResponse.findFirst({
    where: { assignment: { inviteId: invite.id }, choice: "ABSTAIN" }, select: { id: true },
  }));
}
export async function testerNext(token: string) {
  return db.$transaction(async tx => {
    const invite = await findInvite(tx, token);
    await lockInviteSession(tx, invite);
    return nextPair(tx, invite);
  });
}
export async function respond(token: string, assignmentId: string, choice: Choice) {
  return db.$transaction(async tx => {
    const invite = await findInvite(tx, token);
    await lockInviteSession(tx, invite);
    const assignment = await tx.pairAssignment.findFirst({
      where: { id: assignmentId, inviteId: invite.id, round: { sessionId: invite.sessionId } }, select: { response: true },
    });
    if (!assignment) return missing("Pasangan ini tidak tersedia untuk undangan Anda.");
    if (assignment.response) throw new HttpError(409, "Respons untuk pasangan ini sudah tersimpan.");
    if (await stoppedInvite(tx, invite)) throw new HttpError(409, "Sesi pengujian sudah dihentikan karena Anda memilih Tidak bisa menilai.");
    await tx.testResponse.create({ data: { assignmentId, choice } });
    return nextPair(tx, invite);
  });
}
