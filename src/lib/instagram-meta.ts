import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import type { InstagramAccount, InstagramPublication } from "@prisma/client";
import { z } from "zod";
import { type Actor, HttpError, invalid, missing } from "./access";
import { db } from "./db";
import { instagramMode, lockDraft } from "./instagram-studio";
import { ownerProject } from "./market-position";
import { auth } from "./auth";
import { needOwner } from "./access";

const scopes=["instagram_business_basic","instagram_business_content_publish"];
const graph="https://graph.instagram.com";
const version=()=>/^v\d{1,2}\.0$/.test(process.env.INSTAGRAM_GRAPH_VERSION??"") ? process.env.INSTAGRAM_GRAPH_VERSION! : "v25.0";
const remoteId=z.union([z.string().regex(/^\d+$/),z.number().int().safe().positive()]).transform(String);
function key() {
  const raw=process.env.INSTAGRAM_TOKEN_KEY??"", value=Buffer.from(raw,"base64");
  if(value.length!==32 || value.toString("base64")!==raw) throw new HttpError(503,"Konfigurasi enkripsi Instagram membutuhkan 32 byte acak dalam Base64.");
  return value;
}
const tokenContext = (workspace:string) => Buffer.from("bassniff:instagram:"+workspace);
function encrypt(value:string,workspace:string) {
  const iv=randomBytes(12), cipher=createCipheriv("aes-256-gcm",key(),iv);
  cipher.setAAD(tokenContext(workspace));
  return [iv,cipher.update(value,"utf8"),cipher.final(),cipher.getAuthTag()].map(x=>x.toString("base64url")).join(".");
}
function decrypt(cipher:string,workspace:string) {
  const [iv,start,end,tag]=cipher.split(".").map(x=>Buffer.from(x,"base64url"));
  const decipher=createDecipheriv("aes-256-gcm",key(),iv);
  decipher.setAAD(tokenContext(workspace));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(start),decipher.update(end),decipher.final()]).toString("utf8");
}
const hash = (token:string)=>createHash("sha256").update(token).digest("hex");
class MetaFailure extends Error {
  constructor(public confirmed: boolean, message:string) {super(message);}
}
async function meta(url:URL, body?:URLSearchParams, token?:string) {
  let response:Response;
  try {
    response=await fetch(url,{method:body?"POST":"GET",body,redirect:"error",cache:"no-store",
      signal:AbortSignal.timeout(15_000),headers:token?{Authorization:"Bearer "+token}:undefined});
  } catch { throw new MetaFailure(false,"Status dari Meta belum dapat dikonfirmasi."); }
  const data=await response.json().catch(()=>null);
  if(!response.ok || data?.error) {
    const known=!!data?.error && response.status<500;
    const code=typeof data?.error?.code==="number" ? " (kode "+data.error.code+")":"";
    throw new MetaFailure(known,"Permintaan ditolak Meta"+code+". Periksa akses akun dan media.");
  }
  return data;
}
function credentials() {
  const id=process.env.INSTAGRAM_APP_ID, secret=process.env.INSTAGRAM_APP_SECRET, redirect=process.env.INSTAGRAM_REDIRECT_URI;
  if(!id || !secret || !redirect || !redirect.startsWith("https://")) throw new HttpError(503,"OAuth Meta belum dikonfigurasi.");
  key();
  return {id,secret,redirect};
}

