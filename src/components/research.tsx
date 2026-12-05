"use client";
import Link from "next/link";
import { useState } from "react";
import { Beaker, Check, ClipboardList, FlaskConical, History, Info, RotateCcw, Sparkles } from "lucide-react";
import { IfraBadge, IfraDetails, IfraProposalReport } from "./ifra-details";
import { fit } from "./dashboard";
import { PageHeading, staffHref, field, Form, Modal, num, percent, rupiah } from "./ui";
import type { Action, Formula, Project } from "./staff-types";
import type { Brief } from "@/lib/models";
import { hasBriefAnswers } from "@/lib/brief-answers";
import { canContinueIfra } from "@/lib/ifra";

export function Research({ project, owner, action, busy, draftProvider, activeIfraVersion }: { project: Project; owner: boolean; action: Action; busy: boolean; draftProvider: "gemini" | "local"; activeIfraVersion: string | null }) {
  const [editBrief,setEditBrief] = useState(false);
  const [draftError,setDraftError] = useState("");
  const [drafting,setDrafting] = useState<"auto" | "local" | null>(null);
  const [briefHistory,setBriefHistory] = useState(false);
  const [answerDialog,setAnswerDialog] = useState(false);
  const [filter,setFilter] = useState<"current" | "all">("current");
  const [formulaDialog,setFormulaDialog] = useState<{ id: string; mode: "details" | "revise" | "evaluate" | "mix" } | null>(null);
  const [attributes,setAttributes] = useState<Brief["attributes"]>([]);
  const [answerEdits,setAnswerEdits] = useState<{ briefId: string; values: string[] } | null>(null);
  const brief = project.briefs[0];
  const profile = brief?.profile as Brief | undefined;
  const answers = profile?.questions.map((_, index) => answerEdits?.briefId === brief.id ? answerEdits.values[index] : profile.answers?.[index] ?? "") ?? [];
  const answersComplete = Boolean(profile && hasBriefAnswers(profile));
  const answersChanged = answers.some((answer, index) => answer.trim() !== (profile?.answers?.[index] ?? ""));
  const answersReady = answersComplete && !answersChanged;
  const selected = project.formulas.find(f=>f.id===formulaDialog?.id);
  const fromProject = (name: string, data: object, success: string) => action(name,{ projectId:project.id,...data },success);
  const allFormulas = [...project.formulas].reverse();
  const latestFormulas = allFormulas.filter((formula, index) => allFormulas.findIndex(f => f.label === formula.label) === index);
  const currentPass = (formula: Formula) => formula.ifraChecks[0]?.status === "PASS" && formula.ifraChecks[0]?.ruleSetVersion === activeIfraVersion;
  const canProceed = (formula: Formula) => canContinueIfra(formula.ifraChecks[0]?.status, project.demoIfraReviewAllowed) && formula.ifraChecks[0]?.ruleSetVersion === activeIfraVersion;
  const formulas = (filter === "all" ? allFormulas : latestFormulas).toSorted((a,b) => {
    const order = Number(currentPass(b)) - Number(currentPass(a));
    if (order || a.createdAt !== b.createdAt) return order;
    const rank = (f: Formula) => (f.rationale as { rank?: number } | null)?.rank ?? Number.MAX_SAFE_INTEGER;
    return rank(a) - rank(b);
  });
  const briefReady = Boolean(brief?.approvedAt && !project.briefNeedsUpdate && answersReady);
  async function requestDraft(mode: "auto" | "local") {
    setDrafting(mode);
    if (mode === "auto") setDraftError("");
    try {
      const result = await action("draft-brief",{ projectId:project.id, mode },"Draf brief baru siap ditinjau.",(message,code)=>{
        if (code !== "GEMINI_DRAFT_FAILED") return false;
        setDraftError(message);
        return true;
      });
      if (result) setDraftError("");
    } finally { setDrafting(null); }
  }
  return <>
    <PageHeading eyebrow="PENGEMBANGAN AROMA" title="Riset & Formulasi" subtitle={project.name + " · " + project.segment}>
      <button className="btn primary" disabled={busy || !briefReady} onClick={()=>void fromProject("propose-formulas",{},"Skrining kandidat selesai.")}><Sparkles size={18}/> {busy ? "Sedang memproses…" : "Usulkan kandidat"}</button>
    </PageHeading>
    {project.demoIfraReviewAllowed && <p className="notice">Mode simulasi sementara aktif. Kandidat dengan data IFRA belum lengkap dapat dilanjutkan untuk demo. Status IFRA tetap Perlu ditinjau. Peracikan, evaluasi, dan pengujian pada mode ini adalah simulasi.</p>}
    <section className="card section">
      <div className="section-head"><div className="recommend-title"><span className="metric-icon purple"><ClipboardList size={20}/></span>
        <div><h2>Brief aroma {brief ? "· v"+brief.version : ""}</h2><p>{brief ? brief.method : "Belum ada brief untuk ditinjau."}</p></div></div>
        <div className="brief-status" aria-label="Status brief">
          <span className={"pill "+(project.briefNeedsUpdate ? "warning" : briefReady ? "positive" : "")}>{project.briefNeedsUpdate ? "Perlu diperbarui" : briefReady ? "Disetujui" : !answersComplete && brief?.approvedAt ? "Jawaban belum lengkap" : brief?.reviewedAt ? "Ditinjau Perfumer" : "Draf"}</span>
          {owner && brief && <><small className={brief.reviewedAt ? "status-complete" : ""}>{brief.reviewedAt ? "Sudah ditinjau Perfumer" : "Belum ditinjau Perfumer"}</small>
            <small className={brief.approvedAt ? "status-complete" : ""}>{brief.approvedAt ? "Disetujui Brand Owner" : "Belum disetujui Brand Owner"}</small></>}
        </div></div>
      <p className="brief-concept">{project.concept}</p>
      {project.briefNeedsUpdate && <div className="notice"><Info size={17}/><p>Konsep, segmen, atau prioritas proyek berubah. Susun draf baru atau koreksi brief, lalu minta peninjauan ulang.</p></div>}
      {profile && <><div className="brief-grid">{profile.attributes.map(a=><div key={a.name}><span>{a.name}</span><strong>{a.target}<small>/10</small></strong><meter min={0} max={10} value={a.target} aria-label={"Target "+a.name}/><small>Prioritas {a.priority} / 3</small></div>)}</div>
        <div className="brief-notes"><div><strong>Asumsi</strong>{profile.assumptions.length ? <ul>{profile.assumptions.map((note,i)=><li key={i}>{note}</li>)}</ul> : <p>Belum ada asumsi.</p>}</div>
        <div><strong>Pertanyaan klarifikasi</strong>{profile.questions.length ? <ul>{profile.questions.map((question,index)=><li key={index}>{question}</li>)}</ul> : <p>Tidak ada pertanyaan klarifikasi.</p>}</div></div></>}
      {draftError && <div className="notice draft-recovery">
        <Info size={17}/>
        <div>
          <p role="alert">{draftError} Anda bisa melanjutkan dengan draf lokal.</p>
          <button type="button" className="btn" disabled={busy} onClick={()=>void requestDraft("local")}>
            {drafting === "local" ? "Menyusun draf lokal…" : "Gunakan draf lokal"}
          </button>
        </div>
      </div>}
      <div className="actions">
        <button className="btn" disabled={busy} onClick={()=>void requestDraft("auto")}><Sparkles size={16}/>
          {drafting === "auto" ? (draftProvider==="gemini" ? "Meminta draf ke Gemini…" : "Menyusun draf lokal…") : brief ? "Susun draf baru" : "Susun draf brief"}
        </button>
        {brief && profile && <button className="btn" disabled={busy} onClick={()=>{setAttributes(profile.attributes.map(a=>({...a})));setEditBrief(true);}}>Koreksi draf</button>}
        {brief && !project.briefNeedsUpdate && !owner && !brief.approvedAt && !brief.reviewedAt && <button className="btn primary" disabled={busy || !answersReady} onClick={()=>void fromProject("review-brief",{briefId:brief.id},"Tinjauan Perfumer tersimpan.")}><Check size={17}/> Tandai sudah ditinjau</button>}
        {brief && !project.briefNeedsUpdate && owner && !brief.approvedAt && <button className="btn primary" disabled={busy || !brief.reviewedAt || !answersReady} onClick={()=>void fromProject("approve-brief",{briefId:brief.id},"Brief disetujui.")}><Check size={17}/> Setujui brief</button>}
        {brief && profile && <button className="btn" disabled={busy} onClick={()=>setAnswerDialog(true)} aria-haspopup="dialog"><ClipboardList size={16}/> Jawaban pertanyaan
          {!answersComplete && <><span className="required-dot" aria-hidden="true"/><span className="sr-only"> · Jawaban belum lengkap</span></>}
        </button>}
        {project.briefs.length > 1 && <button className="btn" onClick={()=>setBriefHistory(true)}><History size={16}/> Riwayat brief</button>}
      </div>
    </section>
    <section className="candidate-section">
      <div className="section-head"><div><h2>Kandidat formula</h2><p>Proporsi, estimasi biaya, dan evaluasi berdasarkan versi formula.</p></div>{allFormulas.length > latestFormulas.length && <label className="compact-control"><span className="sr-only">Versi formula</span><select value={filter} onChange={e=>setFilter(e.target.value as typeof filter)}><option value="current">Versi terbaru</option><option value="all">Semua versi</option></select></label>}</div>
      <IfraProposalReport value={project.ifraProposalReport}/>
      <div className="candidate-grid">
        {formulas.map((formula,i)=><article className="card candidate" key={formula.id}>
          <div className="section-head"><span className={"metric-icon "+["purple","green","peach"][i%3]}><Beaker size={20}/></span>
            <span className={"pill "+(project.finalId===formula.id ? "positive":"")}>{project.finalId===formula.id ? "Formula akhir · " : ""}v{formula.version}</span></div>
          <h3>{formula.label}</h3><p>{formula.method}</p>
          <div className="candidate-cost"><strong>{rupiah(formula.costPerBottle)}</strong><small> / botol</small><small className="block">{rupiah(formula.batchCost)} / {formula.batchGrams} g</small></div>
          <div className="formula-status"><span className={"pill "+(formula.mixedAt?"positive":"")}>{formula.mixedAt ? "Diracik" : "Belum diracik"}</span>
            <IfraBadge status={formula.ifraChecks[0]?.ruleSetVersion === activeIfraVersion ? formula.ifraChecks[0]?.status ?? "REVIEW" : "REVIEW"}/>
            {fit(formula)!==null && <span className="pill">{percent(Math.round(fit(formula)!))} sesuai brief</span>}</div>
          <div className="actions">
            <button className="btn tint" onClick={()=>setFormulaDialog({id:formula.id,mode:"details"})}>Detail formula</button>
            {!owner && !formula.mixedAt && canProceed(formula) && <button className="btn" disabled={busy} onClick={()=>setFormulaDialog({id:formula.id,mode:"mix"})}>Tandai diracik</button>}
          </div>
        </article>)}
      </div>
      {!formulas.length && <div className="card empty"><FlaskConical/><h3>Belum ada kandidat</h3><p>{project.ifraProposalReport ? "Lihat hasil skrining dan alasan di atas." : "Usulkan kandidat setelah Perfumer meninjau dan Brand Owner menyetujui brief."}</p></div>}
    </section>
    {answerDialog && brief && profile && <Modal title="Jawaban pertanyaan" close={()=>setAnswerDialog(false)}>
      {profile.questions.length ? <Form className="form-stack brief-answers" onSubmit={async()=>{
        if(await fromProject("answer-brief",{briefId:brief.id,answers:answers.map(answer=>answer.trim())},"Jawaban tersimpan sebagai versi baru. Brief siap ditinjau ulang.")) setAnswerDialog(false);
      }}>
        <p id="brief-answer-help">Jawab semua pertanyaan klarifikasi. Titik merah menandai kolom wajib yang belum diisi.</p>
        {profile.questions.map((question,index)=>{
          const empty = !answers[index].trim();
          return <label key={index}>{question}
            <span className={"answer-field-status "+(empty ? "answer-required" : "")}>{empty ? <><span className="required-dot" aria-hidden="true"/>Wajib diisi</> : "Terisi"}</span>
            <textarea name={"answer-"+index} required maxLength={1600} rows={3} value={answers[index]} aria-describedby="brief-answer-help"
              className={empty ? "answer-empty" : ""} aria-invalid={empty} placeholder="Tulis jawaban Anda…" disabled={busy}
              onChange={event=>setAnswerEdits({briefId:brief.id,values:answers.map((answer,i)=>i===index ? event.target.value : answer)})}/>
          </label>;
        })}
        <p>{answersChanged ? "Ada jawaban yang belum disimpan." : answersComplete ? "Semua jawaban sudah tersimpan." : "Jawaban belum lengkap."} Perubahan jawaban disimpan sebagai versi baru untuk ditinjau ulang.</p>
        <button className="btn primary" disabled={busy || !answersChanged || answers.some(answer=>!answer.trim())}>Simpan jawaban</button>
      </Form> : <p>Tidak ada pertanyaan klarifikasi pada brief ini.</p>}
    </Modal>}
    {briefHistory && <Modal title="Riwayat brief aroma" close={()=>setBriefHistory(false)}>
      <p className="notice">Pulihkan draf lama sebagai versi baru. Versi asal tetap tersimpan; hasil pemulihan perlu ditinjau Perfumer dan disetujui Brand Owner kembali.</p>
      <div className="form-stack">{project.briefs.map(version=>{
        const stored = version.profile as Brief;
        return <details key={version.id} className="history-item">
          <summary><strong>Versi {version.version}{version.id===brief.id ? " · Aktif" : ""}</strong><span className={"pill "+(version.approvedAt ? "positive" : "")}>{version.approvedAt ? "Disetujui" : version.reviewedAt ? "Ditinjau" : "Draf"}</span></summary>
          <p>{version.method}</p><p>{(version.source as { concept?: string }).concept}</p>
          <ul>{stored.attributes.map(a=><li key={a.name}>{a.name} · {a.target}/10 · prioritas {a.priority}/3</li>)}</ul>
          {stored.assumptions.length > 0 && <><h3>Asumsi</h3><ul>{stored.assumptions.map((note,index)=><li key={index}>{note}</li>)}</ul></>}
          {stored.questions.length > 0 && <div className="history-answers"><h3>Jawaban pertanyaan</h3>{stored.questions.map((question,index)=><div key={index}><strong>{question}</strong><p>{stored.answers?.[index] || "Belum dijawab"}</p></div>)}</div>}
          {version.id!==brief.id && <button className="btn" disabled={busy} onClick={async()=>{
            if(await fromProject("restore-brief",{briefId:version.id,activeBriefId:brief.id},`Draf v${version.version} dipulihkan sebagai versi baru. Silakan tinjau ulang.`)) setBriefHistory(false);
          }}><RotateCcw size={16}/> Pulihkan draf v{version.version}</button>}
        </details>;
      })}</div>
    </Modal>}
    {editBrief && brief && profile && <Modal title="Koreksi draf brief" close={()=>setEditBrief(false)}><Form onSubmit={async data=>{
      const lines = (name: string)=>field(data,name).split("\n").map(x=>x.trim()).filter(Boolean);
      const questions = lines("questions");
      const retainedAnswers = questions.map(question=>profile.answers?.[profile.questions.indexOf(question)] ?? "");
      if(await fromProject("edit-brief",{briefId:brief.id,profile:{attributes,assumptions:lines("assumptions"),questions,
        ...(retainedAnswers.every(answer=>answer.trim()) ? {answers:retainedAnswers} : {})}},"Versi brief baru tersimpan.")) setEditBrief(false);
    }}>
      {attributes.map((a,i)=><div className="form-grid attribute-fields" key={i}>
        <label>Atribut<input value={a.name} required maxLength={40} onChange={e=>setAttributes(attributes.map((x,k)=>k===i?{...x,name:e.target.value}:x))}/></label>
        <label>Target<input value={a.target} type="number" min="0" max="10" required onChange={e=>setAttributes(attributes.map((x,k)=>k===i?{...x,target:Number(e.target.value)}:x))}/></label>
        <label>Prioritas<select value={a.priority} onChange={e=>setAttributes(attributes.map((x,k)=>k===i?{...x,priority:Number(e.target.value)}:x))}><option>1</option><option>2</option><option>3</option></select></label>
        <button className="btn" type="button" disabled={attributes.length<=2} onClick={()=>setAttributes(attributes.filter((_,k)=>k!==i))}>Hapus</button>
      </div>)}
      <button className="btn" type="button" disabled={attributes.length>=8} onClick={()=>setAttributes([...attributes,{name:"",target:5,priority:2}])}>Tambah atribut</button>
      <label>Asumsi, satu per baris<textarea name="assumptions" defaultValue={profile.assumptions.join("\n")}/></label>
      <label>Pertanyaan, satu per baris<textarea name="questions" defaultValue={profile.questions.join("\n")}/></label>
      <button className="btn primary" disabled={busy}>Simpan versi baru</button>
    </Form></Modal>}
    {selected && formulaDialog && <Modal title={selected.label+" · v"+selected.version} close={()=>setFormulaDialog(null)}>
      {formulaDialog.mode==="details" && <>
        <IfraDetails key={selected.id} formula={selected} activeVersion={activeIfraVersion} busy={busy}
          checkAgain={()=>fromProject("screen-ifra",{formulaId:selected.id},"Skrining IFRA tersimpan.")}/>
        <FormulaDetails formula={selected}/>
      </>}
      {formulaDialog.mode==="details" && <div className="actions">
        <button className="btn" disabled={!briefReady} onClick={()=>setFormulaDialog({id:selected.id,mode:"revise"})}>Revisi komposisi</button>
        {owner && <Link className="btn tint" href={staffHref("instagram",project.id)+"&formula="+encodeURIComponent(selected.id)}>Buat Konten Instagram</Link>}
        {!owner && <button className="btn" disabled={!selected.mixedAt} onClick={()=>setFormulaDialog({id:selected.id,mode:"evaluate"})}>Isi evaluasi sensorik</button>}
        {owner && <button className="btn primary" disabled={busy || !canProceed(selected) || !selected.mixedAt || !selected.evaluations.length || project.finalId===selected.id}
          onClick={async()=>{if(await fromProject("final",{formulaId:selected.id},"Formula akhir ditetapkan.")) setFormulaDialog(null);}}>Tetapkan formula akhir</button>}
      </div>}
      {formulaDialog.mode==="mix" && !owner && <div className="form-stack">
        {project.demoIfraReviewAllowed && selected.ifraChecks[0]?.status === "REVIEW" && <p className="notice">Konfirmasi ini mencatat peracikan simulasi. Data IFRA belum lengkap dan hasil pemeriksaan tetap Perlu ditinjau.</p>}
        <p>Catat bahwa batch {selected.batchGrams} g sudah diracik. Stok bahan akan dikurangi sesuai komposisi versi ini.</p>
        <IngredientTable formula={selected}/>
        <button className="btn primary" disabled={busy} onClick={async()=>{
          if(await fromProject("mix",{formulaId:selected.id},"Batch diracik dan stok bahan diperbarui.")) setFormulaDialog(null);
        }}>Konfirmasi peracikan</button>
      </div>}
      {formulaDialog.mode==="revise" && <RevisionForm project={project} formula={selected} busy={busy} submit={async payload=>{
        if(await fromProject("revise",{formulaId:selected.id,...payload},"Versi formula baru tersimpan.")) setFormulaDialog(null);
      }}/>}
      {formulaDialog.mode==="evaluate" && <Form onSubmit={async data=>{
        const attributes = (selected.brief.profile as Brief).attributes;
        const scores = Object.fromEntries(attributes.map((a,i)=>[a.name,num(data,"score-"+i)]));
        if(await fromProject("evaluate",{formulaId:selected.id,scores,note:field(data,"note")},"Evaluasi sensorik tersimpan.")) setFormulaDialog(null);
      }}>
        <p>Nilai profil aroma aktual untuk brief v{selected.brief.version}.</p>
        <div className="form-grid">{(selected.brief.profile as Brief).attributes.map((a,i)=><label key={a.name}>{a.name} · target {a.target}/10<input type="number" name={"score-"+i} min="0" max="10" required/></label>)}</div>
        <label>Catatan sensorik<textarea name="note" maxLength={1600}/></label><button className="btn primary" disabled={busy}>Simpan evaluasi</button>
      </Form>}
    </Modal>}
  </>;
}
function FormulaDetails({ formula }: { formula: Formula }) {
  const info = formula.rationale as { reason?: string; observations?: number; distinctCompositions?: number; prediction?: { predicted:number; std:number; ei:number }; preferenceAffinity?:number };
  return <div className="form-stack">
    <p>{info.reason ?? formula.method}</p>
    {info.observations !== undefined && <p>Dasar model: {info.distinctCompositions ?? info.observations} komposisi dengan evaluasi aktual.{info.prediction ? " Estimasi selisih "+info.prediction.predicted.toFixed(2)+" ± "+info.prediction.std.toFixed(2)+" · Expected Improvement "+info.prediction.ei.toFixed(3)+"." : ""}</p>}
    {Boolean(info.preferenceAffinity) && <p>Preferensi panel memberi bobot pada komposisi dekat kandidat yang sudah diuji.</p>}
    <div className="facts compact"><span><small>Per botol · {formula.bottleGrams} g</small><strong>{rupiah(formula.costPerBottle)}</strong></span><span><small>Per batch · {formula.batchGrams} g</small><strong>{rupiah(formula.batchCost)}</strong></span><span><small>Target aroma</small><strong>Brief v{formula.brief.version}</strong></span></div>
    <IngredientTable formula={formula}/>
    <h3>Evaluasi Perfumer</h3>{formula.evaluations.length ? formula.evaluations.map(e=><div className="evaluation" key={e.id}><strong>{percent(Math.round(100-e.loss*10))} sesuai brief</strong><p>{e.notes || "Tidak ada catatan."}</p><small>{Object.entries(e.scores as Record<string,number>).map(([a,s])=>a+" "+s+"/10").join(" · ")}</small></div>) : <p>Belum ada evaluasi.</p>}
  </div>;
}

