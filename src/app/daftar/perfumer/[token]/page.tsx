import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "@/components/brand";
import { Register } from "@/components/register";
import { perfumerInvitePreview } from "@/lib/accounts";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Undangan Perfumer",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function PerfumerRegistration({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invite = await perfumerInvitePreview(token);
  if (invite) return <Register invite={{ token, email: invite.email, workspace: invite.workspace.name }}/>;
  return <main className="status-page">
    <Brand/>
    <div className="card section status-card">
      <h1>Undangan tidak tersedia</h1>
      <p>Tautan sudah dipakai, kedaluwarsa, atau tidak valid. Minta tautan baru kepada Brand Owner jika Anda belum memiliki akun.</p>
      <Link className="btn primary" href="/login">Ke halaman masuk</Link>
    </div>
  </main>;
}
