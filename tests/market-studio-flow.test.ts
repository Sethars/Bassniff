import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import sharp from "sharp";
import { db } from "../src/lib/db";
import { refreshMarket } from "../src/lib/market-refresh";
import { day } from "../src/lib/market-data";
import { signInQa } from "./helpers/qa-login";

const base=process.env.BETTER_AUTH_URL??"http://127.0.0.1:3102";
const password=process.env.DEMO_PASSWORD;
assert.ok(password,"Isi DEMO_PASSWORD lokal sebelum tes.");
const stamp=Date.now().toString(36);
const qaEmail="qa-market-"+stamp+"@bassniff.test";
let qaWorkspace:string|null=null;
let liveDraftId:string|null=null;
assert.match(new URL(process.env.DATABASE_URL!).pathname,/_qa(?:_|$)/,"Tes ini khusus database salinan QA.");

async function signIn(email:string) {
  const response=await signInQa(email,password);
  assert.equal(response.status,200,await response.text());
  const cookie=response.headers.getSetCookie().map(x=>x.split(";")[0]).join("; ");
  assert.ok(cookie);
  return cookie;
}
function request(path:string,cookie?:string,body?:object) {
  const form=body instanceof FormData;
  return fetch(base+path,{method:body?"POST":"GET",redirect:"manual",headers:{...(cookie?{cookie}:{}),...(body?{origin:base}:{}),
    ...(body&&!form?{"Content-Type":"application/json"}:{})},body:form?body:body?JSON.stringify(body):undefined});
}
async function json<T>(response:Response) {
  const body=await response.text();
  assert.equal(response.status,200,body.slice(0,700));
  return JSON.parse(body) as T;
}
const api=<T>(action:string,cookie:string,input?:object)=>request("/api/owner/"+action,cookie,input).then(json<T>);

test("Refresh persisten: startup, lease paralel, interval, restart, kegagalan dan sumber tanpa key", { timeout:40000 },async t=>{
  const keys=["GNEWS_API_KEY","YOUTUBE_API_KEY"],prior=keys.map(key=>process.env[key]);
  keys.forEach(key=>{process.env[key]="";});
  t.after(()=>keys.forEach((key,i)=>{if(prior[i]===undefined)delete process.env[key];else process.env[key]=prior[i];}));
  const now=new Date();
  await db.marketRefresh.deleteMany({where:{mode:"LIVE"}});
  await db.marketObservation.deleteMany({where:{mode:"LIVE"}});
  assert.ok((await refreshMarket("LIVE",{now})).includes("unconfigured"));
  let calls=0;
  const fetcher:NonNullable<Parameters<typeof refreshMarket>[1]>["fetcher"]=async(source,_mode,runAt)=>{
    calls++;
    await new Promise(resolve=>setTimeout(resolve,40));
    if(source!=="GNEWS") return [];
    return [{source,externalId:"test-schedule-"+runAt.toISOString(), title:"HMNS Alpha parfum lokal", publisher:"Fixture",
      url:"https://schedule.example/"+runAt.toISOString(),publishedAt:runAt,fetchedAt:runAt}];
  };
  const [a,b]=await Promise.all([refreshMarket("LIVE",{now,fetcher}),refreshMarket("LIVE",{now,fetcher})]);
  assert.equal(calls,2);
  assert.equal([...a,...b].filter(x=>x==="skipped").length,2);
  assert.equal(await db.marketObservation.count({where:{mode:"LIVE"}}),1);
  const row=await db.marketRefresh.findUniqueOrThrow({where:{mode_source:{mode:"LIVE",source:"GNEWS"}}});
  assert.ok(row.nextRunAt && row.lastSuccess);
  assert.deepEqual(await refreshMarket("LIVE",{now:new Date(row.nextRunAt.getTime()-1),fetcher}),["skipped","skipped"]);
  assert.equal(calls,2);
  await refreshMarket("LIVE",{now:row.nextRunAt,fetcher});
  assert.equal(await db.marketObservation.count({where:{mode:"LIVE"}}),2);
  const later=new Date(row.nextRunAt.getTime()+day);
  await refreshMarket("LIVE",{now:later,fetcher:async()=>{throw new Error("simulasi jaringan putus");}});
  assert.equal(await db.marketObservation.count({where:{mode:"LIVE"}}),2);
  assert.equal((await db.marketRefresh.findUniqueOrThrow({where:{mode_source:{mode:"LIVE",source:"GNEWS"}}})).status,"ERROR");
  await db.marketObservation.deleteMany({where:{mode:"LIVE",externalId:{startsWith:"test-schedule-"}}});
  await db.marketRefresh.deleteMany({where:{mode:"LIVE"}});
  await refreshMarket("LIVE");
  await refreshMarket("DEMO");
});

