import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { db } from "../src/lib/db";
import { type Actor, HttpError } from "../src/lib/access";
import { createDraft, generateDraftCaption, generateStudioImage, getDraftMedia, saveCaption, studioView, uploadStudioImage } from "../src/lib/instagram-studio";
import { connectDemoInstagram, publishInstagram } from "../src/lib/instagram-meta";

assert.match(new URL(process.env.DATABASE_URL!).pathname,/_qa(?:_|$)/,"Gunakan database QA terpisah.");
const ids:string[]=[];
const fields={name:"Gerimis QA",inspiration:"Pagi yang tenang",profile:"Teh dan kayu",audience:"Pengguna harian",tone:"Hangat"};
let owner:Actor;
test.before(async()=>{
  const m=await db.workspaceMembership.findFirstOrThrow({where:{userId:"demo-owner"},include:{workspace:true,user:true}});
  owner={userId:m.userId,workspaceId:m.workspaceId,name:m.user.name,workspaceName:m.workspace.name,demo:true,role:"OWNER"};
});
test.after(async()=>{await db.instagramDraft.deleteMany({where:{id:{in:ids}}});await db.$disconnect();});

test("Caption failure persists brief, explicit fallback, edits win over stale generation and image failures",async t=>{
  const oldFetch=globalThis.fetch,oldKey=process.env.GEMINI_API_KEY,oldAccount=process.env.CLOUDFLARE_ACCOUNT_ID,oldToken=process.env.CLOUDFLARE_API_TOKEN;
  t.after(()=>{globalThis.fetch=oldFetch;for(const [key,value] of [["GEMINI_API_KEY",oldKey],["CLOUDFLARE_ACCOUNT_ID",oldAccount],["CLOUDFLARE_API_TOKEN",oldToken]]) {
    if(value===undefined)delete process.env[key!];else process.env[key!]=value;
  }});
  process.env.GEMINI_API_KEY="fixture";
  process.env.CLOUDFLARE_ACCOUNT_ID="a".repeat(32);process.env.CLOUDFLARE_API_TOKEN="fixture-token";
  globalThis.fetch=async()=>Response.json({error:{}},{status:429});
  const d=await createDraft(owner,{projectId:"demo-senja",formulaId:"demo-formula-0",mode:"LIVE",fields});ids.push(d.id);
  assert.equal(d.captionStatus,"ERROR");assert.match(d.captionError!,/Kuota/);assert.equal(d.caption,"");
  assert.equal((d.brief as {name:string}).name,fields.name);
  const local=await generateDraftCaption(owner,d.id,{localText:true});
  assert.equal(local.captionStatus,"READY");assert.match(local.method,/Draf lokal.*tanpa Gemini/);
  await assert.rejects(generateDraftCaption(owner,d.id,{localText:true}),(e:unknown)=>e instanceof HttpError&&e.status===409);
  const edited=await saveCaption(owner,d.id,"Teks milik Owner",local.captionRevision);
  await assert.rejects(saveCaption(owner,d.id,"Teks basi",local.captionRevision),(e:unknown)=>e instanceof HttpError&&e.status===409);
  const failed=await generateDraftCaption(owner,d.id,{replace:true,revision:edited.captionRevision});
  assert.equal(failed.caption,"Teks milik Owner");assert.equal(failed.captionStatus,"READY");
  let started!:()=>void,release!:()=>void;
  const begun=new Promise<void>(r=>{started=r;}),wait=new Promise<void>(r=>{release=r;});
  globalThis.fetch=async()=>{started();await wait;return Response.json({error:{}},{status:503});};
  const pending=generateDraftCaption(owner,d.id,{replace:true,revision:edited.captionRevision});await begun;
  await assert.rejects(generateDraftCaption(owner,d.id,{replace:true,revision:edited.captionRevision}),(e:unknown)=>e instanceof HttpError&&e.status===409);
  await saveCaption(owner,d.id,"Edit saat provider berjalan",edited.captionRevision);release();await pending;
  assert.equal((await db.instagramDraft.findUniqueOrThrow({where:{id:d.id}})).caption,"Edit saat provider berjalan");
  const image=await sharp({create:{width:800,height:1200,channels:3,background:"#849f99"}}).png().toBuffer();
  const form=new FormData();form.set("kind","reference");form.set("image",new File([image],"bottle.png",{type:"image/png"}));
  await uploadStudioImage(owner,d.id,form);
  const saved=await db.instagramDraft.findUniqueOrThrow({where:{id:d.id}});
  assert.deepEqual(Buffer.from(saved.referenceOriginal!),image);
  const reference=await sharp(saved.referencePhoto!).metadata();assert.ok(reference.width!<512&&reference.height!<512);
  form.set("kind","visual");const ready=await uploadStudioImage(owner,d.id,form);
  globalThis.fetch=async()=>Response.json({errors:[]},{status:403});
  const badImage=await generateStudioImage(owner,d.id);
  assert.equal(badImage.imageStatus,"READY");assert.equal(badImage.imageRevision,ready.imageRevision);
  assert.equal(badImage.imageErrorCode,"IMAGE_AUTH");assert.equal(badImage.caption,"Edit saat provider berjalan");
  assert.deepEqual((await getDraftMedia(owner,d.id)).visual,(await db.instagramDraft.findUniqueOrThrow({where:{id:d.id}})).visual);
  const stranger={...owner,workspaceId:"other-workspace"},perfumer={...owner,role:"PERFUMER" as const};
  for(const who of [stranger,perfumer]) {
    await assert.rejects(getDraftMedia(who,d.id),(e:unknown)=>e instanceof HttpError&&[403,404].includes(e.status));
    await assert.rejects(generateDraftCaption(who,d.id,{localText:true}),(e:unknown)=>e instanceof HttpError&&[403,404].includes(e.status));
    await assert.rejects(uploadStudioImage(who,d.id,form),(e:unknown)=>e instanceof HttpError&&[403,404].includes(e.status));
  }
  const source=await studioView(owner,"demo-senja","demo-formula-0");
  assert.ok(source.context.profile.length);assert.ok(source.context.briefVersion);
});

test("Meta simulator refuses missing publishing permission before recording an attempt",async()=>{
  await connectDemoInstagram(owner);
  const account=await db.instagramAccount.findUniqueOrThrow({where:{workspaceId_mode:{workspaceId:owner.workspaceId,mode:"DEMO"}}});
  try {
    await db.instagramAccount.update({where:{workspaceId_mode:{workspaceId:owner.workspaceId,mode:"DEMO"}},data:{scopes:["instagram_business_basic"]}});
    const d=await createDraft(owner,{projectId:"demo-senja",mode:"DEMO",fields});ids.push(d.id);
    await db.instagramDraft.update({where:{id:d.id},data:{approvedAt:new Date(),imageStatus:"READY",imageRevision:crypto.randomUUID(),visual:new Uint8Array([1])}});
    await assert.rejects(publishInstagram(owner,d.id,"success"),(e:unknown)=>e instanceof HttpError&&e.status===409&&/Izin/.test(e.message));
    assert.equal(await db.instagramPublication.count({where:{draftId:d.id}}),0);
  } finally {await db.instagramAccount.update({where:{workspaceId_mode:{workspaceId:owner.workspaceId,mode:"DEMO"}},data:{scopes:account.scopes}});}
});
