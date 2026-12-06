import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { InstagramMode, Prisma } from "@prisma/client";
import sharp from "sharp";
import { z } from "zod";
import { type Actor, HttpError, invalid, missing, needOwner } from "./access";
import { activeDraftProvider, GeminiDraftError } from "./brief-drafting";
import { db } from "./db";
import { ownerProject } from "./market-position";
import { briefSchema, matchesBriefSource } from "./models";
import { automaticCaption, composeCaption, defaultVisualConcept, hasUnsupportedClaim, localCaption, marketingSchema, recipePattern, type MarketingBrief } from "./instagram-caption";
import { cloudflareImageConfiguration, generateCloudflarePhoto, ImageProviderError, normalizeFeedImage, prepareBottleReference, safeImageFailure } from "./studio-images";

export { marketingSchema } from "./instagram-caption";
const draftScope=(actor:Actor,id:string)=>{needOwner(actor);return {id,project:{workspaceId:actor.workspaceId}};};
const imageSelect={id:true,projectId:true,mode:true,brief:true,context:true,imageKind:true,imageStatus:true,imageError:true,imageErrorCode:true,imageProvider:true,
  imageRevision:true,imageJob:true,imageStartedAt:true,approvedAt:true,updatedAt:true,positioning:true,caption:true,method:true,formulaId:true,
  captionStatus:true,captionError:true,captionJob:true,captionStartedAt:true,captionRevision:true,referenceMimeType:true} satisfies Prisma.InstagramDraftSelect;
