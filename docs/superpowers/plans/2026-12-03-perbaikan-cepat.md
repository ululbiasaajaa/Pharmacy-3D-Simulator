# Perbaikan Cepat (Kuis Diacak + Gerus/Campur Singkat dengan Pertanyaan Teknik) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Opsi kuis informasi tidak lagi bisa ditebak dari posisi, dan racikan lebih singkat tetapi menilai teknik farmasi.

**Architecture:** Fungsi murni `optionOrder` (hash string → mulberry32 → Fisher–Yates) mengacak tampilan opsi tanpa mengubah state atau format simpanan. Logika ritme dipisah ke modul murni `rhythm.ts` agar bisa diuji. Pertanyaan teknik adalah data per resep (`techniqueChecks`) yang dinilai di `evaluateCompounding` dan ditampilkan lewat komponen baru `TechniqueQuestion` sebelum stasiun gerus/campur/bagi.

**Tech Stack:** React 19, TypeScript, Vitest + Testing Library, Zustand/immer.

**Spec:** `docs/superpowers/specs/2026-12-03-perbaikan-cepat-design.md`

## Global Constraints

- `src/domain/**` tetap murni dan deterministik: tanpa `Math.random`, `Date`, atau `performance` di domain.
- Format simpanan tidak berubah dan tidak perlu migrasi (`looseObject`); `techniqueAnswers` hanya state UI.
- `data-testid` lama tetap ada: `rhythm-Gerus`, `rhythm-Aduk`, `step-*`, `start-*`, `submit-compounding`.
- Ritme: 4 ketukan, periode penanda 1,2 detik, jeda minimum antar-ketukan 0,5 detik, zona hijau ≥ 0,7, zona kuning ≥ 0,45 (ambang skor sama seperti sekarang).
- Pertanyaan teknik salah atau tidak dijawab: −15 per pertanyaan, tidak kritis; syarat lulus tetap (skor ≥ 60 dan tanpa kesalahan kritis).
- Teks UI berbahasa Indonesia.
- Tidak ada commit/push tanpa persetujuan eksplisit pengguna; perubahan tetap di working tree.
- Selesai = `npm run check` dan `npm run test:e2e` lulus.

## Review Focus

1. "↺ Ulangi dari awal" atau penyerahan yang gagal harus menghapus jawaban teknik, sehingga pertanyaan muncul lagi → tes di Task 4.
2. Klik ganda/kedua pada opsi teknik tidak boleh mengganti jawaban pertama (opsi dikunci setelah dijawab) → tes di Task 4.
3. Resep tanpa `techniqueChecks` (resep baru kelak) dinilai seperti sebelumnya tanpa penalti → tes di Task 3.
4. Ketukan tepat di batas jeda 0,5 detik dihitung (bukan ditolak) → tes di Task 2.
5. Urutan opsi kuis harus sama setelah simpan/muat, jadi hanya boleh bergantung pada `patient.id + topic.id` → tes determinisme di Task 1.

---

### Task 1: Pengacak opsi deterministik + kuis informasi

**Files:**
- Create: `src/domain/optionOrder.ts`
- Modify: `src/components/panels/ServicePanel.tsx:243-263` (`InfoService`)
- Test: `src/tests/unit/optionOrder.test.ts` (baru), `src/tests/components/panels.test.tsx` (tambah describe)

**Interfaces:**
- Produces: `optionOrder(seed: string, n: number): number[]` — permutasi `0..n-1`, sama untuk seed yang sama. Dipakai Task 4.

- [ ] **Step 1: Tulis tes unit yang gagal** di `src/tests/unit/optionOrder.test.ts`

```ts
import { describe, expect, it } from 'vitest';
import { optionOrder } from '@/domain/optionOrder';

describe('optionOrder', () => {
  it('menghasilkan permutasi 0..n-1', () => {
    for (const [seed, n] of [['a', 3], ['PS12hours', 5], ['x', 1]] as const) {
      expect([...optionOrder(seed, n)].sort((a, b) => a - b)).toEqual([...Array(n).keys()]);
    }
    expect(optionOrder('kosong', 0)).toEqual([]);
  });
  it('deterministik untuk seed yang sama', () => {
    expect(optionOrder('PS7storage', 3)).toEqual(optionOrder('PS7storage', 3));
  });
  it('posisi opsi pertama bervariasi antar-seed', () => {
    const pos = new Set(Array.from({ length: 30 }, (_, i) => optionOrder(`PS${i}hours`, 3).indexOf(0)));
    expect(pos.size).toBe(3);
  });
});
```

