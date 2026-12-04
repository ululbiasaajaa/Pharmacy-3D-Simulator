import { ANAMNESIS } from './config';
import { fail, medicineById, notify, ok, type Result } from './core';
import { recordCase } from './caseLog';
import { golonganViolations, violationText } from './golongan';
import { optionOrder } from './optionOrder';
import { cancelSale, findSale } from './pos';
import { finishPatient, toCheckout } from './progression';
import { pick, weightedPick } from './rng';
import { OTC_COMPLAINTS, type OtcComplaint, type OtcVariant } from '@/data/otcCases';
import { CASE_TAG_LABELS, monographOf } from '@/data/monographs';
import { MEDICINES } from '@/data/medicines';
import type { AnamnesisQuestionId, CaseEvaluation, CasePredikat, GameState, OtcDecision, Patient, Violation } from './types';

/**
 * Mesin kasus swamedikasi: memilih kasus, anamnesis, opsi konseling, penilaian, dan keputusan.
 * Penilaian (`evaluateOtcCase`) murni; konsekuensi XP/reputasi diberikan saat tutup hari (caseLog).
 */

/** Bobot nilai per aspek (total 100). */
export const CASE_WEIGHTS = { anamnesis: 25, keputusan: 30, obat: 25, informasi: 20 } as const;
/** Ambang predikat. */
export const CASE_THRESHOLDS = { tepat: 85, kurangTepat: 60 } as const;
/** Nilai tertinggi untuk kasus berbahaya atau yang melanggar aturan golongan (di bawah ambang kurang tepat). */
const CAPPED_SCORE = CASE_THRESHOLDS.kurangTepat - 1;
/** Pengurangan proporsi nilai obat per produk tidak tepat. */
const WRONG_PRODUCT_PENALTY = 0.5;
/** Pengurangan nilai informasi per poin keliru (pengecoh) yang disampaikan. */
const WRONG_PIO_PENALTY = 5;

const GIVES: ReadonlySet<OtcDecision> = new Set(['beri', 'beri-dan-rujuk']);

/** Apakah keputusan menyerahkan obat (pasien menuju kasir). */
export function decisionGivesMedicine(d: OtcDecision): boolean {
  return GIVES.has(d);
}

/** Label keputusan kasus untuk antarmuka dan evaluasi. */
export const OTC_DECISION_LABELS: Record<OtcDecision, string> = {
  beri: 'Beri obat',
  'beri-dan-rujuk': 'Beri obat dan sarankan ke dokter',
  'saran-nonobat': 'Beri saran tanpa obat',
  rujuk: 'Rujuk ke dokter',
  tolak: 'Tolak permintaan',
};

/** Label predikat penilaian kasus. */
export const CASE_PREDIKAT_LABELS: Record<CasePredikat, string> = {
  tepat: 'Tepat',
  'kurang-tepat': 'Kurang tepat',
  'tidak-tepat': 'Tidak tepat',
  berbahaya: 'Berbahaya',
};

export function findCase(complaintId: string, variantId: string): { complaint: OtcComplaint; variant: OtcVariant } | undefined {
  const complaint = OTC_COMPLAINTS.find((c) => c.id === complaintId);
  const variant = complaint?.varian.find((v) => v.id === variantId);
  return complaint && variant ? { complaint, variant } : undefined;
}

/**
 * Memilih kasus: keluhan dipilih merata di antara yang cocok dengan filter, lalu varian
 * dipilih dengan `weightedPick` berdasarkan `bobot`.
 */