export function instagramMode(actor:Actor, mode:unknown):InstagramMode {
  if(mode==="DEMO" && (!actor.demo || process.env.DEMO_MODE!=="true")) throw new HttpError(403,"Simulasi khusus workspace demo.");
  return mode==="DEMO"?"DEMO":"LIVE";
}
export async function lockDraft(tx:Prisma.TransactionClient,actor:Actor,id:string) {
  needOwner(actor);
  await tx.$queryRaw`SELECT d.id FROM instagram_drafts d JOIN projects p ON p.id=d."projectId" WHERE d.id=${id} AND p."workspaceId"=${actor.workspaceId} FOR UPDATE OF d`;
  const draft=await tx.instagramDraft.findFirst({where:draftScope(actor,id),select:{...imageSelect,
    publications:{orderBy:[{createdAt:"desc"},{id:"desc"}],take:1}}});
  if(!draft) return missing();
  instagramMode(actor,draft.mode);
  return draft;
}
function checkEditable(draft:Awaited<ReturnType<typeof lockDraft>>) {
  const attempt=draft.publications[0];
  if(attempt && attempt.status!=="FAILED") throw new HttpError(409,"Draf ini sedang diperiksa atau sudah diterbitkan. Buat draf baru untuk revisi.");
}
async function projectContext(actor:Actor,projectId:string,formulaId?:string) {
  needOwner(actor);
  const project=await ownerProject(actor,projectId);
  const formula=formulaId ? await db.formulaVersion.findFirst({where:{id:formulaId,projectId:project.id},select:{label:true,brief:{select:{profile:true,source:true,approvedAt:true,version:true}}}}) : null;
  if(formulaId && !formula) return missing();
  const brief=formula?.brief ?? await db.briefVersion.findFirst({where:{projectId:project.id},orderBy:{version:"desc"},select:{profile:true,source:true,approvedAt:true,version:true}});
  const parsed=briefSchema.safeParse(brief?.profile);
  const confirmed=Boolean(brief?.approvedAt && (formula || matchesBriefSource(brief.source,project)));
  const source=z.object({concept:z.string(),segment:z.string()}).safeParse(brief?.source);
  const concept=source.success ? source.data.concept : project.concept;
  const audience=source.success ? source.data.segment : project.segment;
  return {project,context:{name:formula?.label ?? project.name,inspiration:recipePattern.test(concept)?"":concept,
    audience:recipePattern.test(audience)?"":audience,profile:confirmed && parsed.success ? parsed.data.attributes.map(a=>a.name).filter(name=>!recipePattern.test(name)) : [],
    briefVersion:brief?.version ?? null}};
}
export async function studioView(actor:Actor,projectId:string,formulaId?:string) {
  const {project,context}=await projectContext(actor,projectId,formulaId);
  const [drafts,positions,accounts]=await Promise.all([
    db.instagramDraft.findMany({where:{projectId:project.id,...(actor.demo && process.env.DEMO_MODE==="true"?{}:{mode:"LIVE"})},
      select:{...imageSelect,publications:{orderBy:[{createdAt:"desc"},{id:"desc"}],take:1}},orderBy:{updatedAt:"desc"},take:35}),
    db.marketPosition.findMany({where:{projectId:project.id},select:{id:true,ideas:true,method:true},orderBy:{createdAt:"desc"},take:8}),
    db.instagramAccount.findMany({where:{workspaceId:actor.workspaceId},select:{mode:true,username:true,expiresAt:true,scopes:true}}),
  ]);
  const image=cloudflareImageConfiguration();
  return {uploadLimitBytes:studioUploadLimit(),context,drafts,positions,accounts:accounts.map(a=>({...a,expired:!!a.expiresAt && a.expiresAt<=new Date()})),mode:"LIVE" as const,
    textProvider:activeDraftProvider(),textModel:process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite",
    liveImageEnabled:image.configured,imageModel:image.model,imageConfiguration:image,
    livePublishEnabled:process.env.INSTAGRAM_ALLOW_PUBLISH==="true"};
}
export async function createDraft(actor:Actor,input:{projectId:string;formulaId?:string;positionId?:string;ideaIndex?:number;mode?:string;localText?:boolean;fields:unknown}) {
  const {project:p,context}=await projectContext(actor,input.projectId,input.formulaId);
  const mode=instagramMode(actor,input.mode);
  const fields=marketingSchema.parse(input.fields);
  if(Object.values(fields).some(text=>typeof text==="string" && recipePattern.test(text))) return invalid("Gunakan deskripsi pemasaran tanpa takaran, persentase, atau rasio formula.");
  const position=input.positionId ? await db.marketPosition.findFirst({where:{id:input.positionId,projectId:p.id}}) : null;
  if(input.positionId && !position) return missing();
  const ideas=z.array(z.object({title:z.string(),angle:z.string(),segment:z.string(),evidenceIds:z.array(z.string())})).safeParse(position?.ideas);
  const idea=ideas.success ? ideas.data[input.ideaIndex??0] : undefined;
  if(position && !idea) return invalid("Sudut positioning tidak tersedia.");
  if(idea && [idea.title,idea.angle,idea.segment].some(value=>recipePattern.test(value))) return invalid("Sudut positioning berisi rincian formula. Pilih sudut lain.");
  const requestedName=fields.name ?? context.name;
  const marketing:MarketingBrief={name:recipePattern.test(requestedName)?"Parfum kami":requestedName,inspiration:fields.inspiration,profile:fields.profile,
    audience:fields.audience,tone:fields.tone,visualConcept:defaultVisualConcept,
    ...(idea ? {positioning:{title:idea.title,angle:idea.angle,segment:idea.segment}} : {})};
  // Persist first: provider failures must not discard the Owner's brief or claims.
  const draft=await db.instagramDraft.create({data:{projectId:p.id,formulaId:input.formulaId,mode,brief:marketing,context:fields,
    positioning:idea && position ? {...idea,positionId:position.id}:undefined,caption:"",captionStatus:"EMPTY",method:"Caption belum dibuat"},select:imageSelect});
  return generateDraftCaption(actor,draft.id,{localText:input.localText});
}
export async function generateDraftCaption(actor:Actor,id:string,input:{localText?:boolean;replace?:boolean;revision?:number}={}) {
  const job=randomUUID();
  const draft=await db.$transaction(async tx=>{
    const current=await lockDraft(tx,actor,id);checkEditable(current);
    if(current.captionStatus==="RUNNING" && current.captionStartedAt && Date.now()-current.captionStartedAt.getTime()<90_000) throw new HttpError(409,"Caption sedang dibuat. Tunggu hasilnya sebelum mencoba lagi.");
    if(current.caption.trim() && !input.replace) throw new HttpError(409,"Caption sudah tersimpan. Pilih Ganti caption untuk menggantinya.");
    if((input.revision!==undefined && current.captionRevision!==input.revision) || (input.replace && input.revision===undefined)) throw new HttpError(409,"Caption berubah. Muat ulang sebelum mengganti caption.");
    await tx.instagramDraft.update({where:{id},data:{captionStatus:"RUNNING",captionError:null,captionJob:job,captionStartedAt:new Date(),approvedAt:null}});
    return current;
  });
  try {
    const brief=z.object({name:z.string(),inspiration:z.string(),profile:z.string(),audience:z.string(),tone:z.string(),visualConcept:z.string(),
      positioning:z.object({title:z.string(),angle:z.string(),segment:z.string()}).optional()}).parse(draft.brief);
    const fields=marketingSchema.parse(draft.context);
    const result=draft.mode==="DEMO" || input.localText ? localCaption(brief,draft.mode==="DEMO") : await automaticCaption(brief);
    if(hasUnsupportedClaim(result.data) || recipePattern.test(result.data.visualConcept)) throw new GeminiDraftError("Draf AI memuat klaim atau rincian formula yang tidak didukung. Coba lagi atau buat draf lokal.");
    const caption=composeCaption(result.data,fields);
    if(caption.length>2200) throw new GeminiDraftError("Caption lebih dari 2.200 karakter. Ringkas inspirasi atau klaim, lalu buat ulang draf.");
    await db.instagramDraft.updateMany({where:{id,captionJob:job,captionRevision:draft.captionRevision},data:{caption,method:result.method,captionRevision:{increment:1},
      captionStatus:"READY",captionError:null,captionJob:null,captionStartedAt:null,brief:{...brief,visualConcept:result.data.visualConcept},approvedAt:null}});
  } catch(error) {
    const message=error instanceof GeminiDraftError ? error.message : "Caption belum dapat dibuat. Coba lagi atau pilih Buat draf lokal.";
    console.warn("[Bassniff Studio]",{operation:"caption",provider:draft.mode==="DEMO" || input.localText?"local":"gemini",code:error instanceof GeminiDraftError?error.code:"CAPTION_FAILED"});
    await db.instagramDraft.updateMany({where:{id,captionJob:job,captionRevision:draft.captionRevision},data:{captionStatus:draft.caption.trim()?"READY":"ERROR",
      captionError:message+(draft.caption.trim()?" Caption sebelumnya tetap tersimpan.":""),captionJob:null,captionStartedAt:null}});
  }
  return db.instagramDraft.findUniqueOrThrow({where:{id},select:imageSelect});
}
export async function saveCaption(actor:Actor,id:string,caption:string,revision?:number) {
  const text=z.string().trim().min(1).max(2200).parse(caption);
  return db.$transaction(async tx=>{
    const draft=await lockDraft(tx,actor,id);checkEditable(draft);
    if(revision!==undefined && draft.captionRevision!==revision) throw new HttpError(409,"Caption berubah di server. Salin teks Anda sebelum memuat ulang.");
    return tx.instagramDraft.update({where:{id},data:{caption:text,captionRevision:{increment:1},captionStatus:"READY",captionError:null,
      captionJob:null,captionStartedAt:null,approvedAt:null},select:imageSelect});
  });
}
export async function approveDraft(actor:Actor,id:string,updatedAt:Date) {
  return db.$transaction(async tx=>{
    const draft=await lockDraft(tx,actor,id);checkEditable(draft);
    if(draft.updatedAt.getTime()!==updatedAt.getTime()) throw new HttpError(409,"Draf berubah. Muat ulang dan tinjau lagi.");
    if(draft.imageStatus!=="READY" || !draft.imageRevision || !draft.caption.trim() || draft.captionStatus!=="READY") return invalid("Siapkan gambar dan caption terlebih dahulu, lalu tunggu semua proses selesai.");
    return tx.instagramDraft.update({where:{id},data:{approvedAt:new Date()},select:imageSelect});
  });
}
export const studioUploadLimit=()=>process.env.VERCEL ? 4_000_000 : 12_000_000;

