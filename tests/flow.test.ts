import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import type { Brief } from "../src/lib/models";
import test from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { db } from "../src/lib/db";
import type { StaffData, Panel } from "../src/components/staff-types";
import { requireQaDatabase } from "./helpers/qa-guard";

requireQaDatabase();

const base = process.env.BETTER_AUTH_URL ?? "http://127.0.0.1:3100";
const credentials = process.env.DEMO_PASSWORD;
assert.ok(credentials, "Isi DEMO_PASSWORD lokal sebelum tes.");
type Pair = { status: "pair"; pair: { id: string; firstCode: string; secondCode: string }; progress: { completed: number; total: number } };
const stamp = Date.now().toString(36);
const testMaterials: string[] = [];
let projectId: string | undefined;

async function login(user: string, password = credentials) {
  return fetch(base+"/api/auth/sign-in/email", {method:"POST",headers:{origin:base,"Content-Type":"application/json"},body:JSON.stringify({email:user+"@bassniff.test",password})});
}
async function cookie(user: string) {
  let response=await login(user);
  if(response.status===429) {
    const waitSeconds=Number(response.headers.get("x-retry-after") ?? 10);
    await wait(1000 * (Math.max(1,waitSeconds)+1));
    response=await login(user);
  }
  assert.equal(response.status,200,await response.text());
  const value=response.headers.getSetCookie().map(x=>x.split(";")[0]).join("; ");
  assert.ok(value);
  return value;
}
async function request(path: string, staff?: string, payload?: object) {
  return fetch(base+path,{method:payload?"POST":"GET",headers:{...(staff?{cookie:staff}:{}),
    ...(payload?{origin:base,"Content-Type":"application/json"}:{})},body:payload?JSON.stringify(payload):undefined,redirect:"manual"});
}
async function json<T>(r:Response, status = 200) {
  const body=await r.text();
  assert.equal(r.status,status, body.slice(0,500));
  return JSON.parse(body) as T;
}
async function staffData(staff: string, project: string) {
  return json<StaffData>(await request("/api/staff/data?project="+project,staff));
}
async function run<T = { id: string }>(staff:string, action:string, payload: object){
  return json<T>(await request("/api/staff/"+action,staff,payload), action === "invite-perfumer" ? 201 : 200);
}

