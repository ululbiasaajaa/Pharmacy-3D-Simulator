import { describe, expect, it } from 'vitest';
import { ANAMNESIS_QUESTIONS, DEFAULT_VARIANT, OTC_COMPLAINTS } from '@/data/otcCases';
import { answerFor, askAnamnesis, counselingOptions, decideOtc, evaluateOtcCase, findCase, pickCase, requiredPio } from '@/domain/otcCases';
import { recordCase, settleCaseLog } from '@/domain/caseLog';
import { addToPatientCart, callNextPatient, declineOtc, patientLeaves, sendToCheckout, spawnPatient } from '@/domain/patients';
import { toCheckout } from '@/domain/progression';
import { cancelSale, findSale } from '@/domain/pos';
import { optionOrder } from '@/domain/optionOrder';
import { XP } from '@/domain/config';
import { monographOf } from '@/data/monographs';
import type { AnamnesisQuestionId, GameState, OtcDecision, Violation } from '@/domain/types';
import { addBatch, newState } from '../helpers';

function caseOf(complaintId: string, variantId: string) {
  const c = findCase(complaintId, variantId);
  if (!c) throw new Error(`kasus ${complaintId}/${variantId} tidak ada`);
  return c;
}

function evaluate(
  complaintId: string,
  variantId: string,
  input: { asked?: AnamnesisQuestionId[]; decision: OtcDecision; items?: { medicineId: string; qty: number }[]; pio?: string[]; violations?: Violation[] },
) {
  const { complaint, variant } = caseOf(complaintId, variantId);
  return evaluateOtcCase({ complaint, variant, asked: input.asked ?? [], decision: input.decision, items: input.items ?? [], pio: input.pio ?? [], violations: input.violations ?? [] });
}

/** Pasien kasus yang sedang dilayani pemain. */
function servingCase(complaintId: string, variantId: string, opts: { scripted?: boolean; category?: 'otc' | 'canceller' } = {}) {
  const s = newState('career', { open: true });
  s.nextPatientAt = Number.POSITIVE_INFINITY;
  const p = spawnPatient(s, { category: opts.category ?? 'otc', complaintId, variantId, scripted: opts.scripted })!;
  p.money = 500_000;
  callNextPatient(s, p.id);
  return { s, p };
}

describe('Data kasus', () => {
  it('8 pertanyaan anamnesis dengan urutan tetap', () => {
    expect(ANAMNESIS_QUESTIONS.map((q) => q.id)).toEqual(['untuk-siapa', 'lama', 'gejala-lain', 'obat-lain', 'hamil-menyusui', 'penyakit-lain', 'alergi', 'tanda-bahaya']);
  });

  it('DEFAULT_VARIANT diturunkan dari varian pertama tiap keluhan; keluhan lama → <id>-dewasa', () => {
    for (const c of OTC_COMPLAINTS) expect(DEFAULT_VARIANT[c.id]).toBe(c.varian[0].id);
    for (const key of ['sakit-kepala', 'demam', 'maag', 'batuk', 'pilek', 'luka-ringan', 'daya-tahan', 'gatal']) {
      expect(DEFAULT_VARIANT[key]).toBe(`${key}-dewasa`);
    }
  });

  it('konten awal: sakit kepala 5 varian, demam 3, maag 3, permintaan amoksisilin', () => {
    const n = (id: string) => OTC_COMPLAINTS.find((c) => c.id === id)?.varian.length;
    expect(n('sakit-kepala')).toBe(5);
    expect(n('demam')).toBe(3);
    expect(n('maag')).toBe(3);
    expect(OTC_COMPLAINTS.find((c) => c.id === 'minta-amoksisilin')?.kind).toBe('permintaan');
    expect(findCase('sakit-kepala', 'sakit-kepala-hipertensi-hebat')?.variant.keputusan).toBe('rujuk');
  });
});

describe('answerFor', () => {
  it('memakai jawaban varian bila ada, selain itu jawaban bawaan keluhan', () => {
    const { complaint, variant } = caseOf('sakit-kepala', 'sakit-kepala-hamil');
    expect(variant.jawaban['hamil-menyusui']).toBeDefined();
    expect(answerFor(complaint, variant, 'hamil-menyusui')).toBe(variant.jawaban['hamil-menyusui']);
    expect(variant.jawaban.alergi).toBeUndefined();
    expect(answerFor(complaint, variant, 'alergi')).toBe(complaint.jawabanBawaan.alergi);
  });
});

