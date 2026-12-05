import { z } from "zod";
import type { Composition } from "./models";

const percent = z.string().regex(/^\d{1,3}(?:\.\d{1,6})?$/).refine(v => Number(v) <= 100);
const measurement = z.string().regex(/^\d{1,8}(?:\.\d{1,6})?$/);
const cas = z.string().regex(/^\d{2,7}-\d{2}-\d$/);
const sourceUrl = z.url().refine(v => v.startsWith("https://"));
const reference = z.object({
  kind: z.enum(["SUPPLIER", "IFRA_ANNEX", "SIMULASI"]),
  document: z.string().trim().min(3), verifiedOn: z.iso.date(), url: sourceUrl.optional(),
});
const metadata = {
  id: z.string().min(1), name: z.string().min(1), cas: z.array(cas), synonyms: z.array(z.string()),
  category: z.literal(4), amendment: z.number().int().positive().nullable(),
  source: sourceUrl.optional(), verifiedOn: z.iso.date(), reviewNote: z.string().optional(),
};
const ruleSchema = z.discriminatedUnion("type", [
  z.object({ ...metadata, type: z.literal("RESTRICTION"), limit: percent.refine(v => Number(v) > 0), unit: z.literal("% w/w") }),
  z.object({ ...metadata, type: z.literal("PROHIBITION") }),
  z.object({ ...metadata, type: z.literal("SPECIFICATION"), limit: measurement,
    unit: z.string().min(1), comparator: z.enum(["LT", "LTE"]), measurement: z.string().min(1) }),
]);
export const ruleSetSchema = z.object({
  version: z.string().min(1), kind: z.enum(["OFFICIAL", "SIMULATION"]), category: z.literal(4),
  edition: z.string().min(1), verifiedOn: z.iso.date(), overview: sourceUrl.optional(), annex: sourceUrl.optional(),
  rules: z.array(ruleSchema).min(1),
}).refine(data => new Set(data.rules.map(r => r.id)).size === data.rules.length, "ID standar duplikat.")
  .refine(data => data.kind === "SIMULATION" || data.rules.every(r => r.source && r.amendment !== null), "Aturan resmi wajib punya sumber dan amendment.");
export type RuleSet = z.infer<typeof ruleSetSchema>;
export type Rule = z.infer<typeof ruleSchema>;

export const materialProfileSchema = z.object({
  identity: z.string().trim().min(2), cas: z.array(cas),
  identityKind: z.enum(["SUBSTANCE", "MIXTURE"]), evidence: reference, activePct: percent.optional(),
  reviewedAgainst: z.string().min(1), complete: z.boolean(),
  components: z.array(z.object({
    standardId: z.string(), fractionPct: percent.nullable(), basis: z.enum(["AS_SUPPLIED", "ACTIVE"]),
    evidence: reference, specification: z.object({ value: measurement, unit: z.string(), evidence: reference }).optional(),
  })),
}).refine(p => p.identityKind === "MIXTURE" || p.cas.length > 0, "Bahan tunggal membutuhkan CAS.")
  .refine(p => new Set(p.components.map(x => x.standardId)).size === p.components.length, "Komponen yang sama harus dijumlahkan per bahan sebelum impor.");
export type MaterialProfile = z.infer<typeof materialProfileSchema>;

export type IfraBasis = { ifraBasis: "FINISHED" | "CONCENTRATE" | null; ifraDilutionBps: number | null };
type MaterialInput = { id: string; name: string; ifraProfile: unknown };
export type IfraStatus = "PASS" | "REVIEW" | "REJECT";

