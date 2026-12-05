# Bassniff

Bassniff adalah platform R&D parfum berbasis AI untuk brand lokal dan perfumer, dikembangkan oleh **WONG GABUT BEBAS**. Tujuannya membantu tim mengubah ide aroma menjadi brief, merancang kandidat formula, dan memakai uji buta panelis untuk menentukan langkah pengembangan.

## Cakupan rilis fondasi

Rilis ini berisi landing page dasar, login staf, pendaftaran Brand Owner, undangan Perfumer, dan navigasi workspace dengan pemeriksaan izin di server. Skema awal menyediakan struktur untuk data proyek dan tahap eksperimen selanjutnya.

| Peran | Akses pada rilis fondasi |
| --- | --- |
| Brand Owner | Membuat akun dan workspace, melihat proyek dan katalog workspace sendiri, serta mengundang Perfumer. |
| Perfumer | Mendaftar melalui undangan sekali pakai dan melihat proyek yang ditugaskan kepadanya. |
| Tester | Pada tahap uji buta, Tester akan berpartisipasi melalui tautan sesi terpisah dari login dan data staf. Halaman sesi akan dirilis pada tahap itu. |

Fitur draf brief, rekomendasi formula, skrining IFRA, dan uji buta menyusul pada tahap R&D. Market Intelligence dan Instagram Studio menyusul pada tahap integrasi. Publikasi Instagram live memerlukan konfigurasi akun profesional dan media yang bisa diakses Meta.

## Tech stack

| Teknologi | Versi pada rilis ini |
| --- | --- |
| Node.js | 24 untuk pengembangan dan verifikasi lokal |
| Next.js App Router | 16.5.0 |
| React / React DOM | 19.3.1 |
| TypeScript | 5.9.3 |
| Tailwind CSS | 4.3.5 |
| PostgreSQL | 16 untuk demo lokal |
| Prisma | 6.19.3 |
| Better Auth | 1.7.29 |
| Zod | 4.6.7 |

Komponen halaman dan route handler berada di `src/app`. Komponen UI berada di `src/components`. Modul di `src/lib` menangani sesi Better Auth, validasi, dan cakupan workspace serta penugasan proyek. Prisma menghubungkan backend dengan PostgreSQL. Skema, migrasi, dan seed berada di `prisma`.

Codex membantu menelusuri arsitektur, memisahkan cakupan rilis, menulis kode, dan menjalankan pengujian lokal. Review tim dan hasil pengujian tetap menjadi dasar keputusan rilis.

## Menjalankan secara lokal

Gunakan Node.js 24, npm, dan PostgreSQL 16. Jika memakai server PostgreSQL sendiri, buat database kosong dan atur `DATABASE_URL`. Helper demo mengikat PostgreSQL ke loopback dengan autentikasi lokal untuk akun demo.

```sh
npm ci
cp .env.example .env
node -e 'const fs=require("node:fs"), crypto=require("node:crypto");const env=fs.readFileSync(".env","utf8");fs.writeFileSync(".env",env.replace(/^BETTER_AUTH_SECRET=.*$/m,"BETTER_AUTH_SECRET="+crypto.randomBytes(32).toString("base64url")).replace(/^DEMO_PASSWORD=.*$/m,"DEMO_PASSWORD="+crypto.randomBytes(18).toString("base64url")));fs.chmodSync(".env",0o600)'
npm run db:up
npm run db:migrate
npm run db:seed
npm run dev
```

Buka [http://127.0.0.1:3100/login](http://127.0.0.1:3100/login). Seed demo membuat akun `owner@bassniff.test` dan `perfumer@bassniff.test`. Gunakan nilai `DEMO_PASSWORD` dari `.env` lokal. Brand Owner dapat mencoba undangan Perfumer dari menu **Pengaturan**. Seed dapat diulang tanpa menimpa akun dan proyek yang sudah ada.

Helper `db:up` menggunakan port 55437 dan basis data `bassniff` secara default. Untuk instalasi terpisah, atur `BASSNIFF_DB_PORT`, `BASSNIFF_DB_NAME`, dan `BASSNIFF_DB_DIR` saat menjalankan helper, lalu sesuaikan `DATABASE_URL`. Jangan bagikan `.env`, undangan aktif, atau folder basis data.

### Pemeriksaan

```sh
npm run lint
npm run typecheck
npm run build
# Jalankan npm run dev di terminal lain, setelah migrasi dan seed.
npm test
```

Tes integrasi lokal memeriksa login kedua peran, pembatasan workspace dan proyek, pendaftaran Owner, dan undangan sekali pakai. Gunakan basis data demo untuk tes. `npm test` memakai `BETTER_AUTH_URL`, `DATABASE_URL`, dan `DEMO_PASSWORD` dari `.env`.

## API dan integrasi

Status di bawah membedakan integrasi yang sudah diuji pada pengembangan lokal dari fitur yang dimuat pada rilis fondasi.

| API / integrasi | Fungsi | Nama variabel environment | Status |
| --- | --- | --- | --- |
| Better Auth dan PostgreSQL | Autentikasi email/password, sesi, akun, dan penyimpanan workspace | `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, `DATABASE_URL`, `DEMO_MODE`, `DEMO_PASSWORD` | Aktif dan diuji lokal pada fondasi. Seed menggunakan akun simulasi. |
| Gemini teks | Draf brief dan ide positioning atau caption | `GEMINI_API_KEY`, `GEMINI_MODEL` | Draf brief pernah diuji live di pengembangan lokal. Positioning dan caption diuji dengan simulasi. Keduanya menyusul pada tahap terkait. |
| Gemini gambar | Visual feed, dengan foto botol opsional | `GEMINI_API_KEY`, `GEMINI_IMAGE_MODEL` | Simulasi dan unggahan lulus pada pengembangan lokal. Percobaan live dibatasi kuota. Menyusul pada tahap Studio. |
| GNews | Artikel parfum berbahasa Indonesia | `GNEWS_API_KEY`, `GNEWS_METADATA_ALLOWED`, `GNEWS_RETENTION_HOURS` | Opsional. Refresh dan grafik memakai data simulasi dalam tes lokal. Menyusul pada tahap Market Intelligence. |
| YouTube Data API v3 | Video ulasan dan views per video | `YOUTUBE_API_KEY` | Opsional. Simulasi teruji, akses live memerlukan key. Menyusul pada tahap Market Intelligence. |
| TikTok Social MCP | Kata kunci dan hashtag | `TIKTOK_MCP_URL`, `TIKTOK_MCP_TOKEN`, `TIKTOK_MCP_TOOL`, `TIKTOK_MCP_PARAMS` | Opsional. Akses dan format tool resmi masih perlu konfirmasi. Menyusul pada tahap Market Intelligence. |
| Meta Instagram | OAuth akun profesional, media container, dan publikasi | `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET`, `INSTAGRAM_REDIRECT_URI`, `INSTAGRAM_TOKEN_KEY`, `INSTAGRAM_GRAPH_VERSION`, `INSTAGRAM_PUBLIC_MEDIA_BASE`, `INSTAGRAM_ALLOW_PUBLISH` | Publikasi diuji melalui simulasi pada pengembangan lokal. Menyusul pada tahap Studio. |

## Rujukan IFRA

[IFRA Standards Library](https://ifrafragrance.org/standards-library) adalah rujukan untuk standar penggunaan bahan wewangian. Tahap R&D akan memakai standar Category 4 untuk skrining awal berdasarkan identitas bahan, kadar, dan sumber komponen yang tersedia. Hasil pemeriksaan terbatas pada aturan serta data yang dapat diverifikasi.
