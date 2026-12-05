import assert from "node:assert/strict";
import test from "node:test";
import { db } from "../src/lib/db";
import { refreshMarket } from "../src/lib/market-refresh";

assert.match(new URL(process.env.DATABASE_URL!).pathname,/_qa(?:_|$)/,"Database QA terpisah wajib.");
test("Source isolation, shared leases, retention reduction and quota/manual interval guards",async t=>{
  const keys=["GNEWS_API_KEY","YOUTUBE_API_KEY","GNEWS_METADATA_ALLOWED","GNEWS_RETENTION_HOURS"];
  const old=keys.map(key=>process.env[key]),oldFetch=globalThis.fetch;
  t.after(async()=>{globalThis.fetch=oldFetch;keys.forEach((key,i)=>{if(old[i]===undefined)delete process.env[key];else process.env[key]=old[i];});await db.marketObservation.deleteMany({where:{mode:"LIVE"}});await db.marketRefresh.deleteMany({where:{mode:"LIVE"}});await db.$disconnect();});
  keys.forEach(key=>delete process.env[key]);
  process.env.GNEWS_API_KEY="fixture";process.env.YOUTUBE_API_KEY="fixture";process.env.GNEWS_METADATA_ALLOWED="true";process.env.GNEWS_RETENTION_HOURS="1";
  await db.marketObservation.deleteMany({where:{mode:"LIVE"}});await db.marketRefresh.deleteMany({where:{mode:"LIVE"}});
  const now=new Date(),minute=60000;
  await db.marketObservation.create({data:{mode:"LIVE",source:"GNEWS",externalId:"retention-fixture",title:"Old cache",url:"https://test.example/cache",publisher:"Fixture",fetchedAt:new Date(now.getTime()-120*minute),expiresAt:new Date(now.getTime()+1440*minute)}});
  let quota=false,gnewsCalls=0,youtubeCalls=0;
  globalThis.fetch=async input=>{
    const url=new URL(String(input));
    if(url.hostname==="gnews.io"){gnewsCalls++;return Response.json({error:"fixture-secret"},{status:quota?429:401});}
    youtubeCalls++;
    if(url.pathname.endsWith("/search"))return Response.json({items:[{id:{videoId:"public1"}}]});
    return Response.json({items:[{id:"public1",status:{privacyStatus:"public"},snippet:{title:"Review HMNS Alpha",channelTitle:"Fixture",publishedAt:now.toISOString()},statistics:{viewCount:"109"}}]});
  };
  const first=await refreshMarket("LIVE",{now});assert.deepEqual(first,["ERROR","READY"]);
  assert.equal(await db.marketObservation.count({where:{mode:"LIVE",source:"GNEWS"}}),0);
  assert.equal(await db.marketObservation.count({where:{mode:"LIVE",source:"YOUTUBE"}}),1);
  assert.deepEqual(await refreshMarket("LIVE",{manual:true,now:new Date(now.getTime()+minute)}),["skipped","skipped"]);
  assert.equal(gnewsCalls,1);assert.equal(youtubeCalls,2);
  quota=true;await refreshMarket("LIVE",{manual:true,now:new Date(now.getTime()+15*minute)});
  assert.equal((await db.marketRefresh.findUniqueOrThrow({where:{mode_source:{mode:"LIVE",source:"GNEWS"}}})).status,"QUOTA");
  const prior=gnewsCalls;await refreshMarket("LIVE",{manual:true,now:new Date(now.getTime()+30*minute)});assert.equal(gnewsCalls,prior,"Manual refresh must respect quota backoff");
});
