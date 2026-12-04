# Desain — Inti Belajar: Swamedikasi Berbasis Anamnesis, Golongan Obat, Buku Referensi, Evaluasi Akhir Hari

_2026-12-04 · Proyek 2 dari urutan di `AUDIT_2026-12.md` bagian D · Ukuran: proyek · Status: menunggu persetujuan (pertanyaan pembangun sudah dijawab)_

## Tujuan & alasan

Game ini dipakai untuk **belajar farmasi**, khususnya untuk memberi **gambaran seperti apa kerja di apotek**. Pengguna adalah mahasiswa farmasi semester 7 sekaligus peninjau akhir isi farmasi.

Saat ini pelayanan obat bebas hanya berupa pencocokan: keluhan dicocokkan dengan daftar produk (`SYMPTOM_PRODUCTS`). Tombol "Tanyakan detail" selalu menjawab dengan kalimat tetap, dan umur, kehamilan, penyakit penyerta, alergi, serta obat lain tidak berpengaruh (`AUDIT_2026-12.md` P-2). Produk belum punya golongan (P-8).

**Hasil yang diharapkan:** setiap pasien swamedikasi menjadi kasus kecil seperti di apotek sungguhan. Apoteker bertanya dulu, lalu memutuskan (beri obat, rujuk, atau tolak), lalu memberi informasi obat. Di akhir hari "preseptor" membahas setiap kasus dan menjelaskan alasannya, dengan rujukan ke buku referensi di dalam game.

### Sasaran
1. **Swamedikasi berbasis anamnesis** (gaya WWHAM/ASMETHOD) dengan profil pasien tersembunyi dan *red flag*.
2. **Golongan obat** pada semua produk, beserta logo, dan aturannya ditegakkan saat pelayanan tanpa resep.
3. **Perluasan konten gelombang 1** (lihat "Cakupan konten").
4. **Buku referensi** di dalam game: monografi per obat dan halaman panduan.
5. **Evaluasi akhir hari**: pembahasan per kasus bernada mentor.
6. **Dokumen tinjauan** yang dibuat otomatis dari data game, sehingga isi yang ditinjau pengguna sama persis dengan isi game.

### Bukan sasaran (proyek lain)
- Skrining resep farmasetik dan klinis (dosis anak, interaksi pada resep), resep tulisan tangan, serta perluasan templat resep → Proyek 3 (GP2).
- Dunia lebih luas, pesan-antar online, kunjungan rumah → Proyek 3 bagian D.
- Grafis, termasuk kemasan v2 dengan logo golongan di model 3D. Logo golongan di proyek ini hanya tampil di UI.
- Rapor kompetensi lintas hari, latihan OSCE/UKAI, editor kasus → Proyek 5.
- Ngobrol bebas dengan AI sebagai inti anamnesis. AI hanya boleh memperhalus kalimat seperti sekarang, bukan menentukan isi jawaban.

### Hal yang membuat proyek ini gagal walau "jalan"
- Isi farmasi yang keliru tampil seolah fakta. Semua isi baru berstatus **draf** dan diberi tanda di UI sampai ditinjau pengguna.
- Kasus yang janggal secara klinis, misalnya kombinasi profil acak yang tidak masuk akal.
- Pelayanan obat bebas menjadi jauh lebih lama atau bertele-tele. Satu kasus wajar selesai dalam ±1–2 menit nyata.
- Pertanyaan yang tidak relevan dihukum keras. Bertanya "terlalu banyak" hanya membuang waktu atau kesabaran, tidak dianggap salah.
- Simpanan lama rusak atau tidak bisa dimuat.

## Rujukan isi
Draf isi farmasi mengacu ke **ISO (Informasi Spesialite Obat Indonesia), MIMS, dan DOEN**, yaitu rujukan yang dipakai pengguna di kampus dan PKPA. Untuk regulasi golongan obat, OWA, OOT, dan prekursor, draf mengacu ke peraturan Menkes/BPOM yang relevan. Setiap entri punya kolom `rujukan` (mis. "ISO/MIMS", "DOEN", "Permenkes OWA No. 1") yang dicek pengguna saat meninjau.