- [ ] **Step 2: Jalankan, pastikan gagal** — `npx vitest run src/tests/unit/optionOrder.test.ts` → FAIL (modul tidak ada).
- [ ] **Step 3: Implementasikan `optionOrder(seed: string, n: number): number[]`** di `src/domain/optionOrder.ts`: hash string (FNV-1a 32-bit) sebagai state awal `mulberry32` dari `./rng`, lalu Fisher–Yates pada `[0..n-1]`.
- [ ] **Step 4: Jalankan tes unit** → PASS.
- [ ] **Step 5: Tulis tes komponen yang gagal** di `panels.test.tsx` (describe `'Kuis informasi'`):

```ts
it('opsi tampil teracak sesuai optionOrder dan jawaban benar dinilai benar', async () => {
  const id = useGame.getState().act((s) => {
    const p = spawnPatient(s, { category: 'info', scripted: true })!;
    callNextPatient(s, p.id);
    return p.id;
  })!;
  render(<ServicePanel />);
  const p = useGame.getState().game!.patients.find((x) => x.id === id)!;
  const topic = INFO_TOPICS.find((t) => t.id === p.infoTopicId)!;
  const shown = screen.getAllByTestId(/^info-option-/).map((b) => b.textContent);
  expect(shown).toEqual(optionOrder(p.id + topic.id, topic.options.length).map((i) => topic.options[i]));
  fireEvent.click(screen.getByRole('button', { name: topic.options[topic.correct] }));
  expect(await screen.findByText(/Tepat\./)).toBeInTheDocument();
});
```

- [ ] **Step 6: Jalankan, pastikan gagal** — `npx vitest run src/tests/components/panels.test.tsx -t "Kuis informasi"` → FAIL (testid `info-option-*` belum ada).
- [ ] **Step 7: Ubah `InfoService`**: render `optionOrder(p.id + topic.id, topic.options.length)`; tiap tombol `key={orig}`, `data-testid={`info-option-${pos}`}`, dan `answerInfo(s, p.id, orig)` tetap menerima indeks asli. Domain tidak berubah.
- [ ] **Step 8: Jalankan kedua berkas tes** → PASS.

### Task 2: Ritme gerus/campur dipersingkat + anti-spam

**Files:**
- Create: `src/domain/rhythm.ts`
- Modify: `src/components/panels/CompoundingPanel.tsx:101-142` (`RhythmStation`)
- Test: `src/tests/unit/rhythm.test.ts` (baru)

**Interfaces:**
- Produces:
  - `RHYTHM: { taps: 4; periodSec: 1.2; minGapSec: 0.5; green: 0.7; amber: 0.45 }`
  - `markerPos(tSec: number): number` — `(sin(2π·t/periodSec) + 1) / 2`, rentang [0, 1]
  - `scoreTap(pos: number): 0 | 0.5 | 1` — ≥ green → 1, ≥ amber → 0,5, selain itu 0
  - `acceptTap(lastTapSec: number | null, nowSec: number): boolean` — `true` bila `lastTapSec === null` atau selisih ≥ `minGapSec`

- [ ] **Step 1: Tulis tes yang gagal** di `src/tests/unit/rhythm.test.ts`:
  - `RHYTHM.taps === 4`, `RHYTHM.periodSec === 1.2`, `RHYTHM.minGapSec === 0.5`.
  - `scoreTap(0.7) === 1`, `scoreTap(0.5) === 0.5`, `scoreTap(0.2) === 0`.
  - `acceptTap(null, 0) === true`, `acceptTap(1.0, 1.2) === false`, `acceptTap(1.0, 1.5) === true` (batas tepat 0,5 diterima — Review Focus 4).
  - Spam: ketukan tiap 0,05 detik dari t = 0 sampai 1,2 → jumlah ketukan yang diterima **dan** jatuh di zona hijau ≤ 1.
  - Pemain ideal mengetuk di puncak `t_k = 0.3 + k·1.2` (k = 0..3): semua diterima, semua bernilai 1, ketukan terakhir ≤ 5 detik.
- [ ] **Step 2: Jalankan, pastikan gagal** — `npx vitest run src/tests/unit/rhythm.test.ts` → FAIL.
- [ ] **Step 3: Implementasikan `src/domain/rhythm.ts`** sesuai Interfaces.
- [ ] **Step 4: Jalankan tes** → PASS.
- [ ] **Step 5: Ubah `RhythmStation`** agar memakai `RHYTHM.taps`, `markerPos(t)`, `scoreTap`, dan `acceptTap` (simpan waktu ketukan terakhir di `useRef`). Ketukan yang ditolak tidak menambah hitungan dan memutar suara `'click'`. Teks petunjuk: `Ketukan {n}/{RHYTHM.taps} · klik saat penanda di zona hijau`. `data-testid` tetap `rhythm-${verb}`.
- [ ] **Step 6: `npx vitest run`** → semua PASS (tidak ada tes lama yang bergantung pada 10 ketukan).

