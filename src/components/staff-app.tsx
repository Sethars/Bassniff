"use client";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { Activity, Boxes, ChevronDown, FlaskConical, FolderKanban, LayoutDashboard, LogOut, PanelTop, Settings2, Sparkles, Plus, Check, AlertCircle, BarChart3, Instagram } from "lucide-react";
import { Brand } from "./brand";
import { ActionFeedback, Modal, staffHref } from "./ui";
import { Dashboard } from "./dashboard";
import { Catalog, ProjectEditor, Projects, Settings } from "./owner-views";
import { Research } from "./research";
import { Testing } from "./testing-view";
import { MarketIntelligence, type MarketIdea } from "./market-view";
import { InstagramStudio, type StudioEntry } from "./instagram-view";
import type { Action, StaffData } from "./staff-types";

const menu = [
  ["overview", "Dashboard", LayoutDashboard], ["projects", "Proyek", FolderKanban], ["rd", "R&D", FlaskConical],
  ["testing", "Pengujian", Activity], ["market", "Market Intelligence", BarChart3], ["instagram", "Instagram Studio", Instagram], ["catalog", "Katalog bahan", Boxes], ["settings", "Pengaturan", Settings2],
] as const;

export function StaffApp({ initial, view, studioEntry }: { initial: StaffData; view: string; studioEntry: StudioEntry }) {
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [marketIdea, setMarketIdea] = useState<MarketIdea>();
  const mutation = useRef(false);
  const reloadVersion = useRef(0);
  const { user, project, projects } = data;
  const owner = user.role === "OWNER";
  const title = menu.find(m => m[0] === view)?.[1];
  const role = owner ? "Brand Owner" : "Perfumer";
  const current = project?.id;
  const initials = user.name.split(" ").slice(0, 2).map(x => x[0]).join("");
  const reload = async (id = current) => {
    const version = ++reloadVersion.current;
    const path = id ? "?project=" + encodeURIComponent(id) : "";
    const response = await fetch("/api/staff/data" + path, { cache: "no-store" });
    if (response.status === 401) router.replace("/login");
    if (!response.ok) throw new Error("Data workspace belum dapat dimuat.");
    const result = await response.json();
    if (version === reloadVersion.current) setData(result);
  };
  async function refreshResults() {
    setMessage(null);
    try { await reload(); }
    catch { setMessage({ text: "Hasil belum dapat dimuat ulang.", error: true }); }
  }
  const action: Action = async (name, payload, success, handleError) => {
    if (mutation.current) return null;
    mutation.current = true;
    setMessage(null);
    setBusy(true);
    try {
      const response = await fetch("/api/staff/" + name, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      if (response.status === 401) router.replace("/login");
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        const error = result?.error ?? "Permintaan belum dapat diproses.";
        if (handleError?.(error, result?.code)) return null;
        throw new Error(error);
      }
      if (name !== "project") {
        try { await reload(); }
        catch {
          setMessage({ text: "Perubahan tersimpan. Muat ulang halaman untuk melihat data terbaru.", error: false });
          return result;
        }
      }
      if (success) setMessage({ text: success, error: false });
      return result;
    } catch (error) {
      setMessage({ text: error instanceof TypeError ? "Koneksi terputus. Muat ulang untuk memeriksa apakah perubahan tersimpan." :
        error instanceof Error ? error.message : "Perubahan belum dapat dikonfirmasi.", error: true });
      return null;
    } finally {
      mutation.current = false;
      setBusy(false);
    }
  };
  async function signOut() {
    if (mutation.current) return;
    mutation.current = true;
    setBusy(true);
    try {
      const response = await fetch("/api/auth/sign-out", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      if (!response.ok) throw new Error();
      router.replace("/login");
      router.refresh();
    } catch {
      setMessage({ text: "Gagal keluar. Coba lagi.", error: true });
    } finally {
      mutation.current = false;
      setBusy(false);
    }
  }
  let content: ReactNode;
  if (view === "projects") content = <Projects data={data} action={action} busy={busy} create={()=>setCreating(true)}/>;
  else if (view === "catalog") content = <Catalog catalog={data.catalog} action={action} busy={busy}/>;
  else if (view === "settings") content = <Settings workspace={user.workspaceName} perfumers={data.perfumers} action={action} busy={busy}/>;
  else if (view === "market" && owner) content = <MarketIntelligence demo={user.demo} onIdea={idea=>{setMarketIdea(idea);setCreating(true);}}/>;
  else if (view === "instagram" && owner) content = <InstagramStudio projectId={project?.id} projectName={project?.name} demo={user.demo} entry={studioEntry}/>;
  else if (!project) content = <section className="card empty"><PanelTop/>
    <h2>{owner ? "Mulai workspace Anda" : "Belum ada proyek"}</h2>
    <p>{owner ? data.catalog.length ? "Buat proyek untuk mulai menyusun brief aroma." : "Tambahkan bahan pertama ke katalog sebelum membuat proyek." : "Proyek akan tampil setelah Brand Owner menugaskan Anda."}</p>
    {owner && <div className="actions">
      {data.catalog.length ? <button className="btn primary" onClick={()=>setCreating(true)}><Plus size={17}/> Proyek baru</button> :
        <Link className="btn primary" href={staffHref("catalog")}><Boxes size={17}/> Buka katalog bahan</Link>}
      <Link className="btn" href={staffHref("settings")}>Undang Perfumer</Link>
    </div>}
  </section>;
  else if (view === "rd") content = <Research project={project} owner={owner} action={action} busy={busy} draftProvider={data.draftProvider} activeIfraVersion={data.activeIfraVersion}/>;
  else if (view === "testing") content = <Testing activeIfraVersion={data.activeIfraVersion} project={project} owner={owner} action={action} busy={busy} reload={()=>reload()}/>;
  else content = <Dashboard project={project} demo={user.demo} create={()=>setCreating(true)} reload={refreshResults}/>;

  return <ActionFeedback.Provider value={message?.error ? message.text : ""}><div className="shell">
    <a className="skip-link" href="#workspace-content">Lewati ke konten</a>
    <aside className="sidebar">
      <div className="sidebar-brand"><Brand/><small>FORMULATION STUDIO</small></div>
      <div className="studio"><span className="studio-icon"><FlaskConical size={18}/></span><div><strong>{user.workspaceName}</strong><small>Workspace</small></div></div>
      <div className="nav-label">WORKSPACE</div>
      <nav aria-label="Workspace">{menu.filter(([key])=>owner || key === "rd" || key === "testing").map(([key,label,Icon]) =>
        <Link className={view===key ? "active" : ""} aria-current={view===key ? "page" : undefined} key={key} href={staffHref(key,current)}><Icon size={19}/>{label}</Link>)}</nav>
      <div className="side-bottom">
        <div className="team"><span className="team-mark"><Sparkles size={15}/></span><span>WONG GABUT BEBAS</span></div>
        <div className="profile"><span className="avatar">{initials}</span><div><strong>{user.name}</strong><small>{role}</small></div><button type="button" className="icon-btn" onClick={signOut} disabled={busy} title="Keluar" aria-label="Keluar"><LogOut size={17}/></button></div>
      </div>
    </aside>
    <div className="workspace">
      <header className="topbar"><div className="breadcrumb"><span>Workspace</span><span className="slash">/</span><strong>{title}</strong></div>
        <div className="top-actions">{projects.length > 0 && !["catalog","settings","market"].includes(view) && <label className="project-switch">
          <FolderKanban size={16}/><select aria-label="Pilih proyek" value={current} onChange={e=>router.push(staffHref(view,e.target.value))}>
            {projects.map(p=><option value={p.id} key={p.id}>{p.name}</option>)}</select><ChevronDown size={15}/>
        </label>}</div>
      </header>
      <main className="main-content" id="workspace-content" tabIndex={-1}>{content}</main>
    </div>
    {creating && <Modal title="Buat proyek baru" close={()=>{setCreating(false);setMarketIdea(undefined);}}><ProjectEditor suggestion={marketIdea} catalog={data.catalog} perfumers={data.perfumers} busy={busy}
      submit={async input=>{ const result = await action("project",input); if (typeof result?.id === "string") {setCreating(false);setMarketIdea(undefined);router.push(staffHref("rd",result.id));} }}/></Modal>}
    {message && <div className={"toast " + (message.error ? "bad" : "")} role={message.error ? "alert" : "status"}>
      {message.error ? <AlertCircle size={19}/> : <Check size={19}/>}<span>{message.text}</span><button type="button" className="icon-btn" aria-label="Tutup pesan" onClick={()=>setMessage(null)}>×</button></div>}
    {busy && <span className="sr-only" role="status">Memproses perubahan…</span>}
  </div></ActionFeedback.Provider>;
}
