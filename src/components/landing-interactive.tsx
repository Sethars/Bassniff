"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Brand } from "./brand";
import { Check, CircleHelp, Equal, FlaskConical, Menu, ShieldCheck, SlidersHorizontal, X } from "lucide-react";

export function LandingHeader() {
  const [open, setOpen] = useState(false);
  const header = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !header.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);

  return <header className="lp-header" ref={header} onKeyDown={event=>{
    if (event.key === "Escape" && open) {
      setOpen(false);
      toggle.current?.focus();
    }
  }}>
    <div className="lp-header-inner lp-width">
      <Link href="/" aria-label="Halaman depan Bassniff" className="lp-brand" onClick={()=>setOpen(false)}><Brand/></Link>
      <button ref={toggle} className="lp-nav-toggle" type="button" aria-expanded={open} aria-controls="lp-main-nav"
        aria-label={open ? "Tutup menu" : "Buka menu"} onClick={()=>setOpen(!open)}>
        {open ? <X size={21} aria-hidden="true"/> : <Menu size={21} aria-hidden="true"/>}
      </button>
      <nav id="lp-main-nav" className="lp-nav" data-open={open || undefined} aria-label="Navigasi halaman depan">
        <a href="#cara-kerja" onClick={()=>setOpen(false)}>Cara kerja</a>
        <a href="#metodologi" onClick={()=>setOpen(false)}>Metodologi</a>
        <a href="#simulasi" onClick={()=>setOpen(false)}>Untuk Penguji</a>
      </nav>
      <Link className="lp-button lp-button-dark lp-nav-cta" href="/login" onClick={()=>setOpen(false)}>Masuk</Link>
    </div>
  </header>;
}

const scenarios = [
  { label: "Validasi peluncuran", theme: "blue", kind: "Uji buta", codes: ["418","572","693"],
    description: "Bandingkan calon formula dengan aroma pembanding sebelum memilih racikan untuk peluncuran." },
  { label: "Uji reformulasi bahan", theme: "rose", kind: "Uji perubahan", codes: ["215","572"],
    description: "Periksa apakah penggantian bahan mengubah aroma yang disukai panelis." },
  { label: "Seleksi varian koleksi", theme: "sand", kind: "Eksplorasi", codes: ["312","418","639"],
    description: "Cari varian yang paling layak dibawa ke putaran berikutnya saat sampel terbatas." },
];

const steps = [
  { name: "Kenali kode botol", copy: "Buka tautan undangan. Cocokkan kode di layar dengan botol yang tersedia." },
  { name: "Bandingkan aroma", copy: "Cium dua sampel sesuai urutan yang muncul. Beri jeda singkat, lalu pilih aroma yang Anda sukai." },
  { name: "Kirim pilihan", copy: "Di panel, respons tercatat sebelum pasangan selanjutnya ditampilkan atau sesi selesai." },
];
const choices = [{ id:"first", label:"Sampel pertama" },{ id:"second", label:"Sampel kedua" },{ id:"tie", label:"Seri" },{ id:"abstain", label:"Tidak bisa menilai" }];

