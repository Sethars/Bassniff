"use client";
import { CircleAlert, RefreshCw } from "lucide-react";
import { Brand } from "@/components/brand";

export default function StaffError({ retry }: { retry: () => void }) {
  return <main className="status-page">
    <Brand/>
    <div className="card section status-card">
      <span className="feature-icon"><CircleAlert size={21}/></span>
      <h1>Workspace belum dapat dibuka</h1>
      <p>Coba muat ulang. Jika masalah berlanjut, pastikan aplikasi dan database lokal sedang berjalan.</p>
      <button className="btn primary" type="button" onClick={retry}><RefreshCw size={17}/> Coba lagi</button>
    </div>
  </main>;
}
