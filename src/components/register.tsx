"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { Eye, EyeOff, UserRoundPlus } from "lucide-react";
import { Brand } from "./brand";
import { signInStaff } from "./staff-sign-in";

type Invite = { token: string; email: string; workspace: string };
export function Register({ invite }: { invite?: Invite }) {
  const router = useRouter();
  const submitting = useRef(false);
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || created) return;
    const fields = new FormData(event.currentTarget);
    const password = String(fields.get("password"));
    const name = String(fields.get("name"));
    setError("");
    if (password !== fields.get("confirmation")) {
      setError("Konfirmasi password belum sama.");
      return;
    }
    submitting.current = true;
    setBusy(true);
    try {
      const registration = invite
        ? { kind: "perfumer", token: invite.token, name, password }
        : { kind: "owner", name, email: fields.get("email"), workspaceName: fields.get("workspace"), password };
      const response = await fetch("/api/account/register", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(registration),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Akun belum dapat dibuat.");
      setCreated(true);
      try { await signInStaff(data.email, password); }
      catch { return; }
      router.replace("/staff");
      router.refresh();
    } catch (failure) {
      setError(failure instanceof TypeError ? "Koneksi terputus. Coba lagi." : failure instanceof Error ? failure.message : "Akun belum dapat dibuat.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return <main className="registration">
    <Link href="/" aria-label="Kembali ke Bassniff"><Brand/></Link>
    <section className="card section registration-card">
      <span className="feature-icon"><UserRoundPlus size={21}/></span>
      <h1>{invite ? "Daftar sebagai Perfumer" : "Buat akun Bassniff"}</h1>
      <p>{invite ? <>Anda diundang ke workspace <strong>{invite.workspace}</strong>.</> : "Buat workspace baru untuk merek Anda dan masuk sebagai Brand Owner."}</p>
      {created ? <div role="status" className="registration-success">
        <p>Akun sudah dibuat.</p><Link className="btn primary" href="/login">Masuk dengan akun baru</Link>
      </div> : <form onSubmit={submit} className="form-stack">
        <label>Nama lengkap<input name="name" autoComplete="name" required minLength={2} maxLength={100}/></label>
        <label>Email{invite
          ? <input type="email" value={invite.email} readOnly autoComplete="username"/>
          : <input type="email" name="email" autoComplete="username" maxLength={254} required/>}</label>
        {!invite && <label>Nama workspace<input name="workspace" autoComplete="organization" required minLength={2} maxLength={100} placeholder="Nama merek atau studio"/></label>}
        <div className="form-label">
          <label htmlFor="register-password">Password</label>
          <div className="password-field">
            <input id="register-password" name="password" type={visible ? "text" : "password"} minLength={10} maxLength={128} autoComplete="new-password" required aria-describedby="password-rule"/>
            <button type="button" className="icon-btn" aria-label={visible ? "Sembunyikan password" : "Tampilkan password"} onClick={()=>setVisible(!visible)}>{visible ? <EyeOff size={17}/> : <Eye size={17}/>}</button>
          </div>
          <small id="password-rule">Minimal 10 karakter.</small>
        </div>
        <label>Ulangi password<input type={visible ? "text" : "password"} name="confirmation" autoComplete="new-password" required/></label>
        {error && <p role="alert" className="error">{error}</p>}
        <button className="btn primary wide" disabled={busy}>{busy ? "Membuat akun…" : "Buat akun"}</button>
      </form>}
      {!created && <div className="registration-links">
        <p>Sudah punya akun? <Link className="text-link" href="/login">Masuk</Link></p>
        {!invite && <small>Perfumer mendaftar lewat tautan undangan dari Brand Owner.</small>}
      </div>}
    </section>
  </main>;
}
