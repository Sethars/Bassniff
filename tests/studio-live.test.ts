import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { db } from "../src/lib/db";
import { createDraft, generateStudioImage, getDraftMedia } from "../src/lib/instagram-studio";
import type { Actor } from "../src/lib/access";

test("One live Gemini caption and one live Cloudflare image using synthetic marketing data",{skip:process.env.TEST_STUDIO_LIVE!=="1",timeout:120000},async()=>{
  assert.match(new URL(process.env.DATABASE_URL!).pathname,/_qa(?:_|$)/);
  const m=await db.workspaceMembership.findFirstOrThrow({where:{userId:"demo-owner"},include:{workspace:true,user:true}});
  const owner:Actor={userId:m.userId,workspaceId:m.workspaceId,name:m.user.name,workspaceName:m.workspace.name,demo:true,role:"OWNER"};
  const draft=await createDraft(owner,{projectId:"demo-senja",formulaId:"demo-formula-0",mode:"LIVE",fields:{
    name:"Gerimis QA",inspiration:"Suasana pagi setelah hujan, fiktif untuk pengujian",profile:"Teh hijau dan kayu lembut",audience:"Dewasa pengguna parfum harian",tone:"Hangat dan sederhana"}});
  console.log("Live Gemini:",draft.captionStatus,draft.captionError??draft.method);
  const image=await generateStudioImage(owner,draft.id);
  console.log("Live Cloudflare:",image.imageStatus,image.imageErrorCode??image.imageProvider);
  try {
    assert.equal(draft.captionStatus,"READY",draft.captionError??"");assert.match(draft.method,/Gemini Live/);
    assert.equal(image.imageStatus,"READY",image.imageError??"");assert.equal(image.caption,draft.caption);
    const meta=await sharp((await getDraftMedia(owner,draft.id)).visual!).metadata();
    assert.equal(meta.width,1080);assert.equal(meta.height,1350);assert.equal(meta.format,"jpeg");
  } finally {await db.instagramDraft.delete({where:{id:draft.id}});await db.$disconnect();}
});
