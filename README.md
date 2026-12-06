# Bassniff


Bassniff adalah platform R&D parfum berbasis web untuk merek parfum lokal dan perfumer. Brand Owner menetapkan konsep dan prioritas produk, Perfumer merancang serta menilai kandidat formula, dan Tester membandingkan sampel melalui tautan uji buta. Tim dapat menelusuri versi brief, formula, hasil skrining awal IFRA, dan respons panel sebelum Brand Owner memilih formula akhir.
Brand Owner juga dapat membaca sinyal pasar dan menelusuri sumbernya melalui Market Intelligence, lalu menggunakan Instagram Studio untuk membuat draf caption berbahasa Indonesia dan visual produk. Ketersediaan data live dan publikasi mengikuti konfigurasi masing-masing layanan, sebagaimana dijelaskan pada bagian integrasi.

Bassniff membantu Brand Owner dan Perfumer mengembangkan parfum dari brief aroma, kandidat formula, dan evaluasi sensorik sampai keputusan berdasarkan uji buta panelis. Dikembangkan oleh **WONG GABUT BEBAS**.


## Tech stack

| Lapisan | Teknologi | Kegunaan di Bassniff |
| --- | --- | --- |
| Runtime dan bahasa | Node.js 24, TypeScript 5.9.3, npm | Menjalankan aplikasi, worker, dan pengujian. |
| Frontend | Next.js 16.5.0 (App Router), React 19.3.1, Tailwind CSS 4.3.5, Lucide React 0.562.0 | Antarmuka Brand Owner, Perfumer, dan Tester yang menyesuaikan ukuran layar. |
| Backend dan validasi | Next.js Route Handlers, Zod 4.6.7 | Menangani API, memvalidasi input, dan memeriksa keluaran model sebelum disimpan. |
| Database dan migrasi | PostgreSQL 16 untuk demo lokal, Prisma 6.19.3 | Menyimpan workspace, versi brief dan formula, respons panel, data pasar, serta draf Studio. |
| Autentikasi | Better Auth 1.7.29 | Mengelola sesi akun. Backend Bassniff memeriksa peran, workspace, dan penugasan proyek pada operasi yang dilindungi. |
| Penyusunan brief dan caption | Google Gemini API dengan model default `gemini-3.5-flash-lite` | Menyusun draf brief aroma dan caption berbahasa Indonesia. |
| Optimasi formula dan uji panel | Gaussian Process, Expected Improvement, dan Bradley–Terry | Mengusulkan kandidat setelah tersedia evaluasi sensorik dan mengestimasi preferensi panel untuk saran alokasi. |
| Visual produk | Cloudflare Workers AI dengan FLUX.2 [klein] 9B, Sharp 0.35.6 | Menghasilkan visual dari deskripsi atau referensi botol dan mengekspor JPEG 1080 × 1350. |
| Sinyal pasar | GNews API, YouTube Data API v3, impor CSV Google Trends | Menyediakan artikel, metadata video ulasan, serta kueri dan topik dari ekspor Google Trends. |
| Skrining awal dan publikasi | Subset aturan IFRA Category 4 dalam JSON, Instagram API with Instagram Login | Menyaring formula berdasarkan aturan yang dimuat dan menyediakan jalur publikasi Instagram melalui OAuth Meta. |
| Pengujian dan kualitas kode | Node.js Test Runner, tsx 4.23.15, ESLint 9.39.5, TypeScript, Chromium | Memeriksa logika, regresi lintas peran, integrasi, tipe, build, dan alur browser lokal. |

