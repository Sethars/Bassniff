import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "./db";
import { activeDraftProvider, draftBrief, GeminiDraftError } from "./brief-drafting";
import { hasBriefAnswers } from "./brief-answers";
import { allowIfraDemoReview, canContinueIfra, makeIfraScreen, type IfraBasis, type IfraResult } from "./ifra";
import { ifraRecord, loadIfraRules } from "./ifra-store";
import { issuePerfumerInvite } from "./accounts";
import { Actor, HttpError, invalid, missing, needOwner, projectsFor } from "./access";
import { aromaLoss, assessFormula, briefSchema, briefSource, draftLocalBrief, matchesBriefSource, proposeFormulas, type Palette } from "./models";
import { lockSession, newToken, sameAllocationEvidence, sessionSummary, testingInclude, tokenHash } from "./testing";

const text = (max: number) => z.string().trim().min(1).max(max);
const id = text(100);
const positive = (max: number) => z.number().int().min(1).max(max);
const money = z.number().nonnegative().max(999999999).multipleOf(0.01, "Gunakan paling banyak dua angka desimal untuk biaya.");
const stock = z.number().nonnegative().max(999999999).multipleOf(0.001, "Gunakan paling banyak tiga angka desimal untuk stok.");
const notes = z.string().trim().max(1600);
const paletteSchema = z.array(z.object({ materialId: id, maxBps: positive(10000) })).max(32);
const projectSchema = z.object({ name: text(100), concept: text(1000), segment: text(250), priorities: text(300),
  budget: money.positive(), bottleGrams: positive(10000), batchGrams: positive(1000000), palette: paletteSchema,
  perfumerId: id.optional(), ifraBasis: z.enum(["FINISHED", "CONCENTRATE"]).nullable().optional(),
  ifraDilutionBps: positive(10000).nullable().optional(),
}).refine(x => x.batchGrams >= x.bottleGrams, "Berat batch minimal sebesar satu botol.")
  .refine(x => !x.ifraDilutionBps || x.ifraBasis === "CONCENTRATE", "Rasio konsentrat hanya dipakai pada basis konsentrat.");
const materialSchema = z.object({ name: text(100), family: text(70), pricePerKg: money, stockGrams: stock, maxBps: positive(10000),
  tags: z.array(text(40)).max(12) });
const formulaInclude = { ingredients: { include: { material: { select: { name: true } } } },
  ifraChecks: { orderBy: [{ createdAt: "desc" }, { id: "desc" }] },
  evaluations: { orderBy: { createdAt: "desc" } }, brief: { select: { profile: true, version: true } } } satisfies Prisma.FormulaVersionInclude;
const projectInclude = {
  briefs: { orderBy: { version: "desc" } },
  palette: { include: { material: true } },
  formulas: { include: formulaInclude, orderBy: { createdAt: "asc" } },
  assignments: { include: { user: { select: { id: true, name: true } } } },
  sessions: { include: testingInclude, orderBy: { createdAt: "desc" } },
} satisfies Prisma.ProjectInclude;
type Tx = Prisma.TransactionClient;

function demoIfraReviewAllowed(user: Actor) {
  return allowIfraDemoReview(user.demo, process.env.DEMO_MODE, process.env.IFRA_DEMO_ALLOW_REVIEW);
}

export async function staffData(user: Actor, projectId?: string) {
  const projects = await db.project.findMany({ where: projectsFor(user), orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    select: { id: true, name: true, segment: true } });
  const selected = projectId ?? projects[0]?.id;
  const project = selected ? await db.project.findFirst({ where: { ...projectsFor(user), id: selected }, include: projectInclude }) : null;
  if (projectId && !project) missing();
  const [catalog, perfumers] = user.role === "OWNER" ? await Promise.all([
    db.material.findMany({ where: { workspaceId: user.workspaceId }, orderBy: { name: "asc" } }),
    db.workspaceMembership.findMany({ where: { workspaceId: user.workspaceId, role: "PERFUMER" },
      select: { user: { select: { id: true, name: true } } }, orderBy: { user: { name: "asc" } } }),
  ]) : [[], []];
  const activeIfra = await loadIfraRules(user.demo);
  return { user, projects, activeIfraVersion: activeIfra?.version ?? null, draftProvider: activeDraftProvider(), project: project ? {
    ...project, demoIfraReviewAllowed: demoIfraReviewAllowed(user),
    briefNeedsUpdate: Boolean(project.briefs[0] && !matchesBriefSource(project.briefs[0].source, project)),
    sessions: project.sessions.map(sessionSummary),
  } : null, catalog, perfumers };
}

