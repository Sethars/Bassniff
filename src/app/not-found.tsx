import Link from "next/link";
import { MapPinOff } from "lucide-react";
import { Brand } from "@/components/brand";

export default function NotFound() {
  return <main className="status-page">
    <Brand/>
    <div className="card section status-card">
      <span className="feature-icon"><MapPinOff size={21}/></span>
      <h1>Halaman tidak ditemukan</h1>
      <p>Alamat mungkin sudah berubah atau halaman ini berada di luar akses akun Anda.</p>
      <Link className="btn primary" href="/">Kembali ke Bassniff</Link>
    </div>
  </main>;
}
