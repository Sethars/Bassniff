"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { Camera, Copy, Download, Instagram, Pencil, RefreshCw, Sparkles } from "lucide-react";
import { Form, PageHeading } from "./ui";
import { ownerApi, ownerError, useOwnerResource } from "./owner-api";

export type StudioEntry={formula?:string;position?:string;idea?:string;connection?:string};
type Mode="LIVE"|"DEMO";
type Attempt={status:string;accountId:string;containerId:string|null;postId:string|null;permalink:string|null;error:string|null};
type Draft={
  id:string;formulaId:string|null;mode:Mode;caption:string;method:string;approvedAt:string|null;updatedAt:string;
  captionRevision:number;captionStatus:string;captionError:string|null;captionStartedAt:string|null;
  imageRevision:string|null;imageStatus:string;imageError:string|null;imageKind:string|null;imageProvider:string|null;referenceMimeType:string|null;publications:Attempt[];
  brief:{name:string;inspiration:string;profile:string;audience:string;tone:string;visualConcept:string};
  context:{origin:string;longevity:string;otherClaims:string};
};
type Studio={
  uploadLimitBytes:number;
  context:{name:string;inspiration:string;audience:string;profile:string[];briefVersion:number|null};
  positions:{id:string;method:string;ideas:{title:string;angle:string;segment:string}[]}[];
  drafts:Draft[];accounts:{mode:Mode;username:string;expiresAt:string|null;expired:boolean;scopes:string[]}[];
  mode:Mode;textProvider:"gemini"|"local";textModel:string;imageModel:string;
  imageConfiguration:{configured:boolean;missing:string[];invalidAccount:boolean};
  liveImageEnabled:boolean;liveMediaConfigured:boolean;livePublishEnabled:boolean;oauthConfigured:boolean;requirements:{label:string;ready:boolean}[];
};
const attempts:Record<string,string>={CREATING:"Menyiapkan container",SENDING:"Mengirim",UNKNOWN:"Status publikasi belum diketahui",FAILED:"Gagal",PUBLISHED:"Diterbitkan"};
function imageUrl(draft:Draft,download=false) {
  return "/api/owner/image?"+new URLSearchParams({draft:draft.id,v:draft.imageRevision??"",...(download?{download:"1"}:{})});
}
export function InstagramStudio({projectId,projectName,demo,entry}:{projectId?:string;projectName?:string;demo:boolean;entry:StudioEntry}) {
  if(!projectId) return <><PageHeading eyebrow="KONTEN BRAND" title="Instagram Studio" subtitle="Buat draf konten untuk proyek parfum."/><section className="card empty">
    <Instagram/><h2>Buat proyek untuk mulai</h2><p>Draf dan visual Instagram akan tersimpan bersama proyek parfum.</p></section></>;
  return <StudioProject projectId={projectId} projectName={projectName??""} demo={demo} entry={entry}/>;
}
function StudioProject({projectId,projectName,demo,entry}:{projectId:string;projectName:string;demo:boolean;entry:StudioEntry}) {
  const query=new URLSearchParams({project:projectId,...(entry.formula?{formula:entry.formula}:{})});
  const resource=useOwnerResource<Studio>("studio?"+query,8000);
  const [mode,setMode]=useState<Mode>("LIVE");
  const [selected,setSelected]=useState<string>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [showForm,setShowForm]=useState(!!(entry.formula||entry.position));
  const creating=useRef(false);
  const data=resource.data;
  const draft=data?.drafts.find(d=>d.id===selected)??data?.drafts[0];
  const connection=data?.accounts.find(a=>a.mode===(draft?.mode??mode));
  const position=data?.positions.find(p=>p.id===entry.position);
  const idea=position?.ideas[Number(entry.idea??0)];
  function updateDraft(update:Partial<Draft>&{id:string}) {
    resource.update(view=>({...view,drafts:view.drafts.some(d=>d.id===update.id)
      ? view.drafts.map(d=>d.id===update.id?{...d,...update}:d) : [{...update,publications:[]} as Draft,...view.drafts]}));
  }
  async function create(form:FormData) {
    if(creating.current) return;
    creating.current=true;setBusy(true);setError("");setNotice("");
    let saved:Draft|undefined;
    try {
      saved=await ownerApi<Draft>("studio-create",{projectId,mode,formulaId:entry.formula,positionId:position?.id,
        ideaIndex:idea?Number(entry.idea??0):undefined,localText:form.has("localText"),fields:Object.fromEntries([...form.entries()].filter(([,value])=>typeof value==="string"))});
      updateDraft(saved);setSelected(saved.id);setShowForm(false);
      const photo=form.get("photo");
      if(photo instanceof File && photo.size>0) {
        if(photo.size>(data?.uploadLimitBytes??4_000_000)) throw new Error("Foto maksimal "+(data?.uploadLimitBytes??4_000_000)/1_000_000+" MB. Perkecil foto lalu unggah kembali; caption tetap tersimpan.");
        const upload=new FormData();upload.set("image",photo);upload.set("kind","reference");
        updateDraft(await ownerApi<Draft>("studio-upload?draft="+encodeURIComponent(saved.id),upload));
      }
      setNotice(saved.captionError?"Brief tersimpan. Periksa masalah caption dan pilih coba lagi atau Buat draf lokal.":"Caption tersimpan. Selanjutnya, buat atau unggah gambar secara terpisah.");
    } catch(err) {setError((saved?"Draf sudah tersimpan. ":"")+ownerError(err));}
    finally {resource.reload();creating.current=false;setBusy(false);}
  }
  async function connect(sim:boolean) {
    setBusy(true);setError("");setNotice("");
    try {
      if(sim) {await ownerApi("instagram-demo",{});setNotice("Akun simulasi terhubung.");resource.reload();}
      else {const result=await ownerApi<{url:string}>("instagram-connect",{projectId});window.location.assign(result.url);}
    } catch(err){setError(ownerError(err));}finally{setBusy(false);}
  }
  return <>
    <PageHeading eyebrow="KONTEN BRAND" title="Instagram Studio" subtitle={projectName}>
      {draft && <button className="btn primary" disabled={busy} onClick={()=>setShowForm(value=>!value)}>{showForm?"Tutup form":"Draf baru"}</button>}
    </PageHeading>
    <section className="card section">
      <h2>Siapkan caption dan visual</h2><p>Buat caption, tinjau teksnya, lalu buat visual secara terpisah. Unduh gambar dan salin caption kapan pun siap.</p>
      <div className="actions spaced"><span className={"pill "+(data?.textProvider==="gemini"?"positive":"warning")}>Gemini teks {data?.textProvider==="gemini"?"tersedia":"belum dikonfigurasi"}</span>
        <span className={"pill "+(data?.liveImageEnabled?"positive":"warning")}>Cloudflare gambar {data?.liveImageEnabled?"tersedia":"belum dikonfigurasi"}</span></div>
      {data && !data.liveImageEnabled && <p className="muted spaced">{data.imageConfiguration.invalidAccount?"Periksa format Cloudflare Account ID.":"Lengkapi "+data.imageConfiguration.missing.join(" dan ")+" di .env lokal, lalu mulai ulang server."} Anda tetap dapat mengunggah gambar sendiri.</p>}
      {notice && <p className="muted spaced" role="status">{notice}</p>}
      {(error||resource.error)&&<p className="error spaced" role="alert">{error||resource.error}</p>}
    </section>
    {data && (!draft||showForm) && <section className="card section spaced">
      <div className="section-head"><div><h2>Buat caption dari brief parfum</h2><p>Tinjau informasi pemasaran yang akan digunakan.</p></div></div>
      {entry.formula && <p className="muted">Nama dan profil diambil dari versi formula R&amp;D yang dipilih{data.context.briefVersion?" · brief v"+data.context.briefVersion:""}.</p>}
      {idea && <p className="notice"><strong>{idea.title}</strong> {idea.angle}</p>}
      <Form onSubmit={create}>
        {demo && <label>Mode pembuatan<select value={mode} onChange={e=>setMode(e.target.value as Mode)}><option value="LIVE">Gemini teks + gambar Cloudflare</option><option value="DEMO">Simulasi lokal · tanpa permintaan provider</option></select></label>}
        <label>Nama parfum<input name="name" defaultValue={data.context.name} maxLength={100} required/></label>
        <label>Inspirasi dari brief<textarea name="inspiration" defaultValue={data.context.inspiration} maxLength={650} required rows={2}/></label>
        <label>Profil aroma yang dikonfirmasi<input name="profile" defaultValue={data.context.profile.join(", ")} maxLength={320} required/></label>
        <label className="market-selection"><input type="checkbox" required/> Saya mengonfirmasi profil aroma yang ditulis di atas</label>
        <div className="form-grid"><label>Target audiens<input name="audience" defaultValue={idea?.segment??data.context.audience} maxLength={220} required/></label>
          <label>Tone of voice<input name="tone" defaultValue="Hangat, mudah dipahami" maxLength={100} required/></label></div>
        <label>Foto botol referensi (opsional)<input name="photo" type="file" accept="image/jpeg,image/png,image/webp"/><small>Maksimal {data.uploadLimitBytes/1_000_000} MB. Foto asli disimpan privat. Salinan kecil digunakan saat Anda menekan Buat gambar.</small></label>
        <details><summary>Klaim yang sudah terdokumentasi</summary><p className="muted">Kosongkan jika belum ada bukti. Klaim ini dicatat pada draf dan tidak boleh dibuat-buat.</p>
          <div className="form-grid"><label>Asal bahan<input name="origin" maxLength={250}/></label><label>Ketahanan<input name="longevity" maxLength={220}/></label></div>
          <label>Klaim lain yang terverifikasi<textarea name="otherClaims" maxLength={300}/></label>
        </details>
        {mode==="LIVE" && <label className="market-selection"><input type="checkbox" name="localText"/> Buat draf lokal berlabel, tanpa Gemini</label>}
        <button className="btn primary" disabled={busy}><Sparkles size={16}/>{busy?"Menyiapkan caption…":"Buat caption"}</button>
      </Form>
    </section>}
    {data && draft && <section className="spaced">
      {data.drafts.length>1 && <label className="form-label">Draf tersimpan<select value={draft.id} onChange={e=>setSelected(e.target.value)}>
        {data.drafts.map(value=><option key={value.id} value={value.id}>{value.brief.name} · {value.mode==="DEMO"?"simulasi":"live"} · {new Date(value.updatedAt).toLocaleString("id-ID")}</option>)}</select></label>}
      <DraftEditor key={draft.id} draft={draft} studio={data} connection={connection} reload={resource.reload} onDraft={updateDraft} creating={busy}/>
    </section>}
    <details className="card section spaced studio-connection">
      <summary><strong>Pengaturan dan publikasi Instagram</strong> · opsional, dapat disiapkan nanti</summary>
      <div className="section-head spaced"><div><h2>Akun tujuan</h2><p>{connection?"@"+connection.username+" · "+(connection.mode==="DEMO"?"Akun simulasi":connection.expired?"Token kedaluwarsa":"Akun profesional"):"Belum ada akun Instagram yang terhubung."}</p></div>
        <div className="actions">{demo && <button className="btn" disabled={busy} onClick={()=>void connect(true)}>Hubungkan simulasi</button>}
          <button className="btn tint" disabled={busy||!data?.oauthConfigured} onClick={()=>void connect(false)}>Hubungkan Instagram</button></div></div>
      <ul className="studio-requirements">{data?.requirements.map(item=><li key={item.label}><span className={"pill "+(item.ready?"positive":"warning")}>{item.ready?"Siap":"Belum siap"}</span>{item.label}</li>)}
        <li><span className={"pill "+(data?.liveMediaConfigured?"positive":"warning")}>{data?.liveMediaConfigured?"Dikonfigurasi":"Belum siap"}</span>URL media JPEG HTTPS publik sementara</li></ul>
      <p className="muted">Selagi koneksi dan media publik belum siap, gunakan Unduh gambar + Salin caption. Publikasi live tetap dinonaktifkan pada konfigurasi lokal.</p>
      {entry.connection==="error" && <p role="alert" className="error">Instagram belum terhubung. Periksa konfigurasi OAuth dan gunakan sesi Owner yang memulai koneksi.</p>}
      {entry.connection==="success" && <p role="status" className="muted">Akun Instagram profesional terhubung.</p>}
    </details>
  </>;
}

