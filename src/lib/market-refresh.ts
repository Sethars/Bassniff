import { randomUUID } from "node:crypto";
import type { MarketMode, MarketSource, Prisma, RefreshStatus } from "@prisma/client";
import { z } from "zod";
import { db } from "./db";
import { canonicalUrl, day, marketSources, perfumeQuery, type Observation } from "./market-data";

const minute = 60_000;
const timeout = 20_000;
export const refreshInterval = () => Math.max(1, Math.min(1440, Number(process.env.MARKET_REFRESH_MINUTES)||60))*minute;
const manualInterval = () => Math.max(1, Number(process.env.MARKET_MANUAL_MINUTES)||15)*minute;
class SourceFailure extends Error {
  constructor(public status: RefreshStatus, message: string, public retryMs = 0) { super(message); }
}
export function sourceEnabled(source: MarketSource, mode: MarketMode) {
  if (mode === "DEMO") return process.env.DEMO_MODE === "true";
  if (source === "GNEWS") return !!process.env.GNEWS_API_KEY && process.env.GNEWS_METADATA_ALLOWED === "true";
  if (source === "YOUTUBE") return !!process.env.YOUTUBE_API_KEY;
  return !!(process.env.TIKTOK_MCP_URL && process.env.TIKTOK_MCP_TOKEN && process.env.TIKTOK_MCP_TOOL && process.env.TIKTOK_MCP_PARAMS);
}
async function request(input: URL, init: RequestInit = {}) {
  const response = await fetch(input,{ ...init, redirect:"error", signal:AbortSignal.timeout(timeout), cache:"no-store" });
  if (response.status===429) {
    const retry = response.headers.get("retry-after");
    const delay = retry ? Number.isFinite(Number(retry)) ? Number(retry)*1000 : Date.parse(retry)-Date.now() : 0;
    throw new SourceFailure("QUOTA","Batas kuota sumber tercapai.",Math.max(0,delay || 0));
  }
  if (response.status===403) {
    const error=(await response.text()).slice(0,2000);
    if (/quota|rate limit|daily limit|request limit/i.test(error)) {
      throw new SourceFailure("QUOTA","Batas kuota sumber tercapai.",6*60*minute);
    }
  }
  if (!response.ok) throw new SourceFailure("ERROR","Provider menolak permintaan ("+response.status+").");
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
    from:new Date(now.getTime()-14*day).toISOString(),apikey:process.env.GNEWS_API_KEY!}).toString();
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
    relevanceLanguage:"id",publishedAfter:new Date(now.getTime()-14*day).toISOString(),maxResults:"20",key:process.env.YOUTUBE_API_KEY!}).toString();
  const results = z.object({items:z.array(z.object({id:z.object({videoId:z.string()})}))}).parse(await (await request(search)).json());
  if (!results.items.length) return [];
  const url = new URL(root+"videos");
  url.search = new URLSearchParams({part:"snippet,statistics",id:results.items.map(i=>i.id.videoId).join(","),key:process.env.YOUTUBE_API_KEY!}).toString();
  const response = await request(url);
  const data = z.object({items:z.array(z.object({id:z.string().regex(/^[A-Za-z0-9_-]{1,40}$/),
    snippet:z.object({title:z.string(),channelTitle:z.string(),publishedAt:z.string()}),
    statistics:z.object({viewCount:z.string().regex(/^\d+$/).optional()}).optional()}))}).parse(await response.json());
  return data.items.map(v=>({source:"YOUTUBE",externalId:v.id,title:v.snippet.title.slice(0,500),publisher:v.snippet.channelTitle.slice(0,160),
    url:"https://www.youtube.com/watch?v="+v.id,publishedAt:dateOrNull(v.snippet.publishedAt),fetchedAt:now,
    metrics:{views:v.statistics?.viewCount ?? null}}));
}
const tiktokRows = z.array(z.object({ kind:z.enum(["keyword","hashtag"]), term:z.string().max(160), url:z.string().optional() })).max(100);
async function tiktok(now: Date): Promise<Observation[]> {
  const url = new URL(process.env.TIKTOK_MCP_URL!);
  if (url.protocol!=="https:" || !/(^|\.)tiktok\.com$/i.test(url.hostname) || url.username || url.password) {
    throw new SourceFailure("ERROR","Alamat MCP harus berasal dari TikTok resmi.");
  }
  const headers: Record<string,string> = { Authorization:"Bearer "+process.env.TIKTOK_MCP_TOKEN, Accept:"application/json, text/event-stream",
    "Content-Type":"application/json" };
  async function call(body: object) {
    const response=await request(url,{method:"POST",headers,body:JSON.stringify({jsonrpc:"2.0",...body})});
    const raw=await response.text();
    if (!raw) return null;
    const messages=raw.startsWith("{") ? [JSON.parse(raw)] : raw.split(/\r?\n/).filter(l=>l.startsWith("data:")).map(l=>JSON.parse(l.slice(5)));
    const envelope=messages.find(m=>m.result || m.error);
    if (!envelope || envelope.error) throw new SourceFailure("ERROR","Tool tren ditolak atau tidak tersedia pada MCP.");
    return { result:envelope.result, session:response.headers.get("mcp-session-id") };
  }
  const initialized=await call({id:1,method:"initialize",params:{protocolVersion:"2025-03-26",capabilities:{},clientInfo:{name:"Bassniff",version:"0.1"}}});
  if (initialized?.session) headers["Mcp-Session-Id"]=initialized.session;
  if (initialized?.result.protocolVersion) headers["MCP-Protocol-Version"]=initialized.result.protocolVersion;
  await call({method:"notifications/initialized"});
  const data=await call({id:2,method:"tools/call",params:{name:process.env.TIKTOK_MCP_TOOL,arguments:JSON.parse(process.env.TIKTOK_MCP_PARAMS!)}});
  if (data?.result.isError) throw new SourceFailure("ERROR","Tool tren TikTok belum mendapat izin atau sedang gagal.");
  const rows=tiktokRows.parse(data?.result.structuredContent?.items);
  return rows.map(row=>({source:"TIKTOK",externalId:row.kind+":"+row.term,title:row.term,
    url:canonicalUrl(row.url??"")??"https://ads.tiktok.com/business/creativecenter/",publisher:"TikTok Social MCP",
    fetchedAt:now,publishedAt:null,metrics:{kind:row.kind}}));
}
function demo(source: MarketSource, now: Date): Observation[] {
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
  if (source==="YOUTUBE") return [{source,title:"Ulasan Studio Awan Gerimis Pagi EDP",publisher:"Channel simulasi",
    url:"https://video-parfum.example/gerimis",externalId:"gerimis",publishedAt:new Date(now.getTime()-day),fetchedAt:now,
    metrics:{views:String(1402+hour)}}];
  return [{source,title:"#parfumlokal",publisher:"TikTok · simulasi",url:"https://tren-parfum.example/parfumlokal",
    externalId:"hashtag-local",publishedAt:null,fetchedAt:now,metrics:{kind:"hashtag"}}];
}

