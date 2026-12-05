import type { ActiveMarketSource } from "./market-data";
import type { MarketMode } from "@prisma/client";

export function gnewsRetentionHours() {
  const value=Number(process.env.GNEWS_RETENTION_HOURS?.trim() || 720);
  return Number.isFinite(value) && value>=1 && value<=720 ? value : null;
}
export function marketSourceConfiguration(source:ActiveMarketSource,mode:MarketMode) {
  if(mode==="DEMO") return {enabled:process.env.DEMO_MODE==="true",detail:null,notice:null};
  if(source==="GNEWS") {
    const notice=process.env.GNEWS_PLAN==="free" ? "GNews Free · data live tersedia dengan jeda 12 jam; untuk demo lokal nonkomersial." : null;
    const detail=!process.env.GNEWS_API_KEY?.trim() ? "Isi GNEWS_API_KEY di .env lokal."
      : process.env.GNEWS_METADATA_ALLOWED!=="true" ? "Key tersedia. Konfirmasikan izin paket untuk cache metadata dan tampilan tautan sebelum mengaktifkan GNEWS_METADATA_ALLOWED."
      : gnewsRetentionHours()===null ? "Atur GNEWS_RETENTION_HOURS antara 1 dan 720 jam, sesuai batas paket." : null;
    return {enabled:!detail,detail,notice};
  }
  if(source==="YOUTUBE") {
    const detail=process.env.YOUTUBE_API_KEY?.trim() ? null : "Isi YOUTUBE_API_KEY di .env lokal dan aktifkan YouTube Data API v3 di Google Cloud project key tersebut.";
    return {enabled:!detail,detail,notice:null};
  }
  return {enabled:false,detail:"Sumber tidak aktif.",notice:null};
}
export function marketStatusLabel(source:ActiveMarketSource,status:string,detail:string|null,matched:number) {
  if(status==="UNCONFIGURED") return "Belum dikonfigurasi";
  if(status==="QUOTA") return "Kuota tercapai";
  if(status==="ERROR") return detail?.startsWith("API menolak akses")?"API menolak akses":"Gagal mengambil data";
  if(status==="READY" || status==="EMPTY") return matched>0?"Terhubung":"Terhubung · Belum ada hasil cocok";
  return status==="RUNNING"?"Sedang memperbarui":"Menunggu worker";
}
