export async function signInStaff(email: string, password: string) {
  const response = await fetch("/api/auth/sign-in/email", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: email.trim(), password }),
  });
  if (response.status === 429) throw new Error("Terlalu banyak percobaan. Tunggu sebentar sebelum masuk kembali.");
  if (response.status >= 500) throw new Error("Layanan login belum siap. Coba lagi.");
  if (!response.ok) throw new Error("Email atau password tidak cocok.");
}