export function pickCase(
  s: GameState,
  opts: { complaintId?: string; variantId?: string; kind?: 'keluhan' | 'permintaan' } = {},
): { complaint: OtcComplaint; variant: OtcVariant } {
  const pool = OTC_COMPLAINTS.filter((c) => (!opts.complaintId || c.id === opts.complaintId) && (!opts.kind || c.kind === opts.kind));
  if (!pool.length) throw new Error(`Kasus tidak ditemukan: ${opts.complaintId ?? opts.kind ?? '?'}`);
  const complaint = pool.length === 1 ? pool[0] : pick(s, pool);
  if (opts.variantId) {
    const variant = complaint.varian.find((v) => v.id === opts.variantId);
    if (!variant) throw new Error(`Varian tidak ditemukan: ${opts.variantId}`);
    return { complaint, variant };
  }
  const variant = complaint.varian.length === 1 ? complaint.varian[0] : weightedPick(s, complaint.varian, (v) => v.bobot)!;
  return { complaint, variant };
}

export function answerFor(c: OtcComplaint, v: OtcVariant, q: AnamnesisQuestionId): string {
  return v.jawaban[q] ?? c.jawabanBawaan[q];
}

function caseOfPatient(p: Patient) {
  return p.complaintId && p.variantId ? findCase(p.complaintId, p.variantId) : undefined;
}

/** Pemain mengajukan pertanyaan anamnesis. Pertanyaan baru mengurangi kesabaran; pertanyaan ulang tidak. */
export function askAnamnesis(s: GameState, patientId: string, q: AnamnesisQuestionId): Result<string> {
  const p = s.patients.find((x) => x.id === patientId);
  if (!p || p.status !== 'serving') return fail('Pasien tidak sedang dilayani.');
  const c = caseOfPatient(p);
  if (!c) return fail('Pasien ini tidak membawa kasus swamedikasi.');
  p.asked ??= [];
  if (!p.asked.includes(q)) {
    p.asked.push(q);
    if (!p.scripted) p.patience = Math.max(1, p.patience - ANAMNESIS.patienceCost);
  }
  return ok(answerFor(c.complaint, c.variant, q));
}

/** Poin informasi yang wajib disampaikan untuk produk yang diserahkan ditambah saran wajib varian. */
export function requiredPio(v: OtcVariant, medicineIds: string[]): string[] {
  const out: string[] = [];
  for (const id of new Set(medicineIds)) {
    const points = v.pioWajib?.[id] ?? (monographOf(id)?.pio.filter((x) => x.wajib).map((x) => x.id) ?? []);
    for (const pt of points) if (!out.includes(pt)) out.push(pt);
  }
  for (const sr of v.saranWajib) if (!out.includes(sr)) out.push(sr);
  return out;
}

/**
 * Pilihan konseling: semua poin PIO produk terpilih, saran keluhan, dan pengecoh keluhan,
 * diurutkan deterministik per pasien + produk agar posisi tidak membocorkan jawaban.
 */
export function counselingOptions(p: Patient, medicineIds: string[]): { id: string; teks: string }[] {
  const ids = [...new Set(medicineIds)];
  const complaint = p.complaintId ? OTC_COMPLAINTS.find((c) => c.id === p.complaintId) : undefined;
  const base: { id: string; teks: string }[] = [];
  const seen = new Set<string>();
  const add = (o: { id: string; teks: string }) => {
    if (seen.has(o.id)) return;
    seen.add(o.id);
    base.push({ id: o.id, teks: o.teks });
  };
  for (const id of ids) for (const pt of monographOf(id)?.pio ?? []) add(pt);
  for (const o of complaint?.saran ?? []) add(o);
  for (const o of complaint?.pioPengecoh ?? []) add(o);
  return optionOrder(p.id + ids.join(), base.length).map((i) => base[i]);
}

function medName(id: string) {
  return MEDICINES.find((m) => m.id === id)?.name ?? id;
}

function predikatOf(score: number): CasePredikat {
  if (score >= CASE_THRESHOLDS.tepat) return 'tepat';
  if (score >= CASE_THRESHOLDS.kurangTepat) return 'kurang-tepat';
  return 'tidak-tepat';
}

export interface OtcCaseInput {
  complaint: OtcComplaint;
  variant: OtcVariant;
  asked: AnamnesisQuestionId[];
  decision: OtcDecision;
  items: { medicineId: string; qty: number }[];
  pio: string[];
  violations: Violation[];
}