test("login, batas peran, formulasi, pengujian buta, dan persetujuan putaran", { timeout: 90000 }, async()=>{
  assert.ok([400,401].includes((await login("owner","wrong")).status));
  assert.equal((await request("/api/staff/data")).status,401);
  assert.equal(process.env.IFRA_RULESET_VERSION,"SIM-CAT4-r1","Pilih dataset simulasi IFRA pada salinan database demo.");
  const owner=await cookie("owner");
  const perfumer=await cookie("perfumer");
  const external=await cookie("external");
  const [ownRoute, rdRoute]=await Promise.all([request("/staff",owner),request("/staff",perfumer)]);
  assert.match(ownRoute.headers.get("location") ?? "",/view=overview/);
  assert.match(rdRoute.headers.get("location") ?? "",/view=rd/);
  assert.equal((await request("/api/staff/data?project=demo-private",owner)).status,404);
  assert.equal((await request("/api/staff/data?project=demo-senja",external)).status,404);
  assert.equal((await request("/api/staff/data?workspace=demo-external",owner)).status,403);
  assert.equal((await request("/api/staff/data?project=demo-unassigned",perfumer)).status,404);
  assert.equal((await request("/staff?view=rd&project=demo-unassigned",perfumer)).status,404);
  assert.equal((await request("/api/staff/workspace",perfumer,{name:"No"})).status,403);
  assert.equal((await request("/api/staff/material",perfumer,{name:"No"})).status,403);
  assert.deepEqual((await staffData(perfumer,"demo-senja")).catalog,[]);
  for (const [i,item] of [
    { name:"Base",max:9500,price:150000 },{ name:"Sitrus",max:2400,price:1050000 },{ name:"Kayu",max:2400,price:1200000 },
  ].entries()) {
    const material=await run(owner,"material",{name:"E2E "+item.name+" "+stamp,family:"Fixture",pricePerKg:item.price,
      stockGrams:3000,maxBps:item.max,tags:i===1?["Kesegaran"]:i===2?["Kayu"]:[]});
    testMaterials.push(material.id);
  }
  const initialProject={
    name:"E2E Senja "+stamp,ifraBasis:"FINISHED",concept:"Segar dan bersih dengan kayu ringan",segment:"Dewasa",priorities:"Kesegaran",
    budget:30000,bottleGrams:30,batchGrams:120,perfumerId:"demo-perfumer",
    palette:testMaterials.map((materialId,i)=>({materialId,maxBps:i?2400:9500})),
  };
  const project=await run(owner,"project",initialProject);
  projectId=project.id;
  const body={projectId};
  if (process.env.BASSNIFF_E2E_GEMINI === "1") {
    const live=await run<{method:string;profile:Brief}>(owner,"draft-brief",body);
    assert.match(live.method,/^Gemini Live · gemini-/);
    assert.ok(live.profile.attributes.length);
    console.log(live.method + " · " + live.profile.attributes.length + " atribut");
  }
  const brief=await run<{ id:string; profile:Brief;method:string }>(owner,"draft-brief",{...body,mode:"local"});
  assert.match(brief.method,/^Draf Lokal/);
  assert.equal((await request("/api/staff/approve-brief",owner,{...body,briefId:brief.id})).status,400);
  await run(perfumer,"review-brief",{...body,briefId:brief.id});
  assert.equal((await request("/api/staff/approve-brief",perfumer,{...body,briefId:brief.id})).status,403);
  await run(owner,"approve-brief",{...body,briefId:brief.id});
  const drafts=await run<{id:string;method:string}[]>(perfumer,"propose-formulas",body);
  assert.ok(drafts.length);
  const draftVersions=(await staffData(perfumer,project.id)).project!.formulas;
  assert.ok(drafts.every(f=>f.method.includes("Draf") && draftVersions.find(v=>v.id===f.id)?.ifraChecks[0].status==="REVIEW"));
  const blocked=await request("/api/staff/mix",perfumer,{...body,formulaId:drafts[0].id});
  assert.equal(blocked.status,400);
  assert.match(await blocked.text(),/CAS belum terpetakan/);
  const evidence={kind:"SIMULASI",document:"Data simulasi E2E",verifiedOn:"2026-12-05"};
  async function mapFixture(fractionPct:string) {
    await db.material.updateMany({where:{id:{in:testMaterials}},data:{ifraProfile:{
      identity:"Bahan fiktif E2E",identityKind:"MIXTURE",cas:[],evidence,reviewedAgainst:"SIM-CAT4-r1",complete:true,
      components:[{standardId:"SIM-RESTRICT",fractionPct,basis:"AS_SUPPLIED",evidence}],
    }}});
  }
  await mapFixture("1.0");
  assert.deepEqual(await run(perfumer,"propose-formulas",body),[]);
  const rejected=(await staffData(perfumer,project.id)).project!.ifraProposalReport as {
    counts:{REJECT:number;PASS:number}; rejected:string[];
  };
  assert.ok(rejected.counts.REJECT>0);
  assert.match(rejected.rejected.join(" "),/melebihi 0.50%/);
  assert.equal(rejected.counts.PASS,0);
  assert.equal(await db.formulaVersion.count({where:{projectId:project.id}}),drafts.length);
  await mapFixture("0.10");
  const formulas=await run<{ id:string; method:string }[]>(perfumer,"propose-formulas",body);
  assert.equal(formulas.length,3);
  assert.match(formulas[0].method,/Eksplorasi/);
  for (const [i,formula] of formulas.entries()) {
    await run(perfumer,"mix",{...body,formulaId:formula.id});
    const scores=Object.fromEntries(brief.profile.attributes.map(a=>[a.name,Math.max(0,a.target-i)]));
    await run(perfumer,"evaluate",{...body,formulaId:formula.id,scores,note:"Evaluasi E2E"});
  }
  const newer=await run<{ id:string; method:string }[]>(perfumer,"propose-formulas",body);
  assert.match(newer[0].method,/Gaussian Process/);
  assert.equal((await request("/api/staff/mix",owner,{...body,formulaId:formulas[0].id})).status,403);
  for (const action of ["session","sample","invite","initial-round","recommend","approve-allocation","defer-allocation"]) {
    assert.equal((await request("/api/staff/"+action,perfumer,{})).status,403,action);
  }
  const session=await run(owner,"session",{...body,title:"Panel E2E",budget:12});
  const sessionBody={sessionId:session.id};
  const sampleA=await run(owner,"sample",{...sessionBody,formulaId:formulas[0].id,code:"418"});
  const duplicate=await request("/api/staff/sample",owner,{...sessionBody,formulaId:formulas[1].id,code:"418"});
  assert.equal(duplicate.status,409);
  const sampleB=await run(owner,"sample",{...sessionBody,formulaId:formulas[1].id,code:"572"});
  await run(owner,"sample",{...sessionBody,formulaId:formulas[2].id,code:"693"});
  const actual=(await staffData(perfumer,project.id)).project!.formulas.find(f=>f.id===formulas[0].id)!;
  const composition=actual.ingredients.map(i=>({materialId:i.materialId,bps:i.bps}));
  assert.equal((await request("/api/staff/revise",perfumer,{...body,formulaId:actual.id,note:"",composition:[{...composition[0],bps:5}]})).status,400);
  const revision=await run<{ id:string; version:number; parentId:string }>(perfumer,"revise",{...body,formulaId:actual.id,note:"Revisi E2E",composition});
  assert.equal(revision.version,2);
  assert.equal(revision.parentId,actual.id);
  assert.equal((await request("/api/staff/final",perfumer,{...body,formulaId:actual.id})).status,403);
  await run(owner,"final",{...body,formulaId:actual.id});
  const initialPair={sampleAId:sampleA.id,sampleBId:sampleB.id,quota:1};
  await run(owner,"initial-round",{...sessionBody,pairs:[initialPair]});
  const pending=await run(owner,"recommend",sessionBody);
  const before=(await staffData(owner,project.id)).project!.sessions[0];
  const invite=await run<{path:string}>(owner,"invite",{...sessionBody,limit:2});
  const other=await run<{path:string}>(owner,"invite",{...sessionBody,limit:1});
  const tester=invite.path.replace("/tester/join/","/api/tester/");
  const otherTester=other.path.replace("/tester/join/","/api/tester/");
  const reserved=await json<Pair>(await request(otherTester));
  assert.equal(reserved.status,"pair");
  assert.equal((await json<{status:string}>(await request(tester))).status,"waiting");
  const tokenHash=createHash("sha256").update(other.path.split("/").at(-1)!).digest("hex");
  await db.testerInvite.update({where:{tokenHash},data:{expiresAt:new Date("2000-01-01")}});
  assert.equal((await request(otherTester)).status,404);
  assert.ok(await db.pairAssignment.findUnique({where:{id:reserved.pair.id}}),"Expired assignment remains for audit");
  assert.equal((await staffData(owner,project.id)).project!.sessions[0].available,1);
  const pair=await json<Pair>(await request(tester));
  assert.equal(pair.status,"pair");
  assert.deepEqual(Object.keys(pair).sort(),["pair","progress","status"]);
  assert.deepEqual(Object.keys(pair.pair).sort(),["firstCode","id","secondCode"]);
  assert.deepEqual([pair.pair.firstCode,pair.pair.secondCode].sort(),["418","572"]);
  assert.deepEqual(await json<Pair>(await request(tester)),pair);
  assert.equal((await request(otherTester,undefined,{assignmentId:pair.pair.id,choice:"FIRST"})).status,404);
  const simultaneous=await Promise.all(Array.from({length:2},()=>request(tester,undefined,{assignmentId:pair.pair.id,choice:"FIRST"})));
  assert.deepEqual(simultaneous.map(r=>r.status).sort(),[200,409]);
  const after=(await staffData(owner,project.id)).project!.sessions[0];
  assert.equal(after.valid,before.valid+1);
  assert.notDeepEqual(after.suggestion,before.suggestion);
  assert.equal(after.samples.find(s=>s.code==="418")!.formula.id,actual.id);
  assert.equal((await request("/api/staff/approve-allocation",owner,{...sessionBody,recommendationId:pending.id})).status,409);
  const current=await run(owner,"recommend",sessionBody);
  assert.equal((await request("/api/staff/approve-allocation",perfumer,{...sessionBody,recommendationId:current.id})).status,403);
  await run(owner,"defer-allocation",{...sessionBody,recommendationId:current.id});
  const final=await run(owner,"recommend",sessionBody);
  const sampleC=after.samples.find(s=>s.code==="693")!;
  await run(owner,"approve-allocation",{...sessionBody,recommendationId:final.id,pairs:[{sampleAId:sampleB.id,sampleBId:sampleC.id,quota:2}]});
  const next=await json<Pair>(await request(tester));
  assert.deepEqual([next.pair.firstCode,next.pair.secondCode].sort(),["572","693"]);
  const finished=await json<{status:string}>(await request(tester,undefined,{assignmentId:next.pair.id,choice:"TIE"}));
  assert.equal(finished.status,"complete");
  const currentPanel:Panel=(await staffData(owner,project.id)).project!.sessions[0];
  assert.equal(currentPanel.rounds[1].recommendationId,final.id);
  assert.equal(currentPanel.rounds[1].pairs[0].answered,1);
  assert.equal(currentPanel.ties,1);
  assert.equal(currentPanel.remaining,9);

  const priorRecommendation=await run(owner,"recommend",sessionBody);
  const projectChange={...initialProject,...body,batchGrams:300,concept:"Aroma floral senja"};
  await run(owner,"project-update",projectChange);
  const updated=(await staffData(owner,project.id)).project!;
  assert.equal(updated.briefNeedsUpdate,true);
  assert.equal(updated.formulas.find(f=>f.id===newer[0].id)!.batchGrams,120);
  assert.equal((await request("/api/staff/propose-formulas",perfumer,body)).status,400);
  assert.equal((await request("/api/staff/revise",perfumer,{...body,formulaId:actual.id,composition,note:""})).status,400);

  const recipe=updated.formulas.find(f=>f.id===newer[0].id)!;
  const originalStock=updated.palette.find(p=>p.materialId===recipe.ingredients[0].materialId)!.material.stockGrams;
  await Promise.all([run(perfumer,"mix",{...body,formulaId:recipe.id}),run(perfumer,"mix",{...body,formulaId:recipe.id})]);
  const stockAfter=await db.material.findUniqueOrThrow({where:{id:recipe.ingredients[0].materialId}});
  const used=new Prisma.Decimal(recipe.ingredients[0].bps).mul(120).div(10000).toDecimalPlaces(3,Prisma.Decimal.ROUND_UP);
  assert.ok(stockAfter.stockGrams.equals(new Prisma.Decimal(originalStock).minus(used)));
  await run(owner,"sample",{...sessionBody,formulaId:recipe.id,code:"807"});
  const changedPanel=(await staffData(owner,project.id)).project!.sessions[0];
  assert.equal(changedPanel.recommendation?.stale,true);
  assert.equal((await request("/api/staff/approve-allocation",owner,{...sessionBody,recommendationId:priorRecommendation.id})).status,409);
  const corrected=await run(owner,"edit-brief",{...body,briefId:brief.id,profile:brief.profile});
  assert.equal((await staffData(owner,project.id)).project!.briefNeedsUpdate,false);
  await run(perfumer,"review-brief",{...body,briefId:corrected.id});
  await run(owner,"approve-brief",{...body,briefId:corrected.id});
  assert.equal((await staffData(owner,project.id)).project!.sessions[0].samples.find(s=>s.code==="418")!.formula.id,actual.id);
});

