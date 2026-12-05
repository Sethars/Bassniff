import { Prisma } from "@prisma/client";
import { z } from "zod";
import { randomInt } from "node:crypto";

export const briefSchema = z.object({
  attributes: z.array(z.object({
    name: z.string().trim().min(1).max(40),
    target: z.number().int().min(0).max(10),
    priority: z.number().int().min(1).max(3),
  })).min(2).max(8),
  assumptions: z.array(z.string().max(250)).max(8),
  questions: z.array(z.string().max(250)).max(8),
  answers: z.array(z.string().trim().min(1, "Jawaban wajib diisi.").max(1600)).max(8).optional(),
}).refine(b => new Set(b.attributes.map(a => a.name.toLowerCase())).size === b.attributes.length, "Atribut harus unik.")
  .refine(b => !b.answers || b.answers.length === b.questions.length, "Isi jawaban untuk semua pertanyaan klarifikasi.");
export type Brief = z.infer<typeof briefSchema>;

export type BriefSource = { concept: string; segment: string; priorities: string };
export function briefSource(project: BriefSource): BriefSource {
  return { concept: project.concept, segment: project.segment, priorities: project.priorities };
}
export function matchesBriefSource(input: unknown, project: BriefSource) {
  const parsed = z.object({ concept: z.string(), segment: z.string(), priorities: z.string() }).safeParse(input);
  return parsed.success && parsed.data.concept === project.concept
    && parsed.data.segment === project.segment && parsed.data.priorities === project.priorities;
}

const vocabulary = [
  { name: "Kesegaran", words: /segar|fresh|jeruk|citrus|hijau/iu },
  { name: "Kesan bersih", words: /bersih|clean|sabun|linen|musk/iu },
  { name: "Kayu", words: /kayu|wood|cedar|sandal/iu },
  { name: "Floral", words: /bunga|floral|mawar|jasmine/iu },
  { name: "Kehangatan", words: /hangat|warm|amber|rempah|senja/iu },
  { name: "Manis", words: /manis|sweet|vanil|gourmand/iu },
];

export function draftLocalBrief(concept: string, segment: string, priorities: string) {
  const matches = vocabulary.filter(({ words }) => words.test(concept + " " + priorities));
  const options = [...matches, ...vocabulary.filter(v => !matches.includes(v))].slice(0, Math.max(2, matches.length));
  return { method: "Draf Lokal · aturan v1", profile: briefSchema.parse({
    attributes: options.map(({ name, words }, i) => ({
      name, target: !matches.some(v => v.name === name) ? 4 : name === "Kayu" && /ringan|light/i.test(concept) ? 4 : i === 0 ? 8 : 6,
      priority: words.test(priorities) || i === 0 ? 3 : 2,
    })),
    assumptions: ["Skala intensitas 0–10 bersifat sensorik.", "Segmen " + segment.slice(0, 130) + " perlu divalidasi dengan panel."],
    questions: matches.length < 2 ? ["Atribut pendamping apa yang paling penting?"] : [],
  }) };
}

export function aromaLoss(brief: Brief, scores: Record<string, number>) {
  if (Object.keys(scores).length !== brief.attributes.length || brief.attributes.some(a => !Number.isInteger(scores[a.name]) || scores[a.name] < 0 || scores[a.name] > 10)) {
    throw new Error("Isi skor 0–10 untuk semua atribut brief formula.");
  }
  return brief.attributes.reduce((sum, a) => sum + a.priority * Math.abs(scores[a.name] - a.target), 0) /
    brief.attributes.reduce((sum, a) => sum + a.priority, 0);
}

export type Palette = { id: string; name: string; pricePerKg: Prisma.Decimal; stockGrams: Prisma.Decimal; maxBps: number; tags: string[] };
export type Composition = { materialId: string; bps: number }[];
type Context = { palette: Palette[]; budget: Prisma.Decimal; batchGrams: number; bottleGrams: number };

