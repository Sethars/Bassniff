"use client";
import { useRef,useState } from "react";
import { Upload } from "lucide-react";
import { Form,Modal } from "./ui";
import { ownerApi,ownerError,useOwnerResource } from "./owner-api";
import type { MarketIdea } from "./market-view";
import type { TrendsKind,TrendsList,TrendsRow } from "@/lib/google-trends-csv";

type ImportMeta={id:string;fileName:string;seed:string;region:string;period:string;periodStart:string;periodEnd:string;listType:TrendsList;entryKind:TrendsKind;sourceUrl:string;validCount:number;invalidCount:number;importedAt:string};
type Enriched=TrendsRow&{classification:string;matchStatus:string;products:{id:string;name:string;url:string|null;notes:string[];notesVerified:boolean}[]};
type View={canImport:boolean;imports:ImportMeta[];selected:(ImportMeta&{rows:Enriched[];invalidRows:TrendsRow[]})|null;notes:{name:string;products:{id:string;name:string;url:string}[]}[];matching:{productCount:number;verifiedCount:number;unmatchedCount:number}};
type Preview={fileName:string;fileHash:string;entryKind:TrendsKind;listType:TrendsList;rows:TrendsRow[];validCount:number;invalidCount:number;previewToken:string;hint:{region:string;start:string;end:string;listType:TrendsList|null}};
type UploadFile={file:File;preview?:Preview;error?:string};
const date=(value:string)=>new Date(value).toLocaleString("id-ID",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Jakarta"})+" WIB";
const labels={TOP:"Paling Dicari",RISING:"Sedang Naik"};
const value=(raw:string)=>raw.trim()?raw:"—";

export function GoogleTrends({onIdea}:{onIdea:(idea:MarketIdea)=>void}) {
  const [list,setList]=useState<TrendsList>("TOP"),[kind,setKind]=useState<TrendsKind>("QUERY"),[period,setPeriod]=useState("");
  const [selectedId,setSelectedId]=useState(""),[showImport,setShowImport]=useState(false),[files,setFiles]=useState<UploadFile[]>([]);
  const [busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
  const query=new URLSearchParams({list,kind,...(selectedId?{import:selectedId}:{})});
  const resource=useOwnerResource<View>("trends?"+query,30_000),data=resource.data;
  const choices=data?.imports.filter(row=>row.listType===list&&row.entryKind===kind&&(!period||row.period===period))??[];
  const selected=data?.selected&&(!period||data.selected.period===period)?data.selected:null;
  async function preview(input:FileList|null){
    if(!input)return;const chosen=Array.from(input).slice(0,10);setBusy(true);setError("");
    const result=await Promise.all(chosen.map(async file=>{try{const form=new FormData();form.set("file",file);return {file,preview:await ownerApi<Preview>("trends-preview",form)};}catch(err){return {file,error:ownerError(err)};}}));
    setFiles(result);setBusy(false);
  }
  function change(nextList:TrendsList,nextKind:TrendsKind,nextPeriod:string){setList(nextList);setKind(nextKind);setPeriod(nextPeriod);
    setSelectedId(data?.imports.find(row=>row.listType===nextList&&row.entryKind===nextKind&&(!nextPeriod||row.period===nextPeriod))?.id??"");}
  function saved(result:{import:ImportMeta;duplicate:boolean}){const row=result.import;setList(row.listType);setKind(row.entryKind);setPeriod(row.period);setSelectedId(row.id);resource.reload();
    setNotice(result.duplicate?"File dan metadata ini sudah diimpor. Tidak ada baris duplikat.":`${row.validCount} baris diimpor; ${row.invalidCount} baris tidak valid tidak dipakai.`);}
  function idea(row:Enriched){if(!selected)return;
    const notes=[...new Set(row.products.flatMap(p=>p.notes))];const url=selected.sourceUrl.length<=420?selected.sourceUrl:new URL(selected.sourceUrl).origin+new URL(selected.sourceUrl).pathname;
    onIdea({name:("Eksplorasi "+row.term).slice(0,100),concept:[`Eksplorasi parfum dari pencarian “${row.term}”.`,
      `Sumber: Google Trends ${url}`,`Kata kunci awal: ${selected.seed}; ${selected.region}; ${selected.period==="24H"?"24 jam":"7 hari"}.`,
      `Alasan: ${labels[selected.listType]}, peringkat ${row.rank}; minat ${value(row.interestRaw)}, perubahan ${value(row.changeRaw)}. ${row.classification}. Sinyal pencarian perlu divalidasi melalui R&D.`].join("\n").slice(0,1000),
      segment:"Pengguna parfum sesuai kebutuhan pencarian yang dipilih",profile:notes.join(", ").slice(0,300)});
  }
  return <section className="card section spaced trends-section">
    <div className="section-head"><div><h2>Tren Pencarian Parfum</h2><p>Data Google Trends yang dikurasi Bassniff, tersedia untuk semua Brand Owner. Terpisah dari artikel dan views video.</p></div>
      {data?.canImport&&<button className="btn tint" onClick={()=>setShowImport(true)}><Upload size={16}/> Impor CSV Google Trends</button>}</div>
    <div className="actions spaced" role="tablist" aria-label="Daftar Google Trends">{(["TOP","RISING"] as const).map(tab=><button key={tab} role="tab" aria-selected={list===tab} className={"btn "+(list===tab?"primary":"")} onClick={()=>change(tab,kind,period)}>{labels[tab]}</button>)}</div>
    <div className="form-grid spaced"><label>Jenis entri<select value={kind} onChange={e=>change(list,e.target.value as TrendsKind,period)}><option value="QUERY">Kueri pencarian</option><option value="TOPIC">Topik Google</option></select></label>
      <label>Periode impor<select value={period} onChange={e=>change(list,kind,e.target.value)}><option value="">Semua periode</option><option value="24H">24 jam</option><option value="7D">7 hari</option></select></label></div>
    {choices.length>0&&<label className="form-label spaced">Hasil impor<select value={selected?.id??""} onChange={e=>setSelectedId(e.target.value)}>{choices.map(row=><option key={row.id} value={row.id}>{row.seed} · {row.region} · {row.period==="24H"?"24 jam":"7 hari"} · {date(row.importedAt)}</option>)}</select></label>}
    {(error||resource.error)&&<p role="alert" className="error spaced">{error||resource.error}</p>}{notice&&<p role="status" className="notice spaced">{notice}</p>}
    {selected?<>
      <div className="notice spaced"><span className="pill positive">Diimpor</span><strong> {selected.seed} · {selected.region} · {selected.period==="24H"?"24 jam":"7 hari"}</strong>
        <p>Periode {date(selected.periodStart)} – {date(selected.periodEnd)}</p><p>Diimpor {date(selected.importedAt)} · {selected.validCount} baris valid · {selected.invalidCount} baris tidak valid</p>
        <a className="text-link" href={selected.sourceUrl} target="_blank" rel="noreferrer">Sumber: Google Trends</a></div>
      {kind==="TOPIC"&&<p className="notice spaced">Topik adalah entitas Google dan dapat merujuk tempat, tanaman, atau hal lain. Topik tidak otomatis dianggap merek parfum atau notes aroma.</p>}
      <p className="muted spaced">Peringkat mengikuti urutan ekspor. Indeks minat dan perubahan ditampilkan dengan satuan asli; Breakout tetap ditampilkan sebagai label. Ini bukan jumlah pencarian atau penjualan.</p>
      <div className="table-scroll spaced"><table><caption>{labels[list]} · {kind==="QUERY"?"Kueri":"Topik"}</caption><thead><tr><th>Peringkat</th><th>{kind==="QUERY"?"Kueri":"Topik"}</th><th>Minat (nilai asli)</th><th>Perubahan (nilai asli)</th><th>Jenis dan kecocokan</th><th>Aksi</th></tr></thead>
        <tbody>{selected.rows.map(row=><tr key={row.rank}><td>{row.rank}</td><th scope="row">{row.term}</th><td>{value(row.interestRaw)}</td><td>{row.breakout?<span className="pill positive">{row.changeRaw}</span>:value(row.changeRaw)}</td>
          <td><span>{row.classification}</span><small className="block">{row.matchStatus}</small>{row.products.map(p=><p key={p.id}>{p.url?<a className="text-link" href={p.url} target="_blank" rel="noreferrer">{p.name}</a>:p.name}</p>)}</td>
          <td><button className="btn" onClick={()=>idea(row)}>Pakai sebagai ide proyek</button></td></tr>)}</tbody></table></div>
      <section className="spaced"><h3>Notes yang Sering Muncul · Google Trends</h3><p className="muted">Jumlah produk katalog cocok dengan notes terverifikasi, tanpa pembobotan indeks/persentase pencarian.</p>
        {data?.notes.length?<div className="trends-notes spaced">{data.notes.map(note=><div key={note.name}><strong>{note.name} · {note.products.length} produk</strong><meter min={0} max={Math.max(1,data.matching.verifiedCount)} value={note.products.length} aria-label={note.name}/>
          <small>{note.products.map((p,index)=><span key={p.id}>{index>0?" · ":""}<a className="text-link" href={p.url} target="_blank" rel="noreferrer">{p.name}</a></span>)}</small></div>)}</div>:<p className="notice spaced">{data?.matching.productCount?"Produk sudah cocok, tetapi belum ada notes yang terverifikasi.":"Belum ada varian produk yang cocok dengan katalog terverifikasi. Notes tidak ditebak dari kueri/topik."}</p>}
      </section>
      {data?.canImport&&selected.invalidCount>0&&<details className="spaced"><summary>Baris yang tidak dipakai ({selected.invalidCount})</summary><PreviewTable rows={selected.invalidRows}/></details>}
    </>:<p className="empty-inline">Belum ada data kurasi untuk jenis daftar, entri, dan periode ini. Pilih daftar atau periode lain; data akan tampil setelah diperbarui pengelola Bassniff.</p>}
    {data?.canImport&&showImport&&<Modal title="Impor CSV Google Trends" close={()=>setShowImport(false)}>
      <p>Unggah ekspor Top/Rising Queries atau Topics. Tinjau preview dan konfirmasikan metadata setiap file sebelum menyimpan. Maksimal 10 file, masing-masing 1 MB.</p>
      <label className="form-label spaced">File CSV Google Trends<input type="file" accept=".csv,text/csv" multiple disabled={busy} onChange={e=>void preview(e.target.files)}/></label>
      {busy&&<p role="status">Membaca preview…</p>}
      {files.map((upload,index)=><details className="history-item spaced" key={upload.file.name+index} open={files.length===1}><summary><strong>{upload.file.name}</strong>{upload.preview&&<span> · {upload.preview.validCount} valid · {upload.preview.invalidCount} tidak valid</span>}</summary>
        {upload.error?<p role="alert" className="error">{upload.error}</p>:upload.preview&&<ImportForm file={upload.file} preview={upload.preview} onSaved={saved}/>}</details>)}
    </Modal>}
  </section>;
}
function PreviewTable({rows}:{rows:TrendsRow[]}){return <div className="table-scroll spaced"><table><thead><tr><th>Baris / peringkat</th><th>Kueri atau topik</th><th>Minat asli</th><th>Perubahan asli</th><th>Validasi</th></tr></thead><tbody>{rows.map(row=><tr key={row.rank} className={row.issues.length?"error":""}><td>{row.line} / {row.rank}</td><th scope="row">{row.term||"—"}</th><td>{value(row.interestRaw)}</td><td>{value(row.changeRaw)}</td><td>{row.issues.join(" ")||"Valid"}</td></tr>)}</tbody></table></div>;}
function ImportForm({file,preview,onSaved}:{file:File;preview:Preview;onSaved:(result:{import:ImportMeta;duplicate:boolean})=>void}){
  const [current,setCurrent]=useState(preview);
  const [period,setPeriod]=useState(Date.parse(preview.hint.end+"+07:00")-Date.parse(preview.hint.start+"+07:00")>6*86400000?"7D":"24H"),[list,setList]=useState(preview.listType),[start,setStart]=useState(preview.hint.start),[end,setEnd]=useState(preview.hint.end);
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[error,setError]=useState("");const inFlight=useRef(false);
  function changePeriod(next:string){setPeriod(next);if(end){const date=new Date(end+"+07:00");date.setTime(date.getTime()-(next==="7D"?168:24)*3600000);setStart(new Date(date.getTime()+7*3600000).toISOString().slice(0,16));}}
  async function changeList(next:TrendsList){if(inFlight.current)return;inFlight.current=true;setBusy(true);setError("");try{const body=new FormData();body.set("file",file);body.set("listType",next);setCurrent(await ownerApi<Preview>("trends-preview",body));setList(next);}catch(error){setError(ownerError(error));}finally{setBusy(false);inFlight.current=false;}}
  return <><p>{current.entryKind==="QUERY"?"Kueri pencarian":"Topik Google"} · {labels[current.listType]} · urutan dan nilai asli CSV dipertahankan.</p><PreviewTable rows={current.rows}/>
    <Form onSubmit={async form=>{if(inFlight.current)return;inFlight.current=true;setBusy(true);setError("");setMessage("");
      try{const body=new FormData();body.set("file",file);body.set("previewToken",current.previewToken);body.set("metadata",JSON.stringify({seed:form.get("seed"),region:form.get("region"),period,listType:list,
          periodStart:new Date(start+"+07:00").toISOString(),periodEnd:new Date(end+"+07:00").toISOString(),sourceUrl:form.get("sourceUrl"),confirmed:form.has("confirmed")}));
        const result=await ownerApi<{import:ImportMeta;duplicate:boolean}>("trends-import",body);onSaved(result);setMessage(result.duplicate?"Sudah diimpor · tidak diduplikasi.":`${result.import.validCount} baris disimpan; ${result.import.invalidCount} baris tidak valid tidak dipakai.`);
      }catch(err){setError(ownerError(err));}finally{inFlight.current=false;setBusy(false);}}}>
      <div className="form-grid spaced"><label>Kata kunci awal<input name="seed" required minLength={2} maxLength={150}/></label><label>Wilayah<input name="region" defaultValue={preview.hint.region} required minLength={2} maxLength={100}/></label>
        <label>Jenis daftar<select value={list} disabled={busy} onChange={e=>void changeList(e.target.value as TrendsList)}><option value="TOP">Paling Dicari</option><option value="RISING">Sedang Naik</option></select></label>
        <label>Periode<select value={period} onChange={e=>changePeriod(e.target.value)}><option value="24H">24 jam</option><option value="7D">7 hari</option></select></label>
        <label>Mulai (WIB)<input type="datetime-local" value={start} required onChange={e=>setStart(e.target.value)}/></label><label>Selesai (WIB)<input type="datetime-local" value={end} required onChange={e=>setEnd(e.target.value)}/></label></div>
      <label>Tautan Google Trends sumber<input name="sourceUrl" type="url" placeholder="https://trends.google.com/trends/explore?..." required maxLength={1000}/></label>
      <label className="market-selection"><input type="checkbox" name="confirmed" required/> Saya telah meninjau preview, kata kunci, wilayah, periode, jenis daftar, serta tautan sumber.</label>
      <button className="btn primary" disabled={busy||!current.validCount}>{busy?"Menyimpan…":"Simpan impor"}</button>
      {error&&<p role="alert" className="error">{error}</p>}{message&&<p role="status" className="notice">{message}</p>}
    </Form></>;
}
