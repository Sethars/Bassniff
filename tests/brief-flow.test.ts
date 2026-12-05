import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import type { BriefVersion } from "@prisma/client";
import { db } from "../src/lib/db";
import { HttpError, type Actor } from "../src/lib/access";
import { briefSchema, briefSource, matchesBriefSource } from "../src/lib/models";
import { staffAction } from "../src/lib/staff";
import { requireQaDatabase } from "./helpers/qa-guard";

requireQaDatabase();

test("jawaban wajib, tinjauan per peran, dan pemulihan brief menjaga riwayat serta lingkup proyek", async t => {
  const stamp = randomUUID();
  const ownerId = "brief-owner-" + stamp;
  const perfumerId = "brief-perfumer-" + stamp;
  const workspace = await db.workspace.create({ data: { name: "Brief test " + stamp } });
  t.after(async () => {
    await db.workspace.delete({ where: { id: workspace.id } });
    await db.user.deleteMany({ where: { id: { in: [ownerId, perfumerId] } } });
    await db.$disconnect();
  });
  await db.user.createMany({ data: [ownerId, perfumerId].map(id => ({ id, name: id, email: id + "@test.invalid", emailVerified: true })) });
  const owner: Actor = { userId: ownerId, name: "Owner", workspaceId: workspace.id, workspaceName: workspace.name, demo: false, role: "OWNER" };
  const perfumer: Actor = { ...owner, userId: perfumerId, role: "PERFUMER" };
  const input = { name: "Fixture brief", concept: "Lembut", segment: "Dewasa", priorities: "Kelembutan", budget: 25000, bottleGrams: 30, batchGrams: 120 };
  const project = await db.project.create({ data: { ...input, workspaceId: workspace.id, assignments: { create: { userId: perfumerId } } } });
  const profile = briefSchema.parse({ attributes: [{ name: "Manis", target: 6, priority: 2 }, { name: "Lembut", target: 8, priority: 3 }],
    assumptions: ["Untuk sehari-hari"], questions: ["Bahan wajib?", "Ketahanan aroma?"] });
  const first = await db.briefVersion.create({ data: { projectId: project.id, version: 1, profile, source: briefSource(project), method: "Fixture" } });
  const run = (actor: Actor, action: string, payload: object) => staffAction(actor, action, { projectId: project.id, ...payload }) as Promise<BriefVersion>;
  const status = (expected: number) => (error: unknown) => error instanceof HttpError && error.status === expected;

  await assert.rejects(run(perfumer, "review-brief", { briefId: first.id }), /semua jawaban/);
  await assert.rejects(run(owner, "answer-brief", { briefId: first.id, answers: [" ", "8 jam"] }));
  await assert.rejects(run(owner, "answer-brief", { briefId: first.id, answers: ["Vanila"] }), /semua pertanyaan/);
  await assert.rejects(run(owner, "answer-brief", { briefId: first.id, answers: ["Vanila", "8 jam", "Extra"] }));
  assert.equal(await db.briefVersion.count({ where: { projectId: project.id } }), 1);
  const answered = await run(owner, "answer-brief", { briefId: first.id, answers: [" Vanila ", "8 jam"] });
  assert.equal(answered.version, 2);
  assert.deepEqual(briefSchema.parse(answered.profile).answers, ["Vanila", "8 jam"]);
  await assert.rejects(run(owner, "review-brief", { briefId: answered.id }), status(403));
  await assert.rejects(run(owner, "approve-brief", { briefId: answered.id }), /Perfumer perlu meninjau/);
  await run(perfumer, "review-brief", { briefId: answered.id });
  await assert.rejects(run(perfumer, "approve-brief", { briefId: answered.id }), status(403));
  const approved = await run(owner, "approve-brief", { briefId: answered.id });
  assert.ok(approved.approvedAt);

  const changed = await run(owner, "answer-brief", { briefId: approved.id, answers: ["Musk", "6 jam"] });
  assert.equal(changed.reviewedAt, null);
  assert.equal(changed.approvedAt, null);
  assert.ok((await db.briefVersion.findUniqueOrThrow({ where: { id: approved.id } })).approvedAt);
  const restore = { briefId: approved.id, activeBriefId: changed.id };
  await assert.rejects(run({ ...owner, workspaceId: "other-workspace" }, "restore-brief", restore), status(404));
  await assert.rejects(run({ ...perfumer, userId: ownerId }, "restore-brief", restore), status(404));
  const other = await db.project.create({ data: { ...input, workspaceId: workspace.id } });
  const foreign = await db.briefVersion.create({ data: { projectId: other.id, version: 1, source: briefSource(other), profile, method: "Other" } });
  await assert.rejects(run(owner, "restore-brief", { ...restore, briefId: foreign.id }), status(404));
  await assert.rejects(run(owner, "restore-brief", { ...restore, briefId: changed.id }), status(400));
  const restored = await run(owner, "restore-brief", restore);
  assert.equal(restored.version, 4);
  assert.deepEqual(restored.profile, approved.profile);
  assert.equal(restored.reviewedAt, null);
  assert.equal(restored.reviewedBy, null);
  assert.equal(restored.ownerReviewedAt, null);
  assert.equal(restored.approvedAt, null);
  await assert.rejects(run(owner, "restore-brief", restore), status(409));
  await assert.rejects(run(owner, "answer-brief", { briefId: changed.id, answers: ["Vanila", "6 jam"] }), status(404));

  await db.project.update({ where: { id: project.id }, data: { concept: "Konsep baru" } });
  const original = await run(owner, "restore-brief", { briefId: first.id, activeBriefId: restored.id });
  assert.equal(matchesBriefSource(original.source, { ...project, concept: "Konsep baru" }), false);
  const staleAnswer = await run(owner, "answer-brief", { briefId: original.id, answers: ["Vanila", "6 jam"] });
  assert.deepEqual(staleAnswer.source, first.source);
  await assert.rejects(run(perfumer, "review-brief", { briefId: staleAnswer.id }), status(409));

  const attempts = await Promise.allSettled([1, 2].map(() => run(owner, "restore-brief", { briefId: first.id, activeBriefId: staleAnswer.id })));
  assert.equal(attempts.filter(result => result.status === "fulfilled").length, 1);
  assert.equal(attempts.filter(result => result.status === "rejected").length, 1);
  assert.deepEqual((await db.briefVersion.findUniqueOrThrow({ where: { id: first.id } })).profile, profile);
});
