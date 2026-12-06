# Deployment demo gratis: Vercel + Supabase + GitHub Actions

Gunakan proyek baru **bassniff** di Vercel Hobby dan proyek Supabase khusus **bassniff-demo** di organisasi Free. Jangan upgrade paket. Workflow hanya memakai `ubuntu-latest` standar; repo publik mendapat runner standar gratis sesuai ketentuan GitHub. Gemini, Cloudflare, GNews, dan YouTube tetap mengikuti kuota provider masing-masing.

## Database

Di Supabase Dashboard → proyek → **Connect**, salin:

- **Transaction pooler** port 6543 untuk `DATABASE_URL`. Tambahkan `pgbouncer=true&connection_limit=3&pool_timeout=20&sslmode=require` pada query string.
- **Session pooler** port 5432 atau direct connection untuk `DIRECT_URL`. Tambahkan `sslmode=require`. Session pooler dapat dipakai dari jaringan IPv4.

Isi password yang di-URL-encode pada connection string. Simpan kedua URL dalam file lokal `.env.deploy` (diabaikan Git), bukan chat atau commit. `DATABASE_URL` dipakai Prisma runtime; `directUrl` pada schema Prisma 6 memakai `DIRECT_URL` untuk migrasi. Jangan menggunakan transaction pooler untuk migrasi.

Jalankan terhadap proyek deployment yang benar-benar terpisah dari database lokal:

```sh
npm ci
node --env-file=.env.deploy node_modules/prisma/build/index.js generate
node --env-file=.env.deploy node_modules/prisma/build/index.js migrate deploy
node --env-file=.env.deploy --import tsx prisma/import-ifra.ts
# Opsional: hanya data sintetis, DEMO_MODE=true dan DEMO_PASSWORD acak diperlukan.
node --env-file=.env.deploy --import tsx prisma/seed.ts
```

Migrasi `20261206000009_supabase_private_tables` mengaktifkan RLS dan mencabut akses tabel Bassniff dari role Data API `anon`/`authenticated`. Login memakai Better Auth melalui backend Prisma; tidak ada akses tabel langsung dari browser. Koneksi server harus memakai pemilik tabel atau role `BYPASSRLS`, seperti koneksi postgres pooler yang disediakan proyek ini.

Tidak ada `migrate reset`. Ruleset rilis adalah `IFRA-51-CAT4-r1`; data pemasok yang belum lengkap tetap REVIEW. Seed tidak membawa database, foto, respons panel, atau token undangan lokal. Buat undangan Tester baru dari website publik. Google Trends diimpor melalui UI memakai CSV asli dan metadata sumber yang telah dikonfirmasi; hasil kurasi dibaca semua Owner, sementara preview/impor dibatasi ke ID pengelola. Proyek dan referensi katalog privat tetap dibatasi workspace masing-masing.

## Vercel

Import `Sethars/Bassniff`, branch produksi `main`, preset **Next.js**, Node **24.x**, install `npm ci`, build `npx prisma generate && npm run build`. Konfigurasi build juga ada di `vercel.json`. Jika akses GitHub ditolak, pemilik Sethars memasang aplikasi Vercel untuk repo Bassniff lewat GitHub Settings → Applications → Installed GitHub Apps → Vercel → Configure.

Masukkan environment variables pada **Project → Settings → Environment Variables → Production**:

| Nama | Nilai |
| --- | --- |
| `BASSNIFF_DIST_DIR` | `.next` agar adapter Next.js Vercel membaca hasil build pada direktori standar. |
| `DATABASE_URL` | Transaction pooler Supabase, bukan localhost. |
| `DIRECT_URL` | Session pooler/direct Supabase. |
| `BETTER_AUTH_SECRET` | Secret acak baru minimal 32 byte, berbeda dari instalasi lokal. |
| `BETTER_AUTH_URL` | Origin HTTPS produksi yang benar-benar dialokasikan Vercel; tanpa path. |
| `DEMO_MODE` | `true` untuk demo sintetis ini. |
| `DEMO_PASSWORD` | Password demo acak yang hanya dibagikan secara privat. |
| `IFRA_RULESET_VERSION` | `IFRA-51-CAT4-r1`. |
| `IFRA_DEMO_ALLOW_REVIEW` | `false`; REVIEW tetap ditahan. |
| `INSTAGRAM_ALLOW_PUBLISH` | `false`; publikasi akun nyata tidak diaktifkan. |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Key teks dan model yang telah diuji di proyek. |
| `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` | Provider FLUX yang sudah ada. |
| `GNEWS_API_KEY`, `GNEWS_PLAN` | Key GNews, `free` untuk demo ini. |
| `GNEWS_METADATA_ALLOWED`, `GNEWS_RETENTION_HOURS` | Izin metadata yang telah dikonfirmasi dan retensi sesuai paket. |
| `YOUTUBE_API_KEY` | Key project dengan YouTube Data API v3 aktif. |
| `MARKET_REFRESH_MINUTES`, `MARKET_MANUAL_MINUTES` | `60` dan `15`. |
| `MARKET_TRENDS_WORKSPACE_ID` | ID workspace sumber kurasi yang dapat dibaca semua Owner. Pilih hanya workspace berisi data pasar yang memang akan dibagikan. |
| `MARKET_CURATOR_USER_IDS` | ID akun pembuat/pengelola yang boleh preview dan impor. Simpan di server; daftar dipisahkan koma. |