export function LandingExperience({ demo, result, compare }: { demo: boolean; result: ReactNode; compare: ReactNode }) {
  const [selected,setSelected] = useState(0);
  const [stage,setStage] = useState(0);
  const [choice,setChoice] = useState("");
  const [sent,setSent] = useState(false);
  const scenario = scenarios[selected];

  function chooseScenario(index: number) {
    setSelected(index);
    setStage(0);
    setChoice("");
    setSent(false);
  }
  function moveTo(index: number) {
    setStage(index);
    setSent(false);
  }
  function nextStep() {
    if (stage < 2) moveTo(stage + 1);
    else setSent(true);
  }

  return <>
    <section className="lp-section lp-scenarios" id="cara-kerja" aria-labelledby="lp-scenarios-title">
      <div className="lp-width">
        <div className="lp-section-center">
          <p className="lp-label">Skenario siap pakai</p>
          <h2 id="lp-scenarios-title">Satu panel. Berbagai kebutuhan uji.</h2>
          <p>Pilih skenario sesuai tahap pengembangan parfum Anda.</p>
        </div>
        <div className="lp-scenario-grid">{scenarios.map((item,i)=><article key={item.label} className="lp-scenario">
          <div className={"lp-scenario-palette "+item.theme}><span>{item.kind}</span><div aria-label="Contoh kode botol">{item.codes.map(code=><span className="lp-bottle-code" key={code}>{code}</span>)}</div></div>
          <h3>{item.label}</h3><p>{item.description}</p>
          <a href="#simulasi" onClick={()=>chooseScenario(i)}>Coba skenario ini</a>
        </article>)}</div>
      </div>
    </section>
    {result}
    {compare}
    <section id="simulasi" className="lp-simulation lp-section" aria-labelledby="lp-sim-title">
      <div className="lp-width">
        <div className="lp-section-center"><p className="lp-label">Simulasi untuk penguji</p><h2 id="lp-sim-title">Tiga langkah. Tanpa bongkar resep.</h2>
          <p>Pratinjau ini bisa dicoba langsung dan tidak mencatat respons ke sesi uji.</p></div>
        <div className="lp-sim-stage">
          <div className="lp-sim-explainer">
            <span className="lp-mini-tag">{scenario.label}</span>
            <h3>{steps[stage].name}.</h3>
            <p>{steps[stage].copy}</p>
            <div className="lp-sim-steps" aria-label="Langkah simulasi">{steps.map((step,i)=>
              <button key={step.name} type="button" aria-pressed={stage===i} onClick={()=>moveTo(i)}><span>{i+1}</span>{step.name}</button>)}</div>
            <Link className="lp-text-link" href={demo ? "/login#demo" : "/login"}>{demo ? "Lanjut ke panel demo" : "Buka panel Bassniff"}</Link>
          </div>
          <div className="lp-phone" aria-label="Pratinjau layar penguji">
            <div className="lp-phone-head"><Brand/><span><ShieldCheck size={15}/> Uji buta</span></div>
            <div className="lp-phone-progress"><span>Simulasi</span><strong>{stage+1} / 3</strong></div>
            <progress aria-label="Langkah simulasi" max={3} value={stage+1}/>
            {sent ? <div className="lp-phone-finish" role="status"><Check size={26}/><strong>Simulasi selesai</strong><p>{demo ? "Buka panel demo untuk mencoba sesi uji buta." : "Pada sesi uji, jawaban dikirim lewat tautan undangan."}</p>
              <button className="lp-button lp-button-dark" type="button" onClick={()=>chooseScenario(selected)}>Ulangi simulasi</button></div>
              : <>
                <h4>{stage === 0 ? "Temukan dua kode botol" : stage === 1 ? "Bandingkan dua sampel" : "Konfirmasi pilihan"}</h4>
                {stage < 2 ? <div className="lp-phone-bottles">{scenario.codes.slice(0,2).map((code,i)=>{
                  const id = choices[i].id;
                  return <button type="button" key={code} disabled={stage===0} aria-pressed={choice===id} onClick={()=>setChoice(id)}>
                    <FlaskConical size={19}/><span>{choices[i].label}</span><strong>{code}</strong>
                  </button>;
                })}</div> : <p className="lp-phone-chosen">{choices.find(c=>c.id===choice)?.label ?? "Pilih satu jawaban pada langkah sebelumnya."}</p>}
                {stage===1 && <div className="lp-phone-other">
                  <button type="button" aria-pressed={choice==="tie"} onClick={()=>setChoice("tie")}><Equal size={15}/> Seri</button>
                  <button type="button" aria-pressed={choice==="abstain"} onClick={()=>setChoice("abstain")}><CircleHelp size={15}/> Tidak bisa menilai</button>
                </div>}
                {stage===2 && !choice
                  ? <button type="button" className="lp-button lp-button-dark" onClick={()=>moveTo(1)}>Kembali memilih</button>
                  : <button type="button" className="lp-button lp-button-dark" disabled={stage===1 && !choice} onClick={nextStep}>{["Mulai bandingkan","Tinjau pilihan","Kirim simulasi"][stage]}</button>}
              </>}
          </div>
        </div>
      </div>
    </section>
  </>;
}

