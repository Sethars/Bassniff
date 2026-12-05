"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useRef, useState } from "react";
import { Eye, EyeOff, FlaskConical, LockKeyhole } from "lucide-react";
import { Brand } from "./brand";
import { signInStaff } from "./staff-sign-in";

export function Login({ demo }: { demo: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [visible, setVisible] = useState(false);
  const submitting = useRef(false);
  function demoAccount(role: "owner" | "perfumer") {
    setEmail(role + "@bassniff.test");
    setPassword("");
    setVisible(false);
    setError("");
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      await signInStaff(email, password);
      router.replace("/staff");
      router.refresh();
    } catch (failure) { setError(failure instanceof TypeError ? "Koneksi ke Bassniff gagal. Periksa jaringan dan coba lagi." : failure instanceof Error ? failure.message : "Gagal masuk."); }
    finally { submitting.current = false; setBusy(false); }
  }
  return <main className="login">
    <div className="login-aside">
      <Link href="/" aria-label="Kembali ke halaman depan Bassniff"><Brand/></Link>
      <div className="login-art" aria-hidden="true"><div className="scent-orbit"/><div className="scent-orbit second"/><div className="scent-orbit third"/><FlaskConical size={135} strokeWidth={0.7}/></div>
      <div className="login-story"><div className="kicker">STUDIO FORMULASI PARFUM</div><h1>Dari ide aroma<br/>ke racikan berikutnya.</h1><p>Masuk ke workspace untuk melihat proyek parfum tim Anda.</p></div>
      <span className="login-credit">WONG GABUT BEBAS</span>
    </div>
    <div className="login-main"><div className="login-box">
      <span className="feature-icon"><LockKeyhole size={21}/></span><h2>Masuk sebagai staf</h2><p>Gunakan akun Brand Owner atau Perfumer Anda.</p>
      <form onSubmit={submit} className="form-stack">
        <label>Email<input type="email" placeholder="nama@studio.com" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="username"/></label>
        <div className="form-label"><label htmlFor="staff-password">Password</label><div className="password-field">
          <input id="staff-password" type={visible?"text":"password"} placeholder="Password" value={password} onChange={e=>setPassword(e.target.value)} required autoComplete="current-password"/>
          <button type="button" className="icon-btn" aria-label={visible?"Sembunyikan password":"Tampilkan password"} onClick={()=>setVisible(!visible)}>{visible?<EyeOff size={17}/>:<Eye size={17}/>}</button>
        </div></div>
        {error && <p role="alert" className="error">{error}</p>}
        <button className="btn primary wide" disabled={busy}>{busy ? "Sedang masuk…" : "Masuk ke workspace"}</button>
      </form>
      <p className="sign-up-link">Belum punya akun? <Link className="text-link" href="/daftar">Daftar akun</Link></p>
      {demo && <div className="demo-login" id="demo"><p>Akun simulasi</p><div className="actions">
        <button className="btn" disabled={busy} onClick={()=>demoAccount("owner")}>Brand Owner</button>
        <button className="btn" disabled={busy} onClick={()=>demoAccount("perfumer")}>Perfumer</button>
      </div><small>Gunakan password demo yang ditetapkan saat setup lokal.</small></div>}
    </div></div>
  </main>;
}