Samakan database web dan GitHub Actions. Pastikan **Settings → Deployment Protection** mengizinkan URL produksi diakses tanpa login Vercel; halaman staf tetap dilindungi login Bassniff. URL preview tidak dipakai untuk undangan publik. Setelah perubahan env, redeploy.

Foto di Vercel dibatasi **4 MB per file**, menyisakan ruang multipart di bawah batas request Hobby 4.5 MB. UI memeriksa ukuran sebelum mengirim dan mempertahankan caption jika foto ditolak. Lokal tetap maksimal 12 MB. Generasi Cloudflare dibatasi 65 detik, route Owner maksimal 90 detik; cek durasi aktual dari deployment. Jika file lebih besar dibutuhkan, implementasikan signed upload ke Supabase Storage privat dengan validasi Owner/workspace sebelum upload dan sebelum file digunakan. Jalur signed upload belum diaktifkan; gambar saat ini disimpan privat sebagai bytes PostgreSQL. Tidak memakai disk sementara Vercel untuk menyimpan unggahan.

## GitHub Actions

Buka repo → **Settings → Secrets and variables → Actions → New repository secret**. Tambahkan:

- `DATABASE_URL`: transaction pooler yang sama dengan Vercel.
- `GNEWS_API_KEY`, `YOUTUBE_API_KEY`.
- `GNEWS_METADATA_ALLOWED`: `true` hanya sesuai izin paket yang sudah dikonfirmasi.

Di tab **Variables**, `GNEWS_PLAN=free` dan `GNEWS_RETENTION_HOURS` opsional; default `free` dan `720`. Workflow `.github/workflows/market-refresh.yml` memakai cron `17 * * * *` (UTC, sekali per jam pada menit 17), `workflow_dispatch`, izin `contents: read`, concurrency tanpa membatalkan run aktif, serta timeout 10 menit. Tidak memakai Render dan tidak membutuhkan server laptop.

Buka **Actions → Market Intelligence refresh → Run workflow → main → Run workflow**. Worker dijalankan dengan `node --import tsx scripts/market-worker.ts --once`, tanpa ketergantungan `.env` lokal. Kegagalan database, respons ERROR/QUOTA, atau semua sumber belum dikonfigurasi mengembalikan exit nonzero. Satu sumber kosong tidak menghentikan sumber lain. Lease, kuota, backoff, cache, dan interval manual tetap berlaku. Run yang dilewati karena jadwal/lease tidak menambah request provider. Jadwal Actions bisa terlambat; ini bukan jaminan pembaruan tepat menit. Pada repo publik, jadwal juga dapat dinonaktifkan GitHub setelah 60 hari tanpa aktivitas.

## Verifikasi publik

1. Buka landing dan daftar Owner baru; pastikan login berhasil dan workspace baru terpisah.
2. Buat undangan Perfumer, buka di browser privat, daftar, dan periksa akses proyek yang ditugaskan serta penolakan workspace lain.
3. Dari Owner publik, buat proyek/sesi uji sintetis, kaitkan sampel yang layak, jadwalkan pasangan, lalu buat undangan Tester baru.
4. Periksa teks tautan dan clipboard. UI memakai `window.location.origin + path` sehingga origin harus domain HTTPS produksi yang terbuka.
5. Buka tautan di browser privat tanpa cookie staf, kirim satu pilihan, lalu cek penambahan respons pada sesi Owner yang sama. Seri dapat lanjut; Tidak bisa menilai langsung mengakhiri undangan.
6. Uji caption Gemini, gambar Cloudflare, foto di bawah 4 MB, penolakan foto lebih besar, serta JPEG hasil unduh 1080 × 1350. Uji kegagalan gambar tidak membuang caption.
7. Jalankan workflow manual, cek timestamp dan status GNews/YouTube di Market Intelligence. Impor ulang CSV tidak menduplikasi data.

Jalankan lint, type check, unit test, `test:deployment`, tes izin/Tester yang relevan, serta build. Tes integrasi wajib memakai database QA lokal yang terpisah; jangan menjalankan suite destruktif QA pada Supabase produksi. Jangan menaruh token undangan atau screenshot berisi token pada issue/log publik.

Referensi: [Supabase + Prisma](https://supabase.com/docs/guides/database/prisma), [batas Vercel](https://vercel.com/docs/functions/limitations), [jadwal Actions](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#onschedule), [runner gratis repo publik](https://docs.github.com/en/billing/concepts/product-billing/github-actions).
