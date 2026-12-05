import { hashPassword } from "better-auth/crypto";
import { Prisma, Choice } from "@prisma/client";
import { db } from "../src/lib/db";
import { aromaLoss, assessFormula, type Brief } from "../src/lib/models";
import { newToken, tokenHash } from "../src/lib/testing";

const password = process.env.DEMO_PASSWORD;
const workspaceId = "demo-bassniff";
const projectId = "demo-senja";
const sessionId = "demo-panel";
const brief: Brief = {
  attributes: [
    { name: "Kesegaran", target: 8, priority: 3 }, { name: "Kesan bersih", target: 7, priority: 3 },
    { name: "Kayu", target: 4, priority: 2 }, { name: "Kehangatan", target: 5, priority: 1 },
  ],
  assumptions: ["Parfum harian untuk iklim tropis.", "Estimasi biaya mencakup bahan saja."],
  questions: ["Seberapa ringan kesan kayu yang diinginkan saat drydown?"],
  answers: ["Kayu ringan sebagai jejak dasar; kesegaran dan kesan bersih tetap dominan."],
};
const catalog = [
  { name: "Etanol parfum", family: "Pelarut", pricePerKg: 155000, stockGrams: 8500, maxBps: 9200, tags: [] },
  { name: "Akor bergamot", family: "Sitrus", pricePerKg: 940000, stockGrams: 1600, maxBps: 1800, tags: ["Kesegaran"] },
  { name: "Akor musk bersih", family: "Musk", pricePerKg: 1510000, stockGrams: 1250, maxBps: 1800, tags: ["Kesan bersih"] },
  { name: "Akor cedar", family: "Kayu", pricePerKg: 1740000, stockGrams: 880, maxBps: 1300, tags: ["Kayu"] },
  { name: "Akor amber ringan", family: "Amber", pricePerKg: 1390000, stockGrams: 640, maxBps: 1000, tags: ["Kehangatan"] },
];
async function main() {
  if (process.env.DEMO_MODE !== "true") throw new Error("Set DEMO_MODE=true to populate the local simulation.");
  if (!password || password.length < 10) throw new Error("Isi DEMO_PASSWORD lokal dengan minimal 10 karakter.");
  const hashed = await hashPassword(password);
  await db.$transaction(async tx => {
    for (const data of [
      { id: workspaceId, name: "Studio Senja", demo: true }, { id: "demo-external", name: "Studio Lain", demo: true },
    ]) await tx.workspace.upsert({ where: { id: data.id }, create: data, update: {} });
    for (const account of [
      { id: "demo-owner", name: "Nadia Pratama", email: "owner@bassniff.test", workspace: workspaceId, role: "OWNER" },
      { id: "demo-perfumer", name: "Raka Mahendra", email: "perfumer@bassniff.test", workspace: workspaceId, role: "PERFUMER" },
      { id: "demo-outsider", name: "Ayu", email: "external@bassniff.test", workspace: "demo-external", role: "OWNER" },
    ] as const) {
      await tx.user.upsert({ where: { id: account.id }, update: {}, create: { id: account.id, name: account.name, email: account.email, emailVerified: true,
        accounts: { create: { id: account.id + "-credential", accountId: account.id, providerId: "credential", password: hashed } },
        memberships: { create: { workspaceId: account.workspace, role: account.role } } } });
    }
    if (await tx.testSession.findUnique({ where: { id: sessionId } }) || await tx.briefVersion.findFirst({ where: { projectId } })) return;
    const materials = await Promise.all(catalog.map((material, i) => tx.material.upsert({
      where: { id: "demo-rd-material-" + i }, update: {}, create: { ...material, id: "demo-rd-material-" + i, workspaceId },
    })));
    const defaults = { concept: "Parfum segar dan bersih dengan nuansa kayu ringan, terinspirasi udara tropis menjelang senja.",
      segment: "Profesional muda · 22–35 tahun", priorities: "Kesegaran yang nyaman dipakai setiap hari dan kayu yang ringan.",
      budget: 22000, bottleGrams: 30, batchGrams: 200 };
    const project = await tx.project.upsert({ where: { id: projectId }, update: {},
      create: { ...defaults, id: projectId, workspaceId, ifraBasis: "FINISHED", name: "Koleksi Senja Nusantara" } });
    const body = { concept: project.concept, segment: project.segment, priorities: project.priorities,
      budget: project.budget, bottleGrams: project.bottleGrams, batchGrams: project.batchGrams };
    await tx.projectAssignment.upsert({ where: { projectId_userId: { projectId, userId: "demo-perfumer" } },
      create: { projectId, userId: "demo-perfumer" }, update: {} });
    for (const material of materials) await tx.projectMaterial.upsert({ where: { projectId_materialId: { projectId, materialId: material.id } },
      create: { projectId, materialId: material.id, maxBps: material.maxBps }, update: {} });
    for (const data of [
      { id: "demo-unassigned", workspaceId, name: "Eksplorasi Pagi", createdAt: new Date("2026-01-01") },
      { id: "demo-private", workspaceId: "demo-external", name: "Proyek Workspace Lain" },
    ]) await tx.project.upsert({ where: { id: data.id }, create: { ...body, ...data }, update: {} });
    const approved = await tx.briefVersion.create({ data: { projectId, version: 1, profile: brief, source: { concept: body.concept, segment: body.segment, priorities: body.priorities },
      method: "Aturan lokal · seed simulasi", reviewedAt: new Date(), reviewedBy: "demo-perfumer",
      approvedAt: new Date(), ownerReviewedAt: new Date(), ownerReviewedBy: "demo-owner" } });
    await tx.testSession.create({ data: { id: sessionId, projectId, title: "Panel eksplorasi aroma", budget: 30, demo: true } });
    const context = { palette: materials.map(m => ({ ...m, tags: m.tags as string[] })), budget: new Prisma.Decimal(body.budget),
      batchGrams: body.batchGrams, bottleGrams: body.bottleGrams };
    const variants = [
      { label: "Embun Sitrus", code: "418", bps: [7800, 1000, 710, 315, 175], scores: [8, 7, 3, 4], note: "Pembukaan sitrus cerah dengan jejak musk bersih. Kayu sedikit lebih ringan dari target." },
      { label: "Kayu Senja", code: "572", bps: [7690, 520, 650, 760, 380], scores: [6, 7, 6, 6], note: "Cedar muncul sejak awal. Kehangatan kuat pada drydown." },
      { label: "Angin Pesisir", code: "693", bps: [8340, 690, 615, 235, 120], scores: [8, 6, 4, 3], note: "Terasa lapang dan bersih, dengan dasar amber yang halus." },
    ];
    for (const [index, variant] of variants.entries()) {
      const composition = materials.map((m,i) => ({ materialId: m.id, bps: variant.bps[i] }));
      const cost = assessFormula(composition, context);
      const formula = await tx.formulaVersion.create({ data: { ...cost, id: "demo-formula-" + index, projectId, briefId: approved.id,
        label: variant.label, version: 1, ifraBasis: "FINISHED", batchGrams: body.batchGrams, bottleGrams: body.bottleGrams, method: "Eksplorasi awal · seed simulasi", mixedAt: new Date(),
        rationale: { reason: variant.note, observations: 0, constraints: { batchGrams: body.batchGrams, bottleGrams: body.bottleGrams, budget: Number(body.budget) } },
        ingredients: { createMany: { data: composition } } } });
      const scores = Object.fromEntries(brief.attributes.map((a,i) => [a.name, variant.scores[i]]));
      await tx.sensoryEvaluation.create({ data: { formulaId: formula.id, evaluatorId: "demo-perfumer", notes: variant.note, scores, loss: aromaLoss(brief,scores) } });
      await tx.physicalSample.create({ data: { id: "demo-sample-" + index, formulaId: formula.id, sessionId, code: variant.code } });
    }
    const round = await tx.testRound.create({ data: { sessionId, number: 1 } });
    const historical = [
      { a: 0, b: 1, budget: 7, choices: ["FIRST", "FIRST", "FIRST", "SECOND", "TIE", "ABSTAIN"] },
      { a: 0, b: 2, budget: 4, choices: ["FIRST", "FIRST", "SECOND", "TIE"] },
      { a: 1, b: 2, budget: 3, choices: ["SECOND", "FIRST", "SECOND"] },
    ] as const;
    let voter = 0;
    for (const [index, plan] of historical.entries()) {
      const a = "demo-sample-" + plan.a, b = "demo-sample-" + plan.b;
      const pair = await tx.roundPair.create({ data: { roundId: round.id, sampleAId: a, sampleBId: b, quota: plan.budget } });
      for (const [n, choice] of plan.choices.entries()) {
        const invite = await tx.testerInvite.create({ data: { sessionId, limit: 1, tokenHash: tokenHash(newToken()),
          expiresAt: new Date("2026-01-01"), id: "demo-historical-" + voter++ } });
        const flip = (n + index) % 2 === 1;
        const translated: Choice = flip && choice === "FIRST" ? "SECOND" : flip && choice === "SECOND" ? "FIRST" : choice;
        await tx.pairAssignment.create({ data: { inviteId: invite.id, pairId: pair.id, roundId: round.id,
          firstId: flip ? b : a, secondId: flip ? a : b, response: { create: { choice: translated } } } });
      }
    }

  }, { timeout: 20000 });
  console.log("Basis data simulasi Studio Senja siap.");
  console.log("Buka Tester dari halaman masuk atau buat undangan baru dari menu Pengujian. Seed ulang mempertahankan pekerjaan tersimpan.");
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => db.$disconnect());