/**
 * Penilaian kasus (fungsi murni). Bobot: anamnesis 25 · keputusan 30 · obat 25 · informasi 20.
 * ≥85 tepat, ≥60 kurang tepat, <60 tidak tepat. Produk berbahaya → berbahaya; pelanggaran
 * golongan → paling tinggi tidak tepat. Nilai kasus berbahaya/melanggar dibatasi di bawah 60.
 */
export function evaluateOtcCase(input: OtcCaseInput): CaseEvaluation {
  const { complaint, variant, decision, violations } = input;
  const asked = new Set(input.asked);
  const pio = new Set(input.pio);
  const itemIds = [...new Set(input.items.filter((i) => i.qty > 0).map((i) => i.medicineId))];

  // Anamnesis
  const terlewat = variant.pertanyaanKunci.filter((q) => !asked.has(q));
  const anamnesis = variant.pertanyaanKunci.length ? CASE_WEIGHTS.anamnesis * (1 - terlewat.length / variant.pertanyaanKunci.length) : CASE_WEIGHTS.anamnesis;

  // Keputusan
  const benar = decision === variant.keputusan;
  const keputusanScore = benar ? CASE_WEIGHTS.keputusan : variant.keputusan === 'beri-dan-rujuk' && decision === 'rujuk' ? CASE_WEIGHTS.keputusan / 2 : 0;

  // Obat
  const allowed = new Set([...variant.produkWajib.flat(), ...variant.produkOpsional]);
  const obatTidakTepat = itemIds
    .filter((id) => !allowed.has(id))
    .map((medicineId) => {
      const explicit = variant.produkTidakTepat?.find((x) => x.medicineId === medicineId);
      const hit = (monographOf(medicineId)?.hindari ?? []).filter((t) => variant.profil.includes(t));
      const fromTags = hit.length > 0;
      const alasan = explicit?.alasan ?? (fromTags ? `${medName(medicineId)} sebaiknya dihindari pada kondisi: ${hit.map((t) => CASE_TAG_LABELS[t].toLowerCase()).join(', ')}.` : 'Tidak sesuai keluhan dan kondisi pasien.');
      return { medicineId, alasan, berbahaya: explicit?.berbahaya ?? fromTags };
    });
  const obatKurang = variant.produkWajib.filter((group) => !group.some((id) => itemIds.includes(id)));
  const fulfilled = variant.produkWajib.length ? (variant.produkWajib.length - obatKurang.length) / variant.produkWajib.length : 1;
  const obat = CASE_WEIGHTS.obat * Math.max(0, fulfilled - WRONG_PRODUCT_PENALTY * obatTidakTepat.length);

  // Informasi obat
  const required = requiredPio(variant, itemIds);
  const pioTerlewat = required.filter((id) => !pio.has(id));
  const pengecoh = new Set(complaint.pioPengecoh.map((x) => x.id));
  const pioKeliru = input.pio.filter((id) => pengecoh.has(id));
  const covered = required.length ? (required.length - pioTerlewat.length) / required.length : 1;
  const informasi = Math.max(0, CASE_WEIGHTS.informasi * covered - WRONG_PIO_PENALTY * pioKeliru.length);

  let score = Math.round(anamnesis + keputusanScore + obat + informasi);
  const berbahaya = obatTidakTepat.some((o) => o.berbahaya);
  if (berbahaya || violations.length) score = Math.min(score, CAPPED_SCORE);
  const predikat: CasePredikat = berbahaya ? 'berbahaya' : predikatOf(score);

  return {
    score,
    predikat,
    terlewat,
    keputusan: { dipilih: decision, seharusnya: variant.keputusan, benar },
    obatTidakTepat,
    obatKurang,
    pelanggaran: violations,
    pioTerlewat,
    pioKeliru,
    penjelasan: variant.penjelasan,
    rujukan: variant.rujukan,
  };
}