test("pendaftaran Owner dan undangan Perfumer mengisolasi workspace", { timeout: 90000 }, async()=>{
  const ownerUser="new-owner-"+stamp, perfumerUser="new-perfumer-"+stamp;
  const ownerEmail=ownerUser+"@bassniff.test", perfumerEmail=perfumerUser+"@bassniff.test";
  const workspaceName="Workspace pendaftaran "+stamp;
  const signup="/api/account/register";
  const ownerInput={kind:"owner",name:"Pemilik Baru",email:ownerEmail,workspaceName,password:credentials};
  const createAccount=(input:object)=>request(signup,undefined,input);
  let newWorkspaceId: string | undefined;
  try {
    assert.equal((await createAccount({...ownerInput,password:"singkat"})).status,400);
    assert.equal((await createAccount({...ownerInput,email:ownerEmail.toUpperCase(),workspaceId:"demo-bassniff",role:"PERFUMER"})).status,201);
    const membership=await db.workspaceMembership.findFirstOrThrow({where:{user:{email:ownerEmail}}});
    newWorkspaceId=membership.workspaceId;
    assert.equal(membership.role,"OWNER");
    assert.notEqual(newWorkspaceId,"demo-bassniff");
    const storedPassword=await db.account.findFirstOrThrow({where:{userId:membership.userId},select:{password:true}});
    assert.ok(storedPassword.password && storedPassword.password!==credentials);
    assert.equal((await createAccount(ownerInput)).status,409);
    assert.equal(await db.workspace.count({where:{name:workspaceName}}),1);
    const owner=await cookie(ownerUser);
    const isolated=await json<StaffData>(await request("/api/staff/data",owner));
    assert.deepEqual(isolated.projects,[]);
    assert.equal((await request("/api/staff/data?project=demo-senja",owner)).status,404);
    assert.equal((await request("/api/staff/invite-perfumer",undefined,{email:perfumerEmail})).status,401);

    const invite=await run<{path:string}>(owner,"invite-perfumer",{email:perfumerEmail});
    const token=invite.path.split("/").at(-1)!;
    const webPage=await request(invite.path);
    assert.equal(webPage.status,200);
    assert.match(await webPage.text(),/Daftar sebagai Perfumer/);
    const input={kind:"perfumer",token,name:"Perfumer Baru",email:ownerEmail,workspaceId:"demo-bassniff",role:"OWNER",password:credentials};
    const claims=await Promise.all([createAccount(input),createAccount(input)]);
    assert.deepEqual(claims.map(x=>x.status).sort(),[201,404]);
    const perfumer=await cookie(perfumerUser);
    const data=await json<StaffData>(await request("/api/staff/data",perfumer));
    assert.equal(data.user.role,"PERFUMER");
    assert.equal(data.user.workspaceId,newWorkspaceId);
    assert.deepEqual(data.projects,[]);
    assert.equal((await request("/api/staff/invite-perfumer",perfumer,{email:"other@bassniff.test"})).status,403);
    assert.match(await (await request(invite.path)).text(),/Undangan tidak tersedia/);
  } finally {
    await db.user.deleteMany({where:{email:{in:[ownerEmail,perfumerEmail]}}});
    await db.workspace.deleteMany({where:{name:workspaceName,...(newWorkspaceId ? {id:newWorkspaceId} : {})}});
  }
});

test.after(async()=>{
  try {
    if(projectId) await db.$transaction(async tx=>{
      const sessionIds=(await tx.testSession.findMany({where:{projectId},select:{id:true}})).map(s=>s.id);
      const sessions={sessionId:{in:sessionIds}};
      await tx.pairAssignment.deleteMany({where:{round:sessions}});
      await tx.roundPair.deleteMany({where:{round:sessions}});
      await tx.physicalSample.deleteMany({where:sessions});
      await tx.testSession.deleteMany({where:{projectId}});
      await tx.project.update({where:{id:projectId},data:{finalId:null}});
      await tx.formulaVersion.deleteMany({where:{projectId}});
      await tx.project.delete({where:{id:projectId}});
    });
    if(testMaterials.length) await db.material.deleteMany({where:{id:{in:testMaterials}}});
  } finally {await db.$disconnect();}
});
