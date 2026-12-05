import { readFile } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { db } from "../src/lib/db";
import { materialProfileSchema, ruleSetSchema } from "../src/lib/ifra";

async function run() {
  const manifestPath = process.argv[2] ?? "data/ifra/category-4-official.json";
  const mappingsPath = process.argv[3];
  const dataset = ruleSetSchema.parse(JSON.parse(await readFile(manifestPath, "utf8")));
  const mappings = mappingsPath ? z.array(z.object({
    workspaceId:z.string(), materialId:z.string(), profile:materialProfileSchema,
  })).parse(JSON.parse(await readFile(mappingsPath, "utf8"))) : [];
  await db.$transaction(async tx => {
    // The version row is immutable. JSONB ignores object key order.
    const existing = await tx.ifraRuleSet.findUnique({ where: { version: dataset.version } });
    if (existing && !isDeepStrictEqual(existing.manifest, dataset)) throw new Error("Versi sudah ada dengan isi berbeda. Gunakan ID versi baru.");
    if (!existing) await tx.ifraRuleSet.create({ data: { version: dataset.version, manifest: dataset } });
    for (const { workspaceId, materialId, profile } of mappings) {
      if (profile.reviewedAgainst !== dataset.version) throw new Error("Versi sumber pemetaan tidak cocok.");
      const simulation = dataset.kind === "SIMULATION";
      const records = [profile.evidence, ...profile.components.flatMap(c => c.specification ? [c.evidence, c.specification.evidence] : [c.evidence])];
      if (records.some(r => (r.kind === "SIMULASI") !== simulation)) throw new Error("Data resmi dan Data simulasi tidak boleh dicampur.");
      if (profile.components.some(c => !dataset.rules.some(r => r.id === c.standardId))) throw new Error("ID standar komponen tidak tersedia di versi ini.");
      const updated = await tx.material.updateMany({
        where: { id: materialId, workspaceId, ...(simulation ? { workspace: { demo: true } } : {}) },
        data: { ifraProfile: profile },
      });
      if (!updated.count) throw new Error("Bahan tidak ditemukan di workspace yang dapat memakai data ini.");
    }
  });
  console.log(dataset.version + " · " + dataset.rules.length + " aturan · " + mappings.length + " bahan dipetakan.");
}
run().catch(error => { console.error(error.message); process.exitCode=1; }).finally(()=>db.$disconnect());