## Pendekatan

| # | Pendekatan | Untung/rugi | Keputusan |
|---|---|---|---|
| 1 | Kasus ditulis satu per satu secara utuh | Paling mudah ditinjau, tetapi variasinya hanya sebanyak kasus yang ditulis sehingga cepat berulang | Ditolak |
| 2 | Mesin aturan: obat diberi tanda, profil pasien diacak, jawaban benar dihitung otomatis | Variasi banyak dari sedikit data, tetapi bisa menghasilkan kasus janggal, sulit ditinjau, dan penjelasannya generik. Bertentangan dengan tujuan "gambaran kerja nyata". | Ditolak |
| 3 | **Gabungan:** tiap keluhan punya beberapa **varian** yang ditulis tangan (keputusan, obat yang boleh, informasi wajib, penjelasan). Hanya hal netral yang diacak (nama, umur dalam rentang, gaya kalimat). Monografi obat dipakai bersama oleh buku referensi dan evaluasi. | Variasi cukup, isi terkendali dan bisa ditinjau per varian. Struktur data sedikit lebih rumit. | **Dipilih pengguna** |

Cara bertanya juga sudah dipilih pengguna: **A — memilih pertanyaan sendiri dari daftar**, setiap pertanyaan berbiaya kecil. Formulir berurutan (B) dan obrolan AI (C) ditolak.

## Desain

### 1. Data

**a. Golongan obat (di `Medicine`)**
- Field baru `golongan`: `'bebas' | 'bebas-terbatas' | 'keras' | 'psikotropika' | 'narkotika'`. Bahan racik dan alat kesehatan memakai `'non-obat'`.
- Field opsional:
  - `owa?: { daftar: string; maksJumlah: number; satuan: string }`: obat keras yang boleh diserahkan tanpa resep oleh apoteker, dengan batas jumlah;
  - `oot?: true`;
  - `prekursor?: true`;
  - `peringatan?: 'P1' | … | 'P6'` untuk obat bebas terbatas.
- **Penyerahan tidak diblokir sistem (keputusan pengguna).** Pemblokiran obat resep di `addSaleItem` (`src/domain/pos.ts`) dilepas untuk penjualan bebas: pemain *bisa* menyerahkan obat keras tanpa resep atau OWA melebihi batas, dan hal itu tercatat sebagai **pelanggaran**. Seperti di apotek sungguhan, yang menahan adalah pengetahuan apoteker, bukan mesin kasir. Pemilih produk menampilkan logo golongan dan tanda "perlu resep" sebagai informasi, bukan larangan. Alur resep tidak berubah.
- `prescriptionOnly` tetap ada demi kompatibilitas dan **diturunkan** dari golongan: keras tanpa OWA, psikotropika, dan narkotika → `true`. Satu fungsi murni menjadi satu-satunya sumber kebenaran.
- `dataStatus` diperluas: `'contoh-simulasi' | 'draf-tinjau' | 'ditinjau'`. Setiap isi baru berstatus `draf-tinjau`.

**b. Monografi (`src/data/monographs.ts`, baru)**, kunci = `medicineId`:
- `indikasi`
- `dosis` (dewasa; anak bila ada)
- `kontraindikasi`
- `perhatian` (hamil, menyusui, anak, lansia, penyakit tertentu)
- `efekSamping`
- `interaksi`
- `pio`: poin informasi untuk pasien, dengan id stabil karena dipakai sebagai pilihan konseling
- `penyimpanan`
- `rujukan`
- `status`

Tag terstruktur kecil (mis. `hindari: ['hamil', 'tukak-lambung', 'anak<12']`) hanya dipakai untuk **memeriksa konsistensi** varian kasus dan untuk menyusun kalimat "mengapa obat X tidak tepat". Tag ini tidak menentukan jawaban benar.

