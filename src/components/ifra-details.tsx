"use client";
import { useState } from "react";
import type { Formula } from "./staff-types";
import type { IfraResult, IfraStatus } from "@/lib/ifra";

export function statusText(status: IfraStatus) {
  return status === "PASS" ? "Memenuhi aturan yang diperiksa" : status === "REJECT" ? "Melanggar aturan" : "Perlu ditinjau";
}
export function IfraBadge({ status }: { status: IfraStatus }) {
  return <span className={"pill " + (status === "PASS" ? "positive" : status === "REJECT" ? "negative" : "warning")}>{statusText(status)}</span>;
}

export function IfraDetails({ formula, activeVersion, busy, checkAgain }: {
  formula: Formula; activeVersion: string | null; busy: boolean; checkAgain: () => Promise<unknown>;
}) {
  const [selected,setSelected] = useState<string | null>(null);
  const entry = formula.ifraChecks.find(c=>c.id===selected) ?? formula.ifraChecks[0];
  const report = entry?.report as IfraResult | undefined;
  return <section className="ifra-detail" aria-label="Skrining awal IFRA">
    <div className="section-head"><div>
      <h3>Skrining awal IFRA</h3><p>Category 4 · Fine fragrance · Formula v{formula.version}</p>
    </div><IfraBadge status={entry?.status ?? "REVIEW"}/></div>
    <p className="muted">Hasil terbatas pada standar dan data yang diperiksa. Skrining ini bukan sertifikat atau penilaian keamanan produk.</p>
    {!report && <p className="empty-inline">Versi formula ini belum punya hasil skrining tersimpan.</p>}
    {report && <>
      <div className="ifra-metadata">
        <span><strong>Data aturan:</strong> {report.ruleSetVersion ?? "Belum tersedia"}</span>
        <span><strong>Basis:</strong> {report.basis === "FINISHED" ? "Produk akhir" : report.basis === "CONCENTRATE" ? `Konsentrat · ${report.productBps ? report.productBps/100+"% di produk akhir" : "rasio belum tersedia"}` : "Belum diketahui"}</span>
        {report.edition && <span>{report.edition} · diverifikasi {report.verifiedOn}</span>}
      </div>
      {report.kind === "SIMULATION" && <span className="pill warning">Data simulasi</span>}
      {report.demoContinuation && <p className="notice">Dilanjutkan sebagai simulasi pada {report.demoContinuation.recordedAt}. Data IFRA belum lengkap. Status pemeriksaan tetap Perlu ditinjau.</p>}
      {report.ruleSetVersion !== activeVersion && <p className="notice">Hasil ini memakai versi data lain. Jalankan pemeriksaan ulang untuk aturan aktif.</p>}
      {(report.issues.length > 0 || report.violations.length > 0) && <ul className="ifra-issues">
        {report.violations.map(reason=><li key={reason}><strong>{reason}</strong></li>)}
        {report.issues.map(reason=><li key={reason}>{reason}</li>)}
      </ul>}
      {report.checks.length > 0 && <div className="ifra-rows">{report.checks.map(check=><article key={check.rule.id}>
        <div className="section-head"><div><h4>{check.rule.name}</h4>
          <p>{check.rule.id} · {check.rule.type === "RESTRICTION"?"Batas konsentrasi":check.rule.type==="PROHIBITION"?"Larangan":"Spesifikasi"}
          {check.rule.amendment!==null ? " · Amendment "+check.rule.amendment : ""} · diverifikasi {check.rule.verifiedOn}</p></div><IfraBadge status={check.status}/></div>
        <p>CAS {check.rule.cas.join(", ") || "—"}{check.rule.synonyms.length ? " · "+check.rule.synonyms.join(", ") : ""}</p>
        <p>Produk akhir: <strong>{check.finishedPct===null ? "belum dapat dihitung" : (check.partial?"≥ ":"")+check.finishedPct+"% w/w"}</strong>
          {check.rule.type==="RESTRICTION" && <> · Batas {check.rule.limit} {check.rule.unit}</>}
          {check.rule.type==="PROHIBITION" && <> · Dilarang</>}
          {check.rule.type==="SPECIFICATION" && <> · {check.rule.measurement}: {check.rule.comparator==="LT"?"<":"≤"} {check.rule.limit} {check.rule.unit}</>}</p>
        <ul className="ifra-issues">{check.contributions.map(c=><li key={c.material}>
          {c.material} ({c.identity}{c.cas.length>0 && " · CAS "+c.cas.join(", ")}) → {c.finishedPct===null ? "kadar belum diketahui" : c.finishedPct+"% w/w"}
          {c.fractionPct!==null && <> · {c.fractionPct}% {c.basis==="ACTIVE" ? "pada bahan aktif" : "sebagaimana dipasok"}</>}
          {c.activePct!==null && <> · kadar aktif {c.activePct}%</>}
          {" · "}{c.evidence.url
            ? <a href={c.evidence.url} target="_blank" rel="noreferrer">{c.evidence.document}</a>
            : <span>{c.evidence.document}</span>}
          {c.identityEvidence.document !== c.evidence.document && <> · Identitas menurut {c.identityEvidence.url
            ? <a href={c.identityEvidence.url} target="_blank" rel="noreferrer">{c.identityEvidence.document}</a>
            : c.identityEvidence.document}</>}
          {c.specification && <> · {c.specification.value} {c.specification.unit} ({c.specification.evidence.document})</>}
        </li>)}</ul>
        {check.rule.source && <a className="text-link" href={check.rule.source} target="_blank" rel="noreferrer">Dokumen standar asli</a>}
      </article>)}</div>}
      <div className="actions">
        {report.overview && <a className="text-link" href={report.overview} target="_blank" rel="noreferrer">IFRA Standards Overview</a>}
        {report.annex && <a className="text-link" href={report.annex} target="_blank" rel="noreferrer">Annex IFRA</a>}
      </div>
    </>}
    <div className="actions ifra-history">
      {formula.ifraChecks.length>1 && <label>Riwayat skrining
        <select aria-label="Riwayat skrining" value={entry?.id} onChange={e=>setSelected(e.target.value)}>
          {formula.ifraChecks.map((c,index)=><option key={c.id} value={c.id}>
            {index===0?"Terbaru · ":""}{(c.createdAt as string).slice(0,16).replace("T"," ")} UTC · {c.ruleSetVersion??"—"}
          </option>)}
        </select></label>}
      <button className="btn" disabled={busy} onClick={async()=>{await checkAgain();setSelected(null);}}>Periksa ulang IFRA</button>
    </div>
  </section>;
}