export function assessFormula(composition: Composition, context: Context) {
  if (composition.length === 0 || new Set(composition.map(x => x.materialId)).size !== composition.length ||
      composition.some(x => !Number.isInteger(x.bps) || x.bps <= 0 || x.bps > 10000) ||
      composition.reduce((sum, x) => sum + x.bps, 0) !== 10000) throw new Error("Komposisi harus unik dan berjumlah tepat 100%.");
  let gramCost = new Prisma.Decimal(0);
  for (const item of composition) {
    const material = context.palette.find(x => x.id === item.materialId);
    if (!material) throw new Error("Bahan tidak disetujui dalam palet proyek.");
    const ratio = new Prisma.Decimal(item.bps).div(10000);
    if (item.bps > material.maxBps) throw new Error("Batas komposisi terlampaui untuk " + material.name + ".");
    if (ratio.mul(context.batchGrams).gt(material.stockGrams)) throw new Error("Stok tidak cukup untuk " + material.name + ".");
    gramCost = gramCost.add(material.pricePerKg.mul(ratio).div(1000));
  }
  if (gramCost.mul(context.bottleGrams).gt(context.budget)) throw new Error("Biaya per botol melampaui anggaran proyek.");
  const batchCost = gramCost.mul(context.batchGrams).toDecimalPlaces(2);
  if (batchCost.gt("9999999999.99")) throw new Error("Biaya batch melampaui batas pencatatan. Gunakan batch yang lebih kecil.");
  return { costPerBottle: gramCost.mul(context.bottleGrams).toDecimalPlaces(2), batchCost };
}

type Observation = { composition: Composition; loss: number; preference?: number };
function kernel(a: number[], b: number[]) {
  return 4 * Math.exp(-a.reduce((sum, v, i) => sum + (v - b[i]) ** 2, 0) / 0.045);
}
function normalCdf(x: number) {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const density = Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI);
  const lower = density * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return x >= 0 ? 1 - lower : lower;
}
export function gaussianProcess(rows: { vector: number[]; loss: number }[]) {
  const mean = rows.reduce((sum, row) => sum + row.loss, 0) / rows.length;
  const best = Math.min(...rows.map(row => row.loss));
  const lower = rows.map(() => rows.map(() => 0));
  for (let i = 0; i < rows.length; i++) {
    for (let j = 0; j <= i; j++) {
      const previous = lower[i].slice(0, j).reduce((sum, v, k) => sum + v * lower[j][k], 0);
      const covariance = kernel(rows[i].vector, rows[j].vector) - previous;
      lower[i][j] = i === j ? Math.sqrt(covariance + 0.12) : covariance / lower[j][j];
    }
  }
  function solve(values: number[]) {
    const result: number[] = [];
    for (let i = 0; i < values.length; i++) {
      result.push((values[i] - result.reduce((sum, value, j) => sum + value * lower[i][j], 0)) / lower[i][i]);
    }
    return result;
  }
  const centered = solve(rows.map(row => row.loss - mean));
  return (vector: number[]) => {
    const projection = solve(rows.map(row => kernel(row.vector, vector)));
    const predicted = mean + projection.reduce((sum, value, i) => sum + value * centered[i], 0);
    const std = Math.sqrt(Math.max(1e-9, kernel(vector, vector) - projection.reduce((sum, v) => sum + v * v, 0)));
    const gain = best - predicted - 0.02;
    const z = gain / std;
    return { predicted, std, ei: Math.max(0, gain * normalCdf(z) + std * Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI)) };
  };
}

