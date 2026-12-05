"use client";
import Link from "next/link";
import { useState } from "react";
import { Boxes, FlaskConical, FolderKanban, Plus, Search, Settings2, UserRound, UserRoundPlus } from "lucide-react";
import { PageHeading, staffHref, field, Form, Modal, num, percent, rupiah } from "./ui";
import type { MarketIdea } from "./market-view";
import type { Action, Material, Project, StaffData } from "./staff-types";

export function ProjectEditor({ catalog, perfumers, busy, project, suggestion, submit }: {
  catalog: Material[]; perfumers: StaffData["perfumers"]; project?: Project; suggestion?: MarketIdea; busy: boolean; submit: (payload: object) => Promise<void>;
}) {
  const [basis, setBasis] = useState(project?.ifraBasis ?? "");
  const [chosen, setChosen] = useState<string[]>(project?.palette.map(p=>p.materialId) ?? []);
  return <Form onSubmit={async data=>submit({
    name: field(data,"name"), concept: field(data,"concept"), segment: field(data,"segment"), priorities: field(data,"priorities"),
    budget: num(data,"budget"), bottleGrams: num(data,"bottle"), batchGrams: num(data,"batch"),
    perfumerId: field(data,"perfumer") || undefined,
    ...(suggestion ? {marketProfile:field(data,"marketProfile")} : {}),
    ifraBasis: basis || null, ifraDilutionBps: basis === "CONCENTRATE" && field(data,"ifraRatio") ? Math.round(num(data,"ifraRatio")*100) : null,
    palette: chosen.map(materialId=>({ materialId, maxBps: Math.round(num(data,"limit-"+materialId)*100) })),
  })}>
    <label>Nama proyek<input name="name" required maxLength={100} defaultValue={project?.name??suggestion?.name} placeholder="Koleksi aroma harian"/></label>
    <label>Konsep aroma<textarea name="concept" required maxLength={1000} rows={3} defaultValue={project?.concept??suggestion?.concept} placeholder="Parfum segar dan bersih dengan nuansa kayu ringan"/></label>
    <div className="form-grid"><label>Konsumen sasaran<input name="segment" required defaultValue={project?.segment??suggestion?.segment} maxLength={250}/></label>
      <label>Prioritas produk<input name="priorities" required defaultValue={project?.priorities??(suggestion?"Uji kecocokan karakter aroma dan segmen":"")} maxLength={300}/></label></div>
    {suggestion && <label>Profil aroma usulan · tinjau sebelum menyimpan<input name="marketProfile" required maxLength={300} defaultValue={suggestion.profile}/></label>}
    {suggestion&&!suggestion.profile.trim()&&<p className="notice">Belum ada notes katalog terverifikasi untuk ide ini. Tinjau dan isi karakter aroma usulan sebelum menyimpan proyek; data pencarian sendiri tidak memastikan komposisi atau notes parfum.</p>}
    <div className="form-grid three"><label>Batas biaya/botol (Rp)<input name="budget" type="number" step=".01" min=".01" required defaultValue={project?.budget ?? 22000}/></label>
      <label>Berat isi (g)<input name="bottle" type="number" required min="1" defaultValue={project?.bottleGrams ?? 30}/></label>
      <label>Ukuran batch (g)<input name="batch" type="number" required min="1" defaultValue={project?.batchGrams ?? 200}/></label></div>
    <div className="form-grid">
      <label>Basis formula untuk IFRA<select value={basis} onChange={e=>setBasis(e.target.value as typeof basis)}>
        <option value="">Belum diketahui</option><option value="FINISHED">Produk akhir</option><option value="CONCENTRATE">Konsentrat</option>
      </select></label>
      {basis==="CONCENTRATE" && <label>Konsentrat dalam produk akhir (% w/w)<input name="ifraRatio" type="number" min=".01" max="100" step=".01"
        defaultValue={project?.ifraDilutionBps ? project.ifraDilutionBps/100 : undefined} placeholder="Isi jika sudah diketahui"/></label>}
    </div>
    {!project && <label>Perfumer<select name="perfumer"><option value="">Tugaskan nanti</option>{perfumers.map(({user})=><option value={user.id} key={user.id}>{user.name}</option>)}</select></label>}
    <fieldset className="palette-picker"><legend>Palet bahan yang diizinkan</legend>
      {!catalog.length && <p>{suggestion?"Palet dapat ditambahkan kemudian untuk mengusulkan formula.":"Tambahkan bahan di katalog sebelum membuat proyek."}</p>}
      {catalog.map(m=><div key={m.id} className="palette-item">
        <label><input type="checkbox" checked={chosen.includes(m.id)} onChange={e=>setChosen(e.target.checked ? [...chosen,m.id] : chosen.filter(x=>x!==m.id))}/><span>{m.name}<small>{rupiah(m.pricePerKg)}/kg · {m.stockGrams} g tersedia</small></span></label>
        {chosen.includes(m.id) && <label className="limit">Batas %<input aria-label={"Batas "+m.name} type="number" name={"limit-"+m.id} min=".01" max={m.maxBps/100} step=".01" required defaultValue={(project?.palette.find(p=>p.materialId===m.id)?.maxBps ?? m.maxBps)/100}/></label>}
      </div>)}
    </fieldset>
    <button className="btn primary" disabled={busy || (!chosen.length && !suggestion)}>{project ? "Simpan proyek" : "Buat proyek"}</button>
  </Form>;
}

