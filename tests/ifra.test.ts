import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { Prisma } from "@prisma/client";
import { allowIfraDemoReview, canContinueIfra, makeIfraScreen, materialProfileSchema, ruleSetSchema, type MaterialProfile } from "../src/lib/ifra";
import { proposeFormulas, draftLocalBrief } from "../src/lib/models";

const rules = ruleSetSchema.parse(JSON.parse(readFileSync("data/ifra/category-4-simulation.json", "utf8")));
const evidence = { kind:"SIMULASI", document:"Fixture IFRA (data fiktif)", verifiedOn:"2026-12-05" } as const;
const finished = { ifraBasis:"FINISHED", ifraDilutionBps:null } as const;

test("Kelanjutan demo hanya mengizinkan REVIEW pada workspace simulasi dengan konfigurasi eksplisit", () => {
  for (const workspaceDemo of [true, false]) {
    for (const demoMode of ["true", "false", undefined]) {
      for (const configured of ["true", "false", undefined]) {
        const allowed = allowIfraDemoReview(workspaceDemo, demoMode, configured);
        assert.equal(allowed, workspaceDemo && demoMode === "true" && configured === "true");
        assert.equal(canContinueIfra("REVIEW", allowed), allowed);
        assert.equal(canContinueIfra("REJECT", allowed), false);
        assert.equal(canContinueIfra(undefined, allowed), false);
        assert.equal(canContinueIfra("PASS", allowed), true);
      }
    }
  }
  const report = makeIfraScreen(rules, [{ id:"unknown", name:"Akor tak dikenal", ifraProfile:null }], finished)([{materialId:"unknown",bps:10000}]);
  assert.equal(report.status, "REVIEW");
  assert.equal(canContinueIfra(report.status, true), true);
  assert.equal(report.status, "REVIEW");
});

function profile(components: MaterialProfile["components"], activePct?: string) {
  return materialProfileSchema.parse({ identity:"Bahan fiktif", identityKind:"MIXTURE", cas:[], evidence,
    reviewedAgainst:rules.version, complete:true, activePct, components });
}
function material(id: string, ifraProfile: unknown) { return { id, name:id, ifraProfile }; }
function run(components: MaterialProfile["components"], activePct?: string) {
  return makeIfraScreen(rules, [material("bahan",profile(components,activePct))], finished)([{materialId:"bahan",bps:10000}]);
}
function component(fractionPct: string | null, basis: "AS_SUPPLIED" | "ACTIVE" = "AS_SUPPLIED", standardId = "SIM-RESTRICT") {
  return { standardId, fractionPct, basis, evidence };
}

test("IFRA membandingkan kadar di bawah, tepat, dan di atas batas tanpa pembulatan",()=>{
  for (const [fraction,status] of [["0.499999","PASS"],["0.500000","PASS"],["0.500001","REJECT"]] as const) {
    const result=run([component(fraction)]);
    assert.equal(result.status,status);
    assert.equal(result.checks[0].finishedPct,fraction==="0.500000"?"0.5":fraction);
  }
  const trace=makeIfraScreen(rules,[material("trace",profile([component("0.000001","ACTIVE")],"0.000001"))],
    {ifraBasis:"CONCENTRATE",ifraDilutionBps:1})([{materialId:"trace",bps:1}]);
  assert.equal(trace.checks[0].finishedPct,"0.0000000000000000000001");
});

test("IFRA menjumlahkan komponen dan menerapkan pengenceran aktif hanya satu kali",()=>{
  const composition=[{materialId:"A",bps:5000},{materialId:"B",bps:5000}];
  const materials=[material("A",profile([component("50","ACTIVE")],"10")),material("B",profile([component("5")],"10"))];
  const check=makeIfraScreen(rules,materials,{ifraBasis:"CONCENTRATE",ifraDilutionBps:1000})(composition);
  assert.equal(check.status,"PASS");
  assert.equal(check.checks[0].finishedPct,"0.5");
  assert.deepEqual(check.checks[0].contributions.map(c=>c.finishedPct),["0.25","0.25"]);
  const excess=makeIfraScreen(rules,materials,{ifraBasis:"CONCENTRATE",ifraDilutionBps:1001})(composition);
  assert.equal(excess.status,"REJECT");
  assert.equal(excess.checks[0].finishedPct,"0.5005");
});

test("IFRA menahan data kurang, tetapi tetap memblokir pelanggaran yang sudah terbukti",()=>{
  const source=material("Sumber",profile([component("2")]));
  const blank=material("Tidak terpetakan",null);
  const part=[{materialId:source.id,bps:5000},{materialId:blank.id,bps:5000}];
  const dilution=makeIfraScreen(rules,[source],{ifraBasis:"CONCENTRATE",ifraDilutionBps:null})(part.slice(0,1));
  assert.equal(dilution.status,"REVIEW");
  assert.match(dilution.issues.join(" "),/Rasio konsentrat/);
  assert.match(run([component(null)]).issues.join(" "),/kadar komponen/);
  assert.match(run([component("1","ACTIVE")]).issues.join(" "),/kadar bahan aktif/);
  const partial=makeIfraScreen(rules,[source,blank],finished)(part);
  assert.equal(partial.status,"REJECT");
  assert.match(partial.issues.join(" "),/CAS belum terpetakan/);
  assert.equal(partial.checks[0].partial,true);
  assert.equal(partial.checks[0].finishedPct,"1");
});

test("IFRA mengecek larangan dan spesifikasi menurut dokumen bahan",()=>{
  assert.equal(run([component("0.000001","AS_SUPPLIED","SIM-PROHIBIT")]).status,"REJECT");
  const spec=component("20","AS_SUPPLIED","SIM-SPEC");
  assert.equal(run([spec]).status,"REVIEW");
  assert.equal(run([{...spec,specification:{value:"14.999999",unit:"mmol/L",evidence}}]).status,"PASS");
  assert.equal(run([{...spec,specification:{value:"15",unit:"mmol/L",evidence}}]).status,"REJECT");
  assert.equal(run([{...spec,specification:{value:"1",unit:"%",evidence}}]).status,"REVIEW");
});

test("Standar resmi tidak memakai data pemasok simulasi",()=>{
  const official=ruleSetSchema.parse(JSON.parse(readFileSync("data/ifra/category-4-official.json","utf8")));
  const materialInput=material("Fixture",profile([component("100")]));
  const result=makeIfraScreen(official,[materialInput],finished)([{materialId:materialInput.id,bps:10000}]);
  assert.equal(result.status,"REVIEW");
  assert.equal(result.checks.length,0);
});

test("IFRA menahan kandidat sebelum peringkat dan menyediakan draf tanpa prediksi",()=>{
  const context={ budget:new Prisma.Decimal(1000),bottleGrams:30,batchGrams:30,
    palette:[{id:"only",name:"Sumber fiktif",maxBps:10000,tags:[],pricePerKg:new Prisma.Decimal(100),stockGrams:new Prisma.Decimal(1000)}] };
  const brief=draftLocalBrief("Segar dan bersih","Dewasa","Kesegaran").profile;
  assert.deepEqual(proposeFormulas(context,brief,[],[],()=>"REJECT"),[]);
  const drafts=proposeFormulas(context,brief,[],[],()=>"REVIEW");
  assert.equal(drafts.length,1);
  assert.match(drafts[0].method,/Draf/);
  assert.doesNotMatch(JSON.stringify(drafts[0].rationale),/expectedImprovement|predictedLoss/);
});