export function LandingCompare() {
  const [adaptive, setAdaptive] = useState(false);
  const allocation = adaptive ? [1,4,3] : [3,3,2];
  return <section className="lp-comparison" id="metodologi" aria-labelledby="lp-compare-title">
    <div className="lp-width">
      <div className="lp-section-center">
        <p className="lp-label">Metodologi</p>
        <h2 id="lp-compare-title">Jatah sampel sama.<br/> Fokus tes lebih terarah.</h2>
        <p>Bandingkan ilustrasi pembagian rata dengan rekomendasi adaptif dari respons panel.</p>
      </div>
      <div className="lp-segmented" aria-label="Metode pengalokasian">
        <button type="button" aria-pressed={!adaptive} onClick={()=>setAdaptive(false)}>Pembagian rata</button>
        <button type="button" aria-pressed={adaptive} onClick={()=>setAdaptive(true)}>Alokasi Bassniff</button>
      </div>
      <div className="lp-flow" aria-live="polite">
        <div className="lp-flow-point"><span>8</span><strong>Tes tersedia</strong><small>Ilustrasi putaran lanjutan</small></div>
        <div className="lp-flow-point lp-flow-method"><span><SlidersHorizontal size={22}/></span><strong>{adaptive ? "Rekomendasi adaptif" : "Alokasi manual"}</strong><small>{adaptive ? "Preferensi dan cakupan data" : "Dibagi mendekati rata"}</small></div>
        <div className="lp-flow-targets">{["418–572","418–693","572–693"].map((pair,i)=>
          <div key={pair} className={["rose","blue","sand"][i]}><span>{pair}</span><strong>{allocation[i]} tes</strong></div>)}</div>
      </div>
      <p className="lp-compare-note">{adaptive
        ? "Bassniff mempertimbangkan preferensi panel, ketidakpastian pilihan, dan jumlah respons per pasangan."
        : "Pembagian rata memberi setiap pasangan jatah yang hampir sama tanpa mempertimbangkan hasil putaran sebelumnya."} Brand Owner tetap menyetujui alokasi berikutnya.</p>
    </div>
  </section>;
}

const biasTopics = [
  { label:"Identitas sampel", risk:"Nama formula atau favorit pemilik bisa mengarahkan pilihan penguji.", control:"Tester hanya melihat kode botol. Nama formula, merek, dan resep tersedia di panel staf berwenang." },
  { label:"Urutan cium", risk:"Sampel yang selalu dicium pertama bisa terlihat lebih unggul karena urutannya.", control:"Bassniff mengacak urutan dua botol dan mencatat urutan yang benar-benar dilihat setiap Tester." },
  { label:"Data sedikit", risk:"Persentase yang tinggi mudah disalahartikan saat baru ada sedikit respons.", control:"Panel menampilkan jumlah pilihan nyata dan estimasi secara terpisah. Saran alokasi mempertimbangkan cakupan setiap pasangan." },
  { label:"Tekanan memilih", risk:"Penguji bisa menebak saat dua aroma terasa sama atau sulit dinilai.", control:"Tester bisa memilih Seri atau Tidak bisa menilai. Kedua jawaban dicatat dan ditampilkan terpisah di panel staf." },
];
export function LandingBias() {
  const [active, setActive] = useState(0);
  const topic = biasTopics[active];
  return <section className="lp-bias lp-section" aria-labelledby="lp-bias-title">
    <div className="lp-width">
      <div className="lp-section-center">
        <h2 id="lp-bias-title">Bagaimana jika hasil tes rawan bias?</h2>
        <p>Kenali sumber bias saat menyiapkan sampel dan membaca hasil pengujian.</p>
      </div>
      <div className="lp-bias-controls" aria-label="Sumber bias">{biasTopics.map((item,index)=>
        <button type="button" key={item.label} aria-pressed={active===index} onClick={()=>setActive(index)}>{item.label}</button>
      )}</div>
      <div className="lp-bias-grid" aria-live="polite">
        <article><h3>Yang bisa terjadi</h3><p>{topic.risk}</p></article>
        <article><h3>Cara Bassniff menanganinya</h3><p>{topic.control}</p></article>
      </div>
    </div>
  </section>;
}