export function Projects({ data, action, busy, create }: { data: StaffData; action: Action; busy: boolean; create: () => void }) {
  const [editing,setEditing] = useState(false);
  const project = data.project;
  return <>
    <PageHeading eyebrow="WORKSPACE MEREK" title="Proyek" subtitle="Kelola konsep, anggaran, palet bahan, dan penugasan Perfumer."><button className="btn primary" onClick={create}><Plus size={17}/> Proyek baru</button></PageHeading>
    <div className="card section">
      <div className="section-head"><h2>Daftar proyek</h2><span className="pill">{data.projects.length} proyek</span></div>
      {!data.projects.length && <p className="empty-inline">Buat proyek pertama untuk menyiapkan brief dan palet bahan.</p>}
      <div className="listing">{data.projects.map(p=><Link key={p.id} className={"listing-row "+(p.id===project?.id?"current":"")} href={staffHref("projects",p.id)}>
        <span className="metric-icon purple"><FolderKanban size={18}/></span><span><strong>{p.name}</strong><small>{p.segment}</small></span><span className="pill">{p.id===project?.id ? "Terpilih" : "Buka proyek"}</span>
      </Link>)}</div>
    </div>
    {project && <div className="card section spaced">
      <div className="section-head"><div><h2>{project.name}</h2><p>{project.concept}</p></div><div className="actions"><Link className="btn tint" href={staffHref("rd",project.id)}><FlaskConical size={16}/> Buka R&amp;D</Link>
        <button className="btn" onClick={()=>setEditing(true)}>Edit proyek</button></div></div>
      <div className="facts"><span><small>Batas per botol</small><strong>{rupiah(project.budget)}</strong></span><span><small>Isi per botol</small><strong>{project.bottleGrams} g</strong></span><span><small>Batch</small><strong>{project.batchGrams} g</strong></span><span><small>Palet</small><strong>{project.palette.length} bahan</strong></span></div>
      <h3>Penugasan Perfumer</h3>
      {data.perfumers.length ? data.perfumers.map(({user})=>{
        const assigned = project.assignments.some(a=>a.userId===user.id);
        return <div className="listing-row" key={user.id}><span className="metric-icon purple"><UserRound size={17}/></span><span>{user.name}<small>{assigned?"Ditugaskan":"Belum ditugaskan"}</small></span><button className="btn" disabled={busy} onClick={()=>void action("assign",{projectId:project.id,userId:user.id,active:!assigned},assigned?"Penugasan dicabut.":"Perfumer ditugaskan.")}>{assigned ? "Cabut akses" : "Tugaskan"}</button></div>;
      }) : <p>Belum ada akun Perfumer dalam workspace.</p>}
      {editing && <Modal title="Edit proyek" close={()=>setEditing(false)}><ProjectEditor catalog={data.catalog} perfumers={data.perfumers} project={project} busy={busy}
        submit={async input=>{if(await action("project-update",{...input,projectId:project.id},"Proyek diperbarui.")) setEditing(false);}}/></Modal>}
    </div>}
  </>;
}