async function scopedProject(tx: Tx, user: Actor, projectId: string) {
  const gate = await tx.project.findFirst({ where: { ...projectsFor(user), id: projectId }, select: { id: true } });
  if (!gate) return missing();
  await tx.$queryRaw`SELECT id FROM projects WHERE id = ${projectId} FOR UPDATE`;
  const project = await tx.project.findFirst({ where: { ...projectsFor(user), id: projectId },
    include: { palette: { include: { material: true } }, briefs: { orderBy: { version: "desc" } } } });
  if (!project) return missing();
  return project;
}
type ScopedProject = Awaited<ReturnType<typeof scopedProject>>;

function formulaContext(project: ScopedProject) {
  const palette: Palette[] = project.palette.map(({ material, maxBps }) => ({
    ...material, maxBps: Math.min(maxBps, material.maxBps), tags: z.array(z.string()).parse(material.tags),
  })).sort((a,b) => a.id.localeCompare(b.id));
  return { palette, budget: project.budget, bottleGrams: project.bottleGrams, batchGrams: project.batchGrams };
}
function formulaIfraBasis(row: IfraBasis) {
  return { ifraBasis: row.ifraBasis, ifraDilutionBps: row.ifraDilutionBps };
}
async function checkExistingFormula(tx: Tx, user: Actor, formula: IfraBasis & { ingredients: { materialId: string; bps: number }[] }) {
  const rules = await loadIfraRules(user.demo, tx);
  const materials = await tx.material.findMany({ where: { workspaceId: user.workspaceId, id: { in: formula.ingredients.map(i => i.materialId) } },
    select: { id: true, name: true, ifraProfile: true } });
  return makeIfraScreen(rules, materials, formula)(formula.ingredients);
}
function requireIfraPass(report: IfraResult, user: Actor) {
  if (canContinueIfra(report.status, demoIfraReviewAllowed(user))) return;
  const reason = report.violations[0] ?? report.issues[0] ?? "Pemetaan IFRA belum lengkap.";
  invalid("Skrining awal IFRA menahan formula ini. " + reason);
}

function operationIfraRecord(report: IfraResult, user: Actor, action: string) {
  requireIfraPass(report, user);
  return ifraRecord(report, report.status === "REVIEW"
    ? { actorId: user.userId, action, recordedAt: new Date().toISOString() } : undefined);
}
async function validPalette(tx: Tx, user: Actor, palette: z.infer<typeof paletteSchema>) {
  const materials = await tx.material.findMany({ where: { workspaceId: user.workspaceId, id: { in: palette.map(p => p.materialId) } } });
  if (materials.length !== palette.length || palette.some(p => !materials.some(m => m.id === p.materialId && p.maxBps <= m.maxBps))) {
    invalid("Palet berisi bahan duplikat, bahan di luar katalog, atau batas di atas batas katalog.");
  }
}
async function validPerfumer(tx: Tx, user: Actor, userId: string) {
  if (!await tx.workspaceMembership.findFirst({ where: { userId, workspaceId: user.workspaceId, role: "PERFUMER" } })) missing("Perfumer tidak tersedia pada workspace ini.");
}
async function scopedSession(tx: Tx, user: Actor, sessionId: string) {
  const base = { id: sessionId, project: projectsFor(user) };
  if (!await tx.testSession.findFirst({ where: base, select: { id: true } })) return missing();
  await lockSession(tx, sessionId);
  const session = await tx.testSession.findFirst({ where: base, include: testingInclude });
  if (!session) return missing();
  return session;
}
const pairEdits = z.array(z.object({ sampleAId: id, sampleBId: id, quota: positive(100) })).min(1).max(28);
function applyEdits(input: z.infer<typeof pairEdits>, sampleIds: string[], remaining: number) {
  const pairs = input.map(p => {
    const [sampleAId, sampleBId] = [p.sampleAId, p.sampleBId].sort();
    if (sampleAId === sampleBId || !sampleIds.includes(sampleAId) || !sampleIds.includes(sampleBId)) invalid("Pasangan harus terdiri dari dua kode dalam sesi ini.");
    return { sampleAId, sampleBId, quota: p.quota };
  });
  if (new Set(pairs.map(p => p.sampleAId + ":" + p.sampleBId)).size !== pairs.length) invalid("Pasangan yang sama muncul lebih dari sekali.");
  if (pairs.reduce((sum, p) => sum + p.quota, 0) > remaining) invalid("Alokasi melebihi sisa kuota sesi.");
  return pairs;
}

