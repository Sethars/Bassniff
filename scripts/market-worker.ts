import { setTimeout as wait } from "node:timers/promises";
import { db } from "../src/lib/db";
import { refreshMarket, refreshInterval } from "../src/lib/market-refresh";
import { marketSources } from "../src/lib/market-data";

const once = process.argv.includes("--once");
const stop = new AbortController();
process.once("SIGTERM",()=>stop.abort());
process.once("SIGINT",()=>stop.abort());
const modes = process.env.DEMO_MODE==="true" ? ["LIVE","DEMO"] as const : ["LIVE"] as const;
console.log("Worker Market Intelligence aktif.");
try {
  while (!stop.signal.aborted) {
    try { await Promise.all(modes.map(async mode=>{
      const results=await refreshMarket(mode);
      if(once || results.some(status=>status!=="skipped"&&status!=="unconfigured"))
        console.log("Market "+mode,Object.fromEntries(marketSources.map((source,index)=>[source,results[index]])));
      if (once && (results.every(status=>status==="unconfigured") || results.some(status=>status==="ERROR" || status==="QUOTA"))) {
        process.exitCode=1;
        console.error("Market "+mode+": refresh belum berhasil. Periksa konfigurasi/status sumber pada dashboard; cache dan backoff tetap dipertahankan.");
      }
    })); }
    catch {
      console.error("Job pasar gagal. Periksa koneksi database; worker reguler akan mencoba kembali.");
      if (once) process.exitCode=1;
    }
    if (once) break;
    await wait(Math.min(15_000,refreshInterval()),undefined,{signal:stop.signal}).catch(()=>{});
  }
} finally { await db.$disconnect(); }