const decimalScale = 1_000_000n;
const percentScale = 100n * decimalScale;
// The fraction has four factors: mixture bps, product bps, component %, active %.
const finishedPercentScale = 22;
const comparisonFactor = 10n ** BigInt(finishedPercentScale - 6);
function decimalUnits(value: string) {
  const [whole, fraction=""] = value.split(".");
  return BigInt(whole) * decimalScale + BigInt(fraction.padEnd(6, "0"));
}
function toText(value: bigint, scale: number) {
  const s = value.toString().padStart(scale + 1, "0");
  const decimals = s.slice(-scale).replace(/0+$/, "");
  return decimals ? s.slice(0, -scale) + "." + decimals : s.slice(0, -scale);
}
function matchingProvenance(kind: RuleSet["kind"], doc: z.infer<typeof reference>) {
  return kind === "SIMULATION" ? doc.kind === "SIMULASI" : doc.kind !== "SIMULASI";
}

export function makeIfraScreen(rules: RuleSet | null, materials: MaterialInput[], basis: IfraBasis) {
  const index = new Map(materials.map(material => [material.id, {
    ...material, profile: materialProfileSchema.safeParse(material.ifraProfile),
  }]));
  const rulesById = new Map(rules?.rules.map(rule => [rule.id, rule]));
  const productBps = basis.ifraBasis === "FINISHED" ? 10000 : basis.ifraBasis === "CONCENTRATE" ? basis.ifraDilutionBps : null;

  return (composition: Composition) => {
    const issues = new Set<string>();
    const violations = new Set<string>();
    const entries = new Map<string, {
      amount: bigint; present: boolean; complete: boolean; missingSpec: boolean; failedSpec: boolean;
      contributions: { material: string; mixBps: number; identity: string; cas: string[]; identityEvidence: z.infer<typeof reference>;
        basis: string; fractionPct: string | null; activePct: string | null; finishedPct: string | null;
        evidence: z.infer<typeof reference>; specification: z.infer<typeof materialProfileSchema>["components"][number]["specification"] | null }[];
    }>();
    if (!rules) issues.add("Versi data IFRA Category 4 belum diimpor atau tidak tersedia.");
    if (!productBps) issues.add(basis.ifraBasis === "CONCENTRATE"
      ? "Rasio konsentrat dalam produk akhir belum terisi."
      : "Basis formula belum diketahui. Pilih konsentrat atau produk akhir.");
    let missingCoverage = false;
    for (const item of composition) {
      const material = index.get(item.materialId);
      const name = material?.name ?? item.materialId;
      if (!material?.profile.success || !rules || !matchingProvenance(rules.kind, material.profile.data.evidence)) {
        issues.add(name + ": identitas/CAS belum terpetakan atau dokumen bahan sebagaimana dipasok belum tersedia.");
        missingCoverage = true;
        continue;
      }
      const profile = material.profile.data;
      if (!profile.complete || profile.reviewedAgainst !== rules.version) {
        issues.add(name + ": cakupan data komponen belum lengkap untuk versi aturan ini.");
        missingCoverage = true;
      }
      for (const rule of rules.rules) {
        if (rule.cas.some(c => profile.cas.includes(c)) && !profile.components.some(c => c.standardId === rule.id)) {
          issues.add(name + ": CAS cocok dengan " + rule.name + ", tetapi pemetaan kadar komponennya belum diisi.");
          missingCoverage = true;
        }
      }
      for (const c of profile.components) {
        const rule = rulesById.get(c.standardId);
        if (!rule || !matchingProvenance(rules.kind, c.evidence)) {
          issues.add(name + ": sumber komponen " + c.standardId + " belum cocok dengan versi data.");
          missingCoverage = true;
          continue;
        }
        const fraction = c.fractionPct === null ? null : decimalUnits(c.fractionPct);
        if (fraction === 0n) continue;
        const active = c.basis === "AS_SUPPLIED" ? percentScale : profile.activePct ? decimalUnits(profile.activePct) : null;
        if (active === 0n) continue;
        const amount = fraction !== null && active !== null && productBps ? BigInt(item.bps) * BigInt(productBps) * fraction * active : null;
        const entry = entries.get(rule.id) ?? { amount: 0n, present: false, complete: true, missingSpec: false, failedSpec: false, contributions: [] };
        if (amount !== null) entry.amount += amount;
        if (fraction !== null && active !== null) entry.present = true;
        if (amount === null) entry.complete = false;
        if (fraction === null || active === null) {
          issues.add(name + " → " + rule.name + (fraction === null ? ": kadar komponen belum tersedia." : ": kadar bahan aktif dalam bahan pasokan belum diisi."));
          missingCoverage = true;
        }
        if (rule.reviewNote) issues.add(rule.name + ": " + rule.reviewNote);
        const doc = c.specification;
        if (rule.type === "SPECIFICATION") {
          if (!doc || doc.unit !== rule.unit || !matchingProvenance(rules.kind, doc.evidence) ||
            (rules.kind === "OFFICIAL" && doc.evidence.kind !== "SUPPLIER")) {
            issues.add(name + " → " + rule.name + ": dokumen spesifikasi (" + rule.measurement + ") belum tersedia atau satuannya tidak cocok.");
            entry.missingSpec = true;
          } else {
            const value = decimalUnits(doc.value), limit = decimalUnits(rule.limit);
            if (value > limit || (rule.comparator === "LT" && value === limit)) {
              entry.failedSpec = true;
              violations.add(name + " → " + rule.name + ": " + rule.measurement + " " + doc.value + " " + doc.unit + " melanggar spesifikasi.");
            }
          }
        }
        entry.contributions.push({ material:name, mixBps:item.bps, identity:profile.identity, cas:profile.cas, identityEvidence:profile.evidence,
          basis:c.basis, fractionPct:c.fractionPct, activePct:c.basis==="ACTIVE" ? profile.activePct ?? null : null,
          finishedPct:amount === null ? null : toText(amount, finishedPercentScale), evidence:c.evidence, specification:doc ?? null });
        entries.set(rule.id, entry);
      }
    }
    const checks = [...entries.entries()].map(([id, entry]) => {
      const rule = rulesById.get(id)!;
      const estimate = entry.contributions.some(c => c.finishedPct !== null) ? toText(entry.amount, finishedPercentScale) : null;
      const exceeded = rule.type === "RESTRICTION" && entry.amount > decimalUnits(rule.limit) * comparisonFactor;
      const prohibited = rule.type === "PROHIBITION" && entry.present;
      if (exceeded) violations.add(rule.name + ": " + estimate + "% w/w pada produk akhir melebihi " + rule.limit + "% w/w.");
      if (prohibited) violations.add(rule.name + ": komponen yang dilarang terdeteksi dalam komposisi.");
      const status: IfraStatus = exceeded || prohibited || entry.failedSpec ? "REJECT"
        : !entry.complete || entry.missingSpec || missingCoverage || rule.reviewNote ? "REVIEW" : "PASS";
      return { rule, finishedPct: estimate, partial: missingCoverage || !entry.complete, status, contributions: entry.contributions };
    });
    if (checks.length === 0 && !issues.size) issues.add("Belum ada standar relevan yang dapat diperiksa dari pemetaan ini.");
    const status: IfraStatus = violations.size ? "REJECT" : issues.size ? "REVIEW" : "PASS";
    return { category: 4 as const, status, ruleSetVersion: rules?.version ?? null, kind: rules?.kind ?? null,
      edition: rules?.edition ?? null, verifiedOn: rules?.verifiedOn ?? null, overview: rules?.overview ?? null, annex: rules?.annex ?? null,
      basis: basis.ifraBasis, productBps, issues: [...issues], violations: [...violations], checks };
  };
}
export function canContinueIfra(status: IfraStatus | undefined, allowDemoReview: boolean) {
  return status === "PASS" || (status === "REVIEW" && allowDemoReview);
}

export function allowIfraDemoReview(workspaceDemo: boolean, demoMode: string | undefined, configured: string | undefined) {
  return workspaceDemo && demoMode === "true" && configured === "true";
}

export type IfraResult = ReturnType<ReturnType<typeof makeIfraScreen>> & {
  demoContinuation?: { actorId: string; action: string; recordedAt: string };
};