export function Catalog({ catalog, action, busy }: { catalog: Material[]; action: Action; busy: boolean }) {
  const [editing,setEditing] = useState<Material | "new" | null>(null);
  const material = typeof editing==="object" ? editing : null;
  const [query,setQuery] = useState("");
  const results = catalog.filter(m=>[m.name,m.family].some(value=>value.toLocaleLowerCase("id-ID").includes(query.trim().toLocaleLowerCase("id-ID"))));
  return <>
    <PageHeading eyebrow="BAHAN FORMULASI" title="Katalog bahan" subtitle="Harga per kilogram, stok dalam gram, serta batas komposisi untuk simulasi formulasi.">
      <button className="btn primary" onClick={()=>setEditing("new")}><Plus size={17}/> Bahan baru</button></PageHeading>
    <section className="card section"><div className="section-head catalog-toolbar">
      <div><h2>Inventaris bahan</h2><p>{results.length} dari {catalog.length} bahan</p></div>
      <label className="search-field"><Search size={17}/><input type="search" aria-label="Cari bahan" placeholder="Cari nama atau keluarga aroma" value={query} onChange={e=>setQuery(e.target.value)}/></label>
    </div><div className="table-scroll"><table><thead><tr><th>Bahan</th><th>Harga per kg</th><th>Stok</th><th>Batas</th><th>Aksi</th></tr></thead><tbody>
      {results.map(m=><tr key={m.id}><td><div className="material-name"><span className="metric-icon purple"><Boxes size={17}/></span><span><strong>{m.name}</strong><small>{m.family}</small></span></div></td>
        <td>{rupiah(m.pricePerKg)}</td><td>{Number(m.stockGrams) > 0 ? Number(m.stockGrams).toLocaleString("id-ID")+" g" : <span className="pill warning">Stok habis</span>}</td><td>{percent(m.maxBps/100)}</td><td><button className="btn" onClick={()=>setEditing(m)}>Edit</button></td></tr>)}
      </tbody></table></div>{!results.length && <p className="empty-inline">{catalog.length ? "Tidak ada bahan yang cocok dengan pencarian." : "Belum ada bahan di katalog."}</p>}</section>
    {editing && <Modal title={material ? "Edit bahan" : "Tambah bahan"} close={()=>setEditing(null)}><Form onSubmit={async data=>{
      const input = { materialId:material?.id, name:field(data,"name"), family:field(data,"family"),
        pricePerKg:num(data,"price"),stockGrams:num(data,"stock"),maxBps:Math.round(num(data,"max")*100),
        tags:field(data,"tags").split(",").map(s=>s.trim()).filter(Boolean) };
      if(await action("material",input,"Bahan tersimpan.")) setEditing(null);
    }}>
      <div className="form-grid"><label>Nama bahan<input name="name" required defaultValue={material?.name}/></label><label>Keluarga aroma<input name="family" required defaultValue={material?.family}/></label></div>
      <div className="form-grid three"><label>Harga (Rp/kg)<input name="price" type="number" min="0" step=".01" required defaultValue={material?.pricePerKg}/></label>
        <label>Stok (g)<input name="stock" type="number" min="0" step=".001" required defaultValue={material?.stockGrams}/></label>
        <label>Batas (%)<input name="max" type="number" min=".01" max="100" step=".01" required defaultValue={material ? material.maxBps/100 : undefined}/></label></div>
      <label>Atribut terkait, pisahkan dengan koma<input name="tags" placeholder="Kesegaran, Kesan bersih" defaultValue={Array.isArray(material?.tags)?material.tags.join(", "):""}/></label>
      <button className="btn primary" disabled={busy}>Simpan bahan</button>
    </Form></Modal>}
  </>;
}
export function Settings({ workspace, perfumers, action, busy }: {
  workspace: string; perfumers: StaffData["perfumers"]; action: Action; busy: boolean;
}) {
  const [inviteLink, setInviteLink] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopyStatus("Tautan tersalin.");
    } catch { setCopyStatus("Pilih tautan di atas, lalu salin secara manual."); }
  }
  return <><PageHeading eyebrow="WORKSPACE MEREK" title="Pengaturan" subtitle="Kelola identitas workspace dan undang Perfumer."/>
    <div className="settings-grid">
      <section className="card section"><div className="section-head recommend-title"><span className="metric-icon purple"><Settings2 size={19}/></span><div><h2>Identitas workspace</h2><p>Nama ini muncul pada sidebar setiap anggota workspace.</p></div></div>
        <Form onSubmit={async data=>{await action("workspace",{name:field(data,"name")},"Workspace diperbarui.");}}>
          <label>Nama workspace<input name="name" required defaultValue={workspace} maxLength={100}/></label>
          <button className="btn primary" disabled={busy}>Simpan pengaturan</button>
        </Form>
      </section>
      <section className="card section">
        <div className="section-head recommend-title"><span className="metric-icon green"><UserRoundPlus size={19}/></span><div><h2>Undang Perfumer</h2>
          <p>Buat tautan pendaftaran untuk Perfumer yang belum memiliki akun.</p></div></div>
        {inviteLink ? <div className="form-stack">
          <label>Tautan undangan Perfumer<input readOnly value={inviteLink} onFocus={e=>e.currentTarget.select()}/></label>
          <p className="muted">Tautan ini berlaku tujuh hari dan hanya dapat digunakan sekali.</p>
          <div className="actions">
            <button className="btn primary" type="button" onClick={()=>void copyInvite()}>Salin tautan</button>
            <button className="btn" type="button" onClick={()=>{setInviteLink("");setCopyStatus("");}}>Buat undangan lain</button>
          </div>
          {copyStatus && <p role="status">{copyStatus}</p>}
        </div> : <Form onSubmit={async data=>{
          const result = await action("invite-perfumer",{email:field(data,"email")},"Tautan undangan dibuat.");
          if(typeof result?.path==="string") setInviteLink(window.location.origin + result.path);
        }}>
          <label>Email calon Perfumer<input name="email" type="email" maxLength={254} required placeholder="nama@studio.com"/></label>
          <button className="btn primary" disabled={busy}>Buat undangan Perfumer</button>
        </Form>}
        <div className="settings-members"><h3>Perfumer di workspace</h3>
          {perfumers.length ? <ul>{perfumers.map(({user})=><li key={user.id}>{user.name}</li>)}</ul> : <p>Belum ada Perfumer yang terdaftar.</p>}
        </div>
      </section>
    </div></>;
}