export function proposeFormulas(context: Context, brief: Brief, observations: Observation[], existing: Composition[], screen?: (composition: Composition) => "PASS" | "REVIEW" | "REJECT") {
  const palette = context.palette;
  const caps = palette.map(material => Math.min(material.maxBps, material.stockGrams.mul(10000).div(context.batchGrams).floor().toNumber()));
  if (caps.reduce((a, b) => a + b, 0) < 10000) throw new Error("Palet dan stok batch tidak cukup untuk menyusun 100% dalam batas komposisi.");
  const vectorFor = (c: Composition) => palette.map(m => (c.find(x => x.materialId === m.id)?.bps ?? 0) / 10000);
  const signature = (c: Composition) => vectorFor(c).join(",");
  const uniqueObservations = new Set(observations.map(x => signature(x.composition))).size;
  const optimize = uniqueObservations >= 3;
  const model = optimize ? gaussianProcess(observations.slice(0, 60).map(o => ({ vector: vectorFor(o.composition), loss: o.loss }))) : null;
  const used = new Set(existing.map(signature));
  const candidates = [];
  const drafts = [];
  let screened = 0;
  const targetNames = brief.attributes.map(a => a.name.toLowerCase());
  const anchors = observations.filter(x => x.preference !== undefined)
    .sort((a, b) => (b.preference ?? 0) - (a.preference ?? 0)).slice(0, 3);
  for (let attempt = 0; attempt < 360; attempt++) {
    const anchor = attempt % 3 === 0 && anchors.length ? anchors[Math.floor(attempt / 3) % anchors.length] : null;
    const weights = palette.map((m, i) => {
      if (attempt === 0) return 1 / Math.max(0.01, m.pricePerKg.toNumber()) ** 8;
      const favored = m.tags.some(t => targetNames.includes(t.toLowerCase())) ? 2 : 1;
      return favored * (0.03 + randomInt(1, 1000) / 1000) + (anchor ? 16 * vectorFor(anchor.composition)[i] : 0);
    });
    let remaining = 10000;
    const bps = caps.map(() => 0);
    // First cover the minimum possible cost exactly, then sample feasible regions.
    if (attempt === 0) {
      const byCost = palette.map((m,i) => ({i,cost: m.pricePerKg})).sort((a,b) => a.cost.comparedTo(b.cost));
      for (const {i} of byCost) {
        bps[i] = Math.min(caps[i], remaining);
        remaining -= bps[i];
      }
    }
    while (remaining > 0) {
      const active = caps.flatMap((cap, i) => cap > bps[i] ? [i] : []);
      const totalWeight = active.reduce((sum, i) => sum + weights[i], 0);
      const start = remaining;
      for (const i of active) {
        const grant = Math.min(remaining, caps[i] - bps[i], Math.max(1, Math.floor(start * weights[i] / totalWeight)));
        bps[i] += grant;
        remaining -= grant;
      }
    }
    const composition = bps.flatMap((value, i) => value ? [{ materialId: palette[i].id, bps: value }] : []);
    const sig = signature(composition);
    if (used.has(sig)) continue;
    let cost;
    try { cost = assessFormula(composition, context); } catch { continue; }
    used.add(sig);
    const status = screen?.(composition) ?? "PASS";
    screened++;
    if (status === "REJECT") continue;
    const vector = vectorFor(composition);
    if (status === "REVIEW") {
      if (drafts.length < 3) drafts.push({ composition, vector, ...cost, score: 0, prediction: undefined, affinity: 0, preference: 0 });
      continue;
    }
    const prediction = model?.(vector);
    const affinity = vector.reduce((sum, v, i) => sum + (palette[i].tags.some(tag => targetNames.includes(tag.toLowerCase())) ? v : 0), 0);
    const preference = anchors.length ? Math.max(...anchors.map(o => {
      const distance = vectorFor(o.composition).reduce((sum, v, i) => sum + Math.abs(v - vector[i]), 0);
      return (o.preference ?? 0) * Math.exp(-3 * distance);
    })) : 0;
    candidates.push({ composition, vector, ...cost, score: (prediction?.ei ?? affinity) + 0.08 * preference, prediction, affinity, preference });
  }
  if (!screened) throw new Error("Tidak ditemukan komposisi baru dalam batas biaya, stok, dan palet. Periksa anggaran atau batas bahan.");
  const selected: typeof candidates = [];
  while (selected.length < 3 && candidates.length) {
    const diversity = (vector: number[]) => selected.length ? Math.min(...selected.map(s => s.vector.reduce((sum, v, i) => sum + Math.abs(v - vector[i]), 0))) : 0;
    candidates.sort((a, b) => b.score + 0.3 * diversity(b.vector) - a.score - 0.3 * diversity(a.vector));
    selected.push(candidates.shift()!);
  }
  const ranked = selected.map((c, index) => ({ ...c, method: optimize ? "Gaussian Process + Expected Improvement v1" : "Eksplorasi awal · v1", rationale: {
    rank: index + 1,
    reason: optimize ? "Pilih selisih aroma yang diperkirakan dapat membaik dan masih punya ketidakpastian." : "Jelajahi komposisi berbeda yang lulus batas katalog. Model perlu tiga komposisi dengan evaluasi aktual.",
    observations: observations.length, distinctCompositions: uniqueObservations, affinity: c.affinity,
    preferenceAffinity: c.preference, prediction: c.prediction ?? null,
    constraints: { budget: context.budget.toString(), batchGrams: context.batchGrams, bottleGrams: context.bottleGrams,
      palette: palette.map(m => ({ id: m.id, maxBps: m.maxBps, stockGrams: m.stockGrams.toString(), pricePerKg: m.pricePerKg.toString(), tags: m.tags })) },
    target: brief.attributes, evaluated: observations.map(o => ({ loss: o.loss, composition: o.composition, preference: o.preference ?? null })),
  } }));
  return [...ranked, ...drafts.map(c => ({ ...c, method: "Draf IFRA · belum diperingkat", rationale: {
    reason: "Data IFRA perlu ditinjau sebelum kandidat diperingkat atau diteruskan ke pengujian.",
    observations: observations.length, distinctCompositions: uniqueObservations, affinity: 0, preferenceAffinity: 0,
    prediction: null, constraints: { budget: context.budget.toString(), batchGrams: context.batchGrams,
      bottleGrams: context.bottleGrams, palette: [] },
    target: brief.attributes, evaluated: [],
  } }))];
}

