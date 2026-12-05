import Link from "next/link";
import { Activity, Beaker, FlaskConical, Plus, RefreshCw, Sparkles, Target, Vote } from "lucide-react";
import { PageHeading, staffHref, percent, rupiah } from "./ui";
import type { Formula, Panel, Project } from "./staff-types";

export const fit = (formula: Formula) => formula.evaluations.length ?
  Math.max(0, 100 - 10 * formula.evaluations.reduce((sum, e) => sum + e.loss, 0) / formula.evaluations.length) : null;

export function MetricCards({ project, panel }: { project: Project; panel: Panel | undefined }) {
  const evaluated = project.formulas.filter(f=>!project.briefNeedsUpdate && f.briefId===project.briefs[0]?.id && fit(f) !== null).sort((a,b)=>(fit(b) ?? 0) - (fit(a) ?? 0));
  return <div className="metrics">
    <div className="card metric"><span className="metric-icon purple"><Target size={20}/></span><span className="muted">Kesesuaian brief terbaik</span>
      <strong>{evaluated[0] ? percent(Math.round(fit(evaluated[0])!)) : "—"}</strong><small>{evaluated[0] ? evaluated[0].label + " v" + evaluated[0].version + " · Perfumer" : "Belum ada evaluasi untuk brief aktif"}</small></div>
    <div className="card metric"><span className="metric-icon green"><Vote size={20}/></span><span className="muted">Respons panel valid</span>
      <strong>{panel?.valid ?? 0}<small> respons</small></strong><small>{panel ? panel.decisive + " pilihan · " + panel.ties + " seri" : "Belum ada sesi uji"}</small></div>
    <div className="card metric"><span className="metric-icon peach"><Activity size={20}/></span><span className="muted">Kuota belum dialokasikan</span>
      <strong>{panel?.remaining ?? 0}<small> tes</small></strong><small>{panel ? panel.committed + " dari " + panel.budget + " tes terjadwal" : "Siapkan anggaran perbandingan"}</small></div>
  </div>;
}
export function PreferenceChart({ panel }: { panel: Panel | undefined }) {
  const samples = [...(panel?.samples ?? [])].sort((a,b)=>(panel?.ratings[b.id] ?? 0) - (panel?.ratings[a.id] ?? 0));
  return <section className="card section chart">
    <div className="section-head"><div><h2>Preferensi panelis</h2><p>{panel ? panel.title : "Pilihan nyata untuk setiap versi sampel."}</p></div>{panel && <span className="pill">Putaran {panel.rounds.at(-1)?.number ?? "—"}</span>}</div>
    {samples.length ? <div className="chart-rows">{samples.map((s,i)=>{
      const row = panel!.observed[s.id];
      const total = row.wins + row.losses + row.ties;
      const comparison = samples.filter(other=>other.id !== s.id);
      const estimate = total && comparison.length ? comparison.reduce((sum, other)=>sum + 1 / (1 + Math.exp(panel!.ratings[other.id] - panel!.ratings[s.id])),0) / comparison.length : null;
      return <div className="chart-row" key={s.id}>
        <div className="chart-caption"><div><strong>{s.formula.label}</strong><small>v{s.formula.version} · Kode {s.code}</small></div><span>{row.wins} dipilih{estimate !== null && <small> · estimasi {percent(Math.round(estimate * 100))}</small>}</span></div>
        <div className={"chart-track "+(!total?"chart-unmeasured":"")} role="img" aria-label={row.wins+" menang, "+row.ties+" seri, "+row.losses+" kalah"}>
          <span className={"bar bar-"+i%3} style={{width: total ? (row.wins/total*100)+"%" : "0%"}}/>
          <span className="bar tie" style={{width: total ? (row.ties/total*100)+"%" : "0%"}}/>
        </div>
        <small>{total ? row.losses + " kalah · " + row.ties + " seri" : "Belum ada respons valid"} · {row.abstained} tidak bisa menilai</small>
      </div>;
    })}</div> : <p className="empty-inline">Tambahkan sampel pada sesi untuk melihat preferensi panel.</p>}
    {panel && <div className="chart-foot"><span><i className="dot"/> Dipilih</span><span><i className="dot pale"/> Seri</span><span><i className="dot neutral"/> Kalah</span><span className="model-caption">Estimasi Bradley–Terry vs kandidat lain</span></div>}
  </section>;
}
export function Dashboard({ project, demo, create, reload }: { project: Project; demo: boolean; create: () => void; reload: () => Promise<void> }) {
  const panel = project.sessions[0];
  const latest = Array.from(new Map(project.formulas.map(f=>[f.label,f])).values()).slice(-3);
  const briefStatus = project.briefNeedsUpdate ? "Brief perlu diperbarui" : project.briefs[0]?.approvedAt ? "Brief disetujui" : project.briefs[0] ? "Brief dalam peninjauan" : "Belum ada brief";
  return <>
    <PageHeading eyebrow="RINGKASAN PROYEK" title={project.name} subtitle={project.segment}><button className="btn" onClick={()=>void reload()}><RefreshCw size={16}/> Muat ulang hasil</button><button className="btn primary" onClick={create}><Plus size={18}/> Proyek baru</button></PageHeading>
    <section className="project-strip">
      <div className="strip-icon"><FlaskConical size={23}/></div><div><strong>Studio formulasi</strong><p>{project.concept}</p></div>
      <div className="strip-status"><span className={"pill "+(project.briefNeedsUpdate?"warning":"tinted")}>{briefStatus}</span>{project.finalId && <span className="pill positive">Formula akhir dipilih</span>}</div>
    </section>
    <MetricCards project={project} panel={panel}/>
    <div className="dashboard-grid">
      <PreferenceChart panel={panel}/>
      <section className="card section recommendation">
        <div className="section-head"><div className="recommend-title"><span className="metric-icon purple"><Sparkles size={19}/></span><div><h2>Alokasi tes berikutnya</h2><p>{panel ? panel.valid + " respons valid sebagai dasar" : "Belum ada sesi pengujian"}</p></div></div></div>
        {panel?.suggestion.length ? <div className="plan-list">{panel.suggestion.slice(0, 3).map(p=><div key={p.sampleAId+p.sampleBId}>
          <span className="pair-mini">{panel.samples.find(s=>s.id===p.sampleAId)?.code} <b>vs</b> {panel.samples.find(s=>s.id===p.sampleBId)?.code}</span>
          <span><strong>{p.quota} tes</strong><small>{p.count} valid</small></span>
        </div>)}</div> : <p className="empty-inline">Belum ada pasangan yang bisa dijadwalkan.</p>}
        {panel?.suggestion.length ? <p className="insight">Saran mempertimbangkan ketidakpastian pilihan panel dan jumlah data tiap pasangan.</p> : null}
        <Link className="btn tint wide" href={staffHref("testing",project.id)}>Tinjau pengujian</Link>
      </section>
    </div>
    <section className="candidate-section">
      <div className="section-head"><div><h2>Kandidat formula</h2><p>Estimasi bahan dan hasil evaluasi sensorik per versi.</p></div><Link className="btn" href={staffHref("rd",project.id)}>Buka R&amp;D</Link></div>
      <div className="candidate-grid">{latest.map((f,i)=><article key={f.id} className="card candidate">
        <div className="section-head"><span className={"metric-icon "+["purple","peach","green"][i]}><Beaker size={19}/></span><span className={"pill "+(project.finalId===f.id?"positive":"")}>{project.finalId===f.id?"Formula akhir · ":""}v{f.version}</span></div>
        <h3>{f.label}</h3><p>{f.mixedAt ? "Sudah diracik" : "Belum diracik"}{fit(f) !== null ? " · "+percent(Math.round(fit(f)!))+" sesuai brief" : ""}</p>
        <div className="candidate-cost"><strong>{rupiah(f.costPerBottle)}</strong><small> / botol</small></div>
      </article>)}</div>
      {!project.formulas.length && <p className="card empty-inline">Kandidat akan tampil setelah brief disetujui.</p>}
    </section>
    {demo && <footer className="simulation-note">Workspace simulasi · Hasil awal berasal dari data demo.</footer>}
  </>;
}
