import { NextResponse } from "next/server";
import { z } from "zod";
import { actor, checkOrigin, HttpError, invalid, missing, needOwner } from "@/lib/access";
import { apiError } from "@/lib/http";
import { db } from "@/lib/db";
import { GeminiDraftError } from "@/lib/brief-drafting";
import { analyzePosition, marketMode, marketView, ownerProject, positionView, previewCsv, projectIdSchema, referenceSchema } from "@/lib/market-position";
import { refreshMarket } from "@/lib/market-refresh";
import { approveDraft, createDraft, generateDraftCaption, generateStudioImage, getDraftMedia, saveCaption, studioView, studioUploadLimit, uploadStudioImage } from "@/lib/instagram-studio";
import { connectDemoInstagram, connectInstagram, instagramSetup, publishInstagram, reconcileInstagram } from "@/lib/instagram-meta";
import { needMarketCurator } from "@/lib/market-curation";
import { googleTrendsView,importGoogleTrends,previewGoogleTrends } from "@/lib/google-trends";

type Params = { params: Promise<{action:string}> };
const noStore={ "Cache-Control":"no-store" };
const response=(data:unknown)=>NextResponse.json(data,{headers:noStore});
const base=z.object({projectId:projectIdSchema});
const draft=z.object({draftId:projectIdSchema});
const csv=z.object({projectId:projectIdSchema,csv:z.string().max(250000)});
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=90;