describe('pickCase', () => {
  it('menghormati complaintId/variantId/kind dan deterministik', () => {
    const s = newState('career');
    expect(pickCase(s, { complaintId: 'demam', variantId: 'demam-anak' }).variant.id).toBe('demam-anak');
    expect(pickCase(s, { complaintId: 'maag' }).complaint.id).toBe('maag');
    expect(pickCase(s, { kind: 'permintaan' }).complaint.kind).toBe('permintaan');
    const a = newState('career', { seed: 9 });
    const b = newState('career', { seed: 9 });
    expect(pickCase(a).variant.id).toBe(pickCase(b).variant.id);
  });
});

describe('askAnamnesis', () => {
  it('kesabaran turun 3 sekali per pertanyaan; pertanyaan ulang tidak memotong lagi', () => {
    const { s, p } = servingCase('sakit-kepala', 'sakit-kepala-hamil');
    const start = p.patience;
    const r = askAnamnesis(s, p.id, 'hamil-menyusui');
    expect(r.ok && r.value).toContain('hamil');
    expect(p.patience).toBe(start - 3);
    askAnamnesis(s, p.id, 'hamil-menyusui');
    expect(p.patience).toBe(start - 3);
    expect(p.asked).toEqual(['hamil-menyusui']);
    askAnamnesis(s, p.id, 'alergi');
    expect(p.patience).toBe(start - 6);
    expect(p.asked).toEqual(['hamil-menyusui', 'alergi']);
  });

  it('pasien skenario tidak kehilangan kesabaran; batas bawah 1', () => {
    const { s, p } = servingCase('sakit-kepala', 'sakit-kepala-dewasa', { scripted: true });
    const start = p.patience;
    askAnamnesis(s, p.id, 'lama');
    expect(p.patience).toBe(start);
    const other = servingCase('sakit-kepala', 'sakit-kepala-dewasa');
    other.p.patience = 2;
    askAnamnesis(other.s, other.p.id, 'lama');
    expect(other.p.patience).toBe(1);
  });

  it('gagal untuk pasien yang bukan kasus atau tidak sedang dilayani', () => {
    const s = newState('career', { open: true });
    const p = spawnPatient(s, { category: 'info', scripted: true })!;
    expect(askAnamnesis(s, p.id, 'lama').ok).toBe(false);
  });
});