/** Peringatan langsung untuk pelanggaran golongan dan penambahan statistik. */
export function reportViolations(s: GameState, violations: Violation[]) {
  for (const v of violations) {
    const med = medicineById(s, v.medicineId);
    if (med) notify(s, 'warning', `Pelanggaran aturan golongan: ${violationText(v, med)}`);
  }
  s.stats.golonganViolations += violations.length;
}

/**
 * Menilai keputusan pemain lewat `evaluateOtcCase`, mencatatnya ke `caseLog`, dan menandai
 * kasus pasien sudah diputuskan. Dipakai `decideOtc` dan `declineOtc` (stok kosong).
 */
export function gradePlayerCase(
  s: GameState,
  p: Patient,
  c: { complaint: OtcComplaint; variant: OtcVariant },
  input: { decision: OtcDecision; items: { medicineId: string; qty: number }[]; pio: string[]; violations: Violation[] },
  /** Penangani kasus; bawaan pemain. Untuk pegawai, `asked` menggantikan `p.asked`. */
  by?: { id: string; name: string; asked: AnamnesisQuestionId[] },
): CaseEvaluation {
  const asked = by?.asked ?? p.asked ?? [];
  const evaluation = evaluateOtcCase({ complaint: c.complaint, variant: c.variant, asked, ...input });
  recordCase(s, {
    patientId: p.id,
    patientName: p.name,
    age: p.age,
    gender: p.gender,
    complaintId: c.complaint.id,
    variantId: c.variant.id,
    handledBy: by?.id ?? 'player',
    handledByName: by?.name ?? s.profile.name,
    asked: [...asked],
    decision: input.decision,
    items: input.items,
    pio: [...input.pio],
    evaluation,
  });
  p.caseDone = true;
  return evaluation;
}

/**
 * Pemain memutuskan kasus swamedikasi pasien yang sedang dilayani.
 * - `beri` / `beri-dan-rujuk`: keranjang harus terisi dan terjangkau; pasien menuju kasir.
 * - keputusan lain: transaksi terbuka dibatalkan dan pasien pulang (dilayani).
 * Pelanggaran golongan langsung diperingatkan. Kasus dicatat ke `caseLog`.
 */
export function decideOtc(s: GameState, patientId: string, input: { decision: OtcDecision; pio: string[] }): Result<CaseEvaluation> {
  const p = s.patients.find((x) => x.id === patientId);
  if (!p || p.status !== 'serving') return fail('Pasien tidak sedang dilayani.');
  const c = caseOfPatient(p);
  if (!c) return fail('Pasien ini tidak membawa kasus swamedikasi.');
  if (p.caseDone) return fail('Kasus pasien ini sudah diputuskan.');
  const sale = p.saleId ? findSale(s, p.saleId) : undefined;
  const openSale = sale && sale.status === 'open' ? sale : undefined;
  const gives = GIVES.has(input.decision);

  let items: { medicineId: string; qty: number }[] = [];
  if (gives) {
    if (!openSale || openSale.items.length === 0) return fail('Keranjang masih kosong.');
    if (openSale.total > p.money) return fail(`Total melebihi budget pasien (Rp ${p.money.toLocaleString('id-ID')}). Kurangi jumlah.`);
    items = openSale.items.map((i) => ({ medicineId: i.medicineId, qty: i.qty }));
  }
  const violations = gives ? golonganViolations(s.medicines, items, 'apoteker') : [];
  reportViolations(s, violations);

  const evaluation = gradePlayerCase(s, p, c, { decision: input.decision, items, pio: input.pio, violations });

  if (gives) {
    toCheckout(s, p);
    return ok(evaluation, `${p.name} menuju kasir.`);
  }
  if (openSale) cancelSale(s, openSale.id, 'Tidak jadi membeli', { skipPatient: true });
  finishPatient(s, p, 'served');
  return ok(evaluation, input.decision === 'tolak' ? `${p.name} memahami penjelasanmu.` : `${p.name} pulang dengan saranmu.`);
}
