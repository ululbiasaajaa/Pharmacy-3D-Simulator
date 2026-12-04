# Inti Belajar (Swamedikasi Anamnesis, Golongan Obat, Buku Referensi, Evaluasi Akhir Hari) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pelayanan obat bebas menjadi kasus swamedikasi seperti di apotek sungguhan: bertanya → memutuskan → memberi informasi obat. Golongan obat ditegakkan sebagai pelanggaran (bukan blokir), buku referensi tersedia di dalam game, dan tiap kasus dibahas di evaluasi akhir hari.

**Architecture:**
- Data tulis-tangan: `src/data/otcCases.ts` (keluhan → varian), `src/data/monographs.ts`, dan `src/data/referenceGuides.ts`.
- Logika murni di `src/domain/`:
  - `golongan.ts` untuk aturan golongan dan pelanggaran;
  - `otcCases.ts` untuk memilih kasus, anamnesis, keputusan, dan penilaian;
  - `caseLog.ts` untuk pencatatan dan penyelesaian kasus saat tutup hari.
- `CaseRecord` disimpan di `GameState.caseLog`, diselesaikan di `closeDay`, lalu disalin ke `DailyReport.caseReviews`.
- UI: `OtcService` ditulis ulang, panel baru `reference`, dan tab "Evaluasi" di laporan.
- Dokumen tinjauan dibuat dari data lewat `toMatchFileSnapshot`.