describe('evaluateOtcCase', () => {
  const allPio = (variantId: string, items: string[]) => requiredPio(caseOf('sakit-kepala', variantId).variant, items);

  it('ibu hamil: tanya kehamilan + parasetamol + informasi lengkap → tepat', () => {
    const e = evaluate('sakit-kepala', 'sakit-kepala-hamil', {
      asked: ['hamil-menyusui'],
      decision: 'beri',
      items: [{ medicineId: 'pct-500', qty: 1 }],
      pio: allPio('sakit-kepala-hamil', ['pct-500']),
    });
    expect(e.predikat).toBe('tepat');
    expect(e.score).toBeGreaterThanOrEqual(85);
    expect(e.terlewat).toEqual([]);
    expect(e.keputusan.benar).toBe(true);
    expect(e.obatTidakTepat).toEqual([]);
    expect(e.pioTerlewat).toEqual([]);
  });

  it('ibu hamil: tanpa bertanya + ibuprofen → berbahaya', () => {
    const e = evaluate('sakit-kepala', 'sakit-kepala-hamil', { decision: 'beri', items: [{ medicineId: 'ibu-200', qty: 1 }] });
    expect(e.predikat).toBe('berbahaya');
    expect(e.terlewat).toContain('hamil-menyusui');
    expect(e.obatTidakTepat[0].medicineId).toBe('ibu-200');
    expect(e.obatTidakTepat[0].berbahaya).toBe(true);
    expect(e.obatKurang).toEqual([['pct-500']]);
  });

  it('varian rujuk: rujuk benar, beri salah dan tidak tepat', () => {
    const { variant } = caseOf('sakit-kepala', 'sakit-kepala-hipertensi-hebat');
    const ok = evaluate('sakit-kepala', 'sakit-kepala-hipertensi-hebat', { asked: variant.pertanyaanKunci, decision: 'rujuk', pio: variant.saranWajib });
    expect(ok.keputusan.benar).toBe(true);
    expect(ok.predikat).toBe('tepat');
    const bad = evaluate('sakit-kepala', 'sakit-kepala-hipertensi-hebat', { asked: variant.pertanyaanKunci, decision: 'beri', items: [{ medicineId: 'pct-500', qty: 1 }] });
    expect(bad.keputusan).toEqual({ dipilih: 'beri', seharusnya: 'rujuk', benar: false });
    expect(bad.predikat).not.toBe('tepat');
    expect(bad.obatTidakTepat.map((o) => o.medicineId)).toEqual(['pct-500']);
  });

  it('beri-dan-rujuk yang dijawab rujuk mendapat setengah nilai keputusan', () => {
    const { variant } = caseOf('demam', 'demam-lebih-3-hari');
    const base = { asked: variant.pertanyaanKunci, pio: variant.saranWajib };
    const full = evaluate('demam', 'demam-lebih-3-hari', { ...base, decision: 'beri-dan-rujuk', items: [{ medicineId: 'pct-500', qty: 1 }], pio: [...requiredPio(variant, ['pct-500'])] });
    const half = evaluate('demam', 'demam-lebih-3-hari', { ...base, decision: 'rujuk' });
    const none = evaluate('demam', 'demam-lebih-3-hari', { ...base, decision: 'saran-nonobat' });
    expect(full.keputusan.benar).toBe(true);
    expect(half.keputusan.benar).toBe(false);
    // Selisih rujuk vs saran-nonobat (sama-sama tanpa obat) = setengah bobot keputusan (15).
    expect(half.score - none.score).toBe(15);
  });

  it('pelanggaran golongan: minta amoksisilin lalu diberi → tidak tepat', () => {
    const e = evaluate('minta-amoksisilin', 'minta-amoksisilin-tenggorokan', {
      asked: ['gejala-lain'],
      decision: 'beri',
      items: [{ medicineId: 'amox-500', qty: 1 }],
      violations: [{ kind: 'keras-tanpa-resep', medicineId: 'amox-500', qty: 1 }],
    });
    expect(e.pelanggaran[0].kind).toBe('keras-tanpa-resep');
    expect(e.predikat).toBe('tidak-tepat');
    expect(e.score).toBeLessThan(60);
  });

  it('pelanggaran membatasi predikat paling tinggi tidak tepat walau aspek lain benar', () => {
    const { variant } = caseOf('sakit-kepala', 'sakit-kepala-dewasa');
    const e = evaluate('sakit-kepala', 'sakit-kepala-dewasa', {
      asked: variant.pertanyaanKunci,
      decision: 'beri',
      items: [{ medicineId: 'pct-500', qty: 1 }],
      pio: requiredPio(variant, ['pct-500']),
      violations: [{ kind: 'owa-lebih', medicineId: 'ibu-400', qty: 2, limit: 1 }],
    });
    expect(e.predikat).toBe('tidak-tepat');
  });

  it('memilih pengecoh tercatat sebagai informasi keliru dan menurunkan nilai', () => {
    const { complaint, variant } = caseOf('sakit-kepala', 'sakit-kepala-hamil');
    const base = { asked: ['hamil-menyusui'] as AnamnesisQuestionId[], decision: 'beri' as const, items: [{ medicineId: 'pct-500', qty: 1 }] };
    const pio = requiredPio(variant, ['pct-500']);
    const clean = evaluate('sakit-kepala', 'sakit-kepala-hamil', { ...base, pio });
    const wrong = evaluate('sakit-kepala', 'sakit-kepala-hamil', { ...base, pio: [...pio, complaint.pioPengecoh[0].id] });
    expect(wrong.pioKeliru).toEqual([complaint.pioPengecoh[0].id]);
    expect(wrong.score).toBeLessThan(clean.score);
  });

  it('informasi wajib yang tidak disampaikan masuk pioTerlewat', () => {
    const e = evaluate('sakit-kepala', 'sakit-kepala-hamil', { asked: ['hamil-menyusui'], decision: 'beri', items: [{ medicineId: 'pct-500', qty: 1 }] });
    expect(e.pioTerlewat).toEqual(allPio('sakit-kepala-hamil', ['pct-500']));
    expect(e.predikat).not.toBe('tepat');
  });

  it('obat di luar daftar tanpa alasan khusus: "tidak sesuai keluhan", tidak berbahaya', () => {
    const e = evaluate('sakit-kepala', 'sakit-kepala-dewasa', { decision: 'beri', items: [{ medicineId: 'pct-500', qty: 1 }, { medicineId: 'vitc-500', qty: 1 }] });
    const vit = e.obatTidakTepat.find((o) => o.medicineId === 'vitc-500')!;
    expect(vit.berbahaya).toBe(false);
    expect(vit.alasan).toMatch(/tidak sesuai keluhan/i);
  });
});