**c. Kasus swamedikasi (`src/data/otcCases.ts`, baru, menggantikan `SYMPTOM_PRODUCTS`)**
- **Keluhan:** `id`, `label`, kalimat-kalimat keluhan pembuka, `pioPengecoh[]` (pernyataan informasi yang **keliru** untuk keluhan ini, ditulis tangan dan ikut ditinjau, agar pengecoh tidak kebetulan benar), dan daftar varian.
- **Varian:**
  - `id`, `bobot`, rentang umur, jenis kelamin (opsional);
  - **jawaban per pertanyaan anamnesis**: semua pertanyaan punya jawaban, dan yang netral memakai jawaban bawaan;
  - `keputusan`: `'beri' | 'rujuk' | 'beri-dan-rujuk' | 'saran-nonobat'`. Contoh `beri-dan-rujuk`: oralit lalu segera ke dokter. Contoh `saran-nonobat`: istirahat/kompres tanpa produk;
  - `produk`: **kelompok wajib** (`string[][]`; dari tiap kelompok minimal satu produk, mis. diare = [[oralit]], luka = [[antiseptik], [plester, kasa]]) ditambah `opsional[]` (boleh ada, tidak wajib). Produk di luar kedua daftar dianggap tidak tepat;
  - `produkTidakTepat[]` beserta alasan singkat (opsional; selebihnya alasan diambil dari tag monografi);
  - `pertanyaanKunci[]`: pertanyaan yang wajib ditanyakan untuk sampai ke keputusan yang benar, mis. kehamilan pada varian ibu hamil;
  - `pioWajib`: per produk yang diserahkan, id poin informasi dari monografi produk itu (bawaan: semua poin bertanda `wajib` di monografi), ditambah `saranWajib[]` untuk saran non-obat varian (mis. "perbanyak minum", "ke dokter bila > 3 hari");
  - `penjelasan`, `rujukan`, `status`.
- **Contoh varian untuk "sakit kepala":** dewasa tanpa masalah · ibu hamil · riwayat maag · sedang minum obat pengencer darah · sakit kepala hebat mendadak dengan tensi tinggi (rujuk) · anak.

**d. Pertanyaan anamnesis (tetap, ±8)**
1. Untuk siapa obatnya?
2. Sudah berapa lama?
3. Gejala lain?
4. Sudah minum obat apa?
5. Sedang hamil/menyusui?
6. Punya penyakit lain?
7. Alergi obat?
8. Ada tanda bahaya? (pertanyaan *red flag* yang disesuaikan per keluhan, mis. "demam lebih dari 3 hari?", "BAB berdarah?")

**e. Permintaan produk berdasarkan nama** (±40% pasien obat bebas sekarang) tetap ada, dalam dua bentuk (keputusan pengguna: "sebagian saja"):
- **Kasus permintaan** (sebagian kecil, ±25% dari pasien yang menyebut nama): varian tulis tangan dengan struktur yang sama seperti varian keluhan, tetapi kalimat pembukanya meminta produk tertentu. Contoh: ibu hamil minta ibuprofen; orang yang minum obat lain minta antasida; minta amoksisilin tanpa resep (tolak, sarankan ke dokter); minta OWA melebihi batas; minta OOT dalam jumlah banyak.
- **Pembelian biasa** (sisanya): seperti sekarang, tanpa penilaian klinis; hanya aturan golongan yang dinilai.
- Keputusan `'tolak'` (tidak menyerahkan obat yang diminta, menyarankan ke dokter) tersedia untuk kasus permintaan.

### 2. Alur pelayanan (ServicePanel → `OtcService` ditulis ulang)
1. Pasien menyampaikan keluhan pembuka.
2. Pemain menekan tombol-tombol pertanyaan. Jawaban muncul sebagai gelembung dialog dan tercatat di **kartu pasien** (umur, untuk siapa, hamil, dan seterusnya; terisi sesuai yang sudah ditanyakan). Setiap pertanyaan mengurangi kesabaran sedikit (nilai pasti diserahkan ke pelaksana; patokan: 8 pertanyaan tidak membuat pasien biasa pergi).
3. Keputusan:
   - **Beri obat:** pilih produk (pemilih produk yang ada, ditambah logo golongan dan peringatan P bila ada), lalu pilih **poin informasi obat** dari daftar (poin `pio` monografi produk terpilih ditambah beberapa pengecoh), lalu kirim ke kasir.
   - **Rujuk ke dokter:** pasien pulang tanpa membeli.
   - **Tolak:** untuk permintaan obat keras tanpa resep. Opsi "tidak tersedia" yang lama tetap ada untuk stok kosong.
