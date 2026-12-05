import assert from "node:assert/strict";
import test from "node:test";
import { inferTrendsFile,parseGoogleTrendsCsv,parsePercent,queryClassification } from "../src/lib/google-trends-csv";

test("Original Google Trends three-column exports retain interest, localized percentages, negative growth and Breakout",()=>{
  const csv='\uFEFF"query","search interest","increase percent"\r\n"parfum arab terbaik",1,"3.950%"\r\n"harga parfum saff & co",1,"3,000%"\r\n"parfum wanita",53,"-6%"\r\n"parfum baru",0,"Breakout"\r\n"tanpa nilai",,\r\n';
  const result=parseGoogleTrendsCsv(csv,"RISING");assert.equal(result.entryKind,"QUERY");assert.equal(result.validCount,5);assert.equal(result.invalidCount,0);
  assert.equal(result.rows[0].change,3950);assert.equal(result.rows[0].changeRaw,"3.950%");assert.equal(result.rows[1].change,3000);assert.equal(result.rows[2].change,-6);
  assert.equal(result.rows[3].breakout,true);assert.equal(result.rows[3].change,null);assert.equal(result.rows[3].interest,0);assert.equal(result.rows[4].interest,null);assert.equal(result.rows[4].interestRaw,"");
  assert.equal(parsePercent("1.234,5%"),1234.5);assert.equal(parsePercent("1,234.5%"),1234.5);assert.equal(parsePercent("12,5%"),12.5);
  const topics=parseGoogleTrendsCsv('"topic","search interest","increase percent"\n"Mykonos (Island in Greece)",0,"50%"\n"Oud (Instruments)",0,"10%"');assert.equal(topics.entryKind,"TOPIC");assert.equal(topics.validCount,2);
});
test("Indonesian headers, separators, generic rising values, invalid rows and file hints",()=>{
  const result=parseGoogleTrendsCsv('Kueri;Minat penelusuran;Kenaikan persen\nparfum tahan lama;100;Melejit\n"harga parfum, murah";<1;12,5%\n;10;1%\nrusak;101;banyak\nkurang;2');
  assert.equal(result.validCount,2);assert.equal(result.invalidCount,3);assert.equal(result.rows[0].breakout,true);assert.equal(result.rows[1].interestRaw,"<1");assert.equal(result.rows[1].interest,null);
  assert.match(result.rows[2].issues.join(" "),/kosong/);assert.equal(result.rows[3].issues.length,2);assert.match(result.rows[4].issues.join(" "),/Jumlah kolom/);
  const generic=parseGoogleTrendsCsv('Query,Value\nnew perfume,150\nother,Breakout',"RISING");assert.equal(generic.validCount,2);assert.equal(generic.rows[0].change,150);
  assert.throws(()=>parseGoogleTrendsCsv('query,search interest\n"unfinished,1'),/kutip/);assert.throws(()=>parseGoogleTrendsCsv('a,b\nx,1'),/Header/);
  const hint=inferTrendsFile('searched_with_top-searches_queries_ID_20261204-2007_20261205-2007.csv');assert.equal(hint.region,"Indonesia");assert.equal(hint.listType,"TOP");assert.equal(hint.start,"2026-12-04T20:07");
  assert.equal(queryClassification("parfum tahan lama","QUERY"),"Kebutuhan pembeli");assert.equal(queryClassification("harga parfum saff & co","QUERY"),"Pencarian merek dan harga");assert.equal(queryClassification("jpg le male le parfum","QUERY"),"Pencarian varian spesifik");
});
