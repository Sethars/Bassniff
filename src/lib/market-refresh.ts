import { randomUUID } from "node:crypto";
import type { MarketMode, Prisma, RefreshStatus } from "@prisma/client";
import { z } from "zod";
import { db } from "./db";
import { canonicalUrl, day, marketSources, perfumeQuery, type Observation, type ActiveMarketSource } from "./market-data";
import { gnewsRetentionHours, marketSourceConfiguration } from "./market-sources";

const minute = 60_000;
const timeout = 20_000;
export const refreshInterval = () => Math.max(1, Math.min(1440, Number(process.env.MARKET_REFRESH_MINUTES)||60))*minute;
const manualInterval = () => Math.max(1, Number(process.env.MARKET_MANUAL_MINUTES)||15)*minute;
export class SourceFailure extends Error {
  constructor(public status: RefreshStatus, message: string, public retryMs = 0) { super(message); }
}
export function sourceEnabled(source: ActiveMarketSource, mode: MarketMode) {
  return marketSourceConfiguration(source,mode).enabled;
}
async function request(input: URL, init: RequestInit = {}) {
  let response:Response;
  try {response=await fetch(input,{ ...init, redirect:"error", signal:AbortSignal.timeout(timeout), cache:"no-store" });}
  catch {throw new SourceFailure("ERROR","Tidak dapat menghubungi API. Periksa koneksi dan coba lagi pada jadwal berikutnya.");}
  if (response.status===429) {
    const retry = response.headers.get("retry-after");
    const delay = retry ? Number.isFinite(Number(retry)) ? Number(retry)*1000 : Date.parse(retry)-Date.now() : 0;
    throw new SourceFailure("QUOTA","Batas kuota sumber tercapai.",Math.max(0,delay || 0));
  }
  if (!response.ok) {
    // Inspect provider reasons in memory only; never log or return its raw body/URL.
    const error=(await response.text()).slice(0,4000);
    if (/quota|rate.?limit|daily.?limit|request.?limit|RESOURCE_EXHAUSTED/i.test(error)) {
      throw new SourceFailure("QUOTA","Batas kuota sumber tercapai.",6*60*minute);
    }
    if(/accessNotConfigured|SERVICE_DISABLED|serviceDisabled|API has not been used|it is disabled/i.test(error))
      throw new SourceFailure("ERROR","API menolak akses. Aktifkan YouTube Data API v3 di Google Cloud project milik key tersebut, lalu tunggu propagasi.");
    if([401,403].includes(response.status) || /API_KEY_INVALID|keyInvalid|API key not valid/i.test(error))
      throw new SourceFailure("ERROR","API menolak akses (HTTP "+response.status+"). Periksa key, pembatasan request backend, dan izin project/paket.");
    throw new SourceFailure("ERROR",response.status>=500?"Layanan API sedang bermasalah. Worker akan mencoba lagi pada jadwal berikutnya.":"Permintaan API tidak valid (HTTP "+response.status+"). Periksa parameter integrasi.");
  }
  return response;
}
function dateOrNull(v: string) {
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}
const gnewsArticle = z.object({title:z.string(),url:z.string(),publishedAt:z.string(),source:z.object({name:z.string()})});
async function gnews(now: Date): Promise<Observation[]> {
  const url = new URL("https://gnews.io/api/v4/search");
  url.search = new URLSearchParams({q:perfumeQuery,lang:"id",country:"id",max:"10",sortby:"publishedAt",
    from:new Date(now.getTime()-14*day).toISOString(),
    ...(process.env.GNEWS_PLAN==="free"?{to:new Date(now.getTime()-day/2).toISOString()}:{}),apikey:process.env.GNEWS_API_KEY!.trim()}).toString();
  const data = z.object({articles:z.array(gnewsArticle)}).parse(await (await request(url)).json());
  return data.articles.flatMap(row=>{
    const canonical = canonicalUrl(row.url), publishedAt = dateOrNull(row.publishedAt);
    return canonical && publishedAt ? [{source:"GNEWS", externalId:canonical, title:row.title.slice(0,500), url:canonical,
      publisher:row.source.name.slice(0,160), publishedAt, fetchedAt:now}] : [];
  });
}
async function youtube(now: Date): Promise<Observation[]> {
  const root = "https://www.googleapis.com/youtube/v3/";
  const search = new URL(root+"search");
  search.search = new URLSearchParams({part:"snippet",type:"video",q:"review parfum lokal Indonesia",regionCode:"ID",
    relevanceLanguage:"id",publishedAfter:new Date(now.getTime()-14*day).toISOString(),maxResults:"20",key:process.env.YOUTUBE_API_KEY!.trim()}).toString();
  const results = z.object({items:z.array(z.object({id:z.object({videoId:z.string()})}))}).parse(await (await request(search)).json());
  if (!results.items.length) return [];
  const url = new URL(root+"videos");
  url.search = new URLSearchParams({part:"snippet,statistics,status",id:results.items.map(i=>i.id.videoId).join(","),key:process.env.YOUTUBE_API_KEY!.trim()}).toString();
  const response = await request(url);
  const data = z.object({items:z.array(z.object({id:z.string().regex(/^[A-Za-z0-9_-]{1,40}$/),
    snippet:z.object({title:z.string(),channelTitle:z.string(),publishedAt:z.string()}),
    status:z.object({privacyStatus:z.enum(["public","private","unlisted"])}),
    statistics:z.object({viewCount:z.string().regex(/^\d+$/).optional()}).optional()}))}).parse(await response.json());
  return data.items.filter(v=>v.status.privacyStatus==="public").map(v=>({source:"YOUTUBE",externalId:v.id,title:v.snippet.title.slice(0,500),publisher:v.snippet.channelTitle.slice(0,160),
    url:"https://www.youtube.com/watch?v="+v.id,publishedAt:dateOrNull(v.snippet.publishedAt),fetchedAt:now,
    metrics:{views:v.statistics?.viewCount ?? null}}));
}
function demo(source: ActiveMarketSource, now: Date): Observation[] {
  const date = now.toISOString().slice(0,10), hour=now.getUTCHours();
  const titles = [
    ["Lens Studio", "Studio Awan Gerimis Pagi EDP, ulasan parfum harian bernuansa hujan"],
    ["Ruang Wangi", "Ruang Atsiri Cahaya Sore Intense kembali dibicarakan komunitas parfum"],
    ["Catatan Parfum", "Mengulas Studio Awan Gerimis Pagi EDP dan inspirasi teh hijau"],
    ["Warta Duplikat", "Mengulas Studio Awan Gerimis Pagi EDP dan inspirasi teh hijau"],
    ["Panel Lokal", "Mencoba Arsip Aroma Dedeka EDP, rilis yang ramai diperbincangkan"],
    ["Ruang Wangi", "Pilihan parfum hangat: Ruang Atsiri Cahaya Sore Intense"],
  ];
  if (source==="GNEWS") return titles.slice(0,5+hour%2).map(([publisher,title],i)=>({
    source, title, publisher, externalId:date+"/"+i, url:"https://artikel-parfum.example/"+date+"/"+i,
    publishedAt:new Date(now.getTime()-(1+i%3)*day/2),fetchedAt:now }));
  return [{source,title:"Ulasan Studio Awan Gerimis Pagi EDP",publisher:"Channel simulasi",
    url:"https://video-parfum.example/gerimis",externalId:"gerimis",publishedAt:new Date(now.getTime()-day),fetchedAt:now,
    metrics:{views:String(1402+hour)}}];

}