export async function staffAction(user: Actor, action: string, payload: unknown): Promise<unknown> {
  if (action === "mix" && user.role !== "PERFUMER") {
    throw new HttpError(403, "Peracikan dicatat oleh Perfumer yang ditugaskan.");
  }
  if (["session", "sample", "invite", "initial-round", "recommend", "approve-allocation", "defer-allocation"].includes(action)) {
    needOwner(user);
  }
  if (action === "draft-brief") {
    const { projectId, mode } = z.object({ projectId: id, mode: z.enum(["auto", "local"]).default("auto") }).parse(payload);
    const project = await db.project.findFirst({ where: { ...projectsFor(user), id: projectId } });
    if (!project) return missing();
    let drafted;
    try { drafted = await draftBrief(briefSource(project), mode); }
    catch (error) {
      if (error instanceof GeminiDraftError) throw new HttpError(502, error.message, "GEMINI_DRAFT_FAILED");
      throw error;
    }
    return db.$transaction(async tx => {
      const latest = await scopedProject(tx, user, projectId);
      if (latest.concept !== project.concept || latest.segment !== project.segment || latest.priorities !== project.priorities) throw new HttpError(409, "Konsep berubah. Susun draf kembali.");
      return tx.briefVersion.create({ data: { projectId, version: (latest.briefs[0]?.version ?? 0) + 1, source: briefSource(latest), ...drafted } });
    });
  }
  return db.$transaction(async tx => {
    switch (action) {
      case "invite-perfumer": {
        needOwner(user);
        return issuePerfumerInvite(tx, user.workspaceId, payload);
      }
      case "workspace": {
        needOwner(user);
        const { name } = z.object({ name: text(100) }).parse(payload);
        return tx.workspace.update({ where: { id: user.workspaceId }, data: { name } });
      }
      case "material": {
        needOwner(user);
        const { materialId, ...input } = materialSchema.extend({ materialId: id.optional() }).parse(payload);
        if (!materialId) return tx.material.create({ data: { ...input, workspaceId: user.workspaceId } });
        const before = await tx.material.findFirst({ where: { id: materialId, workspaceId: user.workspaceId }, select: { name: true, family: true } });
        if (!before) return missing();
        const result = await tx.material.updateMany({ where: { id: materialId, workspaceId: user.workspaceId }, data: {
          ...input, ...(before.name !== input.name || before.family !== input.family ? { ifraProfile: Prisma.DbNull } : {}),
        } });
        if (!result.count) return missing();
        return result;
      }
      case "project":
      case "project-update": {
        needOwner(user);
        const { palette, perfumerId, ...input } = projectSchema.parse(payload);
        const { marketProfile } = z.object({marketProfile:text(300).optional()}).parse(payload);
        if (!palette.length && !(action==="project" && marketProfile)) return invalid("Tambahkan palet bahan.");
        if (input.ifraBasis !== undefined) input.ifraDilutionBps = input.ifraDilutionBps ?? null;
        await validPalette(tx, user, palette);
        if (perfumerId) await validPerfumer(tx, user, perfumerId);
        if (action === "project") {
          const seed = marketProfile ? draftLocalBrief(input.concept,input.segment,input.priorities).profile : undefined;
          const names = marketProfile?.split(/[;,|]/).map(v=>v.trim().slice(0,40)).filter(Boolean) ?? [];
          const attributes = seed ? [...new Map([...names.map(name=>({name,target:5,priority:2})),...seed.attributes]
            .map(a=>[a.name.toLowerCase(),a])).values()].slice(0,8) : [];
          return tx.project.create({ data: { ...input, workspaceId: user.workspaceId,
            ...(palette.length ? {palette:{createMany:{data:palette}}} : {}),
            ...(perfumerId ? {assignments:{create:{userId:perfumerId}}} : {}),
            ...(seed ? {briefs:{create:{version:1,source:briefSource(input),method:"Ide pasar · perlu ditinjau",
              profile:briefSchema.parse({...seed,attributes})}}} : {}),
          } });
        }
        const { projectId } = z.object({ projectId: id }).parse(payload);
        const project = await scopedProject(tx, user, projectId);
        await tx.projectMaterial.deleteMany({ where: { projectId: project.id } });
        return tx.project.update({ where: { id: project.id }, data: { ...input, palette: { createMany: { data: palette } } } });
      }
      case "assign": {
        needOwner(user);
        const { projectId, userId, active } = z.object({ projectId: id, userId: id, active: z.boolean() }).parse(payload);
        await scopedProject(tx, user, projectId);
        await validPerfumer(tx, user, userId);
        if (!active) return tx.projectAssignment.deleteMany({ where: { projectId, userId } });
        return tx.projectAssignment.upsert({ where: { projectId_userId: { projectId, userId } }, update: {}, create: { projectId, userId } });
      }
      case "restore-brief": {
        const { projectId, briefId, activeBriefId } = z.object({ projectId: id, briefId: id, activeBriefId: id }).parse(payload);
        const project = await scopedProject(tx, user, projectId);
        const current = project.briefs[0];
        if (!current || current.id !== activeBriefId) throw new HttpError(409, "Brief aktif berubah. Muat ulang riwayat sebelum memulihkan draf.");
        const previous = project.briefs.find(brief => brief.id === briefId);
        if (!previous) return missing("Versi brief tidak ditemukan pada proyek ini.");
        if (previous.id === current.id) return invalid("Versi ini sudah menjadi brief aktif.");
        return tx.briefVersion.create({ data: { projectId, version: current.version + 1,
          profile: briefSchema.parse(previous.profile), source: previous.source as Prisma.InputJsonValue,
          method: `Pemulihan v${previous.version} · ${previous.method}` } });
      }
      case "answer-brief":
      case "edit-brief":
      case "review-brief":
      case "approve-brief": {
        const { projectId, briefId } = z.object({ projectId: id, briefId: id }).parse(payload);
        const project = await scopedProject(tx, user, projectId);
        const brief = project.briefs[0];
        if (!brief || brief.id !== briefId) return missing("Versi brief aktif tidak ditemukan.");
        if (action === "answer-brief") {
          const { answers } = z.object({ answers: z.array(text(1600)).max(8) }).parse(payload);
          const stored = briefSchema.parse(brief.profile);
          if (!stored.questions.length) return invalid("Brief ini tidak memiliki pertanyaan klarifikasi.");
          if (answers.length !== stored.questions.length) return invalid("Isi jawaban untuk semua pertanyaan klarifikasi.");
          const profile = briefSchema.parse({ ...stored, answers });
          return tx.briefVersion.create({ data: { projectId, profile, source: brief.source as Prisma.InputJsonValue,
            version: brief.version + 1, method: `Jawaban klarifikasi · v${brief.version}` } });
        }
        if (action === "edit-brief") {
          const { profile } = z.object({ profile: briefSchema }).parse(payload);
          return tx.briefVersion.create({ data: { projectId, profile, source: briefSource(project), version: brief.version + 1, method: "Koreksi staf" } });
        }
        if (!matchesBriefSource(brief.source, project)) {
          throw new HttpError(409, "Konsep, segmen, atau prioritas proyek berubah. Simpan versi brief baru untuk ditinjau.");
        }
        if (brief.approvedAt) throw new HttpError(409, "Brief sudah disetujui.");
        if (action === "approve-brief") {
          needOwner(user);
          if (!hasBriefAnswers(briefSchema.parse(brief.profile))) invalid("Lengkapi dan simpan semua jawaban pertanyaan sebelum menyetujui brief.");
          if (!brief.reviewedAt) invalid("Perfumer perlu meninjau brief terlebih dahulu.");
          const now = new Date();
          return tx.briefVersion.update({ where: { id: brief.id }, data: { approvedAt: now, ownerReviewedAt: now, ownerReviewedBy: user.userId } });
        }
        if (user.role !== "PERFUMER") throw new HttpError(403, "Tinjauan ini dilakukan oleh Perfumer.");
        if (!hasBriefAnswers(briefSchema.parse(brief.profile))) invalid("Lengkapi dan simpan semua jawaban pertanyaan sebelum meninjau brief.");
        return tx.briefVersion.update({ where: { id: brief.id }, data: { reviewedAt: new Date(), reviewedBy: user.userId } });
      }
      case "propose-formulas": {
        const { projectId } = z.object({ projectId: id }).parse(payload);
        const project = await scopedProject(tx, user, projectId);
        const brief = project.briefs[0];
        if (!brief?.approvedAt) return invalid("Setujui brief aktif sebelum mengusulkan kandidat.");
        if (!hasBriefAnswers(briefSchema.parse(brief.profile))) return invalid("Lengkapi jawaban pertanyaan dan setujui versi brief baru sebelum mengusulkan kandidat.");
        if (!matchesBriefSource(brief.source, project)) return invalid("Brief perlu diperbarui agar sesuai dengan konsep, segmen, dan prioritas terbaru.");
        const existing = await tx.formulaVersion.findMany({ where: { projectId }, include: formulaInclude });
        const evidence = await tx.testSession.findMany({ where: { projectId }, include: testingInclude });
        const panel = new Map<string, { points: number; count: number }>();
        for (const session of evidence) {
          const summary = sessionSummary(session);
          for (const sample of summary.samples) {
            const result = summary.observed[sample.id], entry = panel.get(sample.formula.id) ?? { points: 0, count: 0 };
            entry.points += result.wins + result.ties / 2;
            entry.count += result.wins + result.losses + result.ties;
            panel.set(sample.formula.id, entry);
          }
        }
        const fits = new Set(formulaContext(project).palette.map(x => x.id));
        const observations = existing.flatMap(f => {
          const composition = f.ingredients.map(({ materialId, bps }) => ({ materialId, bps }));
          if (f.briefId !== brief.id || !f.evaluations.length || composition.some(x => !fits.has(x.materialId))) return [];
          const result = panel.get(f.id);
          return [{ composition, loss: f.evaluations.reduce((sum, e) => sum + e.loss, 0) / f.evaluations.length,
            preference: result?.count ? (1 + result.points) / (2 + result.count) : undefined }];
        });
        const context = formulaContext(project);
        const rules = await loadIfraRules(user.demo, tx);
        const screen = makeIfraScreen(rules, project.palette.map(p => p.material), project);
        const counts = { PASS: 0, REVIEW: 0, REJECT: 0 };
        const reviewReasons = new Set<string>();
        const rejectReasons = new Set<string>();
        const rejectSources = new Map<string, { id: string; name: string; source: string }>();
        const proposals = domain(() => proposeFormulas(context, briefSchema.parse(brief.profile), observations, existing.map(f => f.ingredients), composition => {
          const report = screen(composition);
          counts[report.status]++;
          for (const reason of report.issues) if (reviewReasons.size < 10) reviewReasons.add(reason);
          if (report.violations.length && rejectReasons.size < 6) rejectReasons.add(report.violations.join(" "));
          for (const { rule, status } of report.checks) {
            if (status === "REJECT" && rule.source) rejectSources.set(rule.id, { id: rule.id, name: rule.name, source: rule.source });
          }
          return report.status;
        }));
        await tx.project.update({ where: { id: projectId }, data: { ifraProposalReport: {
          version: rules?.version ?? null, kind: rules?.kind ?? null, counts,
          review: [...reviewReasons], rejected: [...rejectReasons], rejectSources: [...rejectSources.values()],
        } } });
        const labels = new Set(existing.map(f => f.label));
        let counter = 1;
        const created = [];
        for (const proposal of proposals) {
          while (labels.has("Kandidat " + String(counter).padStart(2, "0"))) counter++;
          const label = "Kandidat " + String(counter++).padStart(2, "0");
          created.push(await tx.formulaVersion.create({ data: { projectId, briefId: brief.id, label, version: 1,
            costPerBottle: proposal.costPerBottle, batchCost: proposal.batchCost, batchGrams: project.batchGrams, bottleGrams: project.bottleGrams, method: proposal.method,
            rationale: proposal.rationale, ...formulaIfraBasis(project), ifraChecks: { create: ifraRecord(screen(proposal.composition)) }, ingredients: { createMany: { data: proposal.composition } } } }));
        }
        return created;
      }
      case "screen-ifra":
      case "revise":
      case "mix":
      case "evaluate":
      case "final": {
        const { projectId, formulaId } = z.object({ projectId: id, formulaId: id }).parse(payload);
        if (action === "final") needOwner(user);
        if (action === "evaluate" && user.role !== "PERFUMER") throw new HttpError(403, "Evaluasi sensorik dicatat oleh Perfumer.");
        const project = await scopedProject(tx, user, projectId);
        const formula = await tx.formulaVersion.findFirst({ where: { id: formulaId, projectId }, include: formulaInclude });
        if (!formula) return missing();
        if (action === "screen-ifra") {
          const report = await checkExistingFormula(tx, user, formula);
          return tx.ifraScreening.create({ data: { formulaId, ...ifraRecord(report) } });
        }
        if (action === "final") {
          const report = await checkExistingFormula(tx, user, formula);
          requireIfraPass(report, user);
          if (!formula.mixedAt || !formula.evaluations.length) invalid("Formula akhir harus diracik dan dievaluasi terlebih dahulu.");
          await tx.ifraScreening.create({ data: { formulaId, ...operationIfraRecord(report, user, action) } });
          return tx.project.update({ where: { id: projectId }, data: { finalId: formulaId } });
        }
        if (action === "revise") {
          const { composition, note } = z.object({ composition: z.array(z.object({ materialId: id, bps: positive(10000) })).max(32), note: notes }).parse(payload);
          const approved = project.briefs[0];
          if (!approved?.approvedAt) return invalid("Setujui brief aktif sebelum menyimpan revisi.");
          if (!hasBriefAnswers(briefSchema.parse(approved.profile))) return invalid("Lengkapi jawaban pertanyaan dan setujui versi brief baru sebelum menyimpan revisi.");
          if (!matchesBriefSource(approved.source, project)) return invalid("Perbarui dan setujui brief sebelum menyimpan revisi.");
          const cost = domain(() => assessFormula(composition, formulaContext(project)));
          const rules = await loadIfraRules(user.demo, tx);
          const report = makeIfraScreen(rules, project.palette.map(p => p.material), project)(composition);
          if (report.status === "REJECT") requireIfraPass(report, user);
          const maximum = await tx.formulaVersion.aggregate({ where: { projectId, label: formula.label }, _max: { version: true } });
          return tx.formulaVersion.create({ data: { ...cost, projectId, batchGrams: project.batchGrams, bottleGrams: project.bottleGrams, briefId: approved.id, label: formula.label,
            version: (maximum._max.version ?? 0) + 1, parentId: formula.id, method: "Revisi staf",
            rationale: { reason: note || "Penyesuaian komposisi oleh staf.", parentVersion: formula.version },
            ...formulaIfraBasis(project), ifraChecks: { create: ifraRecord(report) },
            ingredients: { createMany: { data: composition } } } });
        }
        if (action === "mix") {
          if (formula.mixedAt) return { mixedAt: formula.mixedAt };
          const report = await checkExistingFormula(tx, user, formula);
          requireIfraPass(report, user);
          const context = { ...formulaContext(project), batchGrams: formula.batchGrams, bottleGrams: formula.bottleGrams };
          domain(() => assessFormula(formula.ingredients, context));
          for (const ingredient of [...formula.ingredients].sort((a,b) => a.materialId.localeCompare(b.materialId))) {
            const grams = new Prisma.Decimal(ingredient.bps).mul(formula.batchGrams).div(10000).toDecimalPlaces(3, Prisma.Decimal.ROUND_UP);
            const updated = await tx.material.updateMany({
              where: { id: ingredient.materialId, workspaceId: user.workspaceId, maxBps: { gte: ingredient.bps }, stockGrams: { gte: grams } },
              data: { stockGrams: { decrement: grams } },
            });
            if (!updated.count) invalid("Stok atau batas bahan berubah. Periksa palet sebelum meracik.");
          }
          return tx.formulaVersion.update({ where: { id: formula.id }, data: { mixedAt: new Date(), ifraChecks: { create: operationIfraRecord(report, user, action) } } });
        }
        if (!formula.mixedAt) invalid("Tandai formula sebagai diracik sebelum mengisi evaluasi.");
        const { scores, note } = z.object({ scores: z.record(z.string(), z.number()), note: notes }).parse(payload);
        const loss = domain(() => aromaLoss(briefSchema.parse(formula.brief.profile), scores));
        return tx.sensoryEvaluation.create({ data: { formulaId, evaluatorId: user.userId, scores, notes: note, loss } });
      }
      case "session": {
        const { projectId, title, budget } = z.object({ projectId: id, title: text(110), budget: positive(400) }).parse(payload);
        await scopedProject(tx, user, projectId);
        return tx.testSession.create({ data: { projectId, title, budget, demo: demoIfraReviewAllowed(user) } });
      }
      case "sample": {
        const { sessionId, formulaId, code } = z.object({ sessionId: id, formulaId: id, code: z.string().regex(/^\d{3}$/).optional() }).parse(payload);
        const session = await scopedSession(tx, user, sessionId);
        const formula = await tx.formulaVersion.findFirst({ where: { id: formulaId, projectId: session.projectId, mixedAt: { not: null } }, include: { ingredients: true } });
        if (!formula) return missing("Pilih formula yang sudah diracik untuk proyek ini.");
        const report = await checkExistingFormula(tx, user, formula);
        requireIfraPass(report, user);
        await tx.ifraScreening.create({ data: { formulaId, ...operationIfraRecord(report, user, action) } });
        if (session.samples.length >= 12) invalid("Sesi ini sudah berisi 12 kode sampel.");
        const available = Array.from({ length: 900 }, (_, i) => String(i + 100)).filter(c => !session.samples.some(s => s.code === c));
        const { randomInt } = await import("node:crypto");
        return tx.physicalSample.create({ data: { sessionId, formulaId, code: code ?? available[randomInt(available.length)] } });
      }
      case "invite": {
        const { sessionId, limit } = z.object({ sessionId: id, limit: positive(20) }).parse(payload);
        const session = await scopedSession(tx, user, sessionId);
        if (!session.rounds.length) invalid("Jadwalkan putaran pertama sebelum membuat undangan.");
        const token = newToken();
        await tx.testerInvite.create({ data: { sessionId, limit, tokenHash: tokenHash(token), expiresAt: new Date(Date.now() + 7 * 86400000) } });
        return { path: "/tester/join/" + token };
      }
      case "initial-round":
      case "recommend":
      case "approve-allocation":
      case "defer-allocation": {
        const { sessionId } = z.object({ sessionId: id }).parse(payload);
        const session = await scopedSession(tx, user, sessionId);
        const summary = sessionSummary(session);
        if (action === "recommend") {
          if (!summary.suggestion.length) invalid("Butuh minimal dua sampel dan kuota yang belum dialokasikan.");
          return tx.allocationRecommendation.create({ data: { sessionId, method: "Bradley–Terry + cakupan v1",
            input: { responses: summary.responses, valid: summary.valid, ties: summary.ties, abstained: summary.abstained,
              committed: summary.committed, remaining: summary.remaining, sampleIds: summary.samples.map(s => s.id), ratings: summary.ratings, observed: summary.observed },
            proposed: summary.suggestion } });
        }
        if (action === "initial-round") {
          if (session.rounds.length) throw new HttpError(409, "Putaran pertama sudah ada.");
          if (!summary.suggestion.length) invalid("Tambahkan dua kode sampel sebelum menjadwalkan putaran.");
          const { pairs } = z.object({ pairs: pairEdits.optional() }).parse(payload);
          const plan = applyEdits(pairs ?? summary.suggestion, session.samples.map(s => s.id), summary.remaining);
          return tx.testRound.create({ data: { sessionId, number: 1, pairs: { createMany: { data: plan } } } });
        }
        needOwner(user);
        const { recommendationId, pairs } = z.object({ recommendationId: id, pairs: pairEdits.optional() }).parse(payload);
        const entry = await tx.allocationRecommendation.findFirst({ where: { id: recommendationId, sessionId, state: "PENDING" } });
        if (!entry) return missing("Saran aktif tidak ditemukan.");
        if (action === "defer-allocation") return tx.allocationRecommendation.update({ where: { id: entry.id }, data: { state: "DEFERRED" } });
        if (!sameAllocationEvidence(entry.input, summary)) {
          throw new HttpError(409, "Respons, kuota, atau daftar sampel berubah. Simpan saran terbaru sebelum menyetujui.");
        }
        const plan = applyEdits(pairs ?? pairEdits.parse(entry.proposed), session.samples.map(s => s.id), summary.remaining);
        await tx.allocationRecommendation.update({ where: { id: entry.id }, data: { state: "APPROVED", applied: plan } });
        return tx.testRound.create({ data: { sessionId, recommendationId: entry.id, number: (session.rounds.at(-1)?.number ?? 0) + 1,
          pairs: { createMany: { data: plan } } } });
      }
      default: return missing();
    }
  }, { timeout: 15000 });
}

function domain<T>(operation: () => T): T {
  try { return operation(); }
  catch (error) { return invalid(error instanceof Error ? error.message : "Periksa input."); }
}
