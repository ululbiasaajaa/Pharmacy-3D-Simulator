# Desain Singkat — Perbaikan Cepat: Kuis Informasi & Gerus/Campur

_2026-12-03 · Proyek 1 dari urutan di `AUDIT_2026-12.md` bagian D · Ukuran: perubahan kecil · Status: menunggu persetujuan_

## Tujuan

Game ini dipakai untuk **belajar farmasi**. Dua bagian sekarang justru melatih hal yang salah:

1. **Kuis informasi** — jawaban benar kelima pertanyaan selalu opsi pertama, jadi pemain belajar "klik paling atas".
2. **Gerus & campur** — dua mini-game ritme, masing-masing 10 ketukan (±40 detik per racikan). Yang dilatih hanya refleks, dan bisa diakali dengan klik cepat saat penanda di zona hijau. Teknik farmasinya belum dinilai.

**Hasil yang diharapkan:** kuis tidak bisa ditebak dari posisi, dan racikan lebih cepat tetapi menilai pengetahuan teknik.

**Bukan tujuan:**
- menambah racikan atau pertanyaan baru (Proyek 2);
- mengubah mini-game penimbangan, model 3D, atau lab.

**Harus dihindari:**
- racikan jadi lebih lama secara keseluruhan;
- isi teknik yang keliru secara farmasi.

## Pendekatan

| # | Pendekatan | Untung/rugi | Keputusan |
|---|---|---|---|
| 1 | Mini-game dipersingkat + pertanyaan teknik per racikan | Tetap terasa "memegang alat", tetapi kini juga mengajarkan teknik. Butuh konten per racikan (3 racikan, ditinjau pengguna). | **Dipilih pengguna** |
| 2 | Dipersingkat saja | Paling cepat dikerjakan, tetapi tidak menambah ilmu | Ditolak |
| 3 | Diganti total dengan menyusun urutan teknik | Paling padat materi, tetapi rasa memegang alat hilang dan pekerjaan UI paling banyak | Ditolak |

Kuis hanya punya satu cara yang masuk akal (keputusan Claude): urutan opsi diacak per pasien.

## Desain

### A. Kuis informasi
- Fungsi murni baru `optionOrder(seed, n)` di `src/domain/` menghasilkan permutasi deterministik dari hash string. Tidak memakai `Math.random`, tidak mengubah urutan RNG permainan, dan tidak mengubah format simpanan.
- `ServicePanel` menampilkan opsi dengan urutan `optionOrder(patient.id + topic.id, n)` dan tetap mengirim indeks asli ke `answerInfo`. Domain tidak berubah.

### B. Gerus & campur
**Mekanik ritme (`RhythmStation`)**
- Jumlah ketukan dari 10 menjadi **4**.
- Penanda bergerak lebih cepat (±1,2 detik per bolak-balik), jadi satu stasiun selesai dalam ±4–5 detik.
- **Anti-spam:** ketukan yang terlalu rapat dengan ketukan sebelumnya (< ±0,5 detik) tidak dihitung.
- Ambang nilai gerus/campur (`grindQuality`, `mixQuality`) tetap.

**Pertanyaan teknik (baru)**
- Data `techniqueChecks` per racikan di `src/data/recipes.ts`: `{ id, step: 'grind' | 'mix' | 'divide', question, options, correct, explanation }`.
- Saat pemain membuka langkah yang punya pertanyaan teknik, pertanyaan tampil lebih dulu. Opsinya diacak dengan `optionOrder(orderId + checkId)`. Setelah dijawab, umpan balik benar/salah dan penjelasan tampil langsung di semua mode, baru kemudian mini-game atau input pembagian.
- Jawaban disimpan di `CompoundingAttempt.techniqueAnswers` (state UI, tidak disimpan ke save).
- `evaluateCompounding`: setiap pertanyaan teknik yang salah atau tidak dijawab mendapat **−15** dan memunculkan penjelasannya di umpan balik. Kesalahan ini tidak kritis, jadi racikan tetap lulus bila skor ≥ 60.

**Draf konten (wajib ditinjau pengguna)**

| Racikan | Langkah | Pertanyaan | Jawaban benar | Pengecoh |
|---|---|---|---|---|
| Salep Seng Oksida 10% | gerus | Bagaimana menyiapkan ZnO sebelum dicampur basis? | ZnO digerus halus dulu di mortir, baru basis ditambahkan | Langsung dicampur ke seluruh vaselin sekaligus · Dilarutkan dulu dalam air panas |
| Salep Seng Oksida 10% | campur | Bagaimana memasukkan vaselin? | Sebagian kecil vaselin digerus bersama ZnO sampai homogen (levigasi), lalu sisa vaselin ditambahkan sedikit demi sedikit | Seluruh vaselin dimasukkan sekaligus lalu diaduk cepat · Vaselin dicairkan di atas api langsung lalu ZnO ditaburkan sekaligus |
| Bedak Salisil 2% | gerus | Asam salisilat berupa hablur jarum yang sulit dihaluskan. Apa yang dilakukan? | Ditetesi sedikit etanol 95%, lalu digerus sampai halus | Digerus kering sekuat tenaga sampai mortir panas · Dilarutkan dalam air lalu dicampur talk |
| Bedak Salisil 2% | campur | Bagaimana mencampur 2 g asam salisilat dengan 98 g talk? | Talk ditambahkan sedikit demi sedikit (pengenceran bertahap), digerus homogen, lalu diayak | Asam salisilat ditaburkan di atas seluruh talk lalu dikocok · Dicampur di wadah tanpa digerus |
| Serbuk Terbagi Vitamin C | gerus | Asam askorbat mudah teroksidasi dan menyerap lembap. Apa yang diperhatikan saat menggerus? | Gerus secukupnya, kerjakan cepat, lalu segera kemas dalam wadah tertutup dan terlindung cahaya | Digerus lama sambil dipanaskan · Dibasahi air agar tidak berdebu |
| Serbuk Terbagi Vitamin C | bagi | Bagaimana membagi serbuk menjadi 10 bungkus? | Setelah campuran homogen, serbuk dibagi sama banyak (ditimbang atau dibagi rata) di atas kertas perkamen | Dibagi kira-kira dengan sendok tanpa memastikan sama rata · Dibagi langsung tanpa digerus dan dicampur dulu |

Teks penjelasan ditulis saat implementasi dengan isi yang sama. Pengguna (mahasiswa farmasi) adalah rujukan akhir untuk isi teknik.

## Batasan
- Logika domain tetap murni dan deterministik. Skema simpanan memakai `looseObject`, jadi tidak perlu migrasi.
- `data-testid` yang sudah ada (`rhythm-Gerus`, `rhythm-Campur`, dan lain-lain) tetap dipakai. Pertanyaan teknik mendapat testid baru.
- Tes unit `compounding.test.ts` diperbarui: helper percobaan sempurna menyertakan jawaban teknik yang benar. Ada tes baru untuk penalti teknik, `optionOrder` (deterministik dan merupakan permutasi), anti-spam, dan pengacakan kuis.
- Pelajaran "6. Peracikan" hanya menargetkan "selesaikan 1 racikan", jadi tidak terdampak.
- Dokumentasi: `GAME_DESIGN.md` (bagian Peracikan) dan `PROJECT_STATUS.md`.

## Diserahkan ke pelaksana
Tata letak UI pertanyaan teknik (mengikuti gaya panel yang ada), nilai pasti kecepatan penanda dan jeda anti-spam dalam rentang di atas, dan susunan teks penjelasan.