async function ownerSessionHash(actor:Actor,headers?:Headers) {
  needOwner(actor);
  const session=headers ? await auth.api.getSession({headers}) : null;
  if(!session || session.user.id!==actor.userId) throw new HttpError(403,"Mulai koneksi Instagram dari sesi Brand Owner yang aktif.");
  return hash(session.session.id);
}
export function instagramSetup() {
  let encrypted=false;
  try { key();encrypted=true; } catch { /* Report readiness without exposing secrets. */ }
  let callback=false;
  try {
    const url=new URL(process.env.INSTAGRAM_REDIRECT_URI??"");
    callback=url.protocol==="https:" && url.pathname==="/api/instagram/callback" && !url.search && !url.hash && !url.username && !url.password;
  } catch { /* Missing configuration is expected in local mode. */ }
  const requirements=[
    {label:"Instagram App ID",ready:/^\d+$/.test(process.env.INSTAGRAM_APP_ID??"")},
    {label:"Instagram App Secret",ready:!!process.env.INSTAGRAM_APP_SECRET?.trim()},
    {label:"Callback HTTPS /api/instagram/callback",ready:callback},
    {label:"Kunci enkripsi token",ready:encrypted},
  ];
  return {oauthConfigured:requirements.every(item=>item.ready),liveMediaConfigured:publicMediaConfigured(),
    livePublishEnabled:process.env.INSTAGRAM_ALLOW_PUBLISH==="true",requirements,
    callbackPath:"/api/instagram/callback",requiredScopes:scopes};
}
export async function connectInstagram(actor:Actor,projectId?:string,headers?:Headers) {
  const sessionHash=await ownerSessionHash(actor,headers);
  if(projectId) await ownerProject(actor,projectId);
  const {id,redirect}=credentials();
  const state=randomBytes(32).toString("base64url");
  await db.instagramOAuthState.deleteMany({where:{expiresAt:{lte:new Date()}}});
  await db.instagramOAuthState.create({data:{hash:hash(state),sessionHash,userId:actor.userId,workspaceId:actor.workspaceId,projectId,
    expiresAt:new Date(Date.now()+10*60_000)}});
  const url=new URL("https://www.instagram.com/oauth/authorize");
  url.search=new URLSearchParams({client_id:id,redirect_uri:redirect,response_type:"code",state,scope:scopes.join(","),enable_fb_login:"0"}).toString();
  return url.toString();
}
export async function completeInstagram(actor:Actor,state:string,code:string,headers?:Headers) {
  const sessionHash=await ownerSessionHash(actor,headers);
  if(!/^[a-zA-Z0-9_-]{43}$/.test(state) || !code || code.length>3500) return invalid("Parameter OAuth tidak valid.");
  const {id,secret,redirect}=credentials(), where={hash:hash(state),sessionHash,workspaceId:actor.workspaceId,userId:actor.userId,expiresAt:{gt:new Date()}};
  const stored=await db.instagramOAuthState.findFirst({where});
  if(!stored || !(await db.instagramOAuthState.deleteMany({where})).count) return invalid("Sesi OAuth kedaluwarsa atau sudah dipakai.");
  const body=new URLSearchParams({client_id:id,client_secret:secret,grant_type:"authorization_code",redirect_uri:redirect,code});
  const raw=await meta(new URL("https://api.instagram.com/oauth/access_token"),body);
  const short=z.object({access_token:z.string().min(1),permissions:z.union([z.string(),z.array(z.string())]).optional()})
    .parse(Array.isArray(raw?.data)&&raw.data.length===1?raw.data[0]:raw);
  const granted=typeof short.permissions==="string" ? short.permissions.split(/[ ,]+/).filter(Boolean) : short.permissions??[];
  if(!granted.includes(scopes[0])) throw new HttpError(403,"Akses akun Instagram profesional belum diberikan.");
  const exchange=new URL(graph+"/access_token");
  exchange.search=new URLSearchParams({grant_type:"ig_exchange_token",client_secret:secret,access_token:short.access_token}).toString();
  const token=z.object({access_token:z.string().min(1),expires_in:z.number().positive()}).parse(await meta(exchange));
  const url=new URL(graph+"/"+version()+"/me");
  url.searchParams.set("fields","user_id,username");
  const profile=z.object({user_id:remoteId,username:z.string()}).parse(await meta(url,undefined,token.access_token));
  const account={accountId:profile.user_id,username:profile.username,scopes:granted,
    tokenCipher:encrypt(token.access_token,actor.workspaceId),expiresAt:new Date(Date.now()+token.expires_in*1000)};
  await db.instagramAccount.upsert({where:{workspaceId_mode:{workspaceId:actor.workspaceId,mode:"LIVE"}},
    create:{workspaceId:actor.workspaceId,mode:"LIVE",...account},update:account});
  return stored.projectId;
}
export async function connectDemoInstagram(actor:Actor) {
  needOwner(actor);
  instagramMode(actor,"DEMO");
  const account={accountId:"simulasi-"+actor.workspaceId,username:"bassniff_studio_simulasi",scopes};
  const row=await db.instagramAccount.upsert({where:{workspaceId_mode:{workspaceId:actor.workspaceId,mode:"DEMO"}},
    create:{workspaceId:actor.workspaceId,mode:"DEMO",...account},update:account});
  return {username:row.username,mode:row.mode};
}