export type MarketFetcher = (source: ActiveMarketSource, mode: MarketMode, now: Date)=>Promise<Observation[]>;
export const fetchMarketSource: MarketFetcher = async (source,mode,now)=> mode==="DEMO" ? demo(source,now) :
  source==="GNEWS" ? gnews(now) : youtube(now);

export async function refreshMarket(mode: MarketMode, options: { manual?:boolean; now?:Date; fetcher?:MarketFetcher } = {}) {
  const now = options.now ?? new Date();
  await db.marketRefresh.createMany({data:marketSources.map(source=>({source,mode})),skipDuplicates:true});
  const retention=(gnewsRetentionHours()??720)*60*minute;
  await db.marketObservation.deleteMany({where:{mode,source:{in:[...marketSources]},OR:[{expiresAt:{lte:now}},
    ...(mode==="LIVE"?[{source:"GNEWS" as const,fetchedAt:{lte:new Date(now.getTime()-retention)}}]:[])]}});
  return Promise.all(marketSources.map(async source=>{
    const key={mode,source};
    if (!sourceEnabled(source,mode) && !options.fetcher) {
      await db.marketRefresh.updateMany({where:{...key,OR:[{leaseUntil:null},{leaseUntil:{lte:now}}]},data:{status:"UNCONFIGURED",lease:null,leaseUntil:null,
        detail:marketSourceConfiguration(source,mode).detail}});
      return "unconfigured";
    }
    const lease=randomUUID();
    const claim=await db.marketRefresh.updateMany({where:{...key,AND:[
      {OR:[{leaseUntil:null},{leaseUntil:{lte:now}}]},
      {OR:[{nextRunAt:null},{nextRunAt:{lte:now}},...(options.manual ? [{status:{not:"QUOTA" as const},lastAttempt:{lte:new Date(now.getTime()-manualInterval())}}] : [])]},
    ]},data:{status:"RUNNING",lease,leaseUntil:new Date(now.getTime()+3*minute),lastAttempt:now,detail:null}});
    if (!claim.count) return "skipped";
    let rows: Observation[] = [], status: RefreshStatus, detail: string|null = null, retry=0;
    try {
      rows=await (options.fetcher??fetchMarketSource)(source,mode,now);
      status=rows.length?"READY":"EMPTY";
    } catch(error) {
      status=error instanceof SourceFailure ? error.status : "ERROR";
      detail=error instanceof SourceFailure ? error.message : "Koneksi atau bentuk data provider gagal diverifikasi.";
      retry=error instanceof SourceFailure ? error.retryMs : 0;
    }
    await db.$transaction(async tx=>{
      const updated=await tx.marketRefresh.updateMany({where:{...key,lease},data:{status,detail,lease:null,leaseUntil:null,
        nextRunAt:new Date(now.getTime()+Math.max(refreshInterval(),retry)),
        ...(status==="READY" || status==="EMPTY" ? {lastSuccess:now} : {})}});
      if (!updated.count) return;
      if (mode==="DEMO") {
        await tx.marketObservation.deleteMany({where:key});
      }
      for (const row of rows) {
        const data={ title:row.title, url:row.url, publisher:row.publisher, publishedAt:row.publishedAt, fetchedAt:now,
          expiresAt:new Date(now.getTime()+(source==="GNEWS" && mode==="LIVE" ? retention : 30*day)), metrics:row.metrics as Prisma.InputJsonValue | undefined };
        await tx.marketObservation.upsert({where:{mode_source_externalId:{...key,externalId:row.externalId}},
          create:{...key,externalId:row.externalId,...data},update:data});
      }
    },{timeout:15000});
    return status;
  }));
}