4. **Reaksi pasien langsung:** pasien percaya pada apoteker. Pasien membeli bila produk sesuai budget, sehingga kesalahan klinis tidak terungkap di tempat, seperti di dunia nyata. Pengecualian: pelanggaran aturan golongan (obat keras tanpa resep, OWA melebihi batas, OOT/prekursor berlebihan) langsung memberi peringatan dan tercatat sebagai pelanggaran.
5. **Hasil kasus** (`CaseRecord`) dicatat ke state: varian, pertanyaan yang diajukan, keputusan, produk, poin konseling, siapa yang melayani (pemain atau pegawai), dan penilaian per aspek.
6. **Mode Pembelajaran:** hasil penilaian dan penjelasannya langsung tampil setelah kasus selesai, selain juga muncul di evaluasi akhir hari. Petunjuk "aturan simulasi menganggap sesuai…" yang lama dihapus, karena justru membocorkan jawaban.

### 3. Penilaian kasus (fungsi murni `evaluateOtcCase`)
Aspek yang dinilai:
- **anamnesis:** apakah semua `pertanyaanKunci` sudah ditanyakan;
- **keputusan:** beri, rujuk, atau tolak sudah tepat;
- **pemilihan obat:** produk ada di `produkTepat`; produk di luar daftar itu tidak tepat, dan bila berbahaya bagi varian (tag monografi) diberi tanda **berbahaya**;
- **aturan golongan:** obat keras tanpa resep, OWA melebihi batas, OOT/prekursor berlebihan (berlaku juga untuk pembelian biasa);
- **informasi obat:** `pioWajib` tersampaikan, dan tidak ada poin yang keliru.

Hasilnya berupa nilai 0–100 dan predikat (Tepat / Kurang tepat / Tidak tepat / Berbahaya). Konsekuensi permainan diberikan saat **tutup hari**:
- XP sebanding dengan nilai;
- reputasi + untuk kasus tepat dan − untuk kasus berbahaya atau pelanggaran golongan.

Nilai pasti diserahkan ke pelaksana dengan batasan:
- satu kasus berbahaya terasa (≥ setara satu pasien pergi karena kesal);
- hari yang semuanya "kurang tepat" tidak membangkrutkan reputasi.

Statistik lama (`dispenseErrors`, `salesCompleted`) tetap diperbarui agar misi, pencapaian, dan pelajaran lama tidak rusak.

### 4. Pegawai
Asisten dan apoteker tetap melayani pasien obat bebas secara otomatis. Peluang benar mengikuti rumus yang ada (`0,55 + skill × 0,45`).
- **Benar:** memakai keputusan dan produk tepat varian (bila stok rak ada).
- **Salah:** memilih produk tidak tepat dari keluhan yang sama, atau melewatkan rujukan.

Kasus pegawai tercatat sebagai `CaseRecord` dengan nama pegawai, memengaruhi reputasi seperti kasus pemain (tanpa XP), dan ikut dibahas di evaluasi ("Rina memberi ibuprofen ke ibu hamil"). Asisten pelayanan (bukan apoteker) **tidak boleh** menyerahkan OWA. Bila kasus butuh OWA, pasien dikembalikan ke pemain, memakai mekanisme `blockedUntil` yang sudah ada untuk resep yang membuat apoteker ragu.

### 5. Buku referensi (panel baru)
- Bisa dibuka dari tablet/HUD dan dari dalam panel pelayanan, tanpa menutup kasus yang sedang berjalan.
- **Isi:**
  - **monografi per obat:** logo golongan, golongan dan status OWA/OOT/prekursor, serta isi monografi;
  - **halaman panduan:** golongan obat dan logonya, peringatan P1–P6, WWHAM/ASMETHOD, tanda bahaya per keluhan, batas OWA.
