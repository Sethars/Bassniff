import { db } from "../../src/lib/db";
import { newToken, tokenHash } from "../../src/lib/testing";

export async function createTesterFixture() {
  return db.$transaction(async tx => {
    const workspace = await tx.workspace.create({ data: { name: "Tester QA sementara" } });
    const project = await tx.project.create({ data: { workspaceId: workspace.id, name: "Tester QA", concept: "Segar", segment: "Dewasa",
      priorities: "Kesegaran", budget: 25000, bottleGrams: 30, batchGrams: 120 } });
    const brief = await tx.briefVersion.create({ data: { projectId: project.id, version: 1, source: {}, method: "QA", profile: {
      attributes: [{ name: "Segar", target: 8, priority: 3 }, { name: "Bersih", target: 6, priority: 2 }], assumptions: [], questions: [],
    } } });
    const session = await tx.testSession.create({ data: { projectId: project.id, title: "Sesi Tester QA", budget: 6 } });
    const material = await tx.material.create({ data: { workspaceId: workspace.id, name: "Bahan QA", family: "Fixture",
      pricePerKg: 100000, stockGrams: 1000, maxBps: 10000, tags: [] } });
    const samples = [];
    for (const code of ["418", "572", "693"]) {
      const formula = await tx.formulaVersion.create({ data: { projectId: project.id, briefId: brief.id, label: "QA " + code, version: 1,
        costPerBottle: 5000, batchCost: 20000, bottleGrams: 30, batchGrams: 120, method: "QA", rationale: {},
        ingredients: { create: { materialId: material.id, bps: 10000 } } } });
      samples.push(await tx.physicalSample.create({ data: { formulaId: formula.id, sessionId: session.id, code } }));
    }
    const round = await tx.testRound.create({ data: { sessionId: session.id, number: 1 } });
    const pairs = [];
    for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) {
      pairs.push(await tx.roundPair.create({ data: { roundId: round.id, sampleAId: samples[a].id, sampleBId: samples[b].id, quota: 2 } }));
    }
    const tokens = [newToken(), newToken(), newToken()];
    const invites = [];
    for (const token of tokens) {
      invites.push(await tx.testerInvite.create({ data: { sessionId: session.id, tokenHash: tokenHash(token), limit: 3,
        expiresAt: new Date(Date.now() + 3600000) } }));
    }
    return { workspace, project, session, round, samples, pairs, invites, tokens };
  });
}

export async function removeTesterFixture(fixture: Awaited<ReturnType<typeof createTesterFixture>>) {
  await db.$transaction(async tx => {
    await tx.testerInvite.deleteMany({ where: { sessionId: fixture.session.id } });
    await tx.testRound.deleteMany({ where: { sessionId: fixture.session.id } });
    await tx.testSession.delete({ where: { id: fixture.session.id } });
    await tx.formulaVersion.deleteMany({ where: { projectId: fixture.project.id } });
    await tx.project.delete({ where: { id: fixture.project.id } });
    await tx.workspace.delete({ where: { id: fixture.workspace.id } });
  });
}
