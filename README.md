# Bassniff

Bassniff membantu Brand Owner dan Perfumer mengembangkan parfum dari brief aroma, kandidat formula, dan evaluasi sensorik sampai keputusan berdasarkan uji buta panelis. Dikembangkan oleh **WONG GABUT BEBAS**.

## Rilis R&D dan uji buta — 5 Desember 2026, tahap 17.00 WIB

Rilis ini melanjutkan fondasi `62a6cfc` dengan:

- Proyek, palet bahan, harga, stok, ukuran batch, dan penugasan Perfumer.
- Draf brief Gemini atau aturan lokal, jawaban klarifikasi wajib, koreksi dan pemulihan versi, tinjauan Perfumer, serta persetujuan Owner.
- Kandidat dan revisi formula; eksplorasi awal, Gaussian Process, dan Expected Improvement setelah tersedia evaluasi yang memadai.
- Skrining awal IFRA Category 4 dengan versi aturan dan salinan perhitungan pada setiap pemeriksaan formula.
- Undangan Tester, kode botol, urutan penyajian acak yang tersimpan, pilihan panelis, hasil Bradley–Terry, serta saran dan persetujuan alokasi adaptif.
- Migrasi, seed sintetis, dan tes model, IFRA, akses, brief, serta pengujian buta.

**Market Intelligence, worker refresh, Instagram Studio, dan integrasi/perbaikan Instagram disimpan untuk tahap 20.00; fitur tersebut belum tersedia dalam checkout ini.**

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

Buka [http://127.0.0.1:3100/login](http://127.0.0.1:3100/login). Akun demo adalah `owner@bassniff.test`, `perfumer@bassniff.test`, dan akun pembanding `external@bassniff.test`. Gunakan **DEMO_PASSWORD dari .env lokal**. Tombol akun staf pada halaman masuk hanya mengisi email. Password, API key, dan token tidak disertakan dalam repo.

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
2. Cium sampel sesuai urutan. Pilih sampel pertama, kedua, **Seri**, atau **Tidak bisa menilai**, lalu kirim. Seri tetap melanjutkan hingga semua perbandingan yang dijadwalkan selesai.
3. Mengirim Tidak bisa menilai menghentikan undangan tersebut. Pesan menjelaskan bahwa Tester tidak memenuhi kualifikasi untuk melanjutkan sesi karena pilihan itu; status berhenti tetap berlaku setelah muat ulang. Respons disimpan, sedangkan reservasi lain yang belum dijawab tidak menahan kuota.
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