test("Proyek baru, CSV, Gemini, draf gambar dan caption, serta publikasi simulasi idempoten", {timeout:180000},async()=>{
  const signup=await request("/api/account/register",undefined,{kind:"owner",name:"QA Market Owner",email:qaEmail,workspaceName:"QA Studio "+stamp,password});
  assert.equal(signup.status,201,await signup.text());
  const membership=await db.workspaceMembership.findFirstOrThrow({where:{user:{email:qaEmail}}});
  qaWorkspace=membership.workspaceId;
  const qa=await signIn(qaEmail);
  const owner=await signIn("owner@bassniff.test"), perfumer=await signIn("perfumer@bassniff.test"), external=await signIn("external@bassniff.test");
  assert.equal((await request("/staff?view=market",qa)).status,200);
  const live=await api<{ranked:unknown[];sources:{status:string}[]}>("market",qa);
  assert.equal(live.ranked.length,0);
  assert.ok(live.sources.some(s=>s.status==="UNCONFIGURED"));
  assert.equal((await request("/api/owner/market?mode=DEMO",qa)).status,403);
  assert.equal((await request("/api/owner/market",perfumer)).status,403);
  assert.equal((await request("/staff?view=instagram",perfumer)).status,404);
  assert.equal((await request("/api/owner/studio?project=demo-senja")).status,401);
  assert.equal((await request("/api/owner/position?project=demo-senja",external)).status,404);
  await db.workspace.update({where:{id:qaWorkspace},data:{demo:true}});
  type Chart={ranked:{name:string;count:number}[];verifiedCount:number;unverifiedCount:number;notes:{name:string;products:unknown[]}[]};
  const market=await api<Chart>("market?mode=DEMO",qa);
  assert.equal(market.ranked.length,3);
  assert.equal(market.verifiedCount,2);
  assert.equal(market.unverifiedCount,1);
  assert.equal(market.ranked.find(p=>p.name==="Gerimis Pagi")?.count,2);
  assert.equal(market.notes.find(n=>n.name==="Kayu cedar")?.products.length,2);
  const project=await request("/api/staff/project",qa,{name:"QA Aroma Habis Hujan",concept:"Hujan pagi dan kayu lembut",
    segment:"Pengguna parfum harian",priorities:"Aroma bersih",marketProfile:"Teh hijau, Kayu cedar",budget:22000,bottleGrams:30,batchGrams:120,palette:[]}).then(json<{id:string}>);
  const brief=await db.briefVersion.findFirstOrThrow({where:{projectId:project.id}});
  assert.match(brief.method,/Ide pasar/);
  const csv=readFileSync("data/market/demo-references.csv","utf8");
  const invalid=await api<{issues:string[]}[]>("market-preview",qa,{projectId:project.id,csv:csv.replace("99000","tidak valid")});
  assert.ok(invalid[0].issues.length);
  const preview=await api<{issues:string[]}[]>("market-preview",qa,{projectId:project.id,csv});
  assert.equal(preview.length,3);
  assert.ok(preview.every(x=>!x.issues.length));
  const imported=await api<{count:number}>("market-import",qa,{projectId:project.id,csv});
  assert.equal(imported.count,3);
  const refs=await api<{references:{id:string;pricePerMl:string}[]}>("position?project="+project.id,qa);
  assert.ok(refs.references.some(r=>r.pricePerMl==="3300"));
  await api("market-select",qa,{projectId:project.id,id:refs.references[0].id,selected:true});
  const analysis=await api<{id:string;method:string;findings:{evidenceIds:string[]}[];evidence:unknown[]}>("market-analyze",qa,
    {projectId:project.id,mode:process.env.TEST_GEMINI_TEXT==="1"?"LIVE":"DEMO",filters:{}});
  assert.equal(analysis.evidence.length,1);
  assert.deepEqual(analysis.findings[0].evidenceIds,[refs.references[0].id]);
  if(process.env.TEST_GEMINI_TEXT==="1") {assert.match(analysis.method,/Gemini Live/);console.log("Gemini teks · "+analysis.method);}
  await api("instagram-demo",qa,{});
  const fields={inspiration:"Suasana hujan ringan di pagi hari",profile:"Teh hijau, kayu cedar",audience:"Pengguna parfum harian",
    tone:"Hangat dan jernih",origin:"",longevity:"",otherClaims:""};
  const make=()=>api<{id:string;caption:string}>("studio-create",qa,{projectId:project.id,positionId:analysis.id,ideaIndex:0,mode:"DEMO",fields});
  const d=await make();
  assert.match(d.caption,/hujan ringan/);
  assert.doesNotMatch(d.caption,/ketahanan|asal bahan/i);
  assert.equal((await request("/api/owner/studio-caption",owner,{draftId:d.id,caption:"Akses silang"})).status,404);
  await api("studio-caption",qa,{draftId:d.id,caption:"Caption hasil koreksi Owner."});
  const error=await api<{caption:string;imageStatus:string}>("studio-image",qa,{draftId:d.id,simulateFailure:true});
  assert.equal(error.caption,"Caption hasil koreksi Owner.");
  assert.equal(error.imageStatus,"ERROR");
  const ready=await api<{imageStatus:string;imageRevision:string}>("studio-image",qa,{draftId:d.id});
  assert.equal(ready.imageStatus,"READY");
  const regen=await api<{caption:string;imageRevision:string}>("studio-image",qa,{draftId:d.id});
  assert.notEqual(regen.imageRevision,ready.imageRevision);
  assert.equal(regen.caption,error.caption);
  const original=readFileSync("public/landing/panel-samples.webp");
  const upload=new FormData();
  upload.set("image",new Blob([original],{type:"image/webp"}),"sample.webp");
  const image=await api<{imageKind:string;caption:string;updatedAt:string}>("studio-upload?draft="+d.id,qa,upload);
  assert.equal(image.imageKind,"Unggahan Owner");
  assert.equal(image.caption,error.caption);
  const download=await request("/api/owner/image?draft="+d.id+"&download=1",qa);
  assert.equal(download.status,200);
  assert.match(download.headers.get("content-disposition")??"",/attachment/);
  const info=await sharp(Buffer.from(await download.arrayBuffer())).metadata();
  assert.equal(info.width,1080);assert.equal(info.height,1350);
  await api("studio-approve",qa,{draftId:d.id,updatedAt:image.updatedAt});
  const denied=await api<{status:string}>("instagram-publish",qa,{draftId:d.id,simulate:"failure"});
  assert.equal(denied.status,"FAILED");
  const race=await Promise.all(Array.from({length:4},()=>api<{id:string;status:string}>("instagram-publish",qa,{draftId:d.id,simulate:"success"})));
  assert.equal(new Set(race.map(x=>x.id)).size,1);
  assert.equal(await db.instagramPublication.count({where:{draftId:d.id}}),2);
  assert.equal((await db.instagramPublication.findUniqueOrThrow({where:{id:race[0].id}})).status,"PUBLISHED");
  for(const simulate of ["unknown","timeout"] as const) {
    const fresh=await make();
    const visual=await api<{updatedAt:string}>("studio-image",qa,{draftId:fresh.id});
    await api("studio-approve",qa,{draftId:fresh.id,updatedAt:visual.updatedAt});
    const uncertain=await api<{id:string;status:string}>("instagram-publish",qa,{draftId:fresh.id,simulate});
    assert.equal(uncertain.status,"UNKNOWN");
    const prior=await api<{id:string}>("instagram-publish",qa,{draftId:fresh.id,simulate:"success"});
    assert.equal(prior.id,uncertain.id);
    const checked=await api<{status:string}>("instagram-reconcile",qa,{draftId:fresh.id});
    assert.equal(checked.status,simulate==="timeout"?"PUBLISHED":"UNKNOWN");
    assert.equal(await db.instagramPublication.count({where:{draftId:fresh.id}}),1);
  }
  const fromRAndD=await api<{id:string;formulaId:string}>("studio-create",owner,{projectId:"demo-senja",formulaId:"demo-formula-0",mode:"DEMO",fields});
  liveDraftId=fromRAndD.id;
  assert.equal(fromRAndD.formulaId,"demo-formula-0");
});

test.after(async()=>{
  if(liveDraftId) await db.instagramDraft.deleteMany({where:{id:liveDraftId,projectId:"demo-senja"}});
  if(qaWorkspace) await db.workspace.delete({where:{id:qaWorkspace}});
  await db.user.deleteMany({where:{email:qaEmail}});
  await db.$disconnect();
});
