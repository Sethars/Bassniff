"use client";
import { useEffect, useRef, useState } from "react";
import { Check, CircleAlert, CircleHelp, Equal, FlaskConical, RefreshCw, ShieldCheck } from "lucide-react";
import { Brand } from "./brand";

type Choice = "FIRST" | "SECOND" | "TIE" | "ABSTAIN";
type BlindState = { progress: { completed: number; total: number } } & (
  { status: "pair"; pair: { id: string; firstCode: string; secondCode: string } } | { status: "waiting" | "complete" | "ineligible" }
);
type Failure = { message: string; invalid?: boolean };

async function readPair(path: string, signal?: AbortSignal): Promise<BlindState> {
  const response = await fetch(path, { signal, cache: "no-store" });
  if (response.status === 404) throw new InvalidInvite();
  if (!response.ok) throw new Error("Undangan belum dapat dimuat. Coba lagi.");
  return response.json();
}
class InvalidInvite extends Error {
  constructor() { super("Undangan ini tidak berlaku atau sudah kedaluwarsa."); }
}
function failure(error: unknown): Failure {
  if (error instanceof InvalidInvite) return { message: error.message, invalid: true };
  return { message: "Koneksi belum berhasil. Periksa jaringan dan coba lagi." };
}

export function Tester({ token }: { token: string }) {
  const [state, setState] = useState<BlindState | null>(null);
  const [error, setError] = useState<Failure | null>(null);
  const [selection, setSelection] = useState<Choice | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState("");
  const inFlight = useRef(false);
  const path = "/api/tester/" + encodeURIComponent(token);

  useEffect(() => {
    const controller = new AbortController();
    readPair(path, controller.signal).then(setState).catch(error => {
      if (!controller.signal.aborted) setError(failure(error));
    });
    return () => controller.abort();
  }, [path]);

  async function refresh() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true); setError(null);
    try { setState(await readPair(path)); setSelection(null); }
    catch (error) { setError(failure(error)); }
    finally { inFlight.current = false; setBusy(false); }
  }

  async function send(choice: Choice | null = selection) {
    if (inFlight.current || !choice || state?.status !== "pair") return;
    inFlight.current = true;
    setBusy(true); setError(null); setSelection(choice); setSent("");
    try {
      const response = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assignmentId: state.pair.id, choice }) });
      if (response.status === 404) throw new InvalidInvite();
      if (response.status === 409) {
        setState(await readPair(path)); setSelection(null); setSent("Pilihan sebelumnya sudah tercatat.");
        return;
      }
      if (!response.ok) throw new Error("Respons belum dapat dikirim.");
      const next = await response.json() as BlindState;
      setState(next); setSelection(null);
      setSent(next.status === "ineligible" ? "" : choice === "TIE" && next.status === "pair"
        ? "Pilihan seri tersimpan. Silakan lanjutkan ke pasangan berikutnya." : "Respons Anda tersimpan.");
    } catch (error) {
      setError(error instanceof InvalidInvite ? failure(error) : { message: "Pengiriman belum terkonfirmasi. Anda bisa mencoba mengirim lagi." });
    } finally { inFlight.current = false; setBusy(false); }
  }

  const terminal = state?.status !== "pair" || error?.invalid;
  return <main className={"tester" + (terminal ? " tester-terminal" : "")}>
    <header className="tester-header"><Brand/><span className="pill tinted"><ShieldCheck size={15}/> Uji buta</span></header>
    <div className="tester-content" aria-busy={busy}>
      {state && !error?.invalid && <div className="tester-progress">
        <span>{state.status === "ineligible" ? "Sesi dihentikan" : "Progres Anda"}</span><strong>{state.progress.completed} / {state.progress.total}</strong>
        <progress aria-label="Progres Anda" value={state.progress.completed} max={state.progress.total}/>
      </div>}
      {sent && !error?.invalid && <p role="status" className="success"><Check size={17}/> {sent}</p>}
      {!state && !error && <div role="status" className="tester-finish"><span className="spinner"/><p>Memuat undangan…</p></div>}
      {error?.invalid && <div className="tester-finish"><span className="feature-icon"><CircleAlert/></span><h1>Undangan tidak tersedia</h1><p>{error.message} Hubungi staf pengujian untuk meminta tautan baru.</p></div>}
      {error && !error.invalid && <div role="alert" className="error tester-error">{error.message}
        {state?.status !== "pair" && <button className="btn" disabled={busy} onClick={()=>void refresh()}><RefreshCw size={16}/> Coba lagi</button>}
      </div>}
      {state?.status === "pair" && !error?.invalid && <>
        <div className="tester-title"><h1>Bandingkan dua sampel</h1><p>Cium botol sesuai urutan berikut. Beri jeda singkat, lalu pilih aroma yang Anda sukai.</p></div>
        <fieldset className="tester-choices" disabled={busy}><legend className="sr-only">Pilihan aroma Anda</legend>
          <div className="bottles">
            {([["FIRST", "Sampel pertama", state.pair.firstCode], ["SECOND", "Sampel kedua", state.pair.secondCode]] as const).map(([value,label,code]) =>
              <button key={value} type="button" className={"bottle-choice " + (selection === value ? "chosen" : "")} aria-pressed={selection === value} onClick={()=>setSelection(value)}>
                <span className="bottle-icon"><FlaskConical size={28} strokeWidth={1.5}/></span>
                <span>{label}</span><strong>{code}</strong>
              </button>)}
          </div>
          <div className="tester-options">
            <button type="button" className={selection === "TIE" ? "chosen" : ""} aria-pressed={selection === "TIE"} aria-describedby="tester-choice-help" onClick={()=>setSelection("TIE")}><Equal size={18}/> Seri</button>
            <button type="button" className={selection === "ABSTAIN" ? "chosen" : ""} aria-pressed={selection === "ABSTAIN"} aria-describedby="tester-choice-help" onClick={()=>void send("ABSTAIN")}><CircleHelp size={18}/> Tidak bisa menilai</button>
          </div>
        </fieldset>
        <p className={"tester-choice-help "+(selection === "ABSTAIN" ? "notice" : "")} id="tester-choice-help">
          {selection === "ABSTAIN" ? "Pilihan Tidak bisa menilai langsung mengakhiri sesi pengujian Anda. Jika pengiriman gagal, tekan Kirim dan akhiri sesi untuk mencoba lagi."
            : "Pilih Seri jika kedua aroma sama-sama disukai. Anda tetap dapat melanjutkan pengujian. Memilih Tidak bisa menilai langsung mengakhiri sesi pengujian ini."}
        </p>
        <div className="tester-submit"><button className="btn primary wide tester-send" disabled={!selection || busy} onClick={()=>void send()}>{busy ? "Mengirim…" : selection === "ABSTAIN" ? "Kirim dan akhiri sesi" : "Kirim pilihan"}</button></div>
      </>}
      {state?.status === "complete" && !error?.invalid && <div className="tester-finish"><span className="feature-icon"><Check/></span><h1>Terima kasih!</h1><p>Semua perbandingan dalam undangan ini sudah selesai.</p></div>}
      {state?.status === "ineligible" && !error?.invalid && <div className="tester-finish" role="status"><span className="feature-icon"><CircleAlert/></span><h1>Pengujian dihentikan</h1>
        <p>Anda tidak memenuhi kualifikasi untuk melanjutkan sebagai Tester pada sesi ini karena memilih “Tidak bisa menilai”.</p>
        <p>Jawaban Anda sudah dicatat. Undangan ini tidak dapat digunakan untuk melanjutkan pengujian. Hubungi staf pengujian jika Anda memerlukan sesi baru.</p>
      </div>}
      {state?.status === "waiting" && !error?.invalid && <div className="tester-finish"><span className="feature-icon"><FlaskConical/></span><h1>Belum ada pasangan lagi</h1><p>Buka kembali undangan ini setelah staf menjadwalkan pasangan berikutnya.</p><button className="btn" disabled={busy} onClick={()=>void refresh()}><RefreshCw size={16}/> {busy ? "Memeriksa…" : "Cek pasangan"}</button></div>}
    </div>
  </main>;
}