- Pencarian dan filter per golongan.
- Lencana "draf — belum ditinjau" pada entri berstatus `draf-tinjau`.
- Katalog Obat yang lama tetap berfungsi sebagai katalog stok dan menautkan ke halaman referensi.

### 6. Evaluasi akhir hari (tab baru di laporan harian)
- Ringkasan: jumlah kasus, sebaran predikat, dan pola kesalahan yang berulang (mis. "2× tidak menanyakan kehamilan pada perempuan usia subur").
- **Daftar kasus.** Tiap kartu berisi:
  - pasien (nama, umur, keluhan);
  - apa yang dilakukan (pemain atau pegawai);
  - yang seharusnya;
  - **penjelasan bernada mentor** ("Bu Sari ternyata hamil 5 bulan; ibuprofen sebaiknya dihindari, parasetamol lebih aman");
  - pertanyaan kunci yang terlewat;
  - tautan ke buku referensi.
- `DailyReport` diperluas dengan `caseReviews` (salinan ringkas `CaseRecord` hari itu) agar laporan hari lalu tetap bisa dibuka. Ulasan performa otomatis/AI yang ada tetap dipertahankan.

### 7. Cakupan konten gelombang 1
- **Golongan dan monografi untuk semua produk yang ada** (38). **Dekstrometorfan 15 mg tablet tunggal diganti** (keputusan pengguna) dengan sediaan sirup kombinasi DMP yang masih beredar; golongan dan status OOT-nya ditinjau pengguna. Migrasi memindahkan stok `dmp-15` di simpanan lama ke produk pengganti.
- **Produk baru seperlunya** agar setiap varian punya pilihan yang masuk akal (perkiraan ±15–25), mis. antidiare, laksatif, antimabuk, obat sariawan, antijamur topikal, dan beberapa OWA umum.
- **Keluhan:** 8 yang ada ditambah ±4–6 keluhan baru (mis. diare, sembelit, nyeri otot/sendi, mabuk perjalanan, sariawan, panu/kurap), masing-masing **3–6 varian** (±40–60 varian).
- **Pertanyaan informasi:** dari 5 menjadi ±20 (gaya PIO, opsi diacak seperti Proyek 1).
- Templat resep dan racikan **tidak** ditambah di proyek ini.
- Gelombang berikutnya mendekati target audit (±100 produk, ±25 keluhan, ±50 pertanyaan) dan dikerjakan sesudah pola gelombang 1 terbukti nyaman ditinjau.

### 8. Dokumen tinjauan
- Skrip npm (mis. `npm run content:review`) membuat berkas markdown di `docs/review/` dari data game:
  - golongan dan monografi;
  - kasus dan varian;
  - pertanyaan informasi.
- Satu baris per entri, dengan kolom isi, rujukan, status, dan kolom kosong untuk catatan pengguna.
- Pengguna meninjau di berkas itu (atau lewat chat). Koreksi dimasukkan ke data, dan status berubah menjadi `ditinjau`.
- Sebuah tes memastikan dokumen tinjauan sinkron dengan data (gagal bila data berubah tanpa membuat ulang dokumen).

### 9. Hal lain yang terdampak
- **Simpanan:** `medicines` ikut tersimpan di state. Migrasi skema 1 → 2 melengkapi `golongan` dan field baru dari katalog berdasarkan `id`, menambah produk baru ke katalog simpanan, dan memetakan pasien `symptom` lama yang masih di antrean ke varian bawaan keluhannya. `CaseRecord` cukup memakai `looseObject`.
- **Tutorial dan pelajaran "1. Pelayanan Obat Bebas":** ditulis ulang untuk mengajarkan bertanya → memutuskan → informasi obat. Pasien skenario memakai varian tetap.
- **Dialog AI opsional (`aiService`):** kalimat pembuka mengambil keluhan dari varian. AI tidak pernah memengaruhi isi jawaban anamnesis.
- **Misi, pencapaian, dan tantangan** yang memakai statistik obat bebas tetap berjalan. Satu-dua misi/pencapaian baru boleh ditambahkan (mis. "rujuk dengan tepat").
- **Dokumentasi:** `GAME_DESIGN.md` (bagian Pasien), `PROJECT_STATUS.md`, `TESTING.md`.

