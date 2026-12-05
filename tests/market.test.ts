import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { canonicalUrl, day, demoProducts, matchedProducts, summarizeMarket, type Observation } from "../src/lib/market-data";
import { previewCsv } from "../src/lib/market-position";

const now=new Date("2026-12-05T00:00:00Z");
function article(id:string,title:string,days=1,url="https://sample.example/"+id):Observation {
  return {externalId:id,title,publisher:"Penerbit",url,source:"GNEWS",publishedAt:new Date(now.getTime()-days*day),fetchedAt:now};
}
test("Artikel dideduplikasi per URL dan judul sindikasi, dan nama ambigu dilewati",()=>{
  const products=demoProducts(now);
  assert.equal(matchedProducts("Gerimis Pagi EDP tanpa merek",products).length,0);
  assert.equal(matchedProducts("Studio Awan Gerimis Pagi tanpa varian",products).length,0);
  const headline="Parfum Studio Awan Gerimis Pagi EDP: ulasan tren baru";
  const data=[
    article("a",headline,1,"https://sample.example/a?utm_source=abc"),
    article("b",headline,1,"https://another.example/repost"),
    article("c","Judul diubah pada URL yang sama: Studio Awan Gerimis Pagi EDP",1,"https://sample.example/a"),
    article("d","Ulasan terbaru parfum Ruang Atsiri Cahaya Sore Intense",2),
    article("e","Kesan pertama parfum Arsip Aroma Dedeka EDP",2),
    article("f","Catatan lama Studio Awan Gerimis Pagi EDP",15),
  ];
  const result=summarizeMarket(products,data,{days:14,now});
  assert.equal(result.ranked.length,3);
  assert.equal(result.ranked.find(p=>p.id==="demo-gerimis")!.count,1);
  assert.equal(result.ranked.find(p=>p.id==="demo-gerimis")!.classification,"Rilis baru");
  assert.equal(result.verifiedCount,2);
  assert.equal(result.unverifiedCount,1);
  assert.equal(result.notes.find(n=>n.name==="Kayu cedar")?.products.length,2);
  assert.equal(canonicalUrl("javascript:alert(1)"),undefined);
});
test("CSV referensi menampilkan error per baris dan menerima tanda kutip",()=>{
  const csv=readFileSync("data/market/demo-references.csv","utf8").replace("Gerimis Pagi",'"Gerimis, Pagi"').replace("https://arsip-aroma.example/katalog/dedeka","javascript:alert(1)");
  const rows=previewCsv(csv);
  assert.equal(rows.length,3);
  assert.equal(rows[0].data?.product,"Gerimis, Pagi");
  assert.deepEqual(rows[0].data?.notes,["Sitrus","Kayu cedar","Teh hijau"]);
  assert.match(rows[2].issues.join(" "),/Tautan sumber/);
});

test("YouTube matches remain accessible without news and never inflate article or verified-note charts",()=>{
  const video={...article("video1","Ulasan Studio Awan Gerimis Pagi EDP"),source:"YOUTUBE" as const,metrics:{views:"5123"}};
  const result=summarizeMarket(demoProducts(now),[video,{...video}],{days:14,now});
  assert.equal(result.ranked.length,0);assert.equal(result.notes.length,0);
  assert.deepEqual(result.timeline.products,[]);assert.deepEqual(result.timeline.notes,[]);
  assert.equal(result.videoProducts.length,1);assert.equal(result.videoProducts[0].videos.length,1);
  assert.equal(result.timeline.videos.length,1);assert.equal(result.timeline.videos[0].total,1);
  assert.equal(result.timeline.videos[0].values.reduce((sum,value)=>sum+value,0),1);
  assert.deepEqual(result.videoProducts[0].videos[0].metrics,{views:"5123"});
  assert.deepEqual(result.sourceCounts.YOUTUBE,{cached:2,found:1,matched:1});
  assert.equal(summarizeMarket(demoProducts(now),[video],{days:14,now,family:"Floral"}).videoProducts.length,0);
  const old={...video,publishedAt:new Date(now.getTime()-20*day)};
  assert.equal(summarizeMarket(demoProducts(now),[old],{days:14,now}).videoProducts.length,0);
  assert.equal(summarizeMarket(demoProducts(now),[old],{days:30,now}).videoProducts.length,1);
  const unrelated=article("unrelated","Berita parfum tanpa nama produk yang dikenal");
  const news=summarizeMarket(demoProducts(now),[unrelated],{days:14,now});
  assert.equal(news.sourceCounts.GNEWS.found,1);assert.equal(news.sourceCounts.GNEWS.matched,0);assert.equal(news.ranked.length,0);
});

test("chart harian memakai tanggal WIB, artikel unik, dan produk unik per note",()=>{
  const products=demoProducts(now);
  const rows=[
    {...article("first","Ulasan Studio Awan Gerimis Pagi EDP edisi pertama"),publishedAt:new Date("2026-12-03T16:30:00Z")},
    {...article("second","Ulasan lain Studio Awan Gerimis Pagi EDP oleh panel"),publishedAt:new Date("2026-12-03T18:00:00Z")},
    {...article("third","Artikel ketiga Studio Awan Gerimis Pagi EDP untuk pengguna"),publishedAt:new Date("2026-12-03T19:00:00Z")},
    {...article("duplicate","Artikel ketiga Studio Awan Gerimis Pagi EDP untuk pengguna"),publishedAt:new Date("2026-12-03T19:00:00Z")},
    {...article("amber","Mencoba Ruang Atsiri Cahaya Sore Intense saat sore"),publishedAt:new Date("2026-12-03T20:00:00Z")},
    {...article("future","Berita Studio Awan Gerimis Pagi EDP di masa depan"),publishedAt:new Date("2026-12-06T00:00:00Z")},
    article("outside","Artikel lama Studio Awan Gerimis Pagi EDP",31),
  ];
  const result=summarizeMarket(products,rows,{days:7,now});
  const {dates}=result.timeline;
  assert.equal(dates[0],"2026-11-28");
  assert.equal(dates.at(-1),"2026-12-05");
  const gerimis=result.timeline.products.find(product=>product.id==="demo-gerimis")!;
  assert.equal(gerimis.values[dates.indexOf("2026-12-03")],1);
  assert.equal(gerimis.values[dates.indexOf("2026-12-04")],2);
  assert.equal(gerimis.values.reduce((sum,value)=>sum+value,0),gerimis.total);
  assert.equal(gerimis.total,3);
  const cedar=result.timeline.notes.find(note=>note.id==="Kayu cedar")!;
  assert.equal(cedar.values[dates.indexOf("2026-12-04")],2,"Multiple articles for one product count as one product per note/day");
  assert.equal(cedar.values[0],0);
  assert.equal(cedar.values.length,dates.length);
  const filtered=summarizeMarket(products,rows,{days:7,now,family:"Woody"});
  assert.equal(filtered.timeline.products.length,1);
  assert.equal(filtered.timeline.notes.find(note=>note.id==="Kayu cedar")!.values[dates.indexOf("2026-12-04")],1);
  const noResults=summarizeMarket(products,rows,{days:7,now,publisher:"Unknown"});
  assert.deepEqual(noResults.timeline.products,[]);
  assert.deepEqual(noResults.timeline.notes,[]);
});
