"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Boxes, FolderKanban, LayoutDashboard, LogOut, Settings2 } from "lucide-react";
import { Brand } from "./brand";
import type { StaffData, StaffView } from "@/lib/staff";

const menu = [
  ["overview", "Dashboard", LayoutDashboard], ["projects", "Proyek", FolderKanban],
  ["catalog", "Katalog bahan", Boxes], ["settings", "Pengaturan", Settings2],
] as const;

export function StaffWorkspace({ data, view }: { data: StaffData; view: StaffView }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [invite, setInvite] = useState("");
  const owner = data.user.role === "OWNER";
  const heading = menu.find(row => row[0] === view)?.[1];

  async function signOut() {
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/auth/sign-out", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
      });
      if (!response.ok) throw new Error();
      router.replace("/login");
      router.refresh();
    } catch { setNotice("Gagal keluar. Coba lagi."); }
    finally { setBusy(false); }
  }

  async function invitePerfumer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = new FormData(event.currentTarget).get("email");
    setBusy(true);
    setNotice("");
    setInvite("");
    try {
      const response = await fetch("/api/staff/invite-perfumer", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Undangan belum dapat dibuat.");
      setInvite(new URL(result.path, window.location.origin).href);
    } catch (error) { setNotice(error instanceof Error ? error.message : "Undangan belum dapat dibuat."); }
    finally { setBusy(false); }
  }

  return <div className="workspace-shell">
    <a href="#workspace-content" className="skip-link">Lewati ke konten</a>
    <aside className="workspace-nav">
      <Link href="/staff" aria-label="Workspace Bassniff"><Brand/></Link>
      <p>{data.user.workspaceName} · {owner ? "Brand Owner" : "Perfumer"}</p>
      <nav aria-label="Workspace">
        {menu.filter(([key]) => owner || key === "projects").map(([key, label, Icon]) =>
          <Link key={key} href={"/staff?view=" + key} aria-current={view === key ? "page" : undefined}>
            <Icon size={17} aria-hidden="true"/>{label}
          </Link>)}
      </nav>
      <button type="button" className="btn" disabled={busy} onClick={signOut}><LogOut size={17} aria-hidden="true"/> Keluar</button>
    </aside>
    <main className="workspace-content" id="workspace-content" tabIndex={-1}>
      <p className="kicker">{data.user.demo ? "Workspace simulasi" : "Workspace"}</p>
      <h1>{heading}</h1>
      {notice && <p className="error" role="alert">{notice}</p>}
      {view === "overview" && <section className="card section">
        <h2>{data.user.workspaceName}</h2>
        <p>{data.projects.length} proyek tersedia untuk Anda.</p>
        <Link href="/staff?view=projects" className="text-link">Lihat proyek</Link>
      </section>}
      {view === "projects" && <section className="card section">
        <h2>Proyek yang tersedia</h2>
        {data.projects.length ? <ul className="workspace-list">{data.projects.map(project =>
          <li key={project.id}><Link className="text-link" href={"/staff?view=projects&project=" + encodeURIComponent(project.id)}>{project.name}</Link>
            <small>{project.segment}</small></li>)}</ul> : <p>Belum ada proyek yang dapat Anda akses.</p>}
        {data.selected && <section className="workspace-detail">
          <h3>{data.selected.name}</h3>
          <p>{data.selected.concept}</p>
          <p>{data.selected.priorities}</p>
        </section>}
      </section>}
      {view === "catalog" && <section className="card section">
        <h2>Katalog workspace</h2>
        {data.catalog.length ? <ul className="workspace-list">{data.catalog.map(material =>
          <li key={material.id}><strong>{material.name}</strong><small>{material.family}</small></li>)}</ul> : <p>Belum ada bahan.</p>}
      </section>}
      {view === "settings" && <section className="card section">
        <h2>Undang Perfumer</h2>
        <form className="form-stack" onSubmit={invitePerfumer}>
          <label>Email Perfumer<input type="email" name="email" required autoComplete="email"/></label>
          <button className="btn primary" disabled={busy}>Buat tautan undangan</button>
        </form>
        {invite && <label className="invite-result">Tautan sekali pakai<input value={invite} readOnly/></label>}
      </section>}
    </main>
  </div>;
}
