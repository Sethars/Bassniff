import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import sharp from "sharp";
import { db } from "../src/lib/db";
import type { Actor } from "../src/lib/access";
import { createDraft, studioView, uploadStudioImage } from "../src/lib/instagram-studio";
import { requireQaDatabase } from "./helpers/qa-guard";

requireQaDatabase();
test.after(()=>db.$disconnect());

test("worker --once reports provider errors, quota, missing configuration and database failure with nonzero exit", async t=>{
  t.after(async()=>{
    await db.marketRefresh.deleteMany({where:{mode:"LIVE"}});
    await db.marketObservation.deleteMany({where:{mode:"LIVE"}});
  });
  const run=(body:string,env:Partial<NodeJS.ProcessEnv>={})=>spawnSync(process.execPath,["--import","tsx","--import","data:text/javascript,"+encodeURIComponent(body),"scripts/market-worker.ts","--once"],{
    env:{...process.env,DEMO_MODE:"false",GNEWS_API_KEY:"worker-fixture-secret",YOUTUBE_API_KEY:"",GNEWS_METADATA_ALLOWED:"true",...env},encoding:"utf8",timeout:25_000,
  });
  for(const [http,expected,status] of [[200,0,"EMPTY"],[401,1,"ERROR"],[429,1,"QUOTA"]] as const) {
    await db.marketRefresh.deleteMany({where:{mode:"LIVE"}});
    const result=run(`globalThis.fetch=async()=>Response.json(${http===200?'{articles:[]}':'{error:"worker-fixture-secret"}'},{status:${http}});`);
    assert.equal(result.status,expected,result.stdout+result.stderr);
    assert.match(result.stdout,new RegExp(status));
    assert.ok(!result.stderr.includes("worker-fixture-secret"));
  }
  const missing=run("",{GNEWS_API_KEY:""});assert.equal(missing.status,1);
  const failed=run("",{DATABASE_URL:"postgresql://private-user:private-password@127.0.0.1:1/unreachable?connect_timeout=1"});
  assert.equal(failed.status,1);assert.match(failed.stderr,/koneksi database/);assert.ok(!failed.stderr.includes("private-password"));
});

test("Vercel photo limit is checked before upload; valid photo remains private and caption survives rejection",async t=>{
  const prior=process.env.VERCEL;process.env.VERCEL="1";
  t.after(()=>{if(prior===undefined)delete process.env.VERCEL;else process.env.VERCEL=prior;});
  const actor:Actor={userId:"demo-owner",name:"QA",workspaceId:"demo-bassniff",workspaceName:"Studio Senja",demo:true,role:"OWNER"};
  const draft=await createDraft(actor,{projectId:"demo-senja",mode:"DEMO",fields:{name:"QA upload",inspiration:"Hujan",profile:"Teh dan kayu",audience:"Dewasa",tone:"Hangat"}});
  t.after(()=>db.instagramDraft.delete({where:{id:draft.id}}));
  assert.equal((await studioView(actor,"demo-senja")).uploadLimitBytes,4_000_000);
  const form=new FormData();form.set("kind","reference");form.set("image",new File([new Uint8Array(4_000_001)],"large.jpg",{type:"image/jpeg"}));
  await assert.rejects(uploadStudioImage(actor,draft.id,form),/maksimal 4 MB/);
  assert.equal((await db.instagramDraft.findUniqueOrThrow({where:{id:draft.id}})).caption,draft.caption);
  const image=await sharp({create:{width:800,height:1000,channels:3,background:"#d6c9a8"}}).jpeg().toBuffer();
  form.set("image",new File([new Uint8Array(image)],"reference.jpg",{type:"image/jpeg"}));
  await uploadStudioImage(actor,draft.id,form);
  const stored=await db.instagramDraft.findUniqueOrThrow({where:{id:draft.id}});
  assert.deepEqual(Buffer.from(stored.referenceOriginal!),image);
  assert.equal(stored.caption,draft.caption);
});