function publicBase() {
  const raw=process.env.INSTAGRAM_PUBLIC_MEDIA_BASE;
  if(!raw) return null;
  try {
    const url=new URL(raw);
    if(url.protocol!=="https:" || !url.hostname.includes(".") || /\.(?:local|localhost|test|internal|example)$/i.test(url.hostname) ||
      isIP(url.hostname) || url.username || url.password || url.search || url.hash) return null;
    return url;
  } catch {return null;}
}
export const publicMediaConfigured = ()=>!!publicBase();
const asset=z.object({id:z.string().max(100),revision:z.string().uuid(),expires:z.number().int()});
function signAsset(id:string,revision:string) {
  const base=publicBase();
  if(!base) throw new HttpError(409,"URL media HTTPS untuk Meta belum siap. Unduh gambar dan salin caption.");
  const payload=Buffer.from(JSON.stringify({id,revision,expires:Date.now()+30*60_000})).toString("base64url");
  const signature=createHmac("sha256",key()).update("media."+payload).digest("base64url");
  base.pathname=base.pathname.replace(/\/$/,"")+"/api/instagram/media/"+payload+"."+signature;
  return base.href;
}
export async function publicAsset(token:string) {
  if(!/^[A-Za-z0-9_-]{1,400}\.[A-Za-z0-9_-]{43}$/.test(token)) return missing();
  const [payload,sig]=token.split(".");
  const config=process.env.INSTAGRAM_TOKEN_KEY;
  if(!config) return missing();
  const expected=createHmac("sha256",key()).update("media."+payload).digest();
  const received=Buffer.from(sig,"base64url");
  if(received.length!==expected.length || !timingSafeEqual(received,expected)) return missing();
  const {id,revision,expires}=asset.parse(JSON.parse(Buffer.from(payload,"base64url").toString("utf8")));
  if(expires<Date.now()) return missing();
  const row=await db.instagramDraft.findFirst({where:{id,mode:"LIVE",imageRevision:revision,
    publications:{some:{revision,status:{in:["CREATING","SENDING","UNKNOWN","PUBLISHED"]}}}},select:{visual:true}});
  if(!row?.visual) return missing();
  return row.visual;
}