type Group="caption"|"image"|"publish";
function DraftEditor({draft,studio,connection,reload,onDraft,creating}:{draft:Draft;studio:Studio;connection:Studio["accounts"][number]|undefined;reload:()=>void;onDraft:(draft:Partial<Draft>&{id:string})=>void;creating:boolean}) {
  const [edit,setEdit]=useState<{text:string;original:string;revision:number}|null>(null);
  const [editing,setEditing]=useState(false);
  const [replace,setReplace]=useState<"gemini"|"local"|null>(null);
  const [scenario,setScenario]=useState("success");
  const [pending,setPending]=useState<Group[]>([]);
  const inFlight=useRef(new Set<Group>());
  const [feedback,setFeedback]=useState<{error:boolean;text:string}>();
  const [upload,setUpload]=useState<File>();
  const attempt=draft.publications[0],locked=!!attempt && attempt.status!=="FAILED";
  const dirty=!!edit && edit.text!==edit.original;
  const caption=dirty?edit!.text:draft.caption;
  const captionBusy=creating||pending.includes("caption")||draft.captionStatus==="RUNNING";
  const imageBusy=creating||pending.includes("image")||draft.imageStatus==="RUNNING";
  const busy=creating||pending.length>0||captionBusy||imageBusy;
  const ready=draft.imageStatus==="READY"&&!!draft.imageRevision;
  const rights=!!connection&&["instagram_business_basic","instagram_business_content_publish"].every(scope=>connection.scopes.includes(scope))&&
    (connection.mode==="DEMO"||!!(connection.expiresAt&&!connection.expired&&studio.livePublishEnabled&&studio.liveMediaConfigured));
  async function run(group:Group,action:string,body:object|FormData,message:string) {
    if(inFlight.current.has(group)) return null;
    inFlight.current.add(group);setPending(Array.from(inFlight.current));setFeedback(undefined);
    try {
      const result=await ownerApi<Partial<Draft>&{id?:string;status?:string}>(action,body);
      if(result.id && typeof result.caption==="string") onDraft({...result,id:result.id});
      const problem=group==="caption"?result.captionError:group==="image"?result.imageError:null;
      setFeedback({error:!!problem,text:problem||message});reload();return result;
    } catch(error){setFeedback({error:true,text:ownerError(error)});reload();return null;}
    finally{inFlight.current.delete(group);setPending(Array.from(inFlight.current));}
  }
  const update=(group:Group,action:string,body:object,message:string)=>run(group,action,{draftId:draft.id,...body},message);
  async function generateCaption(localText:boolean,confirmed=false) {
    if((caption.trim()||dirty)&&!confirmed){setReplace(localText?"local":"gemini");return;}
    const result=await update("caption","studio-generate-caption",{localText,replace:confirmed,revision:draft.captionRevision},"Caption tersimpan.");
    if(result&&!result.captionError){setEdit(null);setEditing(false);setReplace(null);}
  }
  async function save() {
    const result=await update("caption","studio-caption",{caption,revision:dirty?edit!.revision:draft.captionRevision},"Caption disimpan.");
    if(result){setEdit(null);setEditing(false);}
  }
  async function sendImage(kind:"visual"|"reference") {
    if(!upload) return;
    if(upload.size>studio.uploadLimitBytes) {setFeedback({error:true,text:"Foto maksimal "+studio.uploadLimitBytes/1_000_000+" MB. Perkecil foto lalu coba lagi."});return;}
    const form=new FormData();form.set("image",upload);form.set("kind",kind);
    await run("image","studio-upload?draft="+encodeURIComponent(draft.id),form,kind==="visual"?"Gambar feed tersimpan.":"Foto asli tersimpan privat. Tekan Buat gambar untuk menggunakan salinannya.");
  }
  return <>
    <div className="studio-split">
      <section className="card section">
        <div className="section-head"><div><h2>Caption Bahasa Indonesia</h2><p>{draft.method}{draft.formulaId?" · Versi formula R&D":""}</p></div></div>
        <dl className="studio-brief">{([["Nama parfum",draft.brief.name],["Inspirasi",draft.brief.inspiration],["Profil aroma",draft.brief.profile],["Audiens",draft.brief.audience],["Tone of voice",draft.brief.tone]]).map(([term,value])=><div key={term}><dt>{term}</dt><dd>{value}</dd></div>)}</dl>
        {draft.captionError&&<p className="error spaced" role="alert">{draft.captionError}</p>}
        <label className="form-label spaced">Caption tersimpan<textarea rows={12} maxLength={2200} value={caption} readOnly={locked||!editing||captionBusy} placeholder="Buat caption menggunakan Gemini atau pilih Buat draf lokal."
          onChange={e=>setEdit({text:e.target.value,original:dirty?edit!.original:draft.caption,revision:dirty?edit!.revision:draft.captionRevision})}/></label>
        {dirty&&<p className="muted">Ada perubahan caption yang belum disimpan.</p>}
        {dirty&&edit!.revision!==draft.captionRevision&&<p className="error">Caption di server berubah. Salin teks Anda sebelum memuat ulang.</p>}
        <div className="actions spaced">
          <button className="btn" disabled={captionBusy||locked} onClick={()=>void generateCaption(false)}><Sparkles size={16}/>{captionBusy?"Membuat caption…":draft.caption?"Buat ulang caption":"Buat caption"}</button>
          <button className="btn" disabled={captionBusy||locked} onClick={()=>void generateCaption(true)}>Buat draf lokal</button>
          <button className="btn" disabled={captionBusy||locked} onClick={()=>setEditing(true)}><Pencil size={16}/> Edit</button>
          <button className="btn primary" disabled={captionBusy||locked||!dirty||!caption.trim()} onClick={()=>void save()}>Simpan caption</button>
          <button className="btn" disabled={!caption.trim()} onClick={async()=>{try{await navigator.clipboard.writeText(caption);setFeedback({error:false,text:"Caption disalin."});}catch{setFeedback({error:true,text:"Salin teks langsung dari kolom caption."});}}}><Copy size={16}/> Salin caption</button>
        </div>
        {replace&&<div className="notice studio-replace"><p>{dirty?"Teks yang belum disimpan":"Caption tersimpan"} akan diganti hanya jika pembuatan caption baru berhasil.</p>
          <div className="actions"><button className="btn primary" disabled={captionBusy} onClick={()=>void generateCaption(replace==="local",true)}>Ganti dengan {replace==="local"?"draf lokal":draft.mode==="DEMO"?"caption simulasi":"caption Gemini"}</button>
            <button className="btn" disabled={captionBusy} onClick={()=>setReplace(null)}>Batal</button></div></div>}
      </section>
      <section className="card section">
        <div className="section-head"><div><h2>Visual feed 4:5</h2><p>{draft.imageKind??"Gambar belum tersedia"}</p><p className="muted">{draft.imageProvider??(draft.mode==="DEMO"?"Simulasi lokal":"Cloudflare Workers AI · FLUX.2 [klein] 9B")}</p></div></div>
        {draft.imageRevision?<Image className="studio-preview" src={imageUrl(draft)} unoptimized width={1080} height={1350} alt="Visual parfum untuk feed Instagram"/>:
          <div className="studio-placeholder"><Camera size={27}/><span>{imageBusy?"Menyiapkan gambar…":"Hasil Akan Muncul di sini"}</span></div>}
        {draft.imageError&&<p className="error spaced" role="alert">{draft.imageError}</p>}
        <p className="muted spaced">JPEG 1080 × 1350. Foto disesuaikan dengan crop proporsional, tanpa diregangkan.</p>
        <div className="actions spaced"><button className="btn" disabled={imageBusy||locked||(draft.mode==="LIVE"&&!studio.liveImageEnabled)} onClick={()=>void update("image","studio-image",{},"Gambar tersimpan.")}>
          <RefreshCw size={16}/>{imageBusy?"Membuat gambar…":draft.imageRevision?"Buat ulang gambar":"Buat gambar"}</button>
          {draft.imageRevision&&<a className="btn tint" href={imageUrl(draft,true)} download><Download size={16}/> Unduh gambar</a>}</div>
        {!locked&&<div className="form-stack spaced"><label>Pilih foto referensi<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setUpload(e.target.files?.[0])}/><small>Maksimal {studio.uploadLimitBytes/1_000_000} MB.</small></label>
          <div className="actions"><button className="btn" disabled={imageBusy||!upload} onClick={()=>void sendImage("visual")}>Unggah gambar</button>
            <button className="btn" disabled={imageBusy||!upload} onClick={()=>void sendImage("reference")}>Jadikan foto referensi</button>
            {draft.mode==="DEMO"&&<button className="btn" disabled={imageBusy} onClick={()=>void update("image","studio-image",{simulateFailure:true},"Simulasi selesai.")}>Simulasikan gagal gambar</button>}</div>
          {draft.referenceMimeType&&<p className="muted">Foto asli tersimpan privat. Salinan kecil digunakan untuk generasi gambar.</p>}
        </div>}
      </section>
    </div>
    {feedback&&<p className={feedback.error?"error spaced":"notice spaced"} role={feedback.error?"alert":"status"}>{feedback.text}</p>}
    <details className="card section spaced studio-publish">
      <summary><strong>Publikasi Instagram</strong> · lakukan nanti setelah konten ditinjau</summary>
      <p className="muted">Akun tujuan {connection?"@"+connection.username:"belum terhubung"} · {ready?"Media siap":"Media belum siap"}</p>
      {!rights&&<p className="muted">Unduh gambar dan salin caption selagi akun, izin, atau URL HTTPS media belum siap.</p>}
      {attempt&&<div className="notice"><strong>{attempts[attempt.status]??attempt.status}</strong>{attempt.error&&<p>{attempt.error}</p>}
        {attempt.permalink&&<a className="text-link" href={attempt.permalink} target="_blank" rel="noreferrer">Buka permalink</a>}</div>}
      {draft.mode==="DEMO"&&!locked&&<label>Simulasi respons Meta<select value={scenario} onChange={e=>setScenario(e.target.value)}>
        <option value="success">Sukses</option><option value="failure">Ditolak</option><option value="timeout">Timeout, kemudian terkonfirmasi</option><option value="unknown">Timeout, status tetap belum diketahui</option></select></label>}
      <div className="actions">{!locked&&<><button className="btn" disabled={busy||dirty||!ready||draft.captionStatus!=="READY"||!!draft.approvedAt}
        onClick={()=>void update("publish","studio-approve",{updatedAt:draft.updatedAt},"Draf ditinjau dan disetujui.")}>{draft.approvedAt?"Sudah ditinjau":"Setujui draf"}</button>
        <button className="btn primary" disabled={busy||dirty||!rights||!ready||!draft.approvedAt}
          onClick={()=>void update("publish","instagram-publish",{simulate:draft.mode==="DEMO"?scenario:undefined},"Status publikasi diperbarui.")}>
          {attempt?.status==="FAILED"?"Coba publikasi lagi":draft.mode==="DEMO"?"Publikasikan simulasi":"Publikasikan"}</button></>}
        {locked&&attempt?.status!=="PUBLISHED"&&<button className="btn tint" disabled={busy} onClick={()=>void update("publish","instagram-reconcile",{},"Status upaya diperiksa.")}>Cek status publikasi</button>}
      </div>
    </details>
  </>;
}