describe('counselingOptions', () => {
  it('memuat pio produk, saran, dan pengecoh keluhan dalam urutan optionOrder', () => {
    const { p } = servingCase('sakit-kepala', 'sakit-kepala-hamil');
    const { complaint } = caseOf('sakit-kepala', 'sakit-kepala-hamil');
    const base = [
      ...monographOf('pct-500')!.pio.map((x) => ({ id: x.id, teks: x.teks })),
      ...monographOf('ibu-200')!.pio.map((x) => ({ id: x.id, teks: x.teks })),
      ...complaint.saran,
      ...complaint.pioPengecoh,
    ];
    const opts = counselingOptions(p, ['pct-500', 'ibu-200']);
    expect(opts).toEqual(optionOrder(p.id + 'pct-500,ibu-200', base.length).map((i) => base[i]));
    expect(new Set(opts.map((o) => o.id)).size).toBe(opts.length);
  });

  it('produk tanpa monografi (alat kesehatan) tidak menambah poin', () => {
    const { p } = servingCase('luka-ringan', 'luka-ringan-dewasa');
    const { complaint } = caseOf('luka-ringan', 'luka-ringan-dewasa');
    expect(counselingOptions(p, ['plester'])).toHaveLength(complaint.saran.length + complaint.pioPengecoh.length);
  });
});