### 10. Tahapan pengerjaan (masing-masing bisa dicek pengguna)
1. Golongan obat, migrasi, dan buku referensi (data golongan dan monografi untuk produk yang ada) → dokumen tinjauan bagian golongan/monografi.
2. Mesin kasus, `OtcService` baru, dan pegawai, dengan beberapa keluhan contoh.
3. Evaluasi akhir hari dan umpan balik langsung di Mode Pembelajaran.
4. Konten gelombang 1 lengkap → dokumen tinjauan kasus dan pertanyaan.

## Batasan
- `src/domain/**` tetap murni dan deterministik, memakai RNG state yang ada (tanpa `Math.random`/`Date`).
- Teks UI berbahasa Indonesia.
- `data-testid` yang dipakai E2E/tes komponen (`send-checkout`, dan lain-lain) tetap ada atau diperbarui bersama tesnya.
- Uji: unit untuk penilaian kasus, aturan golongan, migrasi, pegawai, dan sinkronisasi dokumen tinjauan; tes komponen untuk alur bertanya dan memutuskan; E2E tetap lulus.
- Selesai per tahap = `npm run check` dan `npm run test:e2e` lulus.
- Anggaran performa tidak terdampak berarti (perubahan di UI 2D dan logika).

## Keputusan yang sudah diambil pengguna
- Tujuan: gambaran kerja nyata di apotek untuk belajar.
- Cara bertanya: A (memilih pertanyaan sendiri, berbiaya kecil).
- Cara membangun kasus: 3 (varian tulis tangan + monografi bersama).
- Rujukan: ISO, MIMS, DOEN.
- Isi farmasi ditinjau pengguna.
- Obat keras tanpa resep dan OWA melebihi batas **bisa** diserahkan, lalu tercatat sebagai pelanggaran (tidak diblokir sistem).
- Pasien yang menyebut nama obat: hanya sebagian yang menjadi kasus dengan profil tersembunyi.
- Dekstrometorfan 15 mg tablet tunggal diganti sediaan sirup kombinasi.

## Keputusan Claude (bisa dikoreksi)
- Kesalahan klinis tidak terungkap langsung di mode Karier/Tantangan; dibahas di evaluasi akhir hari. Konsekuensi XP/reputasi diberikan saat tutup hari. Mode Pembelajaran memberi umpan balik langsung.
- Pelanggaran aturan golongan langsung diberi peringatan.
- Asisten pelayanan tidak menyerahkan OWA (hanya apoteker).
- Bentuk jawaban benar: keputusan `beri` / `rujuk` / `beri-dan-rujuk` / `saran-nonobat` (+ `tolak` untuk kasus permintaan); produk berupa kelompok wajib + opsional; informasi wajib per produk dari monografi + saran non-obat per varian.
- Pengecoh informasi obat ditulis tangan per keluhan (`pioPengecoh`) dan ikut ditinjau.
- Kasus yang dilayani pegawai memengaruhi **reputasi** apotek sama seperti kasus pemain; **XP** hanya dari kasus pemain.
- Konten gelombang 1 sesuai ukuran di bagian 7, bukan langsung target penuh audit.
- Logo golongan hanya di UI pada proyek ini.

## Diserahkan ke pelaksana
Nilai pasti biaya pertanyaan, bobot nilai per aspek, dan besaran XP/reputasi (dalam batasan di atas); tata letak UI kartu pasien, buku referensi, dan evaluasi (mengikuti gaya panel yang ada); format pasti berkas tinjauan; bentuk logo golongan di UI (SVG sederhana); susunan teks penjelasan.
