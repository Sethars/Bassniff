import { setTimeout as wait } from "node:timers/promises";
import { db } from "../src/lib/db";
import { refreshMarket, refreshInterval } from "../src/lib/market-refresh";

const stop = new AbortController();
process.once("SIGTERM",()=>stop.abort());
process.once("SIGINT",()=>stop.abort());
const modes = process.env.DEMO_MODE==="true" ? ["LIVE","DEMO"] as const : ["LIVE"] as const;
console.log("Worker Market Intelligence aktif.");
try {
  while (!stop.signal.aborted) {
    try { await Promise.all(modes.map(mode=>refreshMarket(mode))); }
    catch { console.error("Job pasar gagal. Worker akan mencoba kembali; cek koneksi database."); }
    if (process.argv.includes("--once")) break;
    await wait(Math.min(15_000,refreshInterval()),undefined,{signal:stop.signal}).catch(()=>{});
  }
} finally { await db.$disconnect(); }