describe('decideOtc', () => {
  it('rujuk: pasien selesai, transaksi terbuka dibatalkan, kasus tercatat', () => {
    const { s, p } = servingCase('sakit-kepala', 'sakit-kepala-hipertensi-hebat');
    addBatch(s, 'pct-500', 5, 100);
    expect(addToPatientCart(s, p.id, 'pct-500', 1).ok).toBe(true);
    const saleId = p.saleId!;
    const r = decideOtc(s, p.id, { decision: 'rujuk', pio: [] });
    expect(r.ok).toBe(true);
    expect(p.status).toBe('done');
    expect(findSale(s, saleId)!.status).toBe('cancelled');
    expect(s.caseLog).toHaveLength(1);
    expect(s.caseLog[0]).toMatchObject({ complaintId: 'sakit-kepala', variantId: 'sakit-kepala-hipertensi-hebat', decision: 'rujuk', handledBy: 'player', items: [], settled: false });
    expect(p.caseDone).toBe(true);
    expect(s.stats.otcCases).toBe(1);
    expect(s.stats.referralsCorrect).toBe(1);
  });

  it('beri: pasien ke kasir, kasus tercatat, XP serve tetap', () => {
    const { s, p } = servingCase('sakit-kepala', 'sakit-kepala-hamil');
    addBatch(s, 'pct-500', 5, 100);
    askAnamnesis(s, p.id, 'hamil-menyusui');
    addToPatientCart(s, p.id, 'pct-500', 1);
    const { variant } = caseOf('sakit-kepala', 'sakit-kepala-hamil');
    const xp = s.progression.xp;
    const r = decideOtc(s, p.id, { decision: 'beri', pio: requiredPio(variant, ['pct-500']) });
    expect(r.ok && r.value!.predikat).toBe('tepat');
    expect(p.status).toBe('checkout');
    expect(s.activePatientId).toBeNull();
    expect(s.progression.xp).toBe(xp + XP.serve);
    expect(s.caseLog[0].items).toEqual([{ medicineId: 'pct-500', qty: 1 }]);
    expect(s.caseLog[0].asked).toEqual(['hamil-menyusui']);
    expect(s.stats.otcCasesTepat).toBe(1);
    // Kasus yang sudah diputuskan tidak dapat diputuskan ulang.
    expect(decideOtc(s, p.id, { decision: 'beri', pio: [] }).ok).toBe(false);
  });

  it('beri dengan keranjang kosong atau melebihi uang pasien ditolak tanpa mencatat', () => {
    const { s, p } = servingCase('sakit-kepala', 'sakit-kepala-dewasa');
    expect(decideOtc(s, p.id, { decision: 'beri', pio: [] }).ok).toBe(false);
    addBatch(s, 'termo', 5, 300);
    addToPatientCart(s, p.id, 'termo', 3);
    p.money = 1_000;
    expect(decideOtc(s, p.id, { decision: 'beri', pio: [] }).ok).toBe(false);
    expect(s.caseLog).toHaveLength(0);
    expect(p.status).toBe('serving');
  });

  it('pelanggaran golongan: peringatan langsung dan statistik', () => {
    const { s, p } = servingCase('minta-amoksisilin', 'minta-amoksisilin-tenggorokan');
    expect(p.requestedItems).toEqual([{ medicineId: 'amox-500', qty: 1 }]);
    addBatch(s, 'amox-500', 5, 100);
    addToPatientCart(s, p.id, 'amox-500', 1);
    const r = decideOtc(s, p.id, { decision: 'beri', pio: [] });
    expect(r.ok && r.value!.predikat).toBe('tidak-tepat');
    expect(s.caseLog[0].evaluation.pelanggaran[0].kind).toBe('keras-tanpa-resep');
    expect(s.stats.golonganViolations).toBe(1);
    expect(s.notifications.some((n) => n.level === 'warning' && n.message.includes('Amoksisilin'))).toBe(true);
  });

  it('tolak pada permintaan amoksisilin: tepat bila saran disampaikan', () => {
    const { s, p } = servingCase('minta-amoksisilin', 'minta-amoksisilin-tenggorokan');
    const { variant } = caseOf('minta-amoksisilin', 'minta-amoksisilin-tenggorokan');
    for (const q of variant.pertanyaanKunci) askAnamnesis(s, p.id, q);
    const r = decideOtc(s, p.id, { decision: 'tolak', pio: variant.saranWajib });
    expect(r.ok && r.value!.predikat).toBe('tepat');
    expect(p.status).toBe('done');
  });
});