### Task 3: Data & penilaian pertanyaan teknik

**Files:**
- Modify: `src/domain/types.ts:389-430` (`CompoundingRecipe`, `CompoundingAttempt`, tipe baru)
- Modify: `src/data/recipes.ts` (tambah `techniqueChecks` ke tiga resep)
- Modify: `src/domain/compounding.ts:81-151` (`evaluateCompounding`)
- Test: `src/tests/unit/compounding.test.ts`

**Interfaces:**
- Produces:
  - `interface TechniqueCheck { id: string; step: 'grind' | 'mix' | 'divide'; question: string; options: string[]; correct: number; explanation: string }`
  - `CompoundingRecipe.techniqueChecks?: TechniqueCheck[]`
  - `CompoundingAttempt.techniqueAnswers?: Record<string, number>` (id pertanyaan → indeks opsi asli)
  - `export const TECHNIQUE_PENALTY = 15` di `compounding.ts`

- [ ] **Step 1: Perbarui helper `perfect()`** di `compounding.test.ts` agar menyertakan `techniqueAnswers: Object.fromEntries((recipe.techniqueChecks ?? []).map((c) => [c.id, c.correct]))`. Lalu tulis tes yang gagal:
  - `'setiap resep punya pertanyaan teknik yang valid'`: untuk tiap `RECIPES`, `techniqueChecks.length ≥ 1`; tiap pertanyaan punya 3 opsi, `0 ≤ correct < 3`, `recipe.steps.includes(step)`, `explanation` tidak kosong; semua `id` unik lintas resep.
  - `'jawaban teknik salah mengurangi 15 per pertanyaan, tidak kritis'`: resep ZnO dengan kedua jawaban = 1 → `score === 70`, `passed === true`, dan feedback memuat kedua `explanation`.
  - `'pertanyaan teknik yang tidak dijawab dihitung salah'`: `techniqueAnswers` dihapus → `score === 70`.
  - `'resep tanpa techniqueChecks tidak kena penalti'` (Review Focus 3): `evaluateCompounding({ ...recipe, techniqueChecks: undefined }, { ...perfect('x'), techniqueAnswers: undefined })` → `score === 100`.
- [ ] **Step 2: Jalankan, pastikan gagal** — `npx vitest run src/tests/unit/compounding.test.ts` → FAIL.
- [ ] **Step 3: Tambah tipe** di `types.ts` sesuai Interfaces.
- [ ] **Step 4: Isi `techniqueChecks`** di `recipes.ts`. Teks pertanyaan dan opsi disalin persis dari tabel spec. `correct: 0` untuk semua karena urutan tampil selalu diacak `optionOrder`. Id dan penjelasan:

| Resep | id | step | explanation |
|---|---|---|---|
| `rcp-zno-salep` | `zno-grind` | grind | ZnO tidak larut dalam basis. Partikelnya harus dihaluskan dulu agar salep tidak terasa kasar dan tersebar merata. |
| `rcp-zno-salep` | `zno-mix` | mix | Levigasi dengan sebagian kecil basis, lalu penambahan sisa basis sedikit demi sedikit, mencegah ZnO menggumpal sehingga salep homogen. |
| `rcp-bedak-salisil` | `salisil-grind` | grind | Asam salisilat berupa hablur jarum yang sulit digerus kering. Sedikit etanol 95% membantu menghaluskannya dan akan menguap saat digerus. |
| `rcp-bedak-salisil` | `salisil-mix` | mix | Bahan yang jumlahnya sedikit harus diencerkan bertahap dengan talk agar tersebar merata, lalu diayak. |
| `rcp-puyer-vitc` | `vitc-grind` | grind | Vitamin C mudah rusak oleh panas, cahaya, dan lembap. Kerjakan cepat dan segera kemas dalam wadah tertutup yang terlindung cahaya. |
| `rcp-puyer-vitc` | `vitc-divide` | divide | Setiap bungkus harus berisi dosis yang sama, jadi serbuk dibagi rata setelah campurannya homogen. |

- [ ] **Step 5: Tambah penilaian** di `evaluateCompounding`, setelah pemeriksaan etiket dan sebelum skor dibatasi: untuk setiap `recipe.techniqueChecks ?? []`, bila `attempt.techniqueAnswers?.[c.id] !== c.correct`, maka `score -= TECHNIQUE_PENALTY` dan push `` `Teknik "${STEP_LABELS[c.step]}" kurang tepat: ${c.explanation}` `` (impor `STEP_LABELS` dari `@/data/recipes`). Kesalahan ini tidak menyetel `critical`.
- [ ] **Step 6: Jalankan tes** → PASS (termasuk tes `submitCompounding` lama yang memakai `perfect()`).