Versi paket mengikuti lockfile proyek. [package.json](https://github.com/Sethars/Bassniff/blob/main/package.json) · [package-lock.json](https://github.com/Sethars/Bassniff/blob/main/package-lock.json)

## Mengapa tim menggunakan Codex?

Tim menggunakan **Codex sebagai alat bantu pengembangan** karena satu perubahan Bassniff sering melibatkan antarmuka, pemeriksaan akses di server, database, dan pengujian. Codex membantu menelusuri hubungan antara bagian-bagian itu, menyiapkan perubahan yang bisa direview, dan menjalankan ulang alur terdampak. Dengan begitu, tim dapat mengaitkan setiap perubahan dengan cara verifikasinya.

| Tahap | Penggunaan Codex dalam proyek |
| --- | --- |
| Memahami arsitektur | Menelusuri alur brief, formula, dan panel dari layar pengguna sampai route dan database. |
| Implementasi dan perbaikan | Membantu menulis perubahan, menangani kegagalan provider, dan menjaga draf yang sudah tersimpan saat generasi ulang gagal. |
| Verifikasi dan rilis | Membantu menjalankan lint, type check, tes, serta build. Menguji skenario di checkout atau database QA, lalu merangkum hasil dan batasan integrasi di README. |

Tim menentukan kebutuhan, meninjau kode, dan menyetujui rilis berdasarkan hasil pengujian. Saat aplikasi berjalan, Gemini menangani pembuatan teks, Cloudflare Workers AI menghasilkan visual, dan modul di backend menjalankan optimasi formula serta analisis preferensi panel.

## Peran

| Peran | Jalur dan kewenangan |
| --- | --- |
| Brand Owner | Membuat workspace/proyek, mengatur katalog dan penugasan, menyetujui brief, membuat sesi/undangan, serta menyetujui alokasi dan formula akhir. |
| Perfumer | Mengakses R&D dan Pengujian pada proyek yang ditugaskan; meninjau brief, mencatat peracikan, dan menilai aroma aktual. Pengujian tersedia sebagai informasi; keputusan alokasi tetap milik Owner. |
| Tester | Menggunakan tautan undangan terpisah, tanpa login staf. Hanya melihat kode dua sampel dan progres; tidak menerima nama formula, komposisi, harga, atau identitas workspace. |

Izin workspace dan penugasan diperiksa pada server, termasuk akses langsung melalui URL/API. Pendaftaran Owner membuat workspace sendiri. Perfumer mendaftar melalui undangan sekali pakai yang berlaku tujuh hari.

## Instalasi lokal

Gunakan **Node.js 24**, npm, dan **PostgreSQL 16**. Versi dependency mengikuti `package-lock.json`; rilis ini mempertahankan lock dan override dependency dari fondasi.

```sh
npm ci
cp .env.example .env
node -e 'const fs=require("node:fs"),c=require("node:crypto");let s=fs.readFileSync(".env","utf8");for(const k of ["BETTER_AUTH_SECRET","DEMO_PASSWORD"])s=s.replace(new RegExp("^"+k+"=.*$","m"),k+"="+c.randomBytes(32).toString("base64url"));fs.writeFileSync(".env",s,{mode:0o600});fs.chmodSync(".env",0o600)'
npm run db:up
npm run db:migrate
npm run ifra:import
npm run db:seed
npm run dev
```

Buka [http://127.0.0.1:3101/login](http://127.0.0.1:3101/login). Akun demo adalah `owner@bassniff.test`, `perfumer@bassniff.test`, dan akun pembanding `external@bassniff.test`. Gunakan **DEMO_PASSWORD dari .env lokal**. Tombol akun staf pada halaman masuk hanya mengisi email. Password, API key, dan token tidak disertakan dalam repo.

Helper `db:up` menggunakan direktori `.bassniff-db/`, port **55437**, dan database `bassniff`. PostgreSQL demo hanya mengikat loopback dengan autentikasi lokal untuk akun `bassniff`. Jika memakai PostgreSQL sendiri, buat database kosong lalu sesuaikan `DATABASE_URL`.

Untuk instalasi terpisah, atur `BASSNIFF_DB_DIR`, `BASSNIFF_DB_PORT`, dan `BASSNIFF_DB_NAME` pada helper; samakan host/port/nama dengan `DATABASE_URL`. Jika port aplikasi berbeda, samakan `BETTER_AUTH_URL` dengan alamat server. Contoh: `npm run dev -- --port 3103`.

### Upgrade dari rilis fondasi

Pertahankan `.env` yang sudah ada beserta `BETTER_AUTH_SECRET` dan `DEMO_PASSWORD`. Jangan menjalankan langkah `cp` atau pembuatan secret ulang untuk upgrade. Jalankan `npm ci`, `npm run db:migrate`, `npm run ifra:import`, dan `npm run db:seed`, lalu nyalakan ulang aplikasi.

Seed melakukan upsert akun/workspace dan hanya menambahkan demo R&D jika belum ada brief atau panel demo. Nama, konsep, anggaran, batch, katalog, dan kredensial yang sudah tersimpan tidak ditimpa. Bahan demo R&D memakai ID terpisah dari bahan contoh fondasi. Seed ulang tidak mereset stok, respons, atau pekerjaan yang sudah tersimpan.

## Langkah demo ketiga peran

### Brand Owner

1. Masuk sebagai Owner. Buka **Koleksi Senja Nusantara** untuk melihat tiga formula dan panel sintetis, atau buat proyek baru dari **Proyek** dengan konsep, segmen, prioritas, anggaran, palet, dan Perfumer.
2. Buka **R&D → Susun draf brief**. Tinjau atribut, asumsi, dan pertanyaan. Klik **Jawaban pertanyaan** untuk membuka form; titik merah menandai kolom wajib yang kosong. Simpan semua jawaban sebelum tinjauan.
3. Minta Perfumer meninjau, lalu klik **Setujui brief**. Status tinjauan dan persetujuan terlihat terpisah di kanan atas. **Koreksi draf**, perubahan jawaban, dan **Riwayat brief → Pulihkan draf** membuat versi baru yang perlu ditinjau ulang.
4. Setelah formula siap, buka **Pengujian**, buat sesi, kaitkan minimal dua formula yang sudah diracik ke kode botol, dan jadwalkan putaran awal. Buat undangan lalu bagikan langsung kepada satu Tester per tautan.
5. Klik **Muat ulang hasil** setelah respons masuk. Simpan saran alokasi terbaru, tinjau pasangan dan kuota, lalu setujui atau tunda. Penetapan formula akhir memerlukan peracikan dan evaluasi.

### Perfumer

1. Masuk sebagai Perfumer dan buka proyek yang ditugaskan. Pada **R&D**, tinjau brief beserta jawaban klarifikasi, lalu tandai sudah ditinjau. Tunggu persetujuan Owner sebelum mengusulkan kandidat.
2. Klik **Usulkan kandidat**. Pemeriksaan mempertimbangkan palet, biaya, stok, serta skrining IFRA. Buka **Detail formula** untuk melihat komposisi dan alasan pemeriksaan.
3. Formula dengan data IFRA belum lengkap tetap **Perlu ditinjau**. Lengkapi bukti identitas/pemetaan bahan dan lakukan pemeriksaan ulang; secara default formula ini belum bisa diracik, dipakai sebagai sampel, atau ditetapkan final. Gunakan ketentuan demo sintetis di bawah jika hanya mendemokan UI.
4. Untuk formula yang boleh dilanjutkan, catat **Tandai diracik**, lalu isi skor sensorik 0–10. Konfirmasi peracikan mengurangi stok satu kali sesuai batch versi tersebut. Revisi membuat versi baru dan mempertahankan hasil uji lama pada versi asalnya.
5. Setelah minimal tiga komposisi berbeda dievaluasi pada brief yang sama, usulan berikutnya memakai Gaussian Process dan Expected Improvement. Hasil uji panel memberi bobot preferensi pada komposisi yang berdekatan.

### Tester

1. Buka tautan undangan dari Owner atau klik **Tester** pada halaman masuk demo. Tampilan mengikuti layar HP, tablet, dan desktop; layar selesai dipusatkan pada ruang layar yang tersedia.
2. Cium sampel sesuai urutan. Pilih sampel pertama, kedua, atau **Seri**, lalu kirim. **Tidak bisa menilai** langsung menghentikan sesi saat dipilih. Seri tetap melanjutkan hingga semua perbandingan yang dijadwalkan selesai.
3. Memilih Tidak bisa menilai langsung menghentikan undangan tersebut tanpa tombol kirim tambahan. Pesan menjelaskan bahwa Tester tidak memenuhi kualifikasi untuk melanjutkan sesi karena pilihan itu; status berhenti tetap berlaku setelah muat ulang. Respons disimpan, sedangkan reservasi lain yang belum dijawab tidak menahan kuota.
4. Jika belum ada pasangan lagi, tunggu penjadwalan staf dan klik **Cek pasangan**. Jika batas undangan sudah terpenuhi, halaman menampilkan ucapan terima kasih.

Panel demo dimulai dengan **13 respons sintetis**, termasuk seri dan satu respons tidak bisa menilai. Kode botol adalah **418, 572, 693**. Putaran pertama menyisakan satu slot pasangan 418/572. Setelah respons baru masuk, Owner dapat menyetujui alokasi berikutnya; undangan lama yang belum selesai dapat melanjutkan.

## Draf Gemini dan draf lokal

| Konfigurasi / hasil uji | Perilaku |
| --- | --- |
| `GEMINI_API_KEY` kosong | Susun draf memakai aturan lokal tanpa permintaan ke penyedia. |
| Key tersedia | Draf meminta JSON terstruktur dari Gemini, lalu memvalidasi atribut, asumsi, dan pertanyaan sebelum menyimpan. Model default `gemini-3.5-flash-lite`, dapat diganti melalui `GEMINI_MODEL`. |
| Gemini gagal, kuota habis, atau respons tidak valid | Pesan kegagalan ditampilkan. Pengguna dapat memilih **Gunakan draf lokal** untuk melanjutkan. |
| Verifikasi rilis 5 Desember 2026 | Satu permintaan live berhasil dengan `Gemini Live · gemini-3.5-flash-lite`, menghasilkan tiga atribut tervalidasi. Alur draf lokal, tinjauan, dan persetujuan juga lulus. |

Masukan yang dikirim ke Gemini hanya konsep, segmen, dan prioritas proyek untuk pembuatan brief. Harga, stok, batas bahan, dan komposisi tidak dikarang oleh model. Kegagalan provider dan format diuji dengan mock; keberhasilan live bergantung pada key, izin, model, dan kuota saat dijalankan.

## Skrining awal IFRA Category 4

Dataset default `data/ifra/category-4-official.json` adalah **subset dua standar**, ber-ID `IFRA-51-CAT4-r1`, dengan edisi referensi IFRA ke-51. Dataset ini bukan keseluruhan pustaka IFRA dan tidak menyatakan bahwa setiap formula memenuhi seluruh standar yang berlaku.

- **IFRA_STD_087 — Bergamot oil expressed**: metadata aturan mencantumkan batas dasar Category 4 0,40% w/w ketika kadar furokumarin tidak diketahui. Grade terkonsentrasi dan kombinasi fototoksik tetap memerlukan peninjauan. [Sumber standar Bergamot](https://d3t14p1xronwr0.cloudfront.net/docs/standards/IFRA_STD_087.pdf).
- **IFRA_STD_186 — Limonene**: metadata spesifikasi mencantumkan angka peroksida kurang dari 20 mmol/L dengan metode IFRA; membutuhkan bukti pemasok untuk bahan yang diperiksa. [Sumber standar Limonene](https://d3t14p1xronwr0.cloudfront.net/docs/standards/IFRA_STD_186.pdf).

Rujukan utama: [IFRA Standards Library](https://ifrafragrance.org/standards-library), [dokumentasi standar](https://ifrafragrance.org/initiatives-positions/safe-use-fragrance-science/ifra-standards/ifra-standards-documentation), [Overview IFRA 51](https://d3t14p1xronwr0.cloudfront.net/docs/Standards-Documentation/ifra-51st-amendment-ifra-standards-overview.xlsx), dan [Annex kontribusi sumber lain](https://d3t14p1xronwr0.cloudfront.net/docs/Standards-Documentation/ifra-51st-amendment-annex-on-contributions-from-other-sources.xlsx). Repo menyertakan JSON aturan terkurasi dan data uji buatan sendiri; dokumen PDF/ZIP penerbit dirujuk melalui URL, tidak disalin ke rilis ini.

### Identitas, perhitungan, dan hasil

Pemetaan bahan membutuhkan identitas dan grade, CAS jika relevan, bukti pemasok/Annex, versi aturan yang ditinjau, dan komponen beserta kadarnya. Nama dagang seperti Akor bergamot tidak membuktikan identitas Bergamot oil expressed. **Belum ada pemetaan pemasok terverifikasi untuk lima bahan demo sintetis.**

Perhitungan memakai basis massa produk akhir atau konsentrat dengan rasio pengenceran. Kontribusi komponen dari semua bahan dijumlahkan sebelum dibandingkan terhadap batas, tanpa pembulatan untuk keputusan batas. Data `ACTIVE` memerlukan `activePct`; `AS_SUPPLIED` memakai kadar pada bahan pasokan.

- **PASS**: lolos pemeriksaan terhadap subset aturan dan bukti yang dimuat; bukan sertifikat keamanan atau kepatuhan keseluruhan.
- **REVIEW / Perlu ditinjau**: identitas, kadar, spesifikasi, basis, atau cakupan bukti belum lengkap. Lengkapi pemetaan lalu periksa ulang. Hasil ini tidak otomatis berubah menjadi PASS.
- **REJECT**: pelanggaran yang dapat dihitung menahan kelanjutan formula, termasuk dalam mode demo.

Setiap pemeriksaan menyimpan versi ruleset, kategori, rincian kontribusi, sumber, serta alasan per versi formula. Impor versi yang sama dengan isi identik aman; perubahan isi memerlukan ID ruleset baru. Hasil lama tetap terikat pada bukti dan versi saat diperiksa.

```sh
npm run ifra:import
# Opsional: aturan dan pemetaan yang sudah ditinjau sendiri
npm run ifra:import -- aturan.json pemetaan.json
```

Pemetaan adalah array `{workspaceId, materialId, profile}` sesuai `materialProfileSchema` di `src/lib/ifra.ts`. Sertakan hanya sumber/pemetaan yang boleh dibagikan; dokumen pemasok privat disimpan di luar repo.

### Demo dan tes sintetis

`data/ifra/category-4-simulation.json` ber-ID `SIM-CAT4-r1` berisi pembatasan, larangan, dan spesifikasi fiktif untuk pengujian. Dataset ini hanya dapat digunakan pada workspace demo dengan bukti berlabel SIMULASI. Data resmi dan sintetis tidak boleh dicampur.

Untuk demo UI dengan data belum lengkap, `IFRA_DEMO_ALLOW_REVIEW=true` hanya berlaku jika workspace adalah demo dan `DEMO_MODE=true`. Status tetap REVIEW, tindakan kelanjutan dicatat beserta pelaku/waktu, dan layar menampilkan penjelasan simulasi. Default rilis adalah **false**. Pengaturan ini hanya untuk simulasi, bukan produksi atau uji fisik bahan yang belum dinilai.

## Model dan batas hasil

Komposisi menggunakan basis points dengan total 10.000 yang juga dijaga oleh constraint database. Biaya menghitung bahan per botol/batch, belum mencakup botol atau operasional. Harga, batch, dan brief disimpan per versi sehingga riwayat tidak mengikuti perubahan katalog berikutnya.

Bradley–Terry memakai pilihan sampel dengan bobot setengah untuk seri; tidak bisa menilai dikeluarkan dari model preferensi namun tetap dicatat. Saran alokasi mempertimbangkan ketidakpastian, cakupan pasangan, kuota, dan alokasi yang sudah dijadwalkan. Keputusan tetap membutuhkan persetujuan Owner dan ditolak jika bukti berubah sejak saran disimpan.

## Pengujian

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

Tes integrasi hanya menerima server lokal dan database terpisah dengan penanda `_qa` atau `_qa_...` pada namanya. Siapkan checkout/konfigurasi QA terpisah, jalankan migrasi dan seed pada database kosong tersebut, serta samakan `DATABASE_URL`, `BETTER_AUTH_URL`, dan `DEMO_PASSWORD` pada server dan tes. Jangan gunakan database pekerjaan harian untuk tes.

Untuk alur IFRA lengkap pada QA, impor dataset sintetis dan atur `IFRA_RULESET_VERSION=SIM-CAT4-r1` pada **server dan tes**:

```sh
npm run ifra:import -- data/ifra/category-4-simulation.json
# Terminal server, konfigurasi QA
IFRA_RULESET_VERSION=SIM-CAT4-r1 npm start
# Terminal tes, konfigurasi QA yang sama
npm run test:foundation
npm run test:brief
npm run test:tester
IFRA_RULESET_VERSION=SIM-CAT4-r1 npm run test:e2e
# Opsional satu permintaan Gemini live, bila key tersedia
BASSNIFF_E2E_GEMINI=1 IFRA_RULESET_VERSION=SIM-CAT4-r1 npm run test:e2e
```

Verifikasi rilis mencakup instalasi `npm ci`, migrasi fresh, seed ulang, upgrade dari fondasi `62a6cfc`, login/registrasi dan isolasi workspace, jawaban/pemulihan brief, eksplorasi dan optimasi GP/EI, REVIEW/REJECT/PASS IFRA sintetis, peracikan dan stok, versi formula, undangan, respons panel, perubahan Bradley–Terry, serta persetujuan alokasi adaptif. Upgrade diuji dengan konsep, batch, katalog, dan kredensial fondasi yang telah disunting; data tersebut tetap utuh.

Pada verifikasi ini `npm ci` melaporkan **0 kerentanan dependency**. `.env`, secret, token undangan/sesi, database lokal, hasil build, dan artefak pengujian tidak termasuk file rilis.

## Market Intelligence dan Instagram Studio

Kedua menu hanya tersedia untuk Brand Owner. Market Intelligence menampilkan Tren Pencarian Parfum dari impor Google Trends, Tren Pasar dari artikel, serta ulasan video, dan dapat dibuka tanpa proyek. Grafik garis memakai tanggal publikasi harian dalam WIB: jumlah artikel per produk dan jumlah produk yang dibahas per note terverifikasi. Klik nama di legenda untuk melihat sumber atau buka tabel data harian. Data draf, gambar, dan akun Instagram dibatasi ke workspace pada server.

### Impor Google Trends: kueri dan topik

1. Buka Google Trends Explore, pilih kata kunci awal, wilayah, dan periode. Pada panel pencarian terkait, ekspor **Paling Dicari/Top Queries** dan **Sedang Naik/Rising Queries** melalui Download CSV. Ekspor Top/Rising Topics juga didukung sebagai jenis entri terpisah. [Panduan ekspor resmi](https://support.google.com/trends/answer/4365538).
2. Masuk sebagai Brand Owner → Market Intelligence → **Tren Pencarian Parfum → Impor CSV Google Trends**. Proyek belum diperlukan. Pilih sampai 10 file CSV (maksimal 1 MB dan 500 baris per file). Buka preview setiap file.
3. Konfirmasi kata kunci awal, wilayah, rentang tanggal/jam dalam WIB, periode **24 jam** atau **7 hari**, jenis daftar, serta tautan HTTPS `trends.google.com`. CSV biasanya tidak mencantumkan kata kunci awal/tautan sumber; nama file hanya menjadi saran wilayah dan rentang waktu. Centang konfirmasi lalu **Simpan impor**.
4. Pilih tab **Paling Dicari** atau **Sedang Naik**, jenis **Kueri pencarian** atau **Topik Google**, periode, dan hasil impor. Setiap impor menampilkan peringkat asli, metadata, waktu **Diimpor** dalam WIB dan kredit **Sumber: Google Trends**. Ini snapshot impor manual, tidak diperbarui worker 60 menit.
5. Klik **Pakai sebagai ide proyek** pada baris pilihan. Form proyek R&D terisi kueri, sumber, dan alasan pemilihan untuk ditinjau. Isi profil aroma usulan bila belum ada notes terverifikasi, lalu buat proyek melalui alur yang sudah ada. Brief dan kandidat tetap memerlukan peninjauan seperti biasa.

Format asli tiga kolom `query/topic,search interest,increase percent` didukung, termasuk header Indonesia, BOM/CRLF, pemisah koma/titik koma/tab, kutipan CSV, persentase ribuan `3.950%` atau `3,950%`, angka desimal, nilai negatif, serta label Breakout/Melejit. Nilai mentah tetap disimpan dan ditampilkan; kosong tampil **—**. Breakout tidak diubah menjadi angka buatan. Baris rusak terlihat bersama alasan dan tidak masuk daftar aktif; baris valid dapat disimpan setelah Owner meninjau preview.

Impor disimpan per workspace, tanpa ketergantungan proyek. Hash file dan konteks (kata kunci, wilayah, rentang, daftar, jenis entri) mencegah impor ulang/paralel menduplikasi data. Periode 24 jam dan 7 hari tetap dataset terpisah. Preview ditandatangani, terikat user/workspace/file dan berlaku 30 menit. Data mentah tidak dicetak ke log. Migrasi tambahan: `20261205000008_google_trends_import`; jalankan `npm run db:migrate` dan `npx prisma generate`, lalu restart server.

Kueri diberi petunjuk kebutuhan pembeli, merek/harga, atau varian jika dapat dikenali; petunjuk ini bukan verifikasi produk. Kecocokan menuntut identitas katalog (merek, nama, varian). **Notes yang Sering Muncul · Google Trends** hanya menghitung produk cocok dengan notes terverifikasi, satu produk sekali; indeks/persentase pencarian tidak ditambahkan ke artikel GNews atau views YouTube. Topik seperti “Mykonos (Island in Greece)”, “Oud (Instruments)”, dan tanaman/bahan pangan tidak otomatis menjadi merek/notes parfum. Status terpisah menjelaskan produk belum cocok atau notes belum terverifikasi.

Sumber aktif worker/manual kini hanya **GNews dan YouTube**. Adapter, kartu, hasil, konfigurasi contoh dan fixture integrasi TikTok dihapus. Nilai enum, migrasi lama, dan data historisnya tetap dipertahankan; hasil historis tersebut dikecualikan dari query aktif dan pembersihan cache worker. Konfigurasi GNews/YouTube dan jadwalnya tetap sama.

Tes: `npm test` memeriksa parser/format, persentase, Breakout dan baris tidak valid. `npm run test:trends` memakai `.env.studio-qa` dan database berakhiran `_qa...` untuk konfirmasi preview, duplikasi/paralel, 24 jam/7 hari, isolasi Owner/workspace, pencocokan produk/notes, pelestarian data historis, serta interval/kuota provider.

### Menjalankan worker lokal

```sh
npm run db:migrate
npm run market:worker
```

Jalankan worker di terminal terpisah dari `npm run dev` atau `npm start`, memakai `DATABASE_URL` yang sama. Worker menyegarkan sumber yang jatuh tempo saat startup dan mengulang dengan interval `MARKET_REFRESH_MINUTES` (default 60), meskipun dashboard ditutup. Jalankan `npm run market:worker -- --once` untuk memproses pekerjaan yang jatuh tempo lalu keluar. Permintaan manual memakai lease PostgreSQL yang sama, batas `MARKET_MANUAL_MINUTES` (default 15) dan backoff kuota. Jika proses berhenti, worker lain dapat mengambil lease yang sudah kedaluwarsa. Dashboard membaca ulang hasil setiap delapan detik.

- **GNews**. Isi `GNEWS_API_KEY` dan set `GNEWS_METADATA_ALLOWED=true` hanya bila paket Anda memperbolehkan penyimpanan metadata dan tampilan tautan. Satu kueri tetap per refresh meminta paling banyak 10 hasil berbahasa Indonesia. Bassniff hanya menyimpan judul, penerbit, URL kanonis dan tanggal, tanpa teks lengkap atau gambar. Cache maksimum 30 hari. Jika paket mengizinkan penyimpanan dengan durasi lebih pendek, atur `GNEWS_RETENTION_HOURS` sesuai paket. [Search API](https://docs.gnews.io/endpoints/search-endpoint) · [Ketentuan GNews](https://gnews.io/legal/terms-of-service)
- Untuk **demo lokal dengan GNews Free**, isi `GNEWS_PLAN=free`. Artikel live memiliki jeda **12 jam**; server membatasi `to` ke 12 jam lalu dan UI menampilkan keterangannya. Free menyediakan 100 request per hari; satu refresh otomatis per 60 menit memakai sekitar 24 request GNews per hari, di luar refresh manual/penggunaan lain. Izin metadata tetap harus dikonfirmasi sebelum mengaktifkan `GNEWS_METADATA_ALLOWED`. `GNEWS_RETENTION_HOURS` menerima 1–720 jam; pengurangan retensi langsung membatasi data yang ditampilkan dan worker membersihkan cache yang terlalu lama. Free digunakan untuk evaluasi/demo nonkomersial. [Ketersediaan artikel](https://docs.gnews.io/article-availability) · [Paket dan batas](https://gnews.io/pricing)
- **YouTube**. Isi `YOUTUBE_API_KEY` setelah mengaktifkan YouTube Data API v3. Worker memakai satu kueri pencarian per refresh dan mengambil metadata serta views per video dari `videos.list`. Cache data publik maksimum 30 hari. Jumlah views ditampilkan pada video individual dan tidak digabung dengan artikel. [Search API](https://developers.google.com/youtube/data/reference/rest/v3/search/list) · [Kebijakan YouTube](https://developers.google.com/youtube/terms/developer-policies)
- Sumber aktif GNews dan YouTube berjalan independen. Kartu sumber membedakan konfigurasi kosong, penolakan akses (termasuk API v3 belum aktif/pembatasan key), kuota, serta **Terhubung · Belum ada hasil cocok**. Jumlah cache, hasil dalam periode/filter, hasil cocok, waktu berhasil dan jadwal berikutnya ditampilkan tanpa kredensial. Worker `--once` hanya menjalankan pekerjaan jatuh tempo; tombol manual tetap menaati interval 15 menit dan backoff kuota. Worker reguler memeriksa jadwal setiap 15 detik, tetapi memanggil API hanya ketika jatuh tempo.
- **Ulasan YouTube publik** dapat dibuka dari daftar produk videonya meskipun tidak ada artikel GNews. `videos.list` memeriksa status publik dan menyimpan views per video. Grafik artikel dan notes tetap hanya berasal dari artikel yang cocok serta notes terverifikasi. Pencarian API mencakup 14 hari terakhir; filter 30 hari juga memakai cache yang sudah terkumpul. Katalog live awal memuat empat identitas produk HMNS; judul umum industri parfum atau produk di luar katalog tidak dihitung. Referensi terverifikasi milik workspace dapat memperluas pencocokan.
- Grafik garis pada **Data live** tetap tampil ketika belum ada artikel/notes cocok: garis nol putus-putus diberi penjelasan, tanpa menambahkan produk atau data simulasi. Grafik YouTube terpisah menghitung video publik cocok per tanggal publikasi WIB; ini bukan grafik riwayat views. Klik legenda untuk membuka bukti dan views per video.
- Daftar pencocokan awal memakai produk terdokumentasi di [Katalog HMNS](https://hmnsperfume.com/id/pages/catalog-hmns-2) dan [halaman ORGSM](https://hmnsperfume.com/products/orgsm). Referensi yang dimasukkan Owner memperkaya workspace tersebut saja. Pencocokan menuntut merek, nama/alias, dan varian yang diketahui. Judul sindikasi yang sama, URL kanonis, dan artikel di luar periode disaring. Sumber, tanggal publikasi, dan waktu pengambilan memiliki makna berbeda. Jangkauan terbatas pada hasil API dan cakupan produk terverifikasi. Tidak ada pengambilan otomatis melalui Gemini Grounding.

### Mendemokan tren, proyek, dan Studio

1. Login sebagai Brand Owner, buka **Market Intelligence** untuk melihat Tren Pasar. Gunakan **Data simulasi** pada workspace demo untuk grafik yang sudah terisi. Klik nama produk atau notes pada legenda grafik garis. Ubah filter periode, keluarga, atau penerbit. Untuk membandingkan, pilih **Data live** dan lihat status masing-masing sumber. Akun baru yang tanpa proyek juga dapat membuka Tren Pasar.
2. Dari detail produk, klik **Pakai ide ini untuk proyek baru**. Tinjau konsep, segmen dan profil usulan sebelum menyimpan. Hasilnya merupakan draf brief R&D. Palet boleh disiapkan setelah proyek dibuat melalui jalur ide pasar. Proses pemeriksaan brief dan IFRA tetap berlaku.
3. Buka **Buat Konten Instagram** dari detail versi formula di R&D. Nama versi, inspirasi brief, audiens, dan profil aroma dari snapshot brief yang disetujui mengisi form. Konfirmasi profil, tinjau nama, segmen dan tone; positioning digunakan hanya jika dipilih. Isi klaim yang sudah terdokumentasi. Pilih foto botol jika ada. Tekan **Buat caption**. Mode awal menggunakan provider live; **Simulasi lokal** harus dipilih secara eksplisit pada workspace demo. Brief disimpan sebelum panggilan Gemini sehingga kegagalan provider tidak membuang draf.
4. Gunakan **Edit → Simpan caption**, lalu **Salin caption**. **Buat ulang caption** atau **Buat draf lokal** meminta konfirmasi sebelum mengganti caption yang sudah tersimpan. Kegagalan Gemini menampilkan masalah dan menyediakan draf lokal berlabel; tidak ada penggantian otomatis. Konflik revisi menahan penyimpanan teks lama agar tidak menimpa edit yang lebih baru.
5. Tekan **Buat gambar** secara terpisah. Preview tanpa foto referensi berlabel **Ilustrasi konsep**. Gunakan **Buat ulang gambar**, **Unggah gambar**, atau **Jadikan foto referensi**. Foto asli disimpan privat; salinan JPEG dengan kedua sisi di bawah 512 piksel dikirim sebagai `input_image_0`. Kegagalan gambar mempertahankan caption dan gambar sebelumnya. **Unduh gambar** mengekspor JPEG 1080 × 1350 dengan crop proporsional, tanpa peregangan.
6. Koneksi dan publikasi Instagram dapat disiapkan nanti. Sambil menunggu, gunakan **Unduh gambar + Salin caption**. Untuk QA saja, buka pengaturan opsional dan klik **Hubungkan simulasi → Setujui draf → Publikasikan simulasi**. Pilih respons ditolak atau timeout untuk menguji retry dan **Cek status publikasi**. Akun, container, dan permalink pada mode ini fiktif.

### Caption Gemini dan gambar Cloudflare

Isi `GEMINI_API_KEY` dan `GEMINI_MODEL` di `.env` lokal, lalu restart server. Model teks default dan konfigurasi yang diuji adalah `gemini-3.5-flash-lite`. Caption Bahasa Indonesia terdiri dari pembuka, cerita parfum, gambaran aroma, CTA, dan hashtag. Payload Gemini dibatasi pada nama, inspirasi, profil aroma yang dikonfirmasi, audiens, tone dan positioning terpilih. Klaim yang dicatat Owner ditambahkan server; kredensial, foto, takaran, catatan internal dan formula tidak dikirim ke Gemini. Respons divalidasi sebelum caption disimpan. [Troubleshooting Gemini](https://aistudio.google.com/docs/troubleshooting)

Gambar memakai Workers AI REST dari backend, model tetap `@cf/black-forest-labs/flux-2-klein-9b`, bukan Gemini Image. `GEMINI_IMAGE_MODEL` tidak dibaca lagi. Isi `CLOUDFLARE_ACCOUNT_ID` dan `CLOUDFLARE_API_TOKEN`. Temukan keduanya di **Cloudflare Dashboard → Workers AI → Use REST API**: **Get Account ID** dan **Create a Workers AI API Token**. Token membutuhkan **Workers AI Read + Edit** untuk akun tersebut. Jangan masukkan nilai asli ke `.env.example` atau browser. [Panduan REST resmi](https://developers.cloudflare.com/workers-ai/get-started/rest-api/)

Permintaan menggunakan multipart `FormData` dan Bearer token, termasuk saat hanya memakai prompt. Model diminta menghasilkan 1024 × 1280 (4:5), kemudian server mengekspor JPEG 1080 × 1350. Foto JPEG/PNG/WebP dibatasi 12 MB, 24 megapiksel, satu frame. Foto asli tetap privat dalam database workspace; salinan berukuran maksimal 508 × 508 tanpa pembesaran digunakan untuk referensi. Hasil Base64 divalidasi secara ketat dan didekode sebagai gambar sebelum disimpan. Pesan kesalahan membedakan konfigurasi kurang, autentikasi ditolak, kuota/kredit, gangguan sementara, dan respons tanpa gambar. Log server hanya memuat operasi dan kode aman, tanpa token, foto atau Base64. [Model](https://developers.cloudflare.com/workers-ai/models/flux-2-klein-9b/) · [Format multipart dan batas referensi](https://developers.cloudflare.com/changelog/post/2026-01-28-flux-2-klein-9b-workers-ai/)

Migrasi tambahan `20261205000007_studio_providers` mempertahankan caption, gambar dan referensi lama, menambah status/revisi caption, asal provider gambar, penyimpanan foto asli, dan pengikatan sesi OAuth. Jalankan `npm run db:migrate` dan mulai ulang server setelah memperbarui Prisma Client dengan `npx prisma generate`.

Verifikasi lokal 5 Desember 2026: satu caption live **Gemini Live · gemini-3.5-flash-lite** berhasil disimpan dan satu permintaan **Cloudflare FLUX.2 [klein] 9B** berhasil menjadi JPEG 1080 × 1350 memakai brief sintetis. Pengujian ini tidak menghubungkan atau memublikasikan apa pun ke Instagram nyata. Hasil provider bergantung pada izin dan kuota saat dijalankan.

### Konfigurasi Meta untuk penggunaan live di luar demo lokal

- Tahap ini ditunda sampai akun/link Instagram dan hosting siap. Buka **Meta App Dashboard → Instagram → API setup with Instagram login → Set up Instagram business login → Business login settings** untuk menemukan **Instagram App ID** dan **Instagram App Secret**, lalu isi `INSTAGRAM_APP_ID` dan `INSTAGRAM_APP_SECRET` pada server. Gunakan akun profesional dan versi API dalam `INSTAGRAM_GRAPH_VERSION`. Izin yang diminta adalah `instagram_business_basic` dan `instagram_business_content_publish`; status koneksi dan izin ditampilkan sebelum publikasi. Akses lanjutan atau peninjauan Meta dapat diperlukan.
- Callback persis adalah nilai `INSTAGRAM_REDIRECT_URI`, dengan pola **`https://<domain-aplikasi>/api/instagram/callback`**, tanpa query, fragment atau trailing slash. Daftarkan nilai identik di pengaturan redirect URI Meta. Domain nyata belum ditentukan; jangan mendaftarkan placeholder. `BETTER_AUTH_URL` harus sesuai origin aplikasi dan sesi Owner. Tidak ada tunnel localhost pada QA ini. OAuth state sekali pakai berlaku 10 menit dan terikat pada sesi login Owner, user dan workspace; pertukaran kode hanya dilakukan backend.
- Buat `INSTAGRAM_TOKEN_KEY` dengan `node -e 'console.log(require("node:crypto").randomBytes(32).toString("base64"))'`. Simpan **32 byte acak dalam Base64 kanonis** (44 karakter termasuk `=`) di environment backend, terpisah dari `BETTER_AUTH_SECRET`. Jangan mengganti kunci pada instalasi yang sudah menyimpan token tanpa rencana migrasi. Token berumur panjang dienkripsi AES-256-GCM dengan konteks workspace; setelah kedaluwarsa, hubungkan ulang akun.
- Penyimpanan gambar saat ini adalah database privat, bukan bucket publik. Isi `INSTAGRAM_PUBLIC_MEDIA_BASE` dengan origin HTTPS aplikasi/storage gateway yang benar-benar merutekan `/api/instagram/media/...` ke handler Bassniff dan dapat diakses Meta tanpa cookie/login. Handler hanya melayani JPEG terpilih untuk upaya publikasi, dengan URL bertanda tangan, terikat revisi gambar, berlaku 30 menit. Mengisi nama domain saja tidak menyediakan hosting/storage. Jika basis HTTPS belum siap, publikasi ditahan dan unduh/salin tetap tersedia. Jangan menjadikan seluruh galeri atau foto referensi publik.
- Biarkan `INSTAGRAM_ALLOW_PUBLISH=false` untuk QA. Aktifkan hanya ketika benar-benar siap menerbitkan pada akun profesional yang dituju. Saat Meta gagal merespons setelah publish, Bassniff menyimpan status belum diketahui dan memeriksa container sebelum tindakan lain. Apabila Meta hanya mengonfirmasi status PUBLISHED dan ID postingan tidak kembali, ID dan permalink tetap kosong. [Business Login resmi](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/business-login) · [Metadata dan publikasi resmi](https://developers.facebook.com/documentation/instagram-platform/content-publishing)

### Tes lokal modul baru

Jalankan `npm test` untuk unit test pencocokan, deduplikasi, penyebut notes dan validasi CSV. Untuk pengujian integrasi siapkan database terpisah bernama dengan sufiks `_qa` atau `_qa_...` menggunakan migrasi, seed dan pengaturan demo. Jalankan server dengan `BETTER_AUTH_URL` yang sama pada proses server dan tes.

Salin `.env.example` ke `.env.studio-qa` yang diabaikan Git, isi database QA terpisah dan secret sesi acak serta `DEMO_PASSWORD` minimal 10 karakter. Jangan menyalin data privat. Set `BETTER_AUTH_URL=http://127.0.0.1:3104`, `BASSNIFF_DIST_DIR=.next/studio-qa`, `DEMO_MODE=true`, dan `INSTAGRAM_ALLOW_PUBLISH=false`. Isi provider hanya jika akan menguji live; Meta App ID/Secret/media HTTPS boleh kosong. Buat database QA terlebih dahulu memakai PostgreSQL lokal, lalu:

```sh
node --env-file=.env.studio-qa node_modules/prisma/build/index.js migrate deploy
node --env-file=.env.studio-qa --import tsx prisma/seed.ts
# Jalankan di terminal tersendiri; child process mewarisi env tanpa meneruskan flag --env-file ke Next.
node --env-file=.env.studio-qa --input-type=module -e 'import {spawn} from "node:child_process"; const p=spawn(process.execPath,["node_modules/next/dist/bin/next","dev","--hostname","127.0.0.1","--port","3104"],{env:process.env,stdio:"inherit"}); p.on("exit",code=>process.exit(code??1));'
npm test
npm run test:studio:qa
# Opsional: tepat satu caption Gemini dan satu gambar Cloudflare, brief sintetis.
TEST_STUDIO_LIVE=1 npm run test:studio:live
npm run lint
npm run typecheck
npm run build
```

Tes provider memeriksa allowlist pemasaran, multipart, batas foto, Base64, dan kategori kesalahan. Integrasi menguji fallback eksplisit, edit yang menang atas respons lama, konflik revisi, kegagalan regenerasi, foto asli, isolasi workspace/peran, OAuth state beda sesi/workspace dan sekali pakai, serta enkripsi token. Meta memakai mock/simulasi untuk izin kurang, klik ganda, respons ditolak, timeout dan rekonsiliasi; tidak ada publikasi nyata. Suite `test:studio` lama tetap tersedia untuk QA yang sudah dimuat lewat `.env`. `TEST_GEMINI_TEXT` pada suite lama khusus analisis positioning; gunakan `test:studio:live` untuk caption/gambar baru. Tetap jalankan tes regresi R&D/Tester.


Arsip unduhan IFRA tetap lokal dan diabaikan Git. `data/ifra/reference/manifest.json` mencatat URL/hash sumber; jalankan `python3 scripts/archive-ifra.py` jika memerlukan salinan referensi lokal. Mesin skrining tetap membaca JSON aturan terkurasi.

### Verifikasi checkout pembaruan lengkap

Checkout gabungan dari `305cbbd` diuji dengan instalasi `npm ci` (0 kerentanan), delapan migrasi pada database QA kosong, seed dua kali, worker `--once`, lint, type check, build produksi, serta 30 tes unit/integrasi: model, IFRA, pasar, provider, login dan izin, brief, Tester, Studio/Meta simulasi, dan alur penuh R&D sampai hasil panel. Password demo berasal dari environment; seed dan pengaman dependency rilis sebelumnya dipertahankan. Publikasi Instagram nyata tetap nonaktif. Dua label Studio terbaru adalah **Hasil Akan Muncul di sini** dan **Pilih foto referensi**.

### Verifikasi pembaruan Market Intelligence

Pembaruan Google Trends dan data live diuji dengan migrasi tambahan pada database QA, 21 tes unit dan 8 tes integrasi (impor/isolasi workspace, worker, Market/Studio, dan Tester), lint, type check, serta build produksi. Sepuluh ekspor CSV asli dibaca lokal: 253 baris valid dan 0 baris tidak valid. Uji browser meliputi Owner tanpa proyek, preview/konfirmasi, Breakout, baris tidak valid, impor 7 hari, ide ke proyek R&D, serta tampilan 320/390/1440 piksel. Pengujian provider memakai simulasi terkontrol; tidak memanggil ulang layanan live atau memublikasikan Instagram. File CSV pengguna, hasil impor, kredensial, dan database tetap lokal.

## Deployment publik

Panduan demo gratis **Vercel + Supabase PostgreSQL + GitHub Actions**, nama env, migrasi, batas unggahan, dan verifikasi undangan publik tersedia di [docs/deployment.md](docs/deployment.md). Workflow refresh berjalan setiap jam pada menit 17 dan dapat dipicu manual. Konfigurasi provider dan data lokal tidak ikut dipublikasikan.