export function IfraProposalReport({ value }: { value: unknown }) {
  if (!value) return null;
  const report = value as { version:string | null; kind:string | null; counts:Record<IfraStatus,number>; review:string[]; rejected:string[]; rejectSources?:{id:string;name:string;source:string}[] };
  return <div className={report.counts.PASS ? "ifra-report" : "notice ifra-report"}>
    <div><strong>{report.counts.PASS ? "Skrining kandidat selesai" : "Belum ada kandidat yang bisa diperingkat"}</strong>
      <p>{report.counts.PASS} lolos · {report.counts.REVIEW} perlu ditinjau · {report.counts.REJECT} dikeluarkan dari hasil pencarian.
        {report.kind==="SIMULATION" && <> Data simulasi.</>}</p>
      {report.review.length>0 && <details><summary>Alasan perlu ditinjau</summary><ul className="ifra-issues">{report.review.map(x=><li key={x}>{x}</li>)}</ul></details>}
      {report.rejected.length>0 && <details open><summary>Contoh aturan yang dilanggar</summary><ul className="ifra-issues">{report.rejected.map(x=><li key={x}>{x}</li>)}</ul>
        {report.rejectSources?.length ? <ul className="ifra-issues">{report.rejectSources.map(rule=><li key={rule.id}>
          <a href={rule.source} target="_blank" rel="noreferrer">{rule.id} · {rule.name}</a></li>)}</ul> : null}
      </details>}
    </div>
  </div>;
}