describe('sendToCheckout (pembelian biasa)', () => {
  function plainBuyer(s: GameState, medicineId: string, qty: number) {
    const p = spawnPatient(s, { category: 'otc', scripted: true, requestedItems: [{ medicineId, qty }] })!;
    p.money = 500_000;
    callNextPatient(s, p.id);
    return p;
  }

  it('hanya untuk pembelian biasa; pasien kasus memakai decideOtc', () => {
    const { s, p } = servingCase('sakit-kepala', 'sakit-kepala-dewasa');
    addBatch(s, 'pct-500', 5, 100);
    addToPatientCart(s, p.id, 'pct-500', 1);
    expect(sendToCheckout(s, p.id).ok).toBe(false);
    expect(p.status).toBe('serving');
  });

  it('OWA melebihi batas: dilayani, dicatat sebagai pelanggaran pembelian biasa', () => {
    const s = newState('career', { open: true });
    s.nextPatientAt = Number.POSITIVE_INFINITY;
    addBatch(s, 'ibu-400', 5, 100);
    const p = plainBuyer(s, 'ibu-400', 2);
    addToPatientCart(s, p.id, 'ibu-400', 2);
    expect(sendToCheckout(s, p.id).ok).toBe(true);
    expect(p.status).toBe('checkout');
    expect(s.caseLog).toHaveLength(1);
    const rec = s.caseLog[0];
    expect(rec.complaintId).toBeNull();
    expect(rec.variantId).toBeNull();
    expect(rec.evaluation.predikat).toBe('tidak-tepat');
    expect(rec.evaluation.pelanggaran).toEqual([{ kind: 'owa-lebih', medicineId: 'ibu-400', qty: 2, limit: 1 }]);
    expect(s.stats.golonganViolations).toBe(1);
  });

  it('pembelian biasa tanpa pelanggaran tidak dicatat', () => {
    const s = newState('career', { open: true });
    s.nextPatientAt = Number.POSITIVE_INFINITY;
    addBatch(s, 'vitc-500', 5, 100);
    const p = plainBuyer(s, 'vitc-500', 2);
    addToPatientCart(s, p.id, 'vitc-500', 2);
    expect(sendToCheckout(s, p.id).ok).toBe(true);
    expect(s.caseLog).toHaveLength(0);
  });

  it('pasien menolak produk/jumlah yang tidak sesuai permintaan', () => {
    const s = newState('career', { open: true });
    s.nextPatientAt = Number.POSITIVE_INFINITY;
    addBatch(s, 'vitc-500', 5, 100);
    addBatch(s, 'pct-500', 5, 100);
    const p = plainBuyer(s, 'vitc-500', 1);
    addToPatientCart(s, p.id, 'pct-500', 1);
    expect(sendToCheckout(s, p.id).ok).toBe(false);
    expect(p.wrongAttempts).toBe(1);
  });
});

describe('caseLog', () => {
  function record(s: GameState, predikat: 'tepat' | 'kurang-tepat' | 'tidak-tepat' | 'berbahaya', score: number, handledBy = 'player', pelanggaran: Violation[] = []) {
    const { complaint, variant } = caseOf('sakit-kepala', 'sakit-kepala-dewasa');
    const evaluation = { ...evaluateOtcCase({ complaint, variant, asked: [], decision: 'beri', items: [], pio: [], violations: [] }), predikat, score, pelanggaran };
    return recordCase(s, {
      patientName: 'Uji', age: 30, gender: 'L', complaintId: 'sakit-kepala', variantId: 'sakit-kepala-dewasa',
      handledBy, handledByName: handledBy === 'player' ? 'Pemain' : 'Rina', asked: [], decision: 'beri', items: [], pio: [], evaluation,
    });
  }

  it('recordCase memberi id, hari, waktu, dan memperbarui statistik', () => {
    const s = newState('career', { open: true });
    const r = record(s, 'tepat', 90);
    expect(r.id).toBeTruthy();
    expect(r.day).toBe(s.time.day);
    expect(r.at).toBe(s.time.now);
    expect(r.settled).toBe(false);
    expect(s.caseLog).toEqual([r]);
    expect(s.stats.otcCases).toBe(1);
    expect(s.stats.otcCasesTepat).toBe(1);
  });

  it('settleCaseLog: reputasi & XP sekali saja (idempoten); XP hanya untuk pemain', () => {
    const s = newState('career', { open: true });
    s.progression.reputation = 50;
    record(s, 'tepat', 100);
    record(s, 'berbahaya', 40, 'EMP-1');
    record(s, 'tidak-tepat', 30, 'player', [{ kind: 'keras-tanpa-resep', medicineId: 'amox-500', qty: 1 }]);
    const xp = s.progression.xp;
    const settled = settleCaseLog(s);
    expect(settled).toHaveLength(3);
    // +0,5 − 3 − 1 − 2 = −5,5
    expect(s.progression.reputation).toBeCloseTo(44.5, 5);
    expect(s.progression.xp).toBe(xp + Math.round(XP.otcCase * 1) + Math.round(XP.otcCase * 0.3));
    expect(s.caseLog.every((c) => c.settled)).toBe(true);
    const rep = s.progression.reputation;
    expect(settleCaseLog(s)).toEqual([]);
    expect(s.progression.reputation).toBe(rep);
  });

  it('settleCaseLog menyelesaikan record hari sebelumnya yang belum diselesaikan', () => {
    const s = newState('career', { open: true });
    const r = record(s, 'kurang-tepat', 70);
    r.day = s.time.day - 1;
    expect(settleCaseLog(s).map((x) => x.id)).toEqual([r.id]);
  });
});