**Tech Stack:** React 19, TypeScript, Zustand/immer, Zod (`looseObject`), Vitest + Testing Library, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-04-inti-belajar-design.md`

## Global Constraints

- `src/domain/**` murni dan deterministik: tanpa `Math.random`, `Date`, atau `performance`. Acak hanya lewat `src/domain/rng.ts` (`chance`, `pick`, `randInt`, `weightedPick`); urutan opsi tampilan lewat `optionOrder(seed, n)`.
- Teks UI berbahasa Indonesia.
- Semua isi farmasi baru berstatus `draf-tinjau`, dan UI menampilkan lencana "draf — belum ditinjau". Rujukan draf: ISO, MIMS, DOEN (+ Permenkes/BPOM untuk golongan, OWA, OOT, prekursor).
- **Penyerahan tidak diblokir:** obat keras tanpa resep dan OWA di atas batas bisa dimasukkan ke keranjang, lalu tercatat sebagai pelanggaran dengan peringatan langsung. Alur resep tidak berubah.
- Kasus pegawai memengaruhi reputasi seperti kasus pemain. XP hanya untuk kasus pemain.
- Asisten pelayanan tidak menyerahkan OWA. Kasus yang butuh OWA dikembalikan ke pemain (`blockedUntil`).
- Mode Karier/Tantangan: penilaian tidak ditampilkan saat kasus selesai, hanya di evaluasi akhir hari. Mode Pembelajaran: penilaian tampil langsung.
- Konsekuensi diberikan saat tutup hari (`settleCaseLog`):
  - reputasi: tepat **+0,5**, kurang tepat **0**, tidak tepat **−1**, berbahaya **−3**, plus **−2 per pelanggaran golongan**;
  - XP pemain: `round(XP.otcCase × score/100)` dengan `XP.otcCase = 12`.
- Biaya pertanyaan anamnesis: kesabaran **−3** per pertanyaan (pasien non-skenario), dengan batas bawah 1. Delapan pertanyaan tidak boleh membuat pasien biasa pergi.
- Bobot nilai kasus: anamnesis 25 · keputusan 30 · obat 25 · informasi obat 20.
  - Predikat: ≥ 85 tepat · ≥ 60 kurang tepat · < 60 tidak tepat.
  - Ada produk berbahaya → `berbahaya`.
  - Ada pelanggaran golongan → predikat maksimal `tidak-tepat`.
- Skema simpanan naik ke **2** dengan migrasi `1 → 2`. `SCHEMA_VERSION` ada di `src/domain/newGame.ts`.
- `data-testid` E2E lama tetap ada: `quick-service`, `call-next`, `active-patient-name`, `patient-dialogue`, `product-search`, `add-<id>`, `send-checkout`.
- Commit per task di branch `main-d6g5uu`. Push di akhir tiap tahap (Task 3, 6, 8, 10).
- Selesai per tahap = `npm run check` dan `npm run test:e2e` lulus.

## Review Focus

1. **Simpanan lama.** Simpanan skema 1 berisi pasien `symptom` di antrean, stok `dmp-15`, dan katalog tanpa golongan. Simpanan ini harus termuat tanpa galat: pasien mendapat varian bawaan, stok DMP pindah ke produk pengganti, dan golongan terisi → tes di Task 2.
2. **Pasien pergi atau apotek tutup di tengah kasus** (sudah bertanya, belum memutuskan). Tidak ada `CaseRecord` setengah jadi, dan pasien pergi tetap dihitung seperti sekarang → tes di Task 4.
3. **Pemain memutuskan "beri" lalu pasien membatalkan di kasir (kategori `canceller`) atau uang kurang.** Kasus tetap dinilai satu kali. `settleCaseLog` idempoten dan tidak pernah memberi reputasi/XP dua kali, termasuk bila `closeDay` dipanggil ulang atau simpanan dimuat setelah tutup → tes di Task 7.
4. **Konten tidak konsisten.** Varian merujuk produk, poin PIO, atau saran yang tidak ada; atau produk "tepat" punya tag `hindari` yang cocok dengan profil varian. Tes konsistensi harus menangkapnya → tes di Task 4 (kerangka) dan Task 9 (seluruh konten).
5. **Stok rak produk tepat kosong.** Pemain atau pegawai tidak boleh terkunci. Pemain masih bisa merujuk atau "tidak tersedia", sedangkan pegawai mengembalikan pasien/menyatakan habis seperti sekarang → tes di Task 6.

---

## File Structure

| File | Tanggung jawab |
|---|---|
| `src/domain/types.ts` (ubah) | Tipe `Golongan`, `ContentStatus`, `CaseProfileTag`, `AnamnesisQuestionId`, `OtcDecision`, `Violation`, `CaseEvaluation`, `CaseRecord`; field baru `Medicine`, `Patient`, `GameState.caseLog`, `DailyReport.caseReviews`, `GameStats` |
| `src/domain/golongan.ts` (baru) | Aturan golongan: perlu resep, boleh diserahkan siapa, pelanggaran |
| `src/data/medicines.ts` (ubah) | Golongan per produk, penurunan `prescriptionOnly`, produk baru, `INFO_TOPICS` diperluas; `SYMPTOM_PRODUCTS` dihapus |
| `src/data/monographs.ts` (baru) | Monografi per produk |
| `src/data/referenceGuides.ts` (baru) | Halaman panduan buku referensi |
| `src/data/otcCases.ts` (baru) | Keluhan, varian, kasus permintaan, label pertanyaan anamnesis |
| `src/domain/otcCases.ts` (baru) | Pilih kasus, jawab anamnesis, opsi konseling, keputusan, `evaluateOtcCase` |
| `src/domain/caseLog.ts` (baru) | `recordCase`, `settleCaseLog` |
| `src/domain/patients.ts`, `pos.ts`, `employees.ts`, `simulation.ts`, `guidance.ts`, `newGame.ts` (ubah) | Integrasi |
| `src/services/persistence/migrations.ts` (ubah) | Migrasi 1 → 2 |
| `src/components/ui/GolonganBadge.tsx` (baru) | Logo golongan SVG + label |
| `src/components/panels/ReferencePanel.tsx` (baru) | Buku referensi (komponen `ReferenceBook` + panel) |
| `src/components/panels/OtcService.tsx` (baru, dipindah dari `ServicePanel.tsx`) | Anamnesis, kartu pasien, keputusan, konseling |
| `src/components/panels/CaseReview.tsx` (baru) | Tab evaluasi laporan |
| `src/tests/unit/reviewDocs.test.ts` + `docs/review/*.md` (baru) | Dokumen tinjauan yang dibuat dari data |

---

## Tahap 1 — Golongan obat, migrasi, buku referensi

### Task 1: Golongan obat & aturan pelanggaran

**Files:**
- Modify: `src/domain/types.ts:40-61` (`Medicine`)
- Create: `src/domain/golongan.ts`
- Modify: `src/data/medicines.ts` (seed, golongan per produk, penggantian DMP)
- Modify: `src/domain/pos.ts:60` (hapus blokir `prescriptionOnly`)
- Modify: `src/components/panels/ServicePanel.tsx:97-103` (tombol tidak dinonaktifkan karena resep)
- Modify: `src/game/world/Furniture.tsx:69-73` (`isOtc`/`isRx` memakai golongan: semua `keras` termasuk OWA di rak belakang/resep)
- Create: `src/components/ui/GolonganBadge.tsx`
- Test: `src/tests/unit/golongan.test.ts` (baru), `src/tests/unit/pos.test.ts` (ubah tes blokir resep bila ada)

**Interfaces:**
- Produces (types.ts):
  ```ts
  export type Golongan = 'bebas' | 'bebas-terbatas' | 'keras' | 'psikotropika' | 'narkotika' | 'non-obat';
  export type PeringatanP = 'P1' | 'P2' | 'P3' | 'P4' | 'P5' | 'P6';
  export type ContentStatus = 'contoh-simulasi' | 'draf-tinjau' | 'ditinjau';
  // Medicine += 
  golongan: Golongan;
  owa?: { daftar: string; maksQty: number; keterangan: string }; // maksQty dalam satuan jual (unit)
  oot?: boolean; prekursor?: boolean; batasWajar?: number;        // batasWajar: satuan jual, untuk OOT/prekursor
  peringatan?: PeringatanP;
  rujukan?: string;
  dataStatus: ContentStatus;
  export type ViolationKind = 'keras-tanpa-resep' | 'owa-lebih' | 'oot-berlebih' | 'prekursor-berlebih' | 'psikotropika-narkotika-tanpa-resep' | 'owa-oleh-asisten';
  export interface Violation { kind: ViolationKind; medicineId: string; qty: number; limit?: number }
  ```
- Produces (golongan.ts):
  - `requiresPrescription(m: Pick<Medicine, 'golongan' | 'owa'>): boolean` — `true` untuk keras tanpa `owa`, psikotropika, narkotika.
  - `golonganViolations(meds: Medicine[], items: { medicineId: string; qty: number }[], by: 'apoteker' | 'asisten'): Violation[]`
  - `GOLONGAN_INFO: Record<Golongan, { label: string; warna: string; keterangan: string }>`
  - `violationText(v: Violation, med: Medicine): string` — kalimat Indonesia untuk peringatan dan evaluasi.
- Produces (UI): `<GolonganBadge med={Medicine} size?="sm" | "md" />`. Menampilkan lingkaran hijau (bebas) / biru (bebas terbatas) / merah berhuruf K (keras, termasuk OWA dengan teks "OWA"), dan palang merah untuk narkotika. OOT/prekursor sebagai lencana teks.

- [ ] **Step 1: Tulis tes yang gagal** di `src/tests/unit/golongan.test.ts`:
  - `requiresPrescription`: `{golongan:'keras'}` → true; `{golongan:'keras', owa:{…}}` → false; `'bebas-terbatas'` → false; `'psikotropika'` → true.
  - `golonganViolations`:
    - amoksisilin qty 1 → `[{kind:'keras-tanpa-resep', medicineId:'amox-500', qty:1}]`;
    - produk OWA dengan `maksQty: 1` qty 2 → `owa-lebih` dengan `limit: 1`;
    - produk OWA qty 1 dengan `by:'asisten'` → `owa-oleh-asisten`;
    - produk `oot` dengan `batasWajar: 2` qty 3 → `oot-berlebih`;
    - parasetamol qty 3 → `[]`.
  - Integritas katalog: setiap `MEDICINES` punya `golongan`; `prescriptionOnly === requiresPrescription(m)`; `bahan-racik` dan `alat` → `'non-obat'`; tidak ada id `dmp-15`; ada produk DMP pengganti (id `dmp-syr`) dengan `oot: true`; setiap produk `bebas-terbatas` punya `peringatan`.
  - `addSaleItem` untuk `amox-500` (stok rak ada) → `ok: true`.
- [ ] **Step 2: Jalankan** `npx vitest run src/tests/unit/golongan.test.ts`. Harapan: GAGAL (modul tidak ada).
- [ ] **Step 3: Implementasi.**
  - Tipe dan `golongan.ts` sesuai Interfaces.
  - Di `medicines.ts`, `Seed` mewajibkan `golongan`; `MEDICINES` menurunkan `prescriptionOnly = requiresPrescription(seed)`, dan `dataStatus` bawaan `'draf-tinjau'`.
  - Isi golongan 38 produk (draf, rujukan "ISO/MIMS"). Ganti `dmp-15` dengan `dmp-syr` (sirup kombinasi DMP; golongan bebas terbatas, `oot: true`, `batasWajar: 1`, peringatan sesuai label, `rujukan: 'BPOM (pembatalan izin DMP tunggal oral) — perlu ditinjau'`).
  - Hapus blokir di `pos.ts:60`.
  - `ProductPicker`: tombol hanya nonaktif bila stok rak 0, dan menampilkan `GolonganBadge` alih-alih badge "Resep".
- [ ] **Step 4: Jalankan** `npx vitest run src/tests/unit/golongan.test.ts src/tests/unit/pos.test.ts src/tests/integration`. Harapan: LULUS. Perbaiki tes lama yang mengharapkan blokir resep (ubah harapannya menjadi "bisa ditambahkan").
- [ ] **Step 5: Commit** — `git commit -m "Golongan obat: data, aturan pelanggaran, penyerahan tidak diblokir"`

### Task 2: Migrasi simpanan 1 → 2 & struktur caseLog

**Files:**
- Modify: `src/domain/types.ts` (tipe kasus, field `Patient`, `GameState.caseLog`, `DailyReport.caseReviews`, `GameStats`)
- Modify: `src/domain/newGame.ts:14` (`SCHEMA_VERSION = 2`, `caseLog: []`, stats baru di `emptyStats`)
- Modify: `src/services/persistence/migrations.ts`, `saveSchema.ts` (`caseLog: z.array(z.looseObject({ id }))` opsional)
- Test: `src/tests/unit/persistence.test.ts` (tambah describe "migrasi 1→2")

**Interfaces:**
- Produces (types.ts):
  ```ts
  export type CaseProfileTag = 'hamil' | 'menyusui' | 'bayi<2' | 'anak<6' | 'anak<12' | 'lansia' | 'tukak-lambung' | 'hipertensi'
    | 'antikoagulan' | 'asma' | 'gangguan-hati' | 'gangguan-ginjal' | 'diabetes' | 'alergi-nsaid' | 'alergi-penisilin' | 'pengemudi';
  export type AnamnesisQuestionId = 'untuk-siapa' | 'lama' | 'gejala-lain' | 'obat-lain' | 'hamil-menyusui' | 'penyakit-lain' | 'alergi' | 'tanda-bahaya';
  export type OtcDecision = 'beri' | 'rujuk' | 'beri-dan-rujuk' | 'saran-nonobat' | 'tolak';
  export type CasePredikat = 'tepat' | 'kurang-tepat' | 'tidak-tepat' | 'berbahaya';
  export interface CaseEvaluation {
    score: number; predikat: CasePredikat;
    terlewat: AnamnesisQuestionId[];                       // pertanyaan kunci yang tidak ditanyakan
    keputusan: { dipilih: OtcDecision; seharusnya: OtcDecision; benar: boolean };
    obatTidakTepat: { medicineId: string; alasan: string; berbahaya: boolean }[];
    obatKurang: string[][];                                // kelompok wajib yang tidak terpenuhi
    pelanggaran: Violation[];
    pioTerlewat: string[]; pioKeliru: string[];            // id poin
    penjelasan: string; rujukan: string;
  }
  export interface CaseRecord {
    id: string; day: number; at: AbsMinute;
    patientName: string; age: number; gender: 'L' | 'P';
    complaintId: string | null; variantId: string | null;  // null = pembelian biasa (hanya pelanggaran golongan)
    handledBy: string; handledByName: string;              // 'player' atau id pegawai
    asked: AnamnesisQuestionId[]; decision: OtcDecision;
    items: { medicineId: string; qty: number }[]; pio: string[];
    evaluation: CaseEvaluation; settled: boolean;
  }
  // Patient: `symptom?: SymptomKey` diganti menjadi
  complaintId?: string; variantId?: string; asked?: AnamnesisQuestionId[]; caseDone?: boolean;
  // GameState += caseLog: CaseRecord[]
  // DailyReport += caseReviews?: CaseRecord[]
  // GameStats += otcCases: number; otcCasesTepat: number; referralsCorrect: number; golonganViolations: number;
  ```
  `SymptomKey` dihapus. Semua pemakaian `p.symptom` diubah ke `p.complaintId` di task yang memiliki berkas itu. Di task ini cukup sampai `npm run typecheck` lulus: `patients.ts`, `employees.ts`, `aiService.ts`, `ServicePanel.tsx`, dan `guidance.ts` diubah minimal; perilaku penuh di Task 4–6.
- Produces (migrations.ts): `MIGRATIONS[1]` melakukan hal berikut:
  - menggabungkan field golongan/owa/oot/prekursor/peringatan/batasWajar/rujukan/dataStatus/prescriptionOnly dari `MEDICINES` per `id`;
  - menambahkan produk katalog yang belum ada;
  - memindahkan batch `dmp-15` ke `dmp-syr`, menghapus `dmp-15` dari `medicines`, dan mengganti `medicineId` di pesanan pembelian yang belum diterima;
  - memetakan `patient.symptom` → `complaintId` (id sama) + `variantId` = varian pertama keluhan itu (`OTC_COMPLAINTS`, tersedia setelah Task 4; untuk sekarang mengacu ke konstanta `DEFAULT_VARIANT: Record<string, string>` di `src/data/otcCases.ts` yang dibuat di task ini dengan id varian `<keluhan>-dewasa`);
  - mengisi `caseLog: []`, stats baru `0`, dan `schemaVersion: 2`.

- [ ] **Step 1: Tulis tes yang gagal.** Buat simpanan skema 1 sintetis dari `newState()`, lalu buang field baru, tambah pasien `{symptom:'batuk', status:'waiting'}`, batch `dmp-15` qty 5, dan `schemaVersion: 1`. Setelah `migrate` + parse `gameStateSchema`:
  - `schemaVersion === 2`;
  - setiap medicine punya `golongan`;
  - tidak ada `dmp-15`, dan batch tersebut kini `medicineId === 'dmp-syr'` dengan qty 5;
  - pasien punya `complaintId === 'batuk'` dan `variantId === 'batuk-dewasa'`;
  - `caseLog` berupa array kosong.

  Tes kedua: simpanan skema 2 tidak berubah oleh `migrate`.
- [ ] **Step 2: Jalankan** `npx vitest run src/tests/unit/persistence.test.ts`. Harapan: GAGAL.
- [ ] **Step 3: Implementasi** migrasi + tipe + `SCHEMA_VERSION`. Buat `src/data/otcCases.ts` awal yang hanya berisi `DEFAULT_VARIANT` untuk 8 keluhan lama.
- [ ] **Step 4: Jalankan** `npm run typecheck && npx vitest run`. Harapan: LULUS.
- [ ] **Step 5: Commit** — `git commit -m "Skema simpanan 2: golongan, caseLog, migrasi DMP & pasien keluhan"`

### Task 3: Monografi & Buku Referensi

**Files:**
- Create: `src/data/monographs.ts`, `src/data/referenceGuides.ts`
- Create: `src/components/panels/ReferencePanel.tsx`
- Modify: `src/stores/uiStore.ts` (`PanelId` += `'reference'`, `PanelArgs` += `medicineId?: string; page?: string`), `PanelHost.tsx`, `TabletPanel.tsx` (ubin "Buku Referensi"), `CatalogPanel.tsx` (tautan "Buka di buku referensi")
- Test: `src/tests/unit/content.test.ts` (baru; kerangka konsistensi), `src/tests/components/reference.test.tsx` (baru)

**Interfaces:**
- Produces (monographs.ts):
  ```ts
  export interface PioPoint { id: string; teks: string; wajib: boolean }
  export interface Monograph {
    medicineId: string; indikasi: string; dosis: { dewasa: string; anak?: string };
    kontraindikasi: string[]; perhatian: string[]; efekSamping: string[]; interaksi: string[];
    pio: PioPoint[]; penyimpanan: string; hindari: CaseProfileTag[]; rujukan: string; status: ContentStatus;
  }
  export const MONOGRAPHS: Record<string, Monograph>;
  export function monographOf(medicineId: string): Monograph | undefined;
  ```
  Id poin `pio` = `<medicineId>:<slug>`, unik secara global.
- Produces (referenceGuides.ts): `export const REFERENCE_GUIDES: { id: 'golongan' | 'peringatan-p' | 'anamnesis' | 'tanda-bahaya' | 'owa'; judul: string; isi: { subjudul?: string; teks: string[] }[]; rujukan: string; status: ContentStatus }[]`. Halaman `tanda-bahaya` diisi per keluhan di Task 9; di task ini cukup isi umumnya.
- Produces (UI): `ReferenceBook({ initialMedicineId?: string; initialPage?: string; compact?: boolean })`. Isinya daftar kiri (panduan + obat; pencarian; filter golongan) dan isi kanan. Tampilannya: `GolonganBadge`, lencana "draf — belum ditinjau" bila `status === 'draf-tinjau'`, dan `rujukan`. `ReferencePanel` membungkusnya dalam `Modal` (testid `panel-reference`).
  - testid daftar: `ref-med-<id>`, `ref-page-<id>`, `ref-search`;
  - testid isi: `ref-content`.

- [ ] **Step 1: Tulis tes yang gagal.**
  - `content.test.ts`: setiap produk non-`non-obat` punya monografi; setiap `pio` punya id unik secara global dan diawali `<medicineId>:`; setiap monografi punya minimal 1 `pio` `wajib`; `rujukan` tidak kosong.
  - `reference.test.tsx`: render `ReferenceBook` → klik `ref-med-pct-500` → `ref-content` memuat "Parasetamol" dan teks "draf"; ketik "ibu" di `ref-search` → `ref-med-ibu-200` tampil dan `ref-med-pct-500` hilang; klik `ref-page-golongan` → memuat "Obat bebas terbatas".
- [ ] **Step 2: Jalankan** `npx vitest run src/tests/unit/content.test.ts src/tests/components/reference.test.tsx`. Harapan: GAGAL.
- [ ] **Step 3: Implementasi.**
  - Monografi draf untuk semua produk obat yang ada (rujukan ISO/MIMS/DOEN).
  - Panduan `golongan`, `peringatan-p` (teks P1–P6), `anamnesis` (WWHAM & ASMETHOD), `owa`, dan `tanda-bahaya` (umum).
  - Panel dan tautan.
- [ ] **Step 4: Jalankan** `npm run check && npm run test:e2e`. Harapan: LULUS.
- [ ] **Step 5: Commit & push** — `git commit -m "Buku referensi: monografi & panduan (draf)"` lalu `git push origin main-d6g5uu`.

---

## Tahap 2 — Mesin kasus, layar pelayanan, pegawai

### Task 4: Data kasus & mesin kasus (domain)

**Files:**
- Modify: `src/data/otcCases.ts` (struktur penuh + konten awal)
- Create: `src/domain/otcCases.ts`, `src/domain/caseLog.ts`
- Modify: `src/domain/patients.ts` (spawn, ganti `askDetails`/`evaluateOtcSelection`/`sendToCheckout`/`declineOtc`), `src/domain/config.ts` (`XP.otcCase = 12`, `ANAMNESIS = { patienceCost: 3 }`)
- Modify: `src/data/medicines.ts` (hapus `SYMPTOM_PRODUCTS`)
- Test: `src/tests/unit/otcCases.test.ts` (baru), `src/tests/unit/content.test.ts` (konsistensi kasus), dan tes lama yang memakai `symptom` (`pos.test.ts`, `integration/gameplay.test.ts`, `panels.test.tsx`, `ai.test.ts`) diganti `complaintId`

**Interfaces:**
- Produces (data/otcCases.ts):
  ```ts
  export const ANAMNESIS_QUESTIONS: { id: AnamnesisQuestionId; label: string }[]; // 8, urutan tetap seperti spec §1d
  export interface OtcVariant {
    id: string; bobot: number; umur: [number, number]; gender?: 'L' | 'P';
    profil: CaseProfileTag[];
    pembuka?: string[];                                   // menimpa pembuka keluhan (wajib untuk kasus permintaan)
    permintaan?: { medicineId: string; qty: number };
    jawaban: Partial<Record<AnamnesisQuestionId, string>>; // sisanya dari jawabanBawaan keluhan
    keputusan: OtcDecision;
    produkWajib: string[][]; produkOpsional: string[];
    produkTidakTepat?: { medicineId: string; alasan: string; berbahaya?: boolean }[];
    pertanyaanKunci: AnamnesisQuestionId[];
    pioWajib?: Record<string, string[]>;                  // timpa bawaan (pio wajib monografi)
    saranWajib: string[];                                 // id dari complaint.saran
    penjelasan: string; rujukan: string; status: ContentStatus;
  }
  export interface OtcComplaint {
    id: string; label: string; kind: 'keluhan' | 'permintaan';
    pembuka: string[]; tandaBahaya: string;               // label pertanyaan tanda bahaya khusus keluhan ini
    jawabanBawaan: Record<AnamnesisQuestionId, string>;
    saran: { id: string; teks: string }[];               // saran non-obat yang benar
    pioPengecoh: { id: string; teks: string }[];          // pernyataan keliru
    varian: OtcVariant[];
  }
  export const OTC_COMPLAINTS: OtcComplaint[];
  export const DEFAULT_VARIANT: Record<string, string>;   // diturunkan: id keluhan → id varian pertama
  ```
  Konten awal di task ini: **sakit-kepala** (5 varian: dewasa, hamil, tukak-lambung, antikoagulan, hipertensi-hebat→rujuk), **demam** (3: anak, dewasa, demam >3 hari→beri-dan-rujuk), **maag** (3), dan 1 keluhan permintaan **minta-amoksisilin** (tolak). Sisa 8 keluhan lama mendapat 1 varian `-dewasa` agar migrasi dan tutorial jalan. Semua `draf-tinjau`.
- Produces (domain/otcCases.ts):
  - `pickCase(s: GameState, opts?: { complaintId?: string; variantId?: string; kind?: 'keluhan' | 'permintaan' }): { complaint: OtcComplaint; variant: OtcVariant }`. Memilih dengan `weightedPick` berdasarkan `bobot`.
  - `findCase(complaintId: string, variantId: string): { complaint; variant } | undefined`
  - `answerFor(c: OtcComplaint, v: OtcVariant, q: AnamnesisQuestionId): string`
  - `askAnamnesis(s: GameState, patientId: string, q: AnamnesisQuestionId): Result<string>`. Menambah `q` ke `p.asked` (tanpa duplikat; pertanyaan ulang tidak memotong kesabaran lagi) dan memotong kesabaran `ANAMNESIS.patienceCost` (non-skenario, batas bawah 1).
  - `counselingOptions(p: Patient, medicineIds: string[]): { id: string; teks: string }[]`. Isinya pio semua produk ditambah `saran` dan `pioPengecoh` keluhan, diurutkan dengan `optionOrder(p.id + medicineIds.join(), n)`.
  - `evaluateOtcCase(input: { complaint: OtcComplaint; variant: OtcVariant; asked: AnamnesisQuestionId[]; decision: OtcDecision; items: { medicineId: string; qty: number }[]; pio: string[]; violations: Violation[] }): CaseEvaluation` — fungsi murni dengan bobot dan predikat dari Global Constraints.
    - Keputusan `beri-dan-rujuk` yang dijawab `rujuk` mendapat setengah nilai keputusan.
    - Obat di luar `produkWajib ∪ produkOpsional` tidak tepat. Alasannya dari `produkTidakTepat`; bila tidak ada, dari irisan `monograph.hindari ∩ variant.profil` (berbahaya bila irisan tidak kosong); bila tidak ada keduanya, "tidak sesuai keluhan".
    - Informasi obat yang wajib adalah `pioWajib[medId] ?? pio wajib monografi` untuk tiap item, ditambah `saranWajib`. Pengecoh yang dipilih masuk `pioKeliru`.
  - `decideOtc(s: GameState, patientId: string, input: { decision: OtcDecision; pio: string[] }): Result<CaseEvaluation>`.
    - `beri` / `beri-dan-rujuk`: wajib keranjang tidak kosong dan total ≤ uang pasien; pasien ke kasir seperti `sendToCheckout` sekarang (XP `serve` tetap; kategori `canceller` tetap mendapat `cancelRequested = true`).
    - Keputusan lain: transaksi terbuka dibatalkan, lalu `finishPatient(s, p, 'served')`.
    - Pelanggaran golongan memanggil `notify('warning', violationText…)` langsung dan menambah `stats.golonganViolations`.
    - Mencatat kasus lewat `recordCase` dan menandai `p.caseDone = true`.
  - Pasien pembelian biasa (tanpa `complaintId`) tetap memakai pemeriksaan permintaan lama (produk dan jumlah sesuai permintaan, pasien menolak bila tidak). Bila lolos dan ada pelanggaran golongan, dicatat sebagai `CaseRecord` dengan `complaintId: null` dan evaluasi berisi hanya `pelanggaran` (predikat `tidak-tepat`).
- Produces (domain/caseLog.ts):
  - `recordCase(s: GameState, input: Omit<CaseRecord, 'id' | 'day' | 'at' | 'settled'>): CaseRecord`. Menambah `stats.otcCases`, serta `otcCasesTepat` / `referralsCorrect` sesuai hasil.
  - `settleCaseLog(s: GameState): CaseRecord[]`. Untuk setiap record `!settled` hari ini: memberi reputasi dan XP sesuai Global Constraints, `settled = true`, lalu mengembalikan record hari ini. Idempoten.
- `spawnPatient`: `SpawnOptions.symptom` diganti `complaintId?: string; variantId?: string`.
  - Pasien `otc`/`canceller`: 60% kasus keluhan.
  - 40% sisanya menyebut nama produk. Dari kelompok ini, 25% menjadi kasus `permintaan` dan sisanya pembelian biasa dari produk yang `!prescriptionOnly`.
  - Umur diambil dari `variant.umur`, gender dari `variant.gender` bila ada, `need` = label keluhan.

- [ ] **Step 1: Tulis tes yang gagal** di `src/tests/unit/otcCases.test.ts`:
  - `answerFor` memakai jawaban varian bila ada, selain itu jawaban bawaan.
  - `askAnamnesis`: kesabaran turun 3 sekali per pertanyaan; pertanyaan ulang tidak memotong; pasien skenario tidak terpotong.
  - `evaluateOtcCase` (varian `sakit-kepala-hamil`):
    - tanya `hamil-menyusui` + beri `pct-500` + semua pio wajib → `predikat 'tepat'`, `score ≥ 85`;
    - tanpa bertanya + beri `ibu-200` → `predikat 'berbahaya'`, `terlewat` memuat `'hamil-menyusui'`, `obatTidakTepat[0].berbahaya === true`.
  - Varian rujuk (`sakit-kepala-hipertensi-hebat`): keputusan `rujuk` → `keputusan.benar`; keputusan `beri` → `benar: false`, `predikat` bukan `tepat`.
  - Pelanggaran: `minta-amoksisilin` + beri `amox-500` → `pelanggaran[0].kind === 'keras-tanpa-resep'`, `predikat === 'tidak-tepat'`.
  - Pengecoh: memilih satu `pioPengecoh` → `pioKeliru.length === 1` dan nilai turun.
  - `decideOtc` `rujuk` → pasien `done`, transaksi terbuka dibatalkan, `caseLog.length === 1`.
  - `settleCaseLog`: dua panggilan berturut-turut hanya mengubah reputasi sekali; XP hanya untuk `handledBy === 'player'`.
  - Review Focus 2: pasien bertanya 3× lalu `patientLeaves` → `caseLog` kosong, `stats.patientsLeft` +1.
  - Review Focus 3: kategori `canceller` → `decideOtc('beri')`, lalu `cancelSale` → tepat satu `CaseRecord`, dan `settleCaseLog` memberi efek sekali.

  Di `content.test.ts` (konsistensi kasus, berlaku juga untuk konten Task 9):
  - setiap id di `produkWajib`/`produkOpsional`/`produkTidakTepat`/`permintaan` ada di `MEDICINES`;
  - setiap `saranWajib` ada di `saran`;
  - setiap kunci `pioWajib` ada di monografi;
  - **tidak ada produk wajib/opsional yang `monograph.hindari` beririsan dengan `variant.profil`**;
  - setiap `pertanyaanKunci` punya jawaban khusus di `variant.jawaban`;
  - varian `permintaan` punya `pembuka`;
  - id varian unik.
- [ ] **Step 2: Jalankan** `npx vitest run src/tests/unit/otcCases.test.ts src/tests/unit/content.test.ts`. Harapan: GAGAL.
- [ ] **Step 3: Implementasi** sesuai Interfaces.
  - Hapus `SYMPTOM_PRODUCTS`, `askDetails`, dan `evaluateOtcSelection` versi keluhan.
  - `sendToCheckout` hanya untuk pembelian biasa; `decideOtc` untuk kasus.
  - `declineOtc` (stok kosong) tetap ada, memakai produk wajib varian untuk cek stok.
  - Perbarui tes lama: ganti `symptom` → `complaintId`, dan alur keluhan memakai `decideOtc`.
- [ ] **Step 4: Jalankan** `npm run typecheck && npx vitest run`. Harapan: LULUS (UI belum diperbarui boleh menyisakan galat komponen yang diselesaikan di Task 5; jika `panels.test.tsx` gagal karena UI lama, tandai tes itu sebagai milik Task 5, jangan dilewati).
- [ ] **Step 5: Commit** — `git commit -m "Mesin kasus swamedikasi: anamnesis, keputusan, penilaian, caseLog"`

### Task 5: Layar pelayanan obat bebas (UI) + tutorial & pelajaran

**Files:**
- Create: `src/components/panels/OtcService.tsx` (memindahkan `OtcService` + `ProductPicker` dari `ServicePanel.tsx`)
- Modify: `src/components/panels/ServicePanel.tsx` (impor, tombol 📖 membuka `ReferenceBook compact` di panel samping dalam modal yang sama)
- Modify: `src/domain/guidance.ts:21,119`, `src/data/tutorial.ts` (langkah "Layani pasien"), `src/data/lessons.ts` (`lesson-otc` ditulis ulang: dengarkan → tanya → putuskan → informasi obat → kasir), `src/services/ai/aiService.ts:115-117` (kalimat pembuka dari `variant.pembuka ?? complaint.pembuka`)
- Modify: `e2e/gameplay.spec.ts:46-55`
- Test: `src/tests/components/panels.test.tsx`

**Interfaces:**
- Consumes: `askAnamnesis`, `counselingOptions`, `decideOtc`, `findCase`, `ANAMNESIS_QUESTIONS`, `ReferenceBook`, `GolonganBadge`.
- UI (testid):
  - tombol pertanyaan `ask-<questionId>`;
  - kartu pasien `patient-card` (baris jawaban `answer-<questionId>`);
  - pilihan keputusan `decision-<decision>` (radio; `tolak` hanya untuk kasus permintaan);
  - opsi konseling `pio-<id>` (checkbox; muncul setelah keranjang berisi, untuk `beri`/`beri-dan-rujuk`; saran non-obat juga untuk `saran-nonobat`/`rujuk`);
  - tombol kirim `send-checkout` (untuk `beri*`) / `confirm-decision` (keputusan lain);
  - umpan balik langsung Mode Pembelajaran `case-feedback`.
- Petunjuk "aturan simulasi menganggap sesuai…" dihapus. Di Mode Pembelajaran, ganti dengan pengingat netral: "Tanyakan dulu: untuk siapa, kondisi khusus, obat lain".
- Pasien skenario tutorial: `complaintId 'sakit-kepala'`, `variantId 'sakit-kepala-dewasa'`.

- [ ] **Step 1: Tulis tes yang gagal** di `panels.test.tsx`:
  - pasien `sakit-kepala-hamil` → klik `ask-hamil-menyusui` → `answer-hamil-menyusui` memuat "hamil";
  - tambah `pct-500` → muncul `pio-pct-500:…` → centang semua yang wajib → klik `send-checkout` → status pasien `checkout` dan `caseLog.length === 1`;
  - Mode Karier: `case-feedback` tidak ada;
  - Mode Pembelajaran: `case-feedback` memuat "Tepat";
  - varian rujuk → pilih `decision-rujuk` → `confirm-decision` → pasien `done`;
  - menambah `amox-500` ke keranjang tidak dinonaktifkan, dan setelah kirim muncul notifikasi peringatan pelanggaran.
- [ ] **Step 2: Jalankan** `npx vitest run src/tests/components/panels.test.tsx`. Harapan: GAGAL.
- [ ] **Step 3: Implementasi UI.**
  - Tata letak dua kolom: kiri pertanyaan + kartu pasien; kanan keputusan + pemilih produk + keranjang + konseling.
  - Perbarui tutorial, pelajaran, AI, dan E2E. Pada E2E, setelah `patient-dialogue`, klik `ask-untuk-siapa`, tambah `pct-500`, centang semua `pio-*` wajib (`[data-required="true"]`), lalu `send-checkout`.
- [ ] **Step 4: Jalankan** `npm run check && npm run test:e2e`. Harapan: LULUS.
- [ ] **Step 5: Commit** — `git commit -m "Layar pelayanan obat bebas: anamnesis, keputusan, konseling"`

### Task 6: Pegawai melayani kasus

**Files:**
- Modify: `src/domain/employees.ts:160-170, 261-290, ~347`
- Test: `src/tests/integration/gameplay.test.ts` (describe "Integrasi pegawai")

**Interfaces:**
- Consumes: `findCase`, `golonganViolations`, `recordCase`, `evaluateOtcCase`.
- Perilaku `employeeResolvePatient` untuk pasien ber-`complaintId`. `correct = chance(0.55 + skill × 0.45)` seperti sekarang.
  - **Benar:** `asked = pertanyaanKunci`, keputusan = varian. Untuk `beri*`, satu produk tersedia di rak dari tiap kelompok `produkWajib`, dengan pio = semua yang wajib.
  - **Salah:** `asked = []`. Bila ada `produkTidakTepat` dengan stok rak, berikan itu; selain itu ubah `rujuk` → `beri` produk pertama keluhan yang tersedia, atau `beri*` → lewati semua pio wajib.
  - Rak kosong untuk keputusan `beri*`: perilaku lama (habis/ada di gudang).
  - **Asisten** (`role === 'assistant'`) + varian yang produk tepatnya hanya OWA: pasien dikembalikan ke antrean dengan `blockedUntil = now + 600` (pola yang sama dengan apoteker ragu di `employees.ts:347`) dan notifikasi "butuh apoteker".
  - Semua kasus dicatat lewat `recordCase` dengan `handledBy = e.id`, `handledByName = e.name`.

- [ ] **Step 1: Tulis tes yang gagal:**
  - asisten dengan `skill = 1` melayani `sakit-kepala-hamil` → `caseLog[0].handledBy === employee.id` dan `predikat === 'tepat'`;
  - pegawai dengan `skill = 0` dan seed yang menghasilkan salah → `predikat !== 'tepat'`;
  - asisten + varian OWA → pasien kembali `waiting` dengan `blockedUntil > now`, dan `caseLog` kosong;
  - Review Focus 5: stok rak `pct-500` dikosongkan → pasien pergi dengan notifikasi stok dan tidak ada `CaseRecord` `tepat` palsu.
- [ ] **Step 2: Jalankan** `npx vitest run src/tests/integration`. Harapan: GAGAL.
- [ ] **Step 3: Implementasi.**
- [ ] **Step 4: Jalankan** `npm run check && npm run test:e2e`. Harapan: LULUS.
- [ ] **Step 5: Commit & push** — `git commit -m "Pegawai melayani kasus swamedikasi"` lalu `git push origin main-d6g5uu`.

---

## Tahap 3 — Evaluasi akhir hari

### Task 7: Penyelesaian saat tutup hari + tab Evaluasi

**Files:**
- Modify: `src/domain/simulation.ts:63-110` (`closeDay` memanggil `settleCaseLog`, mengisi `caseReviews` pada laporan, dan memangkas `caseLog` ke record yang belum `settled`)
- Create: `src/components/panels/CaseReview.tsx`
- Modify: `src/components/panels/ReportPanel.tsx` (tab "Evaluasi pelayanan", testid `tab-case-review`)
- Modify: `src/data/missions.ts`, `src/data/achievements.ts` (1 misi "Rujuk dengan tepat 2 pasien" dari `referralsCorrect`; 1 pencapaian "10 kasus swamedikasi tepat" dari `otcCasesTepat`)
- Test: `src/tests/unit/progression.test.ts` atau `src/tests/unit/caseLog.test.ts` (baru), `src/tests/components/caseReview.test.tsx` (baru)

**Interfaces:**
- Consumes: `settleCaseLog`, `CaseRecord`, `openPanel('reference', { medicineId })` (Task 3).
- Produces (UI): `CaseReview({ records: CaseRecord[] })`.
  - **Ringkasan:** jumlah per predikat dan pola berulang. Pola = pertanyaan kunci yang terlewat ≥ 2×, dengan kalimat "2× tidak menanyakan kehamilan".
  - **Kartu per kasus** (`case-card-<id>`):
    - nama, umur, keluhan;
    - "Dilayani: kamu / <nama pegawai>";
    - yang dilakukan dan yang seharusnya;
    - `penjelasan`, pertanyaan terlewat, obat tidak tepat beserta alasan, pelanggaran (`violationText`), poin informasi terlewat/keliru;
    - tautan `case-ref-<medicineId>` yang membuka panel `reference` dengan `medicineId`.
  - Laporan hari tanpa kasus menampilkan `Empty` "Belum ada kasus swamedikasi hari ini."

- [ ] **Step 1: Tulis tes yang gagal:**
  - `closeDay` dengan 2 kasus (1 tepat, 1 berbahaya) → reputasi berubah +0,5 −3 dibanding tanpa kasus, `reports.at(-1).caseReviews.length === 2`, `caseLog.length === 0`;
  - Review Focus 3: `closeDay` dipanggil lagi (gagal karena fase bukan `open`) dan muat-ulang simpanan → reputasi tidak berubah lagi;
  - `CaseReview` render: ringkasan memuat "Berbahaya", kartu memuat nama pegawai, dan klik `case-ref-ibu-200` memanggil `openPanel('reference', { medicineId: 'ibu-200' })`.
- [ ] **Step 2: Jalankan** tes tersebut. Harapan: GAGAL.
- [ ] **Step 3: Implementasi** penyelesaian, tab, misi, dan pencapaian.
- [ ] **Step 4: Jalankan** `npm run check && npm run test:e2e`. Harapan: LULUS.
- [ ] **Step 5: Commit** — `git commit -m "Evaluasi akhir hari: pembahasan kasus bernada mentor"`

### Task 8: Umpan balik langsung Mode Pembelajaran (penyempurnaan) & ulasan performa

**Files:**
- Modify: `src/components/panels/OtcService.tsx` (`case-feedback` memakai `CaseReview` versi satu kartu)
- Modify: `src/services/ai/aiService.ts` (`performanceReview` menyebut jumlah kasus tepat/berbahaya dari `caseReviews`; templat otomatis juga)
- Test: `src/tests/unit/ai.test.ts`, `src/tests/components/panels.test.tsx`

**Interfaces:**
- Consumes: `CaseReview` (Task 7) — ekspor tambahan `CaseCard({ record: CaseRecord })` dari berkas yang sama.

- [ ] **Step 1: Tulis tes yang gagal:**
  - `performanceReview` lokal untuk laporan dengan 1 kasus berbahaya memuat "berbahaya";
  - di Mode Pembelajaran `case-feedback` memuat penjelasan varian.
- [ ] **Step 2: Jalankan.** Harapan: GAGAL.
- [ ] **Step 3: Implementasi.**
- [ ] **Step 4: Jalankan** `npm run check && npm run test:e2e`. Harapan: LULUS.
- [ ] **Step 5: Commit & push** — `git commit -m "Umpan balik kasus di Mode Pembelajaran & ulasan performa"` lalu `git push origin main-d6g5uu`.

---

## Tahap 4 — Konten gelombang 1 & dokumen tinjauan

### Task 9: Konten gelombang 1

**Files:**
- Modify: `src/data/medicines.ts` (produk baru + `INFO_TOPICS` ±20, dengan `rujukan` dan `status`), `src/data/monographs.ts`, `src/data/otcCases.ts`, `src/data/referenceGuides.ts` (`tanda-bahaya` per keluhan), `src/data/suppliers.ts` (produk baru masuk daftar pemasok yang sesuai)
- Modify: `src/domain/newGame.ts` (stok awal produk baru secukupnya)
- Test: `src/tests/unit/content.test.ts`

**Isi (semua `draf-tinjau`, rujukan ISO/MIMS/DOEN/Permenkes):**
- **Produk baru ±15–25**, mencakup:
  - antidiare (mis. attapulgit, zinc anak), laksatif (bisakodil, laktulosa), antimabuk (dimenhidrinat);
  - obat sariawan (mis. povidon iodin kumur/triamsinolon pasta OWA), antijamur topikal (mis. mikonazol krim OWA, asam salisilat-sulfur), analgesik topikal (metil salisilat);
  - beberapa OWA umum (mis. ranitidin tidak dipakai karena ditarik; pilih yang masih beredar), alat (oralit tetap), dan satu-dua produk tidak tepat yang realistis untuk pengecoh varian.

  Masing-masing dengan golongan, peringatan P (bila bebas terbatas), OWA/OOT/prekursor, monografi, dan stok awal.
- **Keluhan** — 8 lama dilengkapi ditambah 5 baru: diare, sembelit, nyeri otot/sendi, mabuk perjalanan, sariawan, panu/kurap. Masing-masing 3–6 varian, sehingga total varian keluhan 45–60. Setiap keluhan minimal 1 varian rujuk atau beri-dan-rujuk (tanda bahaya), dan minimal 1 varian kondisi khusus (hamil/menyusui/anak/lansia/penyakit penyerta/obat lain).
- **Kasus permintaan ±8:**
  - ibu hamil minta ibuprofen;
  - minta antasida sambil minum obat lain (jarak minum);
  - minta amoksisilin tanpa resep;
  - minta asam mefenamat/OWA di atas batas;
  - minta sirup DMP banyak (OOT);
  - minta CTM untuk pengemudi;
  - minta obat keras lain;
  - minta parasetamol untuk anak 1 tahun (sediaan/dosis).
- **Pertanyaan informasi ±20** gaya PIO (penyimpanan, cara pakai sediaan, kedaluwarsa, interaksi makanan, puasa, pembuangan obat), dengan `rujukan` dan `status`.

- [ ] **Step 1: Perluas tes konsistensi** di `content.test.ts`:
  - jumlah keluhan `kind:'keluhan'` ≥ 13, varian keluhan ≥ 45, kasus permintaan ≥ 8, `INFO_TOPICS` ≥ 20, produk baru ≥ 15 (total `MEDICINES` ≥ 53);
  - setiap keluhan punya varian `rujuk` atau `beri-dan-rujuk`;
  - setiap produk baru dipakai minimal di satu varian atau tersedia di pemasok;
  - aturan konsistensi Task 4 berlaku untuk semua konten.
- [ ] **Step 2: Jalankan** `npx vitest run src/tests/unit/content.test.ts`. Harapan: GAGAL (hitungan).
- [ ] **Step 3: Tulis konten.**
- [ ] **Step 4: Jalankan** `npm run check && npm run test:e2e`. Harapan: LULUS.
- [ ] **Step 5: Commit** — `git commit -m "Konten gelombang 1 (draf tinjau): produk, keluhan, kasus permintaan, pertanyaan informasi"`

### Task 10: Dokumen tinjauan & dokumentasi

**Files:**
- Create: `src/content/reviewDocs.ts` (fungsi murni pembuat markdown)
- Create: `src/tests/unit/reviewDocs.test.ts`
- Create (dihasilkan): `docs/review/golongan-monografi.md`, `docs/review/kasus-swamedikasi.md`, `docs/review/pertanyaan-informasi.md`, `docs/review/panduan-referensi.md`
- Modify: `package.json` (`"content:review": "vitest run src/tests/unit/reviewDocs.test.ts -u"`)
- Modify: `GAME_DESIGN.md` (bagian Pasien & golongan), `PROJECT_STATUS.md` (bagian Proyek 2), `TESTING.md`, `README.md` (cara meninjau konten)

**Interfaces:**
- Produces: `buildReviewDocs(): Record<'golongan-monografi' | 'kasus-swamedikasi' | 'pertanyaan-informasi' | 'panduan-referensi', string>`
  - Tiap dokumen diawali petunjuk: "Ubah kolom Catatan; Claude memasukkan koreksi ke data lalu menjalankan `npm run content:review`".
  - Tabel satu baris per entri: id, isi ringkas (untuk varian: profil, jawaban kunci, keputusan, produk wajib/opsional, PIO wajib, saran, penjelasan), rujukan, status, dan kolom **Catatan** kosong.
  - Urutan deterministik.
- Tes: `expect(docs[k]).toMatchFileSnapshot('../../../docs/review/' + k + '.md')` untuk tiap kunci. Tanpa `-u`, tes gagal bila data berubah tanpa membuat ulang dokumen.

- [ ] **Step 1: Tulis tes** (`reviewDocs.test.ts`) beserta satu tes unit kecil: dokumen kasus memuat id `sakit-kepala-hamil` dan header kolom "Catatan".
- [ ] **Step 2: Jalankan** `npx vitest run src/tests/unit/reviewDocs.test.ts`. Harapan: GAGAL (modul tidak ada).
- [ ] **Step 3: Implementasi**, lalu `npm run content:review` untuk membuat berkas.
- [ ] **Step 4: Jalankan** `npm run check && npm run test:e2e`. Harapan: LULUS, dan `docs/review/*.md` terisi.
- [ ] **Step 5: Commit & push** — `git commit -m "Dokumen tinjauan konten & dokumentasi Proyek 2"` lalu `git push origin main-d6g5uu`.