export async function GET(request: Request, ctx: Params) {
  try {
    const query=new URL(request.url).searchParams;
    const user=await actor(request.headers,query.get("workspace")??undefined);
    needOwner(user);
    switch((await ctx.params).action) {
      case "market": return response(await marketView(user,query));
      case "trends": return response(await googleTrendsView(user,query));
      case "position": return response(await positionView(user,projectIdSchema.parse(query.get("project"))));
      case "studio": return response({...await studioView(user,projectIdSchema.parse(query.get("project")),query.get("formula")??undefined),...instagramSetup()});
      case "image": {
        const row=await getDraftMedia(user,projectIdSchema.parse(query.get("draft")));
        if(!("visual" in row) || !row.visual) return missing("Gambar belum ada.");
        return new NextResponse(Buffer.from(row.visual),{headers:{...noStore,"Content-Type":"image/jpeg","X-Content-Type-Options":"nosniff",
          ...(query.get("download") ? {"Content-Disposition":'attachment; filename="bassniff-feed-4x5.jpg"'} : {})}});
      }
      default:return missing();
    }
  } catch(error){return apiError(error);}
}
export async function POST(request: Request, ctx: Params) {
  try {
    checkOrigin(request);
    const query=new URL(request.url).searchParams;
    const user=await actor(request.headers,query.get("workspace")??undefined);
    needOwner(user);
    const {action}=await ctx.params;
    if(action==="trends-preview"||action==="trends-import") {
      needMarketCurator(user);
      if(Number(request.headers.get("content-length"))>1_050_000)return invalid("CSV maksimal 1 MB.");
      const form=await request.formData();return response(await (action==="trends-preview"?previewGoogleTrends(user,form):importGoogleTrends(user,form)));
    }
    if(action==="studio-upload") {
      if(Number(request.headers.get("content-length"))>studioUploadLimit()+100_000) throw new HttpError(413,"Unggah maksimal "+studioUploadLimit()/1_000_000+" MB. Perkecil foto, lalu coba lagi.");
      return response(await uploadStudioImage(user,projectIdSchema.parse(query.get("draft")),await request.formData()));
    }
    const input:unknown=await request.json();
    switch(action) {
      case "market-refresh": {
        const { mode }=z.object({mode:z.enum(["LIVE","DEMO"]).default("LIVE")}).parse(input);
        return response(await refreshMarket(marketMode(user,mode),{manual:true}));
      }
      case "market-reference": {
        const {projectId,referenceId,row}=base.extend({referenceId:projectIdSchema.optional(),row:referenceSchema}).parse(input);
        await ownerProject(user,projectId);
        if(!referenceId) return response(await db.marketReference.create({data:{...row,projectId}}));
        const updated=await db.marketReference.updateMany({where:{id:referenceId,projectId},data:row});
        if(!updated.count) return missing();
        return response(updated);
      }
      case "market-select": {
        const {projectId,id,selected}=base.extend({id:projectIdSchema,selected:z.boolean()}).parse(input);
        await ownerProject(user,projectId);
        const result=await db.marketReference.updateMany({where:{id,projectId},data:{selected}});
        if(!result.count) return missing();
        return response(result);
      }
      case "market-preview":
      case "market-import": {
        const {projectId,csv:text}=csv.parse(input);
        await ownerProject(user,projectId);
        const rows=previewCsv(text);
        if(action==="market-preview") return response(rows.map(({line,product,brand,issues})=>({line,product,brand,issues})));
        if(!rows.length || rows.some(r=>!r.data)) return invalid("Perbaiki baris yang gagal pada preview sebelum impor.");
        return response(await db.marketReference.createMany({data:rows.map(row=>({projectId,...row.data!}))}));
      }
      case "market-analyze": {
        const {projectId,mode,filters}=base.extend({mode:z.enum(["LIVE","DEMO"]).default("LIVE"),filters:z.object({
          family:z.string().max(80).optional(),currency:z.string().regex(/^[A-Z]{3}$/).optional(),min:z.number().nonnegative().optional(),max:z.number().nonnegative().optional(),
        }).refine(f=>(f.min===undefined&&f.max===undefined)||!!f.currency,"Pilih mata uang untuk membandingkan harga.")
          .refine(f=>f.max===undefined || f.min===undefined || f.max>=f.min,"Harga maksimum kurang dari minimum.").default({})}).parse(input);
        return response(await analyzePosition(user,projectId,filters,marketMode(user,mode)==="DEMO"));
      }
      case "studio-create": return response(await createDraft(user,base.extend({
        formulaId:projectIdSchema.optional(),positionId:projectIdSchema.optional(),ideaIndex:z.number().int().min(0).max(10).optional(),
        mode:z.enum(["LIVE","DEMO"]).optional(),localText:z.boolean().optional(),fields:z.unknown(),
      }).parse(input)));
      case "studio-caption": {
        const {draftId,caption,revision}=draft.extend({caption:z.string().trim().min(1).max(2200),revision:z.number().int().nonnegative().optional()}).parse(input);
        return response(await saveCaption(user,draftId,caption,revision));
      }
      case "studio-generate-caption": {
        const {draftId,...options}=draft.extend({localText:z.boolean().optional(),replace:z.boolean().optional(),revision:z.number().int().nonnegative().optional()}).parse(input);
        return response(await generateDraftCaption(user,draftId,options));
      }
      case "studio-image": {
        const {draftId,simulateFailure}=draft.extend({simulateFailure:z.boolean().optional()}).parse(input);
        return response(await generateStudioImage(user,draftId,simulateFailure));
      }
      case "studio-approve": {
        const {draftId,updatedAt}=draft.extend({updatedAt:z.iso.datetime().transform(x=>new Date(x))}).parse(input);
        return response(await approveDraft(user,draftId,updatedAt));
      }
      case "instagram-connect": {
        const {projectId}=base.parse(input);
        return response({url:await connectInstagram(user,projectId,request.headers)});
      }
      case "instagram-demo": return response(await connectDemoInstagram(user));
      case "instagram-publish": {
        const {draftId,simulate}=draft.extend({simulate:z.enum(["success","failure","timeout","unknown"]).optional()}).parse(input);
        return response(await publishInstagram(user,draftId,simulate));
      }
      case "instagram-reconcile": return response(await reconcileInstagram(user,draft.parse(input).draftId));
      default:return missing();
    }
  } catch(error){return apiError(error instanceof GeminiDraftError ? new HttpError(502,error.message) : error);}
}
