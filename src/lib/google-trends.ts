import { createHash,createHmac,timingSafeEqual } from "node:crypto";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { type Actor,HttpError,invalid,missing,needOwner } from "./access";
import { db } from "./db";
import { canCurateMarket,needMarketCurator,sharedTrendsWorkspaceId } from "./market-curation";
import { marketProducts } from "./market-position";
import { matchedProducts,type Product } from "./market-data";
import { inferTrendsFile,parseGoogleTrendsCsv,queryClassification,type TrendsRow } from "./google-trends-csv";

export const trendsMetadataSchema=z.object({seed:z.string().trim().min(2).max(150),region:z.string().trim().min(2).max(100),
  period:z.enum(["24H","7D"]),periodStart:z.iso.datetime(),periodEnd:z.iso.datetime(),listType:z.enum(["TOP","RISING"]),
  sourceUrl:z.string().trim().max(1000).url().refine(value=>{const url=new URL(value);return url.protocol==="https:"&&url.hostname==="trends.google.com"&&!url.username&&!url.password&&!url.port;},"Gunakan tautan HTTPS Google Trends asli."),
  confirmed:z.literal(true,"Konfirmasikan metadata setelah meninjau preview.")}).refine(value=>Math.abs(Date.parse(value.periodEnd)-Date.parse(value.periodStart)-(value.period==="24H"?24:168)*3600000)<60000,
    "Rentang tanggal harus sesuai pilihan 24 jam atau 7 hari.");