export type DemoMeta = "success" | "failure" | "timeout" | "unknown";
function provider(account:InstagramAccount,simulation:DemoMeta="success") {
  const sim=account.mode==="DEMO";
  const token=sim ? undefined : decrypt(account.tokenCipher!,account.workspaceId);
  return {
    async create(imageUrl:string,caption:string) {
      if(sim) return "sim-"+simulation+"-"+randomBytes(6).toString("hex");
      const url=new URL(graph+"/"+version()+"/"+remoteId.parse(account.accountId)+"/media");
      return remoteId.parse((await meta(url,new URLSearchParams({image_url:imageUrl,caption}),token)).id);
    },
    async publish(containerId:string) {
      if(sim) {
        if(containerId.startsWith("sim-failure-")) throw new MetaFailure(true,"Simulasi Meta menolak publikasi.");
        if(containerId.startsWith("sim-timeout-") || containerId.startsWith("sim-unknown-")) throw new MetaFailure(false,"Simulasi respons publish hilang.");
        return "sim-post-"+containerId.slice(4);
      }
      const url=new URL(graph+"/"+version()+"/"+remoteId.parse(account.accountId)+"/media_publish");
      return remoteId.parse((await meta(url,new URLSearchParams({creation_id:containerId}),token)).id);
    },
    async status(containerId:string) {
      if(sim) return containerId.startsWith("sim-timeout-")?"PUBLISHED":"FINISHED";
      const url=new URL(graph+"/"+version()+"/"+remoteId.parse(containerId));
      url.searchParams.set("fields","status_code");
      return z.enum(["PUBLISHED","FINISHED","IN_PROGRESS","ERROR","EXPIRED"]).parse((await meta(url,undefined,token)).status_code);
    },
    async permalink(postId:string) {
      if(sim) return "https://instagram-simulasi.example/p/"+postId;
      const url=new URL(graph+"/"+version()+"/"+remoteId.parse(postId));
      url.searchParams.set("fields","permalink");
      const value=(await meta(url,undefined,token)).permalink;
      return typeof value==="string" && value.startsWith("https://www.instagram.com/") ? value : null;
    },
  };
}
async function accountFor(actor:Actor,mode:InstagramAccount["mode"],accountId?:string) {
  instagramMode(actor,mode);
  const account=await db.instagramAccount.findUnique({where:{workspaceId_mode:{workspaceId:actor.workspaceId,mode}}});
  if(!account || (accountId && account.accountId!==accountId)) throw new HttpError(409,"Hubungkan kembali akun tujuan yang sama untuk melanjutkan.");
  if(!scopes.every(s=>account.scopes.includes(s))) throw new HttpError(409,"Izin Instagram belum lengkap. Diperlukan akses akun dasar dan publikasi konten; hubungkan ulang akun.");
  if(mode==="LIVE" && (!account.tokenCipher || !account.expiresAt || account.expiresAt<=new Date())) {
    throw new HttpError(409,"Token atau izin publikasi akun belum siap. Hubungkan ulang akun profesional.");
  }
  return account;
}
async function sending(attempt:InstagramPublication,service:ReturnType<typeof provider>) {
  const claimed=await db.instagramPublication.updateMany({where:{id:attempt.id,status:"CREATING",containerId:attempt.containerId},data:{status:"SENDING"}});
  if(!claimed.count) return db.instagramPublication.findUniqueOrThrow({where:{id:attempt.id}});
  try {
    const postId=await service.publish(attempt.containerId!);
    await db.instagramPublication.update({where:{id:attempt.id},data:{status:"PUBLISHED",postId,error:null}});
    const permalink=await service.permalink(postId).catch(()=>null);
    return db.instagramPublication.update({where:{id:attempt.id},data:{permalink}});
  } catch(error) {
    const confirmed=error instanceof MetaFailure && error.confirmed;
    await db.instagramPublication.updateMany({where:{id:attempt.id,status:"SENDING"},data:{status:confirmed?"FAILED":"UNKNOWN",
      error:confirmed?error.message:"Status publikasi belum diketahui. Periksa container sebelum mencoba lagi."}});
    return db.instagramPublication.findUniqueOrThrow({where:{id:attempt.id}});
  }
}
export async function publishInstagram(actor:Actor,id:string,simulation:DemoMeta="success") {
  const prep=await db.$transaction(async tx=>{
    const draft=await lockDraft(tx,actor,id), previous=draft.publications[0];
    if(previous && previous.status!=="FAILED") return {previous};
    const account=await accountFor(actor,draft.mode);
    if(draft.mode==="LIVE" && process.env.INSTAGRAM_ALLOW_PUBLISH!=="true") throw new HttpError(409,"Publikasi live belum diaktifkan. Unduh gambar dan salin caption.");
    if(!draft.approvedAt || draft.imageStatus!=="READY" || !draft.imageRevision || draft.captionStatus!=="READY") return invalid("Tinjau caption dan gambar lalu setujui draf.");
    const image=draft.mode==="DEMO" ? "https://instagram-simulasi.example/visual" : signAsset(id,draft.imageRevision);
    const attempt=await tx.instagramPublication.create({data:{draftId:id,accountId:account.accountId,revision:draft.imageRevision,status:"CREATING"}});
    return {attempt,account,image,caption:draft.caption};
  });
  if("previous" in prep) return prep.previous;
  const service=provider(prep.account,simulation);
  try {
    const containerId=await service.create(prep.image,prep.caption);
    const ready=await db.instagramPublication.update({where:{id:prep.attempt.id},data:{containerId}});
    // Photo containers can still be processing. Keep the same container for the next status check.
    if(prep.account.mode==="LIVE") {
      const status=await service.status(containerId);
      if(status==="IN_PROGRESS") return ready;
      if(status==="EXPIRED" || status==="ERROR") return db.instagramPublication.update({where:{id:ready.id},data:{status:"FAILED",error:"Meta menolak atau menutup container."}});
      if(status!=="FINISHED") return ready;
    }
    return sending(ready,service);
  } catch(error) {
    const row=await db.instagramPublication.findUniqueOrThrow({where:{id:prep.attempt.id}});
    if(row.containerId) return row;
    return db.instagramPublication.update({where:{id:row.id},data:{status:"FAILED",error:error instanceof MetaFailure?error.message:"Gagal membuat container publikasi."}});
  }
}