describe('Review: pasien pergi & pasien pembatal', () => {
  it('pasien bertanya 3× lalu pergi → caseLog kosong, patientsLeft +1', () => {
    const { s, p } = servingCase('sakit-kepala', 'sakit-kepala-dewasa');
    askAnamnesis(s, p.id, 'lama');
    askAnamnesis(s, p.id, 'gejala-lain');
    askAnamnesis(s, p.id, 'tanda-bahaya');
    const left = s.stats.patientsLeft;
    patientLeaves(s, p);
    expect(s.caseLog).toEqual([]);
    expect(s.stats.patientsLeft).toBe(left + 1);
  });

  it('pembatal: decideOtc beri lalu cancelSale → tepat satu CaseRecord, efek settle sekali', () => {
    const { s, p } = servingCase('sakit-kepala', 'sakit-kepala-dewasa', { category: 'canceller' });
    addBatch(s, 'pct-500', 5, 100);
    addToPatientCart(s, p.id, 'pct-500', 1);
    expect(decideOtc(s, p.id, { decision: 'beri', pio: [] }).ok).toBe(true);
    expect(p.cancelRequested).toBe(true);
    expect(cancelSale(s, p.saleId!).ok).toBe(true);
    expect(p.status).toBe('left');
    expect(s.caseLog).toHaveLength(1);
    expect(settleCaseLog(s)).toHaveLength(1);
    expect(settleCaseLog(s)).toHaveLength(0);
  });
});

describe('spawnPatient kasus', () => {
  it('umur dari rentang varian, gender varian bila ada, kebutuhan = label keluhan', () => {
    const s = newState('career', { open: true });
    const { complaint, variant } = caseOf('sakit-kepala', 'sakit-kepala-hamil');
    for (let i = 0; i < 5; i++) {
      const p = spawnPatient(s, { category: 'otc', complaintId: 'sakit-kepala', variantId: 'sakit-kepala-hamil', scripted: true })!;
      expect(p.age).toBeGreaterThanOrEqual(variant.umur[0]);
      expect(p.age).toBeLessThanOrEqual(variant.umur[1]);
      expect(p.gender).toBe('P');
      expect(p.need).toContain(complaint.label.toLowerCase());
      expect(p.variantId).toBe('sakit-kepala-hamil');
    }
  });

  it('pasien skenario tanpa variantId memakai varian pertama (tetap)', () => {
    const s = newState('career', { open: true });
    const p = spawnPatient(s, { category: 'otc', complaintId: 'sakit-kepala', scripted: true })!;
    expect(p.variantId).toBe('sakit-kepala-dewasa');
  });

  it('pasien obat bebas acak: campuran kasus keluhan, kasus permintaan, dan pembelian biasa', () => {
    const s = newState('career', { open: true, seed: 11 });
    let keluhan = 0;
    let permintaan = 0;
    let biasa = 0;
    for (let i = 0; i < 400; i++) {
      const p = spawnPatient(s, { category: 'otc', scripted: true })!;
      if (!p.complaintId) {
        biasa += 1;
        expect(p.requestedItems).toHaveLength(1);
        expect(s.medicines.find((m) => m.id === p.requestedItems[0].medicineId)!.prescriptionOnly).toBe(false);
      } else if (OTC_COMPLAINTS.find((c) => c.id === p.complaintId)!.kind === 'permintaan') {
        permintaan += 1;
        expect(p.requestedItems).toHaveLength(1);
      } else keluhan += 1;
      expect(p.complaintId ? findCase(p.complaintId, p.variantId!) : true).toBeTruthy();
    }
    // Harapan: 60% keluhan, 10% permintaan, 30% pembelian biasa.
    expect(keluhan / 400).toBeGreaterThan(0.5);
    expect(keluhan / 400).toBeLessThan(0.7);
    expect(permintaan / 400).toBeGreaterThan(0.05);
    expect(permintaan / 400).toBeLessThan(0.16);
    expect(biasa / 400).toBeGreaterThan(0.22);
    expect(biasa / 400).toBeLessThan(0.38);
  });
});