const sha=(data:string|Uint8Array)=>createHash("sha256").update(data).digest("hex");
function secret(){const key=process.env.BETTER_AUTH_SECRET;if(!key)throw new HttpError(503,"Secret sesi belum dikonfigurasi.");return key;}
const sign=(payload:string)=>createHmac("sha256",secret()).update("google-trends-preview."+payload).digest();
async function uploaded(form:FormData){
  const file=form.get("file");if(!(file instanceof File)||!file.name.toLowerCase().endsWith(".csv")||!file.size||file.size>1_000_000)return invalid("Pilih file CSV Google Trends maksimal 1 MB.");
  const bytes=new Uint8Array(await file.arrayBuffer());let text:string;
  try{text=new TextDecoder("utf-8",{fatal:true}).decode(bytes);}catch{return invalid("CSV harus berformat UTF-8. Ekspor ulang dari Google Trends.");}
  return {text,fileHash:sha(bytes),fileName:file.name.replaceAll("\\","/").split("/").at(-1)!.slice(0,220)};
}
function parse(text:string,listType:"TOP"|"RISING") {try{return parseGoogleTrendsCsv(text,listType);}catch(error){return invalid(error instanceof Error?error.message:"CSV tidak dapat dibaca.");}}
export async function previewGoogleTrends(actor:Actor,form:FormData){
  needMarketCurator(actor);const file=await uploaded(form),hint=inferTrendsFile(file.fileName);
  const listType=z.enum(["TOP","RISING"]).parse(form.get("listType")||hint.listType||"TOP");
  const data=parse(file.text,listType);
  const payload=Buffer.from(JSON.stringify({workspaceId:actor.workspaceId,userId:actor.userId,hash:file.fileHash,expires:Date.now()+30*60000})).toString("base64url");
  return {...data,fileName:file.fileName,fileHash:file.fileHash,hint,listType,previewToken:payload+"."+sign(payload).toString("base64url")};
}
function verifyPreview(actor:Actor,hash:string,token:unknown){
  if(typeof token!=="string"||token.length>1500)return invalid("Buka preview file sebelum menyimpan.");
  try{const [payload,signature]=token.split(".");const received=Buffer.from(signature,"base64url"),expected=sign(payload);
    const value=JSON.parse(Buffer.from(payload,"base64url").toString("utf8"));
    if(received.length!==expected.length||!timingSafeEqual(received,expected)||value.hash!==hash||value.workspaceId!==actor.workspaceId||value.userId!==actor.userId||!Number.isFinite(value.expires)||value.expires<Date.now())throw Error();
  }catch{return invalid("Preview tidak valid atau kedaluwarsa. Tampilkan preview lagi dengan akun dan file yang sama.");}
}
const metaSelect={id:true,fileName:true,seed:true,region:true,period:true,periodStart:true,periodEnd:true,listType:true,entryKind:true,sourceUrl:true,validCount:true,invalidCount:true,importedAt:true} as const;
export async function importGoogleTrends(actor:Actor,form:FormData){
  needMarketCurator(actor);const file=await uploaded(form);verifyPreview(actor,file.fileHash,form.get("previewToken"));
  const metadata=trendsMetadataSchema.parse(JSON.parse(String(form.get("metadata")??"{}")));
  const data=parse(file.text,metadata.listType);if(!data.validCount)return invalid("Tidak ada baris valid untuk disimpan. Periksa alasan pada preview.");
  const contextHash=sha(JSON.stringify({seed:metadata.seed.normalize("NFC").toLowerCase(),region:metadata.region.normalize("NFC").toLowerCase(),period:metadata.period,
    start:new Date(metadata.periodStart).toISOString(),end:new Date(metadata.periodEnd).toISOString(),listType:metadata.listType,entryKind:data.entryKind}));
  const workspaceId=sharedTrendsWorkspaceId()!;
  const where={workspaceId_fileHash_contextHash:{workspaceId,fileHash:file.fileHash,contextHash}};
  const prior=await db.googleTrendsImport.findUnique({where,select:metaSelect});if(prior)return {import:prior,duplicate:true};
  const {confirmed:_,...fields}=metadata;void _;
  try{const saved=await db.googleTrendsImport.create({data:{workspaceId,importedBy:actor.userId,fileName:file.fileName,fileHash:file.fileHash,contextHash,
      ...fields,periodStart:new Date(metadata.periodStart),periodEnd:new Date(metadata.periodEnd),entryKind:data.entryKind,
      rows:data.rows.filter(row=>!row.issues.length),invalidRows:data.rows.filter(row=>row.issues.length),validCount:data.validCount,invalidCount:data.invalidCount},select:metaSelect});
    return {import:saved,duplicate:false};
  }catch(error){if(error instanceof Prisma.PrismaClientKnownRequestError&&error.code==="P2002")return {import:await db.googleTrendsImport.findUniqueOrThrow({where,select:metaSelect}),duplicate:true};throw error;}
}
export async function googleTrendsView(actor:Actor,query:URLSearchParams){
  needOwner(actor);const canImport=canCurateMarket(actor),workspaceId=sharedTrendsWorkspaceId()??actor.workspaceId;
  const listType=z.enum(["TOP","RISING"]).parse(query.get("list")??"TOP"),entryKind=z.enum(["QUERY","TOPIC"]).parse(query.get("kind")??"QUERY");
  const imports=await db.googleTrendsImport.findMany({where:{workspaceId},select:metaSelect,orderBy:[{importedAt:"desc"},{id:"desc"}],take:150});
  const requested=query.get("import");
  const selected=await db.googleTrendsImport.findFirst({where:{workspaceId,listType,entryKind,...(requested?{id:requested}:{})},orderBy:[{importedAt:"desc"},{id:"desc"}],select:{...metaSelect,rows:true,invalidRows:true}});
  if(requested&&!selected)return missing();
  if(!selected)return {canImport,imports,selected:null,notes:[],matching:{productCount:0,verifiedCount:0,unmatchedCount:0}};
  const products=(await marketProducts(actor,"LIVE")).map(p=>{const words=p.brand.match(/[\p{L}\p{N}]+/gu)??[];const acronym=words.map(word=>word[0]).join("");
    return {...p,brandAliases:words.length>=3?[...(p.brandAliases??[]),acronym]:p.brandAliases};});
  const matched=new Map<string,Product>();
  const rows=(selected.rows as unknown as TrendsRow[]).map(row=>{
    const unrelated=selected.entryKind==="TOPIC"&&/\((?:island|instruments|fabric|plant|food|city|hue|body fluid|medical|chemical|unit|biology|tint|beer)\b/i.test(row.term);
    const found=unrelated?[]:matchedProducts(row.term,products);found.forEach(p=>matched.set(p.id,p));
    return {...row,classification:queryClassification(row.term,selected.entryKind as "QUERY"|"TOPIC"),products:found.map(p=>({id:p.id,name:[p.brand,p.name,p.variant].filter(Boolean).join(" "),url:p.url??p.notes[0]?.url??null,notes:p.notes.map(n=>n.name),notesVerified:!!p.notes.length})),
      matchStatus:found.length?(found.some(p=>p.notes.length)?"Cocok katalog · notes terverifikasi":"Cocok katalog · notes belum terverifikasi"):"Belum ada produk cocok"};
  });
  const notes=new Map<string,{name:string;products:{id:string;name:string;url:string}[]}>();
  for(const product of matched.values())for(const note of product.notes){const key=note.name.toLowerCase(),item=notes.get(key)??{name:note.name,products:[]};
    if(!item.products.some(p=>p.id===product.id))item.products.push({id:product.id,name:[product.brand,product.name,product.variant].filter(Boolean).join(" "),url:note.url});notes.set(key,item);}
  return {canImport,imports,selected:{...selected,rows,invalidRows:canImport?selected.invalidRows:[]},notes:[...notes.values()].sort((a,b)=>b.products.length-a.products.length),
    matching:{productCount:matched.size,verifiedCount:[...matched.values()].filter(p=>p.notes.length).length,unmatchedCount:rows.filter(row=>!row.products.length).length}};
}
