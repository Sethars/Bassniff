import Link from "next/link";
import { Brand } from "@/components/brand";

export default function LandingPage() {
  return <main className="foundation-home">
    <header className="foundation-header">
      <Link href="/" aria-label="Halaman depan Bassniff"><Brand/></Link>
      <Link href="/login" className="btn primary">Masuk</Link>
    </header>
    <section className="foundation-hero">
      <p className="kicker">R&amp;D Formulasi Parfum</p>
      <h1>Dari ide aroma ke formula pilihan.</h1>
      <p>Kelola workspace, akses tim, dan proyek parfum lokal bersama Bassniff.</p>
      <div className="actions">
        <Link href="/daftar" className="btn primary">Buat akun Brand Owner</Link>
        <Link href="/login" className="btn">Masuk sebagai staf</Link>
      </div>
    </section>
    <footer>WONG GABUT BEBAS</footer>
  </main>;
}