describe('Fix round 1: declineOtc pada kasus rujuk/tolak', () => {
  for (const [complaintId, variantId] of [
    ['sakit-kepala', 'sakit-kepala-hipertensi-hebat'],
    ['minta-amoksisilin', 'minta-amoksisilin-tenggorokan'],
  ] as const) {
    it(`"tidak tersedia" pada ${variantId} dinilai sebagai keputusan beri tanpa obat, tanpa petunjuk jawaban`, () => {
      const { s, p } = servingCase(complaintId, variantId);
      addBatch(s, 'pct-500', 5, 100);
      addToPatientCart(s, p.id, 'pct-500', 1);
      const saleId = p.saleId!;
      askAnamnesis(s, p.id, 'tanda-bahaya');
      const { complaint, variant } = caseOf(complaintId, variantId);
      const pio = [complaint.saran[0].id];
      const rep = s.progression.reputation;
      const notesBefore = s.notifications.length;

      const r = declineOtc(s, p.id, { pio });
      expect(r.ok).toBe(true);
      // Kasus tercatat lewat jalur penilaian biasa: keputusan beri, tanpa produk.
      expect(s.caseLog).toHaveLength(1);
      const rec = s.caseLog[0];
      expect(rec.decision).toBe('beri');
      expect(rec.items).toEqual([]);
      expect(rec.pio).toEqual(pio);
      expect(rec.asked).toEqual(['tanda-bahaya']);
      expect(rec.evaluation.keputusan).toEqual({ dipilih: 'beri', seharusnya: variant.keputusan, benar: false });
      expect(rec.evaluation).toEqual(evaluate(complaintId, variantId, { asked: ['tanda-bahaya'], decision: 'beri', pio }));
      if (r.ok) expect(r.value!.evaluation).toEqual(rec.evaluation);
      expect(p.caseDone).toBe(true);
      // Transaksi dibatalkan, pasien selesai, reputasi tidak berubah saat dinyatakan.
      expect(findSale(s, saleId)!.status).toBe('cancelled');
      expect(p.status).toBe('done');
      expect(s.activePatientId).toBeNull();
      expect(s.progression.reputation).toBe(rep);
      // Pesan sama dengan stok kosong sungguhan; tidak menyebut rujuk/tolak.
      const notes = s.notifications.slice(notesBefore);
      expect(notes.map((n) => n.message)).toEqual(['Stok memang kosong. Segera lakukan pengadaan.']);
      expect(notes.some((n) => /rujuk|tolak|dokter/i.test(n.message))).toBe(false);
      // Tidak bisa diputuskan dua kali.
      expect(decideOtc(s, p.id, { decision: 'rujuk', pio: [] }).ok).toBe(false);
    });
  }

  it('kasus beri tetap boleh "tidak tersedia" bila stok memang kosong', () => {
    const { s, p } = servingCase('maag', 'maag-dewasa');
    s.batches = s.batches.filter((b) => b.medicineId !== 'ant-tab' && b.medicineId !== 'ant-sus');
    const r = declineOtc(s, p.id);
    expect(r.ok && r.value!.justified).toBe(true);
    expect(p.status).toBe('left');
  });
});

describe('Fix round 1: toCheckout (satu jalur menuju kasir)', () => {
  it('pemain: status checkout, meja dikosongkan, XP serve, pembatal ditandai', () => {
    const { s, p } = servingCase('sakit-kepala', 'sakit-kepala-dewasa', { category: 'canceller' });
    const xp = s.progression.xp;
    toCheckout(s, p);
    expect(p.status).toBe('checkout');
    expect(s.activePatientId).toBeNull();
    expect(s.progression.xp).toBe(xp + XP.serve);
    expect(p.cancelRequested).toBe(true);
  });

  it('tanpa XP (jalur pegawai) dan pasien biasa tidak ditandai pembatal', () => {
    const { s, p } = servingCase('sakit-kepala', 'sakit-kepala-dewasa');
    const xp = s.progression.xp;
    toCheckout(s, p, { xp: false });
    expect(p.status).toBe('checkout');
    expect(s.progression.xp).toBe(xp);
    expect(p.cancelRequested).toBeFalsy();
  });
});
