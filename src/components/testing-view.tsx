"use client";
import { useState } from "react";
import { ClipboardList, FlaskConical, Info, Link2, Plus, RefreshCw, Sparkles } from "lucide-react";
import { MetricCards, PreferenceChart } from "./dashboard";
import { PageHeading, field, Form, Modal, num, percent } from "./ui";
import type { Action, Panel, Project } from "./staff-types";
import type { Allocation } from "@/lib/models";
import { canContinueIfra } from "@/lib/ifra";

type PlanRow = { sampleAId: string; sampleBId: string; quota: number };
export function Testing({ project, owner, action, busy, reload, activeIfraVersion }: { activeIfraVersion: string | null; project: Project; owner: boolean; action: Action; busy: boolean; reload: () => Promise<void> }) {
  const [sessionId,setSessionId] = useState<string | null>(null);
  const [dialog,setDialog] = useState<"session"|"sample"|"invite"|"allocation"|null>(null);
  const [invitation,setInvitation] = useState("");
  const [copyStatus,setCopyStatus] = useState("");
  const [refreshError,setRefreshError] = useState("");
  const [refreshing,setRefreshing] = useState(false);
  const panel = project.sessions.find(s=>s.id===sessionId) ?? project.sessions[0];
  const rec = panel?.recommendation;
  const mixed = project.formulas.filter(f=>f.mixedAt && !panel?.samples.some(s=>s.formula.id===f.id));
  const eligible = mixed.filter(f=>canContinueIfra(f.ifraChecks[0]?.status, project.demoIfraReviewAllowed) && f.ifraChecks[0]?.ruleSetVersion===activeIfraVersion);
  const planAction = (name: string, payload: object, message: string) => panel ? action(name,{sessionId:panel.id,...payload},message) : Promise.resolve(null);
  async function refresh() {
    setRefreshError("");
    setRefreshing(true);
    try { await reload(); }
    catch { setRefreshError("Hasil belum dapat dimuat ulang."); }
    finally { setRefreshing(false); }
  }
  return <>
    <PageHeading eyebrow="UJI BUTA ADAPTIF" title="Pengujian" subtitle={project.name + (owner ? " · Kelola sesi, kode botol, dan alokasi perbandingan." : " · Tinjau sesi dan hasil pengujian.")}>
      <button className="btn" disabled={refreshing || busy} onClick={()=>void refresh()}><RefreshCw size={16}/> {refreshing ? "Memuat hasil…" : "Muat ulang hasil"}</button>
      {owner && <button className="btn primary" onClick={()=>setDialog("session")}><Plus size={17}/> Sesi baru</button>}
    </PageHeading>
    {!owner && <p className="notice">Akses baca saja. Brand Owner mengelola sesi, kode botol, undangan Tester, dan alokasi pengujian.</p>}
    {project.demoIfraReviewAllowed && <p className="notice">Mode simulasi sementara aktif. Sampel dengan data IFRA belum lengkap dapat dipakai untuk demo pengujian. Status skrining tetap Perlu ditinjau.</p>}
    {refreshError && <p className="error" role="alert">{refreshError}</p>}
    {!panel && <section className="card empty"><FlaskConical/><h2>Belum ada sesi uji</h2><p>Brand Owner menyiapkan sesi dan kode botol dari formula yang telah diracik.</p></section>}
    {panel && <>
      <div className="card session-bar">
        <label>Sesi pengujian<select value={panel.id} onChange={e=>{setSessionId(e.target.value);setInvitation("");}}>
          {project.sessions.map(s=><option value={s.id} key={s.id}>{s.title}{s.demo?" · simulasi":""}</option>)}</select></label>
        {owner && <div className="actions">
          <button className="btn" disabled={!eligible.length} onClick={()=>setDialog("sample")}><FlaskConical size={17}/> Tambah kode botol</button>
          <button className="btn tint" disabled={!panel.rounds.length} onClick={()=>{setInvitation("");setCopyStatus("");setDialog("invite");}}><Link2 size={17}/> Buat undangan Tester</button>
        </div>}
      </div>
      {mixed.length>0 && !eligible.length && <p className="notice">Periksa ulang IFRA pada formula yang sudah diracik di R&amp;D sebelum menambahkan kode botol baru.</p>}
      <div className="session-progress">
        <span><strong>{panel.responses} / {panel.committed}</strong> respons dari tes terjadwal</span>
        {panel.committed > 0 && <progress aria-label="Respons dari perbandingan yang sudah dijadwalkan" value={panel.responses} max={panel.committed}/>}
        <span className="pill tinted">{panel.available} slot dapat diambil</span>
      </div>
      <MetricCards project={project} panel={panel}/>
      <div className="dashboard-grid">
        <PreferenceChart panel={panel}/>
        <section className="card section recommendation">
          <div className="section-head"><div className="recommend-title"><span className="metric-icon purple"><Sparkles size={19}/></span><div><h2>Alokasi tes berikutnya</h2><p>Bradley–Terry · {panel.valid} valid dari {panel.responses} respons</p></div></div></div>
          {panel.suggestion.length ? <PairList rows={panel.suggestion} panel={panel}/> : <p className="empty-inline">Belum ada saran. Dibutuhkan dua kode sampel dan kuota tersisa.</p>}
          <p className="insight">{panel.awaiting} perbandingan terjadwal masih menunggu respons. {panel.abstained} respons tidak bisa menilai dicatat terpisah.</p>
          {owner && panel.rounds.length === 0 && <button className="btn primary wide" disabled={busy || !panel.suggestion.length} onClick={()=>setDialog("allocation")}>Jadwalkan putaran pertama</button>}
          {owner && panel.rounds.length > 0 && <button className="btn tint wide" disabled={busy || !panel.suggestion.length} onClick={()=>void planAction("recommend",{},"Saran alokasi disimpan.")}>Simpan saran terbaru</button>}
          {rec && <div className="stored-plan">
            <strong>Saran tersimpan</strong><span className={"pill "+(rec.stale?"warning":rec.state==="APPROVED"?"positive":"")}>{rec.stale?"Perlu diperbarui":rec.state==="APPROVED"?"Disetujui":rec.state==="DEFERRED"?"Ditunda":"Menunggu keputusan"}</span>
            {rec.state==="PENDING" && <>
              <p className="muted">{(rec.input as { valid: number }).valid} respons valid saat saran dibuat.</p>
              {rec.stale && <div className="notice"><Info size={16}/><p>Data sesi berubah. Simpan saran terbaru sebelum menyetujui putaran.</p></div>}
              {owner && <div className="actions">
                <button className="btn primary" disabled={busy || rec.stale} onClick={()=>setDialog("allocation")}>Tinjau &amp; setujui</button>
                <button className="btn" disabled={busy} onClick={()=>void planAction("defer-allocation",{recommendationId:rec.id},"Saran ditunda.")}>Tunda</button>
              </div>}
            </>}
          </div>}
        </section>
      </div>
      <section className="card section spaced">
        <div className="section-head"><div><h2>Kode sampel fisik</h2><p>Setiap kode menunjuk ke versi formula yang benar-benar diracik.</p></div><span className="pill">{panel.samples.length} kode</span></div>
        <div className="listing">{panel.samples.map(s=><div className="listing-row" key={s.id}>
          <span className="pair-mini">{s.code}</span><strong>{s.formula.label}</strong><span className="pill">v{s.formula.version}</span></div>)}</div>
        {!panel.samples.length && <p className="empty-inline">Belum ada kode botol. Tandai formula sebagai diracik di R&amp;D terlebih dahulu.</p>}
      </section>
      <section className="card section spaced">
        <div className="section-head"><div className="recommend-title"><span className="metric-icon green"><ClipboardList size={19}/></span><div><h2>Riwayat putaran</h2><p>Penugasan dan respons nyata untuk setiap pasangan.</p></div></div></div>
        {[...panel.rounds].reverse().map(r=><div className="round-record" key={r.number}><h3>Putaran {r.number} {r.recommendationId && <span className="pill tinted">Alokasi disetujui</span>}</h3>
          <div className="listing">{r.pairs.map(p=><div key={p.sampleAId+p.sampleBId} className="listing-row">
            <span className="pair-mini">{code(panel,p.sampleAId)} <b>vs</b> {code(panel,p.sampleBId)}</span><span>{p.answered} respons · {p.assigned} ditugaskan</span><strong>{p.quota} tes</strong>
          </div>)}</div></div>)}
        {!panel.rounds.length && <p className="empty-inline">Belum ada putaran terjadwal.</p>}
      </section>
    </>}
    {owner && dialog==="session" && <Modal title="Buat sesi pengujian" close={()=>setDialog(null)}><Form onSubmit={async data=>{
      const result = await action("session",{projectId:project.id,title:field(data,"title"),budget:num(data,"budget")},"Sesi uji tersimpan.");
      if(typeof result?.id==="string"){setSessionId(result.id);setDialog(null);}
    }}>
      <label>Nama sesi<input name="title" required maxLength={110} placeholder="Panel penilaian aroma"/></label>
      <label>Anggaran jumlah perbandingan<input name="budget" type="number" min="1" max="400" defaultValue={30} required/></label>
      <button className="btn primary" disabled={busy}>Buat sesi</button>
    </Form></Modal>}
    {owner && dialog==="sample" && panel && <Modal title="Tambahkan kode botol" close={()=>setDialog(null)}><Form onSubmit={async data=>{
      if(await planAction("sample",{formulaId:field(data,"formula"),code:field(data,"code")||undefined},"Kode sampel tercatat.")) setDialog(null);
    }}>
      <label>Versi formula<select name="formula" required>{eligible.map(f=><option key={f.id} value={f.id}>{f.label} · v{f.version}</option>)}</select></label>
      <label>Kode tiga digit (opsional)<input name="code" inputMode="numeric" pattern="[0-9]{3}" placeholder="Kosongkan untuk kode acak" /></label>
      <button className="btn primary" disabled={busy || !eligible.length}>Simpan kode</button>
    </Form></Modal>}
    {owner && dialog==="invite" && panel && <Modal title="Undangan Tester" close={()=>setDialog(null)}>
      {invitation ? <div className="form-stack"><p>Tautan berlaku tujuh hari. Bagikan satu tautan untuk satu Tester.</p>
        <label>Tautan undangan<input readOnly value={invitation} onFocus={e=>e.currentTarget.select()}/></label><div className="actions">
          <button className="btn primary" type="button" onClick={async()=>{try {await navigator.clipboard.writeText(invitation);setCopyStatus("Tautan tersalin.");} catch {setCopyStatus("Pilih teks tautan di atas, lalu salin secara manual.");}}}>Salin tautan</button>
          <a className="btn" href={invitation} target="_blank" rel="noreferrer">Buka tampilan Tester</a></div>{copyStatus && <p role="status">{copyStatus}</p>}</div>
        : <Form onSubmit={async data=>{
          const result = await planAction("invite",{limit:num(data,"limit")},"Undangan Tester dibuat.");
          if(typeof result?.path==="string") setInvitation(window.location.origin+result.path);
        }}>
          {panel.available === 0 && <div className="notice"><Info size={17}/><p>Belum ada slot yang bisa diambil. Undangan dapat dibuka kembali saat ada alokasi baru.</p></div>}
          <label>Maksimum perbandingan untuk Tester<input type="number" name="limit" min="1" max="20" defaultValue={2} required/></label>
          <button className="btn primary" disabled={busy}>Buat tautan</button>
        </Form>}
    </Modal>}
    {owner && dialog==="allocation" && panel && <Modal title={panel.rounds.length ? "Tinjau alokasi putaran" : "Jadwalkan putaran pertama"} close={()=>setDialog(null)}>
      <AllocationEditor panel={panel} busy={busy} plan={panel.rounds.length ? rec!.proposed as Allocation[] : panel.suggestion}
        submit={async pairs=>{if(await planAction(panel.rounds.length ? "approve-allocation":"initial-round",
          { recommendationId:rec?.id,pairs },"Putaran pengujian dijadwalkan.")) setDialog(null);}}/>
    </Modal>}
  </>;
}
function code(panel: Panel, id: string) { return panel.samples.find(s=>s.id===id)?.code ?? "—"; }
function PairList({ rows, panel }: { rows: Allocation[]; panel: Panel }) {
  return <div className="plan-list">{rows.map(row=><div className="plan-item" key={row.sampleAId+row.sampleBId}>
    <span className="pair-mini">{code(panel,row.sampleAId)} <b>vs</b> {code(panel,row.sampleBId)}</span><span><strong>{row.quota} tes</strong><small>{row.count} valid</small></span>
    <p>{row.reason}{row.count > 0 ? " Estimasi pilihan kode " + code(panel,row.sampleAId) + " " + percent(Math.round(row.probability*100)) + "." : ""}</p>
  </div>)}</div>;
}
function AllocationEditor({ panel, plan, busy, submit }: { panel: Panel; plan: PlanRow[]; busy: boolean; submit: (rows: PlanRow[])=>Promise<void> }) {
  const [rows,setRows] = useState<PlanRow[]>(plan);
  const count = rows.reduce((sum,r)=>sum+r.quota,0);
  function update(i: number, value: Partial<PlanRow>) {setRows(rows.map((r,k)=>k===i?{...r,...value}:r));}
  return <Form onSubmit={async()=>{await submit(rows.filter(r=>r.quota>0));}}>
    <p>Sisa kuota sesi {panel.remaining} tes. Anda dapat mengganti pasangan atau jumlah perbandingan.</p>
    {rows.map((r,i)=><div className="form-grid attribute-fields" key={i}>
      <label>Kode A<select value={r.sampleAId} onChange={e=>update(i,{sampleAId:e.target.value})}>{panel.samples.map(s=><option key={s.id} value={s.id}>{s.code}</option>)}</select></label>
      <label>Kode B<select value={r.sampleBId} onChange={e=>update(i,{sampleBId:e.target.value})}>{panel.samples.map(s=><option key={s.id} value={s.id}>{s.code}</option>)}</select></label>
      <label>Tes<input type="number" min="0" max={Math.min(100,panel.remaining)} required value={r.quota} onChange={e=>update(i,{quota:Number(e.target.value)})}/></label>
      <button className="btn" type="button" onClick={()=>setRows(rows.filter((_,k)=>k!==i))}>Hapus</button>
    </div>)}
    <div className="actions"><button className="btn" type="button" disabled={rows.length>=28 || panel.samples.length<2} onClick={()=>setRows([...rows,{sampleAId:panel.samples[0].id,sampleBId:panel.samples[1].id,quota:1}])}>Tambah pasangan</button><span className="pill">{count} tes dialokasikan</span></div>
    <button className="btn primary" disabled={busy || count<1 || count>panel.remaining}>Setujui &amp; jadwalkan</button>
  </Form>;
}