export type MarketFetcher = (source: MarketSource, mode: MarketMode, now: Date)=>Promise<Observation[]>;
const fetchSource: MarketFetcher = async (source,mode,now)=> mode==="DEMO" ? demo(source,now) :
  source==="GNEWS" ? gnews(now) : source==="YOUTUBE" ? youtube(now) : tiktok(now);

export async function refreshMarket(mode: MarketMode, options: { manual?:boolean; now?:Date; fetcher?:MarketFetcher } = {}) {
  const now = options.now ?? new Date();
  await db.marketRefresh.createMany({data:marketSources.map(source=>({source,mode})),skipDuplicates:true});
  await db.marketObservation.deleteMany({where:{mode,expiresAt:{lte:now}}});
  return Promise.all(marketSources.map(async source=>{
    const key={mode,source};
    if (!sourceEnabled(source,mode) && !options.fetcher) {
      await db.marketRefresh.updateMany({where:{...key,OR:[{leaseUntil:null},{leaseUntil:{lte:now}}]},data:{status:"UNCONFIGURED",lease:null,leaseUntil:null,
        detail:source==="GNEWS" ? "Perlu API key dan izin penyimpanan metadata dari paket GNews." : "Akses sumber belum dikonfigurasi."}});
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
      rows=await (options.fetcher??fetchSource)(source,mode,now);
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
      if (mode==="DEMO" || (source==="TIKTOK" && (status==="READY" || status==="EMPTY"))) {
        await tx.marketObservation.deleteMany({where:key});
      }
      for (const row of rows) {
        const data={ title:row.title, url:row.url, publisher:row.publisher, publishedAt:row.publishedAt, fetchedAt:now,
          expiresAt:new Date(now.getTime()+(source==="TIKTOK"?day:source==="GNEWS" && mode==="LIVE" ? Math.max(1,Math.min(720,Number(process.env.GNEWS_RETENTION_HOURS)||720))*60*minute : 30*day)), metrics:row.metrics as Prisma.InputJsonValue | undefined };
        await tx.marketObservation.upsert({where:{mode_source_externalId:{...key,externalId:row.externalId}},
          create:{...key,externalId:row.externalId,...data},update:data});
      }
    },{timeout:15000});
    return status;
  }));
}
