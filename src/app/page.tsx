import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Beaker, Blend, FlaskConical, Play, ShieldCheck, Wallet } from "lucide-react";
import { Brand, BrandMark } from "@/components/brand";
import { LandingBias, LandingCompare, LandingExperience, LandingHeader } from "@/components/landing-interactive";
import "./landing.css";

export const metadata: Metadata = {
  title: { absolute: "Bassniff · Temukan aroma yang paling disukai" },
  description: "Uji buta parfum untuk studio lokal. Bandingkan sampel, baca preferensi panelis, dan rencanakan pengujian berikutnya.",
};

const resultRows = [
  { name: "Embun Sitrus", code: "418", estimate: 63, observations: "5 dipilih · 2 seri · 2 kalah", color: "blue" },
  { name: "Angin Pesisir", code: "693", estimate: 51, observations: "3 dipilih · 1 seri · 3 kalah", color: "sand" },
  { name: "Kayu Senja", code: "572", estimate: 36, observations: "2 dipilih · 1 seri · 5 kalah", color: "rose" },
];

export default function LandingPage() {
  const demo = process.env.DEMO_MODE === "true";
  return <div className="landing-page">
    <a className="skip-link" href="#konten-utama">Lewati ke konten</a>
    <LandingHeader/>
    <main id="konten-utama" tabIndex={-1}>
    <div className="lp-hero">
      <div className="lp-hero-media">
        <Image className="lp-hero-image" fill preload sizes="100vw" src="/landing/studio-hero.webp" alt=""/>
      </div>
      <div className="lp-hero-shade" aria-hidden="true"/>
      <div className="lp-ornament lp-ornament-left" aria-hidden="true"/>
      <div className="lp-ornament lp-ornament-right" aria-hidden="true"/>
      <div className="lp-hero-content lp-width">
        <div className="lp-hero-copy">
          <p className="lp-label">R&amp;D Formulasi Parfum</p>
          <h1>Temukan aroma yang paling disukai</h1>
          <p className="lp-hero-description">Validasi calon parfum lokal dengan kode botol acak dan alokasi tes adaptif. Gunakan sampel dengan lebih hemat sambil menjaga kerahasiaan formula.</p>
          <div className="lp-actions">
            <a className="lp-button lp-button-dark lp-button-play" href="#simulasi">
              Coba simulasi<span aria-hidden="true"><Play size={13} fill="currentColor"/></span>
            </a>
            <Link className="lp-button lp-button-light" href="/daftar">Buat proyek uji</Link>
          </div>
          <ul className="lp-hero-facts" aria-label="Fitur utama">
            <li><Blend size={15}/> Alokasi adaptif</li>
            <li><FlaskConical size={15}/> Uji berpasangan</li>
            <li><ShieldCheck size={15}/> Formula tetap privat</li>
          </ul>
        </div>
      </div>
    </div>

    <section className="lp-section lp-width lp-about" aria-labelledby="lp-about-title">
      <p className="lp-label">Apa itu Bassniff?</p>
      <h2 id="lp-about-title">Dari ide aroma ke formula pilihan.</h2>
      <p className="lp-about-copy">Bassniff adalah platform R&amp;D parfum berbasis AI yang membantu brand lokal dan perfumer mengembangkan aroma baru. AI membantu menyusun brief dan mengusulkan kandidat formula. Perfumer meninjau kandidat tersebut, lalu brand bisa memakai hasil uji buta panelis untuk menentukan formula yang layak dilanjutkan.</p>
    </section>

    <section className="lp-section lp-width lp-pricing" aria-labelledby="lp-pricing-title">
      <h2 id="lp-pricing-title">Mulai R&amp;D parfum dari <strong>Rp100.000</strong></h2>
      <div className="lp-pricing-copy">
        <p>Hanya dengan harga Rp100.000 per proyek, kamu bisa mengubah ide aroma jadi brief parfum dengan bantuan AI, mendapatkan rekomendasi formula, dan melihat estimasi biaya bahan sebelum meracik sampel pertama.</p>
        <small>Paket uji panelis tersedia terpisah seharga Rp12.000 per paket.</small>
      </div>
    </section>

    <section className="lp-section lp-impact" aria-labelledby="lp-impact-title">
      <div className="lp-width">
        <div className="lp-section-center"><h2 id="lp-impact-title">Dampak bagi brand parfum</h2></div>
        <div className="lp-impact-grid">
          <article className="lp-scenario lp-impact-card">
            <div className="lp-impact-meta">
              <span className="lp-impact-icon"><FlaskConical size={18} aria-hidden="true"/></span>
              <span className="lp-mini-tag">Target pilot</span>
            </div>
            <h3><strong>20%</strong> lebih sedikit racikan uji</h3>
            <p>Target pilot Bassniff adalah mengurangi jumlah racikan fisik sebesar 20% dibanding alur formulasi biasa, dengan skor kecocokan aroma yang setara atau lebih baik.</p>
          </article>
          <article className="lp-scenario lp-impact-card">
            <div className="lp-impact-meta">
              <span className="lp-impact-icon lp-impact-icon-rose"><Blend size={18} aria-hidden="true"/></span>
              <span className="lp-mini-tag">Uji adaptif</span>
            </div>
            <h3>Uji panelis lebih terarah</h3>
            <p>Bassniff menyesuaikan pasangan aroma yang diuji berdasarkan respons panelis sebelumnya, agar sesi berikutnya fokus pada kandidat yang masih sulit dibedakan.</p>
          </article>
          <article className="lp-scenario lp-impact-card">
            <div className="lp-impact-meta">
              <span className="lp-impact-icon lp-impact-icon-sand"><Beaker size={18} aria-hidden="true"/></span>
              <span className="lp-mini-tag">Stok sampel</span>
            </div>
            <h3>Sampel pilot lebih hemat</h3>
            <p>Siapkan sampel fisik sesuai kebutuhan setiap sesi uji agar stok botol dan volume parfum untuk pilot lebih terencana.</p>
          </article>
          <article className="lp-scenario lp-impact-card">
            <div className="lp-impact-meta">
              <span className="lp-impact-icon"><Wallet size={18} aria-hidden="true"/></span>
              <span className="lp-mini-tag">Efisiensi biaya</span>
            </div>
            <h3>Biaya R&amp;D lebih hemat</h3>
            <p>Saring kandidat formula sebelum diracik untuk membantu menekan biaya bahan dan pembuatan sampel selama pengembangan.</p>
          </article>
        </div>
      </div>
    </section>

    <LandingExperience demo={demo}
      result={<section className="lp-section lp-width lp-results" aria-labelledby="hasil-title">
        <div className="lp-result-heading">
          <div><p className="lp-label lp-label-rose">Alokasi sampel adaptif</p><h2 id="hasil-title">Putaran demi putaran,<br className="lp-desktop-break"/> keraguan menyusut.</h2></div>
          <p>Lihat pasangan yang sudah punya cukup data dan arahkan tes berikutnya ke pilihan yang masih berdekatan.</p>
        </div>
        <div className="lp-result-photo">
          <Image fill sizes="(max-width: 700px) 95vw, (max-width: 1280px) 88vw, 1120px" src="/landing/panel-samples.webp" alt="Tiga botol sampel parfum di atas batu travertin"/>
          <article className="lp-result-card" aria-label="Ilustrasi hasil panel">
            <div className="lp-result-card-head">
              <div><p>Ilustrasi hasil putaran</p><h3>Koleksi Senja Nusantara</h3></div>
              <span className="lp-mini-tag">12 respons valid</span>
            </div>
            <div className="lp-result-rows">{resultRows.map(row=><div className="lp-result-row" key={row.code}>
              <div><h4>{row.name} <span>{row.code}</span></h4><strong>{row.estimate}%</strong></div>
              <div className="lp-result-track" aria-hidden="true"><span className={row.color} style={{width:row.estimate+"%"}}/></div>
              <p>{row.observations}</p>
            </div>)}</div>
            <div className="lp-result-foot"><span>Estimasi preferensi vs kandidat lain</span><span className="lp-result-brand"><BrandMark/>Bassniff</span></div>
          </article>
        </div>
      </section>}
      compare={<LandingCompare/>}/>

    <LandingBias/>
    <div className="lp-invite-wrap">
      <section className="lp-invite lp-width" aria-labelledby="lp-invite-title">
        <div><h2 id="lp-invite-title">Diminta ikut menguji aroma?</h2>
          <p>Buka tautan undangan dari staf untuk melihat pasangan sampel dan mengirim pilihan.</p>
          <a className="lp-text-link" href="#simulasi">Lihat cara menguji</a>
        </div>
        <div className="lp-invite-example" aria-hidden="true"><span><ShieldCheck size={16}/> Uji buta</span><div><b>418</b><b>572</b></div></div>
      </section>
    </div>
    <section className="lp-outro" aria-labelledby="lp-outro-title">
      <div className="lp-width lp-outro-inner">
        <div>
          <p className="lp-label">Mulai dari sampel Anda</p>
          <h2 id="lp-outro-title">Setiap tetes sampel layak diuji.</h2>
          <p>Buat workspace untuk menyusun brief, mengelola kandidat formula, dan mengundang panelis.</p>
          <div className="lp-actions">
            <Link className="lp-button lp-button-dark" href="/daftar">Buat akun Bassniff</Link>
            <Link className="lp-button lp-button-light" href={demo ? "/login#demo" : "/login"}>{demo ? "Buka panel demo" : "Masuk ke panel"}</Link>
          </div>
        </div>
        <div className="lp-outro-art"><Image fill sizes="(max-width: 650px) 90vw, 415px" src="/landing/studio-hero.webp" alt=""/></div>
      </div>
    </section>
    </main>
    <footer className="lp-footer lp-width">
      <Link href="/" aria-label="Halaman depan Bassniff"><Brand/></Link>
      <span>WONG GABUT BEBAS</span>
      <Link className="lp-footer-link" href="/login">Masuk ke workspace</Link>
    </footer>
  </div>;
}