export type Result = { firstId: string; secondId: string; choice: "FIRST" | "SECOND" | "TIE" | "ABSTAIN" };
export type Allocation = { sampleAId: string; sampleBId: string; quota: number; count: number; probability: number; reason: string };
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

export function preferences(ids: string[], data: Result[]) {
  const ratings = Object.fromEntries(ids.map(id => [id, 0]));
  const observed = Object.fromEntries(ids.map(id => [id, { wins: 0, losses: 0, ties: 0, abstained: 0 }]));
  const usable = data.filter(x => x.choice !== "ABSTAIN");
  for (const r of data) {
    const a = observed[r.firstId], b = observed[r.secondId];
    if (!a || !b) continue;
    if (r.choice === "FIRST") { a.wins++; b.losses++; }
    if (r.choice === "SECOND") { b.wins++; a.losses++; }
    if (r.choice === "TIE") { a.ties++; b.ties++; }
    if (r.choice === "ABSTAIN") { a.abstained++; b.abstained++; }
  }
  // L2 regularization keeps the disconnected and undefeated cases finite.
  for (let step = 0; step < 90; step++) {
    const next = { ...ratings };
    for (const id of ids) {
      let gradient = -0.8 * ratings[id], curvature = 0.8;
      for (const r of usable) {
        if (id !== r.firstId && id !== r.secondId) continue;
        const p = sigmoid(ratings[r.firstId] - ratings[r.secondId]);
        const target = r.choice === "TIE" ? 0.5 : r.choice === "FIRST" ? 1 : 0;
        gradient += (id === r.firstId ? 1 : -1) * (target - p);
        curvature += p * (1 - p);
      }
      next[id] += 0.35 * gradient / curvature;
    }
    Object.assign(ratings, next);
  }
  return { ratings, observed, valid: usable.length, decisive: usable.filter(x => x.choice !== "TIE").length,
    ties: usable.filter(x => x.choice === "TIE").length, abstained: data.length - usable.length };
}

export function allocate(ids: string[], data: Result[], quota: number, pending: { sampleAId: string; sampleBId: string; quota: number }[] = []) {
  const { ratings } = preferences(ids, data);
  const leader = Math.max(...Object.values(ratings));
  const pairs = ids.flatMap((a, i) => ids.slice(i + 1).map(b => {
    const [sampleAId, sampleBId] = [a, b].sort();
    const probability = sigmoid(ratings[sampleAId] - ratings[sampleBId]);
    const count = data.filter(r => r.choice !== "ABSTAIN" && ((r.firstId === a && r.secondId === b) || (r.firstId === b && r.secondId === a))).length;
    const reserved = pending.filter(x => x.sampleAId === sampleAId && x.sampleBId === sampleBId).reduce((sum, x) => sum + x.quota, 0);
    const contention = Math.exp(-Math.max(0, leader - (ratings[a] + ratings[b]) / 2));
    return { sampleAId, sampleBId, count, probability, reserved, contention, quota: 0 };
  }));
  for (let n = 0; n < quota && pairs.length; n++) {
    const utility = (x: typeof pairs[number]) => (0.15 + x.probability * (1 - x.probability)) * (0.4 + x.contention) / (1 + x.count + x.reserved + x.quota);
    pairs.sort((a, b) => utility(b) - utility(a));
    pairs[0].quota++;
  }
  return pairs.filter(p => p.quota).sort((a, b) => b.quota - a.quota).map((p): Allocation => ({
    sampleAId: p.sampleAId, sampleBId: p.sampleBId, count: p.count, probability: p.probability, quota: p.quota,
    reason: p.count ? "Prioritas berdasarkan ketidakpastian, posisi kandidat, dan cakupan pasangan." : "Pasangan belum punya respons valid. Alokasi ini menambah cakupan.",
  }));
}