export async function uploadStudioImage(actor:Actor,id:string,form:FormData) {
  const file=form.get("image"),reference=form.get("kind")==="reference";
  if(!(file instanceof File) || file.size<1 || file.size>studioUploadLimit() || (file.type && !["image/jpeg","image/png","image/webp"].includes(file.type))) return invalid("Pilih gambar JPEG, PNG, atau WebP maksimal "+studioUploadLimit()/1_000_000+" MB.");
  await getDraftMedia(actor,id,false);
  const raw=Buffer.from(await file.arrayBuffer());
  const prepared=reference ? await prepareBottleReference(raw) : null;
  const bytes=reference ? null : new Uint8Array(await normalizeFeedImage(raw));
  return db.$transaction(async tx=>{
    const draft=await lockDraft(tx,actor,id);checkEditable(draft);
    if(draft.imageStatus==="RUNNING" && draft.imageStartedAt && Date.now()-draft.imageStartedAt.getTime()<120_000) throw new HttpError(409,"Pembuatan gambar sedang berjalan.");
    return tx.instagramDraft.update({where:{id},data:prepared ? {referencePhoto:prepared.reference,referenceOriginal:prepared.original,referenceMimeType:prepared.mime,approvedAt:null} : {
      visual:bytes!,imageRevision:randomUUID(),imageStatus:"READY",imageError:null,imageErrorCode:null,imageJob:null,imageStartedAt:null,
      imageKind:"Unggahan Owner",imageProvider:"Unggahan Owner",approvedAt:null,
    },select:imageSelect});
  });
}
async function generatePhoto(prompt:string,reference:Uint8Array|null,mode:InstagramMode,fail:boolean) {
  if(mode==="DEMO") {
    if(fail) throw new ImageProviderError("Simulasi provider gambar gagal.","IMAGE_SIMULATED_FAILURE");
    return reference ? Buffer.from(reference) : sharp(await readFile(path.join(process.cwd(),"public/landing/panel-samples.webp"))).modulate({saturation:.85+Math.random()*.3}).toBuffer();
  }
  return generateCloudflarePhoto(prompt,reference);
}
export async function generateStudioImage(actor:Actor,id:string,fail=false) {
  const job=randomUUID();
  const draft=await db.$transaction(async tx=>{
    const current=await lockDraft(tx,actor,id);checkEditable(current);
    if(current.imageStatus==="RUNNING" && current.imageStartedAt && Date.now()-current.imageStartedAt.getTime()<120_000) throw new HttpError(409,"Pembuatan gambar sedang berjalan.");
    const {referencePhoto}=await tx.instagramDraft.findUniqueOrThrow({where:{id},select:{referencePhoto:true}});
    await tx.instagramDraft.update({where:{id},data:{imageStatus:"RUNNING",imageError:null,imageErrorCode:null,imageJob:job,imageStartedAt:new Date(),approvedAt:null}});
    return {...current,referencePhoto};
  });
  try {
    const fields=z.object({name:z.string(),visualConcept:z.string(),profile:z.string()}).parse(draft.brief);
    if([fields.visualConcept,fields.profile].some(value=>recipePattern.test(value))) return invalid("Deskripsi visual berisi takaran atau rincian formula. Buat draf pemasaran baru.");
    const prompt="Portrait editorial perfume product photograph, 4:5 composition, 1024 by 1280 pixels. No added text, claims, other brands, or invented labels. " +
      (draft.referencePhoto ? "Preserve the bottle shape and identity in input image 0; do not invent packaging. " : "Create a conceptual unbranded perfume bottle without a label. ") +
      "Keep the entire bottle in frame with generous room for a portrait crop. Visual concept: "+fields.visualConcept+"; scent mood: "+fields.profile+".";
    const bytes=new Uint8Array(await normalizeFeedImage(await generatePhoto(prompt,draft.referencePhoto,draft.mode,fail)));
    await db.instagramDraft.updateMany({where:{id,imageJob:job},data:{visual:bytes,imageRevision:randomUUID(),imageStatus:"READY",imageJob:null,imageStartedAt:null,
      approvedAt:null,imageError:null,imageErrorCode:null,imageProvider:draft.mode==="DEMO"?"Simulasi lokal":"Cloudflare Workers AI · FLUX.2 [klein] 9B",
      imageKind:draft.referencePhoto?"Visual berbasis foto Owner":"Ilustrasi konsep"}});
  } catch(error) {
    const problem=safeImageFailure(error);
    console.warn("[Bassniff Studio]",{operation:"image",provider:draft.mode==="DEMO"?"local":"cloudflare",code:problem.code,status:problem.status,codes:problem.providerCodes});
    await db.instagramDraft.updateMany({where:{id,imageJob:job},data:{imageStatus:draft.imageRevision?"READY":"ERROR",imageJob:null,imageStartedAt:null,imageErrorCode:problem.code,
      imageError:problem.message+" "+(draft.imageRevision?"Gambar sebelumnya tetap tersedia. ":"")+"Caption tetap tersimpan."}});
  }
  return db.instagramDraft.findUniqueOrThrow({where:{id},select:imageSelect});
}
export async function getDraftMedia(actor:Actor,id:string,withBytes=true) {
  const row=await db.instagramDraft.findFirst({where:draftScope(actor,id),select:{mode:true,...(withBytes?{visual:true as const}:{})}});
  if(!row) return missing();
  instagramMode(actor,row.mode);
  return row;
}
