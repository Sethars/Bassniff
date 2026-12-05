import assert from "node:assert/strict";
import test from "node:test";
import { fetchMarketSource, SourceFailure, sourceEnabled } from "../src/lib/market-refresh";
import { marketSourceConfiguration,marketStatusLabel } from "../src/lib/market-sources";

test("Live providers: metadata permission, Free delay, independent configuration, safe error categories and public video views",async t=>{
  const names=["GNEWS_API_KEY","GNEWS_METADATA_ALLOWED","GNEWS_PLAN","GNEWS_RETENTION_HOURS","YOUTUBE_API_KEY"];
  const old=names.map(name=>process.env[name]),oldFetch=globalThis.fetch;
  t.after(()=>{globalThis.fetch=oldFetch;names.forEach((name,i)=>{if(old[i]===undefined)delete process.env[name];else process.env[name]=old[i];});});
  names.forEach(name=>delete process.env[name]);
  process.env.GNEWS_API_KEY="fixture-gnews-secret";process.env.YOUTUBE_API_KEY="fixture-youtube-secret";
  assert.equal(sourceEnabled("GNEWS","LIVE"),false);assert.equal(sourceEnabled("YOUTUBE","LIVE"),true);
  process.env.GNEWS_METADATA_ALLOWED="true";process.env.GNEWS_PLAN="free";process.env.GNEWS_RETENTION_HOURS="24";
  assert.equal(sourceEnabled("GNEWS","LIVE"),true);assert.match(marketSourceConfiguration("GNEWS","LIVE").notice!,/12 jam/);
  process.env.GNEWS_RETENTION_HOURS="0";assert.equal(sourceEnabled("GNEWS","LIVE"),false);process.env.GNEWS_RETENTION_HOURS="24";
  const now=new Date("2026-12-05T12:00:00Z");
  globalThis.fetch=async(input)=>{
    const url=new URL(String(input));assert.equal(url.searchParams.get("to"),"2026-12-05T00:00:00.000Z");assert.equal(url.searchParams.get("max"),"10");
    return Response.json({articles:[{title:"HMNS Alpha parfum",url:"https://news.example/alpha?utm_source=fixture",publishedAt:"2026-12-04T12:00:00Z",source:{name:"News"},content:"Not retained",image:"Not retained"}]});
  };
  const news=await fetchMarketSource("GNEWS","LIVE",now);assert.equal(news.length,1);assert.equal(news[0].url,"https://news.example/alpha");
  assert.ok(!JSON.stringify(news).includes("Not retained"));
  let calls=0;
  globalThis.fetch=async(input)=>{
    calls++;const url=new URL(String(input));
    if(url.pathname.endsWith("/search"))return Response.json({items:[{id:{videoId:"public1"}},{id:{videoId:"private1"}},{id:{videoId:"unlisted1"}}]});
    assert.equal(url.searchParams.get("part"),"snippet,statistics,status");
    return Response.json({items:["public","private","unlisted"].map(privacyStatus=>({id:privacyStatus+"1",status:{privacyStatus},snippet:{title:"Review HMNS Alpha",channelTitle:"Public reviewer",publishedAt:"2026-12-04T12:00:00Z"},statistics:{viewCount:"5021"}}))});
  };
  const videos=await fetchMarketSource("YOUTUBE","LIVE",now);assert.equal(calls,2);assert.equal(videos.length,1);assert.equal(videos[0].externalId,"public1");assert.deepEqual(videos[0].metrics,{views:"5021"});
  for(const [status,reason,expected,label] of [[403,"SERVICE_DISABLED","ERROR","API menolak akses"],[401,"forbidden","ERROR","API menolak akses"],[400,"API_KEY_INVALID","ERROR","API menolak akses"],[403,"quotaExceeded","QUOTA","Kuota tercapai"],[429,"limit","QUOTA","Kuota tercapai"],[503,"temporary","ERROR","Gagal mengambil data"]] as const) {
    globalThis.fetch=async()=>Response.json({error:{reason,message:"fixture-youtube-secret"}},{status});
    await assert.rejects(fetchMarketSource("YOUTUBE","LIVE",now),(error:unknown)=>{
      assert.ok(error instanceof SourceFailure);assert.equal(error.status,expected);assert.ok(!error.message.includes("fixture-youtube-secret"));
      assert.equal(marketStatusLabel("YOUTUBE",error.status,error.message,0),label);return true;
    });
  }
  assert.equal(marketStatusLabel("GNEWS","READY",null,0),"Terhubung · Belum ada hasil cocok");
});