function IngredientTable({ formula }: { formula: Formula }) {
  return <div className="table-scroll"><table><thead><tr><th>Bahan</th><th>Proporsi</th><th>Berat batch</th></tr></thead>
    <tbody>{formula.ingredients.map(i=><tr key={i.materialId}><td>{i.material.name}</td><td>{percent(i.bps / 100)}</td><td>{(i.bps * formula.batchGrams / 10000).toLocaleString("id-ID", { maximumFractionDigits: 4 })} g</td></tr>)}</tbody>
  </table></div>;
}

function RevisionForm({ project, formula, busy, submit }: { project: Project; formula: Formula; busy: boolean; submit: (input: object) => Promise<void> }) {
  const [parts, setParts] = useState(() => Object.fromEntries(project.palette.map(p=>[
    p.materialId, String((formula.ingredients.find(i=>i.materialId===p.materialId)?.bps ?? 0) / 100),
  ])));
  const composition = Object.entries(parts).map(([materialId, value])=>({materialId, bps:Math.round(Number(value) * 100)})).filter(x=>x.bps>0);
  const total = composition.reduce((sum, ingredient) => sum+ingredient.bps,0);
  return <Form onSubmit={async data=>{ if(total===10000) await submit({ composition, note:field(data,"note") }); }}>
    <div className="notice"><Info size={17}/><p>Revisi memakai ukuran batch proyek saat ini ({project.batchGrams} g). Hasil uji lama tetap terhubung ke versi yang dicium Tester.</p></div>
    <div className="form-grid">{project.palette.map(p=><label key={p.materialId}>{p.material.name} (%)
      <input type="number" step=".01" min="0" max={Math.min(p.maxBps,p.material.maxBps)/100} value={parts[p.materialId]} required
        onChange={e=>setParts(old=>({...old,[p.materialId]:e.target.value}))}/></label>)}</div>
    <p className="composition-total">Total komposisi <span className={"pill "+(total===10000 ? "positive" : "warning")}>{percent(total/100)} dari 100%</span></p>
    <label>Catatan perubahan<textarea name="note" maxLength={1600}/></label>
    <button className="btn primary" disabled={busy || total!==10000}>Simpan revisi</button>
  </Form>;
}