### Task 4: Pertanyaan teknik di Meja Peracikan + dokumentasi

**Files:**
- Create: `src/components/panels/TechniqueQuestion.tsx`
- Modify: `src/components/panels/CompoundingPanel.tsx:144-294` (`Workbench`)
- Modify: `GAME_DESIGN.md` (bagian "Peracikan"), `PROJECT_STATUS.md` (bagian fase baru di atas "Fase kualitas kendaraan")
- Test: `src/tests/components/compounding.test.tsx` (baru)

**Interfaces:**
- Consumes: `optionOrder` (Task 1), `TechniqueCheck`, `CompoundingAttempt.techniqueAnswers` (Task 3)
- Produces: `TechniqueQuestion({ check, seed, answer, onAnswer }: { check: TechniqueCheck; seed: string; answer: number | undefined; onAnswer: (orig: number) => void })`. Opsi tampil menurut `optionOrder(seed, n)` dengan `data-testid={`technique-${check.id}-${pos}`}`; semua opsi `disabled` setelah `answer !== undefined`; setelah dijawab tampil `Callout` sukses/galat berisi "Tepat." / "Kurang tepat." + `check.explanation`.

- [ ] **Step 1: Tulis tes komponen yang gagal** di `src/tests/components/compounding.test.tsx`. Setup: `useUi.getState().reset()`; `useGame.getState().startNew({ mode: 'learning', playerName: 'Uji', pharmacyName: 'Uji', seed: 5, skipTutorial: true })`; `act(s => { addBatch(s, 'zno', 100, 300); addBatch(s, 'vas-alb', 500, 300); createCompoundingOrder(s, 'rcp-zno-salep'); })`; `render(<CompoundingPanel />)`; klik `start-<id pesanan terakhir>`. Tes:
  - `'pertanyaan teknik muncul sebelum mini-game gerus'`: klik `step-grind` → teks "Bagaimana menyiapkan ZnO sebelum dicampur basis?" tampil dan `queryByTestId('rhythm-Gerus')` null; klik opsi benar (by role/name) → teks /ZnO tidak larut dalam basis/ tampil dan `getByTestId('rhythm-Gerus')` ada.
  - `'opsi terkunci setelah dijawab'` (Review Focus 2): klik satu opsi salah → semua tombol `technique-zno-grind-*` `toBeDisabled()`.
  - `'Ulangi dari awal menghapus jawaban teknik'` (Review Focus 1): jawab, klik "↺ Ulangi dari awal", klik `step-grind` lagi → opsi aktif kembali dan `rhythm-Gerus` tidak tampil.
- [ ] **Step 2: Jalankan, pastikan gagal** — `npx vitest run src/tests/components/compounding.test.tsx` → FAIL.
- [ ] **Step 3: Buat `TechniqueQuestion`** sesuai Interfaces, memakai `Button` dan `Callout` dari `@/components/ui/primitives`.
- [ ] **Step 4: Ubah `Workbench`**:
  - untuk langkah aktif `grind`/`mix`/`divide`, cari `recipe.techniqueChecks?.find(c => c.step === active)`;
  - bila ada, render `TechniqueQuestion` dengan `seed = order.id + check.id`, dan render stasiun (Rhythm atau input bagi) **hanya** setelah dijawab;
  - `onAnswer` mengisi `attempt.techniqueAnswers[check.id]` hanya bila belum ada;
  - `reset()` (dipakai juga saat penyerahan gagal) mengosongkan `techniqueAnswers`.
- [ ] **Step 5: Jalankan tes komponen** → PASS.
- [ ] **Step 6: Perbarui dokumentasi**:
  - `GAME_DESIGN.md` §Peracikan: gerus/campur 4 ketukan dengan anti-spam; tiap racikan punya pertanyaan teknik (−15 bila salah, tidak kritis) yang penjelasannya langsung tampil.
  - `PROJECT_STATUS.md`: bagian baru "Perbaikan cepat: kuis & peracikan (2026-12-03)" berisi temuan, perubahan, dan hasil uji.

### Task 5: Verifikasi menyeluruh

- [ ] **Step 1:** `npm run check` → typecheck, lint, seluruh Vitest, dan build lulus.
- [ ] **Step 2:** `npm run test:e2e` → 2/2 lulus.
- [ ] **Step 3:** Uji manual di browser (dev server, Learning Mode):
  - satu pasien informasi: urutan opsi berbeda antar-pasien;
  - satu racikan ZnO: pertanyaan teknik muncul sebelum gerus dan campur, ritme selesai ±4–5 detik, dan klik cepat tidak menaikkan hitungan.
