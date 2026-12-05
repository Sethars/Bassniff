"use client";

import { useState } from "react";
import { ChartNoAxesCombined, RefreshCw } from "lucide-react";
import { Modal, PageHeading } from "./ui";
import { MarketLineChart, type MarketSeries } from "./market-line-chart";
import { ownerApi, ownerError, useOwnerResource } from "./owner-api";
import { GoogleTrends } from "./google-trends-view";

export type MarketIdea = { name:string; concept:string; segment:string; profile:string };
type Mode="LIVE"|"DEMO";
type Observation={externalId:string;publisher:string;title:string;url:string;publishedAt:string|null;metrics?:{views?:string;kind?:string}};
type Trend={id:string;brand:string;name:string;variant:string;family:string;classification:string|null;count:number;notes:{name:string;url:string}[];
  articles:Observation[];videos:Observation[]};
type Note={name:string;products:{name:string;url:string}[]};
type Market={
  ranked:Trend[];videoProducts:Trend[];catalogSize:number;notes:Note[];verifiedCount:number;unverifiedCount:number;families:string[];publishers:string[];
  timeline:{dates:string[];products:MarketSeries[];notes:MarketSeries[];videos:MarketSeries[]};
  sources:{source:string;status:string;label:string;notice:string|null;counts:{cached:number;found:number;matched:number};lastAttempt:string|null;lastSuccess:string|null;nextRunAt:string|null;detail:string|null;stale:boolean}[];
};
const browserDate=(value:string|null)=>value ? new Date(value).toLocaleString("id-ID",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Jakarta"})+" WIB" : "—";
const providerNames:Record<string,string>={GNEWS:"GNews",YOUTUBE:"YouTube Data API"};
const statuses:Record<string,string>={RUNNING:"Sedang memperbarui",READY:"Siap",EMPTY:"Belum ada hasil",ERROR:"Gagal",QUOTA:"Terbatas kuota",
  UNCONFIGURED:"Belum dikonfigurasi",WAITING:"Menunggu worker"};
const nameOf=(p:Trend)=>[p.brand,p.name,p.variant].filter(Boolean).join(" ");
const sourceLink=(url:string,text:string)=><a className="text-link" href={url} target="_blank" rel="noreferrer">{text}</a>;

export function MarketIntelligence({demo,onIdea}: {demo:boolean;onIdea:(idea:MarketIdea)=>void}) {
  const [mode,setMode]=useState<Mode>("LIVE");
  const [period,setPeriod]=useState("14");
  const [family,setFamily]=useState("");
  const [publisher,setPublisher]=useState("");
  const [selected,setSelected]=useState<{type:"product"|"note";id:string}|null>(null);
  const [refreshing,setRefreshing]=useState(false);
  const [failure,setFailure]=useState("");
  const [notice,setNotice]=useState("");
  const query=new URLSearchParams({mode,days:period,...(family?{family}:{}),...(publisher?{publisher}:{})});
  const trends=useOwnerResource<Market>("market?"+query,8000);
  const view=trends.data;
  const product=selected?.type==="product" ? [...(view?.ranked??[]),...(view?.videoProducts??[])].find(p=>p.id===selected.id):undefined;
  const note=selected?.type==="note" ? view?.notes.find(x=>x.name===selected.id):undefined;
  const latest=view?.sources.map(x=>x.lastSuccess).filter((x):x is string=>!!x).sort().at(-1)??null;
  const upcoming=view?.sources.filter(x=>x.status!=="UNCONFIGURED").map(x=>x.nextRunAt).filter((x):x is string=>!!x).sort()[0]??null;
  async function refresh() {
    setRefreshing(true);setFailure("");setNotice("");
    try {
      const results=await ownerApi<string[]>("market-refresh",{mode});
      setNotice(results.every(r=>r==="skipped" || r==="unconfigured")?"Job sedang berjalan, belum jatuh tempo, atau sumber belum dikonfigurasi.":"Permintaan pembaruan telah diproses.");
      trends.reload();
    } catch(error) {setFailure(ownerError(error));} finally {setRefreshing(false);}
  }
  return <>
    <PageHeading eyebrow="RISET UNTUK BRAND" title="Market Intelligence" subtitle="Tren pasar parfum Indonesia berdasarkan artikel dan notes produk yang ditemukan."/>
    <GoogleTrends onIdea={onIdea}/>
    <section className="card section">
      <div className="section-head"><div><h2>Tren Pasar · Indonesia</h2><p>{mode==="DEMO"?"Data simulasi untuk mendemokan fitur.":"Metrik memakai tanggal publikasi. Hanya artikel dengan identitas produk yang cocok dihitung."}</p></div>
        <button className="btn" disabled={refreshing} onClick={()=>void refresh()}><RefreshCw size={16}/>{refreshing?"Memperbarui…":"Perbarui sekarang"}</button>
      </div>
      <div className="form-grid market-filters">
        <label>Periode<select value={period} onChange={e=>setPeriod(e.target.value)}><option value="7">7 hari</option><option value="14">14 hari</option><option value="30">30 hari</option></select></label>
        <label>Keluarga aroma<select value={family} onChange={e=>setFamily(e.target.value)}><option value="">Semua</option>{(view?.families??[]).map(x=><option key={x}>{x}</option>)}</select></label>
        <label>Sumber artikel<select value={publisher} onChange={e=>setPublisher(e.target.value)}><option value="">Semua penerbit</option>{(view?.publishers??[]).map(x=><option key={x}>{x}</option>)}</select></label>
        {demo && <label>Dataset<select value={mode} onChange={e=>{setMode(e.target.value as Mode);setFamily("");setPublisher("");setSelected(null);}}><option value="DEMO">Data simulasi</option><option value="LIVE">Data live</option></select></label>}
      </div>
      <p className="market-meta">Pembaruan terakhir {browserDate(latest)} · Pembaruan berikutnya {browserDate(upcoming)}</p>
      {notice && <p className="muted" role="status">{notice}</p>}
      {(failure||trends.error) && <p className="error" role="alert">{failure||trends.error}</p>}
      <ul className="market-statuses">{view?.sources.map(s=><li key={s.source}>
        <strong>{providerNames[s.source]}</strong> <span className={"pill "+(s.status==="READY"?"positive":"")}>{s.label??statuses[s.status]??s.status}</span>
        {s.stale && <span className="pill warning">Data lama</span>}
        {s.detail&&<small>{s.detail}</small>}
        {s.notice&&<small>{s.notice}</small>}
        <small>Terakhir berhasil {browserDate(s.lastSuccess)} · Berikutnya {browserDate(s.nextRunAt)}</small>
        {<small>{s.counts?.found??0} {s.source==="GNEWS"?"artikel":"video"} ditemukan dalam periode ini · {s.counts?.matched??0} cocok dengan produk · {s.counts?.cached??0} dalam cache</small>}
      </li>)}</ul>
    </section>
    <div className="market-chart-layout spaced">
      <section className="card section"><div className="section-head"><div><h2>Parfum yang Lagi Ramai</h2><p>Perubahan jumlah artikel yang ditemukan setiap hari · {period} hari terakhir</p></div><ChartNoAxesCombined size={20}/></div>
        {view ? <MarketLineChart title="Tren artikel parfum" dates={view.timeline.dates}
          series={view.timeline.products.slice(0,6)} unit="Artikel" choose={id=>setSelected({type:"product",id})}/> : <p className="empty-inline">Memuat tren pasar…</p>}
        {view&&!view.ranked.length&&<p className="empty-inline">Belum ada artikel yang cocok dengan produk dan filter ini.</p>}
        {view && view.ranked.length > 6 && <p className="muted">Menampilkan enam produk dengan artikel terbanyak.</p>}
      </section>
      <section className="card section"><div className="section-head"><div><h2>Notes yang Sering Muncul</h2>
        <p>Produk yang dibahas per hari berdasarkan notes terverifikasi · {view?.verifiedCount??0} produk terverifikasi · {view?.unverifiedCount??0} produk belum punya data notes</p></div></div>
        {view ? <MarketLineChart title="Tren notes parfum" dates={view.timeline.dates}
          series={view.timeline.notes.slice(0,6)} unit="Produk" choose={id=>setSelected({type:"note",id})}/> : <p className="empty-inline">Memuat tren notes…</p>}
        {view&&!view.notes.length&&<p className="empty-inline">Belum ada notes terverifikasi pada produk yang ditemukan.</p>}
        {view && view.notes.length > 6 && <p className="muted">Menampilkan enam notes yang paling banyak ditemukan pada produk.</p>}
      </section>
    </div>
    <section className="card section spaced"><h2>Ulasan YouTube publik</h2>
      <p className="muted">Video yang cocok dapat dibuka tanpa artikel GNews. Views ditampilkan per video dan tidak dihitung ke grafik artikel.</p>
      {mode==="LIVE"&&view&&<MarketLineChart title="Tren ulasan YouTube publik" dates={view.timeline.dates}
        series={(view.timeline.videos??[]).slice(0,6)} unit="Video" choose={id=>setSelected({type:"product",id})}/>}
      {view?.videoProducts?.length?<ul className="market-evidence">{view.videoProducts.map(p=><li key={p.id}>
        <button className="text-link" onClick={()=>setSelected({type:"product",id:p.id})}>{nameOf(p)} · {p.videos.length} video · Lihat ulasan</button>
      </li>)}</ul>:<p className="empty-inline">Belum ada video yang cocok dengan katalog dan periode ini.</p>}
    </section>
    {mode==="LIVE"&&view&&<p className="muted spaced">Pencocokan memakai {view.catalogSize} produk referensi dan judul yang menyebut merek, nama, serta varian yang diketahui. Artikel lain tetap di luar grafik. Pencarian provider mencakup 14 hari terakhir; filter 30 hari juga memakai cache yang telah terkumpul. Periksa periode dan keluarga aroma jika hasil cocok kosong.</p>}
    {product && <Modal title={nameOf(product)} close={()=>setSelected(null)}>
      <p className="muted">{product.family||"Keluarga aroma belum diketahui"}{product.classification?" · "+product.classification:""}</p>
      <h3>Artikel yang ditemukan</h3>{product.articles.length?<ul className="market-evidence">{product.articles.map(a=><li key={a.externalId}>{sourceLink(a.url,a.title)}<small>{a.publisher} · {browserDate(a.publishedAt)}</small></li>)}</ul>:<p className="empty-inline">Belum ada artikel yang cocok pada periode ini.</p>}
      <h3>Ulasan YouTube</h3>{product.videos.length ? <ul className="market-evidence">{product.videos.map(v=><li key={v.externalId}>{sourceLink(v.url,v.title)}
        <small>{v.publisher} · {browserDate(v.publishedAt)} · {v.metrics?.views ? Number(v.metrics.views).toLocaleString("id-ID")+" views" : "Views belum tersedia"}</small></li>)}</ul> :
        <p className="empty-inline">Belum ada video yang cocok pada periode ini.</p>}
      <h3>Ide produk</h3><p className="muted">Eksplorasi arah {product.family||"aroma harian"} dengan identitas baru untuk pengguna parfum harian. Tinjau karakter dan segmen sebelum menyimpan.</p>
      <button className="btn primary" onClick={()=>{setSelected(null);onIdea({name:"Eksplorasi "+(product.family||"aroma harian"),
        concept:"Kembangkan aroma harian berkarakter "+(product.family||"segar")+". Inspirasi riset pasar: "+nameOf(product)+".",
        segment:"Pengguna parfum harian yang mencari aroma lokal",profile:product.notes.map(n=>n.name).slice(0,6).join(", ")||product.family||"Kesegaran, Kesan bersih"});}}>Pakai ide ini untuk proyek baru</button>
    </Modal>}
    {note && <Modal title={note.name} close={()=>setSelected(null)}>
      <p>{note.products.length} dari {view?.verifiedCount} produk dengan notes terverifikasi.</p>
      <ul className="market-evidence">{note.products.map((p,i)=><li key={i}>{p.name} · {sourceLink(p.url,"Sumber note")}</li>)}</ul>
    </Modal>}
  </>;
}