export async function reconcileInstagram(actor:Actor,id:string) {
  const draft=await db.$transaction(tx=>lockDraft(tx,actor,id)), attempt=draft.publications[0];
  if(!attempt) return missing("Belum ada upaya publikasi.");
  if(attempt.status==="PUBLISHED" || attempt.status==="FAILED") return attempt;
  const old=Date.now()-attempt.updatedAt.getTime()>120_000;
  if(!attempt.containerId) {
    if(!old) return attempt;
    await db.instagramPublication.updateMany({where:{id:attempt.id,status:"CREATING",containerId:null},data:{status:"FAILED",error:"Pembuatan container berhenti sebelum publikasi dikirim."}});
    return db.instagramPublication.findUniqueOrThrow({where:{id:attempt.id}});
  }
  if(attempt.status==="SENDING" && !old) return attempt;
  const account=await accountFor(actor,draft.mode,attempt.accountId);
  const service=provider(account);
  const checked=await db.instagramPublication.updateMany({where:{id:attempt.id,status:attempt.status,
    ...(draft.mode==="LIVE" ? {OR:[{lastCheckedAt:null},{lastCheckedAt:{lte:new Date(Date.now()-60_000)}}]} : {})},data:{lastCheckedAt:new Date()}});
  if(!checked.count) return db.instagramPublication.findUniqueOrThrow({where:{id:attempt.id}});
  const status=await service.status(attempt.containerId).catch(()=>null);
  if(status==="FINISHED" && attempt.status==="CREATING") {
    if(draft.mode==="LIVE" && process.env.INSTAGRAM_ALLOW_PUBLISH!=="true") return attempt;
    return sending(attempt,service);
  }
  const next=status==="PUBLISHED" ? "PUBLISHED" : status==="EXPIRED" || status==="ERROR" ? "FAILED" : attempt.status==="SENDING" ? "UNKNOWN" : attempt.status;
  await db.instagramPublication.updateMany({where:{id:attempt.id,status:attempt.status},data:{status:next,
    ...(next==="PUBLISHED"?{error:null}:next==="FAILED"?{error:"Meta mengonfirmasi container gagal atau kedaluwarsa."}:{})}});
  return db.instagramPublication.findUniqueOrThrow({where:{id:attempt.id}});
}
