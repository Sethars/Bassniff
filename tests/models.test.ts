import assert from "node:assert/strict";
import test from "node:test";
import { Prisma } from "@prisma/client";
import { draftBrief, GeminiDraftError } from "../src/lib/brief-drafting";
import { allocate, aromaLoss, assessFormula, briefSchema, gaussianProcess, preferences, proposeFormulas, type Result } from "../src/lib/models";

const decimal = (value: number) => new Prisma.Decimal(value);
const brief = briefSchema.parse({ attributes: [{ name:"Kesegaran",target:8,priority:3 },{ name:"Kayu",target:4,priority:1 }], assumptions:[], questions:[] });
const context = { budget:decimal(30000), bottleGrams:30, batchGrams:200,
  palette: [
    { id:"base", name:"Base", pricePerKg:decimal(100000), stockGrams:decimal(230), maxBps:9200, tags:[] },
    { id:"citrus", name:"Citrus", pricePerKg:decimal(1000000), stockGrams:decimal(25), maxBps:1500, tags:["Kesegaran"] },
    { id:"wood", name:"Wood", pricePerKg:decimal(1600000), stockGrams:decimal(50), maxBps:1500, tags:["Kayu"] },
  ],
};
const make = (base:number, citrus:number, wood:number) => [{materialId:"base",bps:base},{materialId:"citrus",bps:citrus},{materialId:"wood",bps:wood}];

test("biaya dan batas formula dihitung dari proporsi dan ukuran batch", () => {
  const formula=make(8200,1000,800);
  const cost=assessFormula(formula,context);
  assert.equal(cost.costPerBottle.toString(),"9300");
  assert.equal(cost.batchCost.toString(),"62000");
  assert.throws(()=>assessFormula(make(8200,1000,799),context),/100%/);
  assert.throws(()=>assessFormula(make(8000,1600,400),context),/Batas/);
  assert.throws(()=>assessFormula(make(8000,1400,600),context),/Stok/);
  assert.throws(()=>assessFormula(formula,{...context,budget:decimal(9299)}),/anggaran/);
  assert.throws(()=>assessFormula([{materialId:"other",bps:10000}],context),/disetujui/);
});
test("selisih aroma menimbang prioritas dan model beralih setelah ada tiga komposisi",()=>{
  assert.equal(aromaLoss(brief,{Kesegaran:6,Kayu:4}),1.5);
  assert.throws(()=>aromaLoss(brief,{Kesegaran:6}),/skor/);
  const initial=proposeFormulas(context,brief,[],[]);
  assert.equal(initial.length,3);
  assert.match(initial[0].method,/Eksplorasi/);
  const developed=proposeFormulas(context,brief,[
    {composition:make(8200,1000,800),loss:1.5,preference:.65},
    {composition:make(9000,600,400),loss:3},
    {composition:make(8400,900,700),loss:2},
  ],initial.map(x=>x.composition));
  assert.match(developed[0].method,/Gaussian Process/);
  assert.ok(developed[0].rationale.prediction!.std>0);
  const gp=gaussianProcess([{vector:[0],loss:1},{vector:[.2],loss:2},{vector:[.3],loss:4}]);
  assert.ok(gp([0]).std<gp([1]).std);
});
test("Bradley–Terry menghormati urutan, memisahkan seri, dan mengalokasikan kuota",()=>{
  const data:Result[]=[
    {firstId:"a",secondId:"b",choice:"FIRST"},{firstId:"b",secondId:"a",choice:"SECOND"},
    {firstId:"a",secondId:"b",choice:"TIE"},{firstId:"a",secondId:"b",choice:"ABSTAIN"},
  ];
  const model=preferences(["a","b","c"],data);
  assert.deepEqual(model.observed.a,{wins:2,losses:0,ties:1,abstained:1});
  assert.deepEqual([model.valid,model.decisive,model.ties,model.abstained],[3,2,1,1]);
  assert.ok(model.ratings.a>model.ratings.b);
  const plan=allocate(["a","b","c"],data,6);
  assert.equal(plan.reduce((sum,x)=>sum+x.quota,0),6);
  assert.ok(plan.some(p=>p.count===0));
  assert.notDeepEqual(allocate(["a","b"],[],3),allocate(["a","b"],data,3));
});

test("Gemini memvalidasi JSON dan kegagalan butuh pilihan draf lokal", async t => {
  const context = { concept:"Segar dengan kayu ringan", segment:"Profesional muda", priorities:"Kesegaran" };
  const variables = ["GEMINI_API_KEY", "GEMINI_MODEL"] as const;
  const prior = variables.map(key => [key, process.env[key]] as const);
  t.after(() => {
    for (const [key, value] of prior) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  for (const key of variables) delete process.env[key];
  const local = await draftBrief(context);
  assert.match(local.method, /^Draf Lokal/);
  assert.ok(local.profile.attributes.some(attribute => attribute.name === "Kayu"));
  process.env.GEMINI_API_KEY = "fixture";
  let content = JSON.stringify(brief);
  let exhausted = false;
  const fetchMock = t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    assert.equal(url, "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent");
    assert.equal(new Headers(options.headers).get("x-goog-api-key"), "fixture");
    const request = JSON.parse(String(options.body));
    assert.deepEqual(JSON.parse(request.contents[0].parts[0].text), context);
    assert.equal(request.generationConfig.responseMimeType, "application/json");
    if (exhausted) return Response.json({error:{message:"Sensitive provider diagnostic"}},{status:429});
    return Response.json({ modelVersion:"gemini-3.5-flash-lite",candidates:[{finishReason:"STOP",content:{parts:[{text:content}]}}] });
  });
  const live = await draftBrief(context);
  assert.deepEqual(live.profile, brief);
  assert.equal(live.method, "Gemini Live · gemini-3.5-flash-lite");
  content = JSON.stringify({ ...brief, attributes: [{ name: "Kayu", target: 20, priority: 2 }] });
  await assert.rejects(draftBrief(context), GeminiDraftError);
  exhausted = true;
  await assert.rejects(draftBrief(context), /Kuota atau batas permintaan Gemini/);
  const requests = fetchMock.mock.callCount();
  assert.equal((await draftBrief(context,"local")).method, local.method);
  assert.equal(fetchMock.mock.callCount(), requests);
});
