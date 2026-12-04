import { PATIENTS, TIME, XP } from './config';
import { challengeMods, emit, fail, getEffects, medicineById, notify, ok, type Result } from './core';
import { nextId } from './ids';
import { stockOf } from './inventory';
import { addSaleItem, cancelSale, findSale, openSale } from './pos';
import { abandonPrescription, generatePrescription } from './prescriptions';
import { addReputation, addXp, finishPatient, isFeatureUnlocked, toCheckout } from './progression';
import { chance, pick, rand, randInt, weightedPick } from './rng';
import { minuteOfDay } from './time';
import { recordCase } from './caseLog';
import { golonganViolations, violationText } from './golongan';
import { decisionGivesMedicine, findCase, gradePlayerCase, pickCase, reportViolations } from './otcCases';
import { OTC_COMPLAINTS } from '@/data/otcCases';
import { INFO_TOPICS, MEDICINES } from '@/data/medicines';
import { FIRST_NAMES_F, FIRST_NAMES_M, LAST_NAMES } from '@/data/names';
import { RECIPES } from '@/data/recipes';
import type { CaseEvaluation, GameState, Patient, PatientCategory, PatientRequestItem, PaymentMethod, PrescriptionIssueKind } from './types';

export const CATEGORY_LABELS: Record<PatientCategory, string> = {
  otc: 'Obat bebas',
  prescription: 'Resep',
  refill: 'Tebus ulang',
  inquiry: 'Tanya ketersediaan',
  compounding: 'Racikan',
  canceller: 'Obat bebas',
  info: 'Informasi umum',
};

export const STATUS_LABELS: Record<Patient['status'], string> = {
  entering: 'Masuk',
  waiting: 'Menunggu',
  serving: 'Sedang dilayani',
  awaiting: 'Menunggu racikan',
  checkout: 'Menunggu di kasir',
  done: 'Selesai',
  left: 'Pergi',
};

export function findPatient(s: GameState, id: string | null | undefined) {
  return id ? s.patients.find((p) => p.id === id) : undefined;
}

/** Bobot kategori pasien berdasarkan progres & event. */
function categoryWeights(s: GameState): Record<PatientCategory, number> {
  const w: Record<PatientCategory, number> = { otc: 38, prescription: 22, refill: 8, inquiry: 12, info: 8, canceller: 5, compounding: 0 };
  if (isFeatureUnlocked(s, 'compounding')) w.compounding = 8;
  return w;
}

function makeName(s: GameState, gender: 'L' | 'P') {
  return `${pick(s, gender === 'L' ? FIRST_NAMES_M : FIRST_NAMES_F)} ${pick(s, LAST_NAMES)}`;
}

export interface SpawnOptions {
  category?: PatientCategory;
  scripted?: boolean;
  /** Kasus swamedikasi tertentu. Pasien skenario tanpa `variantId` memakai varian pertama (tetap). */
  complaintId?: string;
  variantId?: string;
  /** Pembelian biasa dengan permintaan tertentu (tanpa kasus). */
  requestedItems?: PatientRequestItem[];
  issue?: PrescriptionIssueKind | 'none' | 'random';
  templateId?: string;
  recipeId?: string;
  inquiryMedicineId?: string;
}

function purchaseNeed(items: PatientRequestItem[]) {
  const list = items.map((r) => {
    const med = MEDICINES.find((m) => m.id === r.medicineId);
    return `${r.qty} ${med?.unit ?? ''} ${med?.name ?? r.medicineId}`;
  });
  return `Membeli ${list.join(', ')}`;
}

/** Memasang kasus swamedikasi ke pasien: umur & jenis kelamin dari varian, kebutuhan dari label keluhan. */
function assignCase(s: GameState, p: Patient, c: ReturnType<typeof pickCase>) {
  const { complaint, variant } = c;
  p.complaintId = complaint.id;
  p.variantId = variant.id;
  p.asked = [];
  p.age = randInt(s, variant.umur[0], variant.umur[1]);
  if (variant.gender && variant.gender !== p.gender) {
    p.gender = variant.gender;
    p.name = makeName(s, variant.gender);
  }
  if (variant.permintaan) p.requestedItems = [{ ...variant.permintaan }];
  p.need = complaint.kind === 'keluhan' ? `Keluhan: ${complaint.label.toLowerCase()}` : complaint.label;
}

/** Membuat pasien baru dan memasukkannya ke antrean (atau menolak jika antrean penuh). */
export function spawnPatient(s: GameState, opts: SpawnOptions = {}): Patient | null {
  const effects = getEffects(s);
  const category = opts.category ?? weightedPick(s, Object.entries(categoryWeights(s)) as [PatientCategory, number][], ([, w]) => w)![0];
  const gender = chance(s, 0.5) ? 'L' : 'P';
  const age = category === 'otc' && chance(s, 0.2) ? randInt(s, 18, 30) : randInt(s, 18, 78);
  const maxPatience = Math.round(PATIENTS.basePatience * (0.85 + rand(s) * 0.3));
  const p: Patient = {
    id: nextId(s, 'PS'),
    name: makeName(s, gender),
    age,
    gender,
    category,
    need: '',
    status: 'entering',
    patience: maxPatience,
    maxPatience,
    money: 0,
    paymentMethod: pick(s, ['cash', 'cash', 'card', 'digital'] as PaymentMethod[]),
    requestedItems: [],
    arrivedAt: s.time.now,
    satisfaction: 50,
    scripted: opts.scripted,
    visits: [],
    wrongAttempts: 0,
    appearance: randInt(s, 0, 7),
  };

  switch (category) {
    case 'otc':
    case 'canceller': {
      const demand = s.activeEvents.find((e) => e.kind === 'demand-boost');
      if (opts.requestedItems) {
        p.requestedItems = opts.requestedItems.map((r) => ({ ...r }));
        p.need = purchaseNeed(p.requestedItems);
      } else if (!opts.complaintId && chance(s, 0.4)) {
        // Menyebut nama produk: sebagian kecil menjadi kasus permintaan, sisanya pembelian biasa.
        if (chance(s, 0.25)) {
          assignCase(s, p, pickCase(s, { kind: 'permintaan' }));
        } else {
          const pool = MEDICINES.filter((m) => !m.prescriptionOnly && m.category !== 'bahan-racik' && (!demand || m.category === demand.category || chance(s, 0.3)));
          const med = pick(s, pool);
          const qty = randInt(s, 1, med.sellPrice > 20_000 ? 1 : 3);
          p.requestedItems = [{ medicineId: med.id, qty }];
          p.need = purchaseNeed(p.requestedItems);
        }
      } else {
        let complaintId = opts.complaintId;
        if (!complaintId) {
          const keluhan = OTC_COMPLAINTS.filter((c) => c.kind === 'keluhan');
          const boosted = demand
            ? keluhan.filter((c) => c.varian.some((v) => v.produkWajib.flat().some((id) => MEDICINES.find((m) => m.id === id)?.category === demand.category)))
            : [];
          complaintId = (boosted.length && chance(s, 0.6) ? pick(s, boosted) : pick(s, keluhan)).id;
        }
        const complaint = OTC_COMPLAINTS.find((c) => c.id === complaintId);
        const variantId = opts.variantId ?? (opts.scripted ? complaint?.varian[0]?.id : undefined);
        assignCase(s, p, pickCase(s, { complaintId, variantId }));
      }
      p.money = randInt(s, 30, 120) * 1000;
      break;
    }
    case 'prescription':
    case 'refill': {
      const rx = generatePrescription(s, p, { refill: category === 'refill', issue: opts.issue ?? 'random', templateId: opts.templateId });
      p.prescriptionId = rx.id;
      p.need = category === 'refill' ? 'Menebus ulang resep (iter)' : 'Menebus resep dokter';
      p.money = 400_000;
      break;
    }
    case 'inquiry': {
      const pool = MEDICINES.filter((m) => m.category !== 'bahan-racik');
      const med = opts.inquiryMedicineId ? MEDICINES.find((m) => m.id === opts.inquiryMedicineId)! : pick(s, pool);
      p.inquiryMedicineId = med.id;
      p.need = `Bertanya apakah ${med.name} tersedia`;
      p.money = randInt(s, 20, 80) * 1000;
      break;
    }
    case 'info': {
      const topic = pick(s, INFO_TOPICS);
      p.infoTopicId = topic.id;
      p.need = 'Meminta informasi umum';
      break;
    }
    case 'compounding': {
      const available = RECIPES.filter((r) => r.requiredEquipmentLevel <= effects.compoundingLevel);
      const recipe = (opts.recipeId && RECIPES.find((r) => r.id === opts.recipeId)) || pick(s, available.length ? available : RECIPES);
      p.need = `Memesan racikan: ${recipe.name}`;
      p.money = 200_000;
      p.compoundingOrderId = `pending:${recipe.id}`;
      p.maxPatience = Math.round(p.maxPatience * 1.3);
      p.patience = p.maxPatience;
      break;
    }
  }

  if (s.queue.length >= effects.queueCapacity && !opts.scripted) {
    s.patients.push(p);
    finishPatient(s, p, 'turned-away');
    notify(s, 'warning', 'Antrean penuh — seorang pasien batal masuk. Tingkatkan ruang tunggu atau percepat pelayanan.');
    return null;
  }
  s.patients.push(p);
  s.queue.push(p.id);
  emit(s, { type: 'patient-arrived', refId: p.id });
  return p;
}

/** Interval kedatangan (menit) dipengaruhi reputasi, event, tantangan, dan peningkatan. */
export function arrivalInterval(s: GameState): number {
  const rep = s.progression.reputation;
  const repMult = 1.5 - rep / 100; // rep 50 → 1.0, rep 100 → 0.5, rep 0 → 1.5
  let mult = repMult / getEffects(s).spawnRate;
  const surge = s.activeEvents.find((e) => e.kind === 'patient-surge');
  if (surge) mult *= surge.magnitude;
  mult *= challengeMods(s).spawnRateMult ?? 1;
  if (s.mode === 'learning') mult *= 1.8;
  const base = PATIENTS.baseArrivalIntervalMin + rand(s) * (PATIENTS.baseArrivalIntervalMax - PATIENTS.baseArrivalIntervalMin);
  return Math.max(3, base * mult);
}

export function patienceDecayRate(s: GameState, p: Patient): number {
  if (p.scripted) return 0;
  let rate = p.status === 'waiting' || p.status === 'entering' ? PATIENTS.patienceDecayPerMinute : PATIENTS.servingDecayPerMinute;
  if (p.status === 'awaiting') rate = PATIENTS.servingDecayPerMinute * 0.8;
  if (p.status === 'checkout') rate = PATIENTS.patienceDecayPerMinute * 0.5;
  rate *= getEffects(s).patienceDecay;
  if (s.activeEvents.some((e) => e.kind === 'service-day')) rate *= 0.7;
  rate /= challengeMods(s).patienceMult ?? 1;
  if (s.mode === 'learning') rate *= 0.3;
  return rate;
}

/** Simulasi pasien per menit: masuk → antre, kesabaran berkurang, pergi bila habis. */
export function tickPatients(s: GameState, dt: number) {
  for (const p of s.patients) {
    if (p.status === 'done' || p.status === 'left') continue;
    if (p.status === 'entering' && s.time.now - p.arrivedAt >= 1) p.status = 'waiting';
    p.patience -= patienceDecayRate(s, p) * dt;
    if (p.patience <= 0) {
      p.patience = 0;
      patientLeaves(s, p);
    }
  }
  // Bersihkan pasien yang sudah lama pergi agar data simpanan tetap ringkas.
  s.patients = s.patients.filter((p) => !((p.status === 'done' || p.status === 'left') && s.time.now - (p.leftAt ?? 0) > 30));
}

/** Pasien pergi karena kehabisan kesabaran — membersihkan transaksi, resep, dan racikan terkait. */
export function patientLeaves(s: GameState, p: Patient) {
  if (p.saleId) {
    const sale = findSale(s, p.saleId);
    if (sale && sale.status === 'open') cancelSale(s, sale.id, 'Pasien pergi', { skipPatient: true });
  }
  if (p.prescriptionId) abandonPrescription(s, p.prescriptionId);
  if (p.compoundingOrderId && !p.compoundingOrderId.startsWith('pending:')) {
    const order = s.compoundingOrders.find((o) => o.id === p.compoundingOrderId);
    if (order && (order.status === 'pending' || order.status === 'in-progress')) order.status = 'cancelled';
  }
  finishPatient(s, p, 'left');
}

/** Memanggil pasien berikutnya ke Meja Pelayanan (pemain). */
export function callNextPatient(s: GameState, patientId?: string): Result<Patient> {
  if (s.time.phase !== 'open') return fail('Apotek belum dibuka.');
  const current = findPatient(s, s.activePatientId);
  if (current && current.status === 'serving') return fail(`Masih melayani ${current.name}.`);
  const id = patientId ?? s.queue.find((qid) => {
    const p = findPatient(s, qid);
    return p && (p.status === 'waiting' || p.status === 'entering') && !isBeingServedByEmployee(s, qid);
  });
  if (!id) return fail('Tidak ada pasien dalam antrean.');
  const p = findPatient(s, id);
  if (!p || (p.status !== 'waiting' && p.status !== 'entering')) return fail('Pasien tidak tersedia.');
  if (isBeingServedByEmployee(s, id)) return fail('Pasien sedang dilayani pegawai.');
  p.status = 'serving';
  p.servedAt = s.time.now;
  p.servedBy = 'player';
  s.queue = s.queue.filter((q) => q !== id);
  s.activePatientId = id;
  if (p.category === 'prescription' || p.category === 'refill') {
    const rx = s.prescriptions.find((r) => r.id === p.prescriptionId);
    if (rx && rx.status === 'received') rx.status = 'in-review';
  }
  return ok(p);
}

export function isBeingServedByEmployee(s: GameState, patientId: string) {
  return s.employees.some((e) => e.task?.targetId === patientId && (e.task.kind === 'serve' || e.task.kind === 'checkout'));
}

/** Pembelian biasa: apakah isi keranjang sesuai permintaan pasien (produk & jumlah). */
function evaluateRequest(p: Patient, items: { medicineId: string; qty: number }[]): { ok: boolean; reason: string } {
  if (items.length === 0) return { ok: false, reason: 'Keranjang masih kosong.' };
  for (const req of p.requestedItems) {
    const got = items.find((i) => i.medicineId === req.medicineId);
    if (!got) return { ok: false, reason: 'Produk yang diminta pasien belum ada di keranjang.' };
    if (got.qty > req.qty) return { ok: false, reason: 'Jumlah melebihi permintaan pasien.' };
  }
  if (items.some((i) => !p.requestedItems.some((r) => r.medicineId === i.medicineId))) {
    return { ok: false, reason: 'Pasien tidak meminta produk tambahan tersebut.' };
  }
  return { ok: true, reason: 'Sesuai permintaan.' };
}

/** Membuka keranjang untuk pasien OTC yang sedang dilayani. */
export function addToPatientCart(s: GameState, patientId: string, medicineId: string, qty = 1): Result {
  const p = findPatient(s, patientId);
  if (!p || p.status !== 'serving') return fail('Pasien tidak sedang dilayani.');
  if (!['otc', 'canceller', 'inquiry'].includes(p.category)) return fail('Pasien ini tidak membeli obat bebas.');
  const sale = openSale(s, { patientId, source: 'pos' });
  const r = addSaleItem(s, sale.id, medicineId, qty);
  return r.ok ? ok() : r;
}

/**
 * Mengirim pasien PEMBELIAN BIASA ke kasir. Pasien menolak bila produk/jumlah tidak sesuai
 * permintaan. Pelanggaran aturan golongan tidak memblokir penyerahan, tetapi langsung
 * diperingatkan dan dicatat ke `caseLog` (tanpa kasus klinis). Pasien kasus memakai `decideOtc`.
 */
export function sendToCheckout(s: GameState, patientId: string): Result {
  const p = findPatient(s, patientId);
  if (!p || p.status !== 'serving') return fail('Pasien tidak sedang dilayani.');
  if (p.complaintId) return fail('Pasien ini membawa kasus swamedikasi; tentukan keputusan kasusnya.');
  const sale = p.saleId ? findSale(s, p.saleId) : undefined;
  if (!sale || sale.status !== 'open' || sale.items.length === 0) return fail('Keranjang masih kosong.');
  const verdict = evaluateRequest(p, sale.items);
  if (!verdict.ok) {
    p.wrongAttempts += 1;
    s.stats.dispenseErrors += 1;
    if (!p.scripted) p.patience = Math.max(1, p.patience - 12);
    addReputation(s, -0.5);
    return fail(`Pasien menolak: ${verdict.reason}`);
  }
  if (sale.total > p.money) return fail(`Total melebihi budget pasien (Rp ${p.money.toLocaleString('id-ID')}). Kurangi jumlah.`);
  const items = sale.items.map((i) => ({ medicineId: i.medicineId, qty: i.qty }));
  const violations = golonganViolations(s.medicines, items, 'apoteker');
  recordPurchaseViolations(s, p, items, violations);
  toCheckout(s, p);
  return ok(undefined, `${p.name} menuju kasir.`);
}

/**
 * Pembelian biasa: bila melanggar aturan golongan, peringatkan dan catat ke `caseLog`
 * (tanpa kasus klinis). Pemain bila `by` kosong, selain itu pegawai.
 */
export function recordPurchaseViolations(
  s: GameState,
  p: Patient,
  items: { medicineId: string; qty: number }[],
  violations: CaseEvaluation['pelanggaran'],
  by?: { id: string; name: string },
) {
  if (!violations.length) return;
  reportViolations(s, violations);
  recordCase(s, {
    patientId: p.id,
    patientName: p.name,
    age: p.age,
    gender: p.gender,
    complaintId: null,
    variantId: null,
    handledBy: by?.id ?? 'player',
    handledByName: by?.name ?? s.profile.name,
    asked: [],
    decision: 'beri',
    items,
    pio: [],
    evaluation: purchaseEvaluation(s, violations),
  });
}

/** Evaluasi pembelian biasa: hanya pelanggaran aturan golongan. */
function purchaseEvaluation(s: GameState, violations: CaseEvaluation['pelanggaran']): CaseEvaluation {
  const meds = violations.map((v) => medicineById(s, v.medicineId)).filter((m) => m !== undefined);
  return {
    score: 0,
    predikat: 'tidak-tepat',
    terlewat: [],
    keputusan: { dipilih: 'beri', seharusnya: 'beri', benar: true },
    obatTidakTepat: [],
    obatKurang: [],
    pelanggaran: violations,
    pioTerlewat: [],
    pioKeliru: [],
    penjelasan: violations
      .map((v) => {
        const med = medicineById(s, v.medicineId);
        return med ? violationText(v, med) : '';
      })
      .filter(Boolean)
      .join(' '),
    rujukan: [...new Set(meds.map((m) => m.rujukan).filter(Boolean))].join('; ') || 'Peraturan golongan obat — perlu ditinjau',
  };
}

const STOCK_EMPTY_NOTICE = 'Stok memang kosong. Segera lakukan pengadaan.';

/**
 * Pemain menyatakan produk tidak tersedia / tidak dapat melayani permintaan OTC.
 * Pada kasus yang seharusnya TIDAK diberi obat (rujuk/tolak/saran), pernyataan ini dinilai
 * sebagai keputusan `beri` tanpa produk lewat jalur penilaian biasa, dengan pesan yang sama
 * seperti stok kosong sungguhan agar tidak membocorkan keputusan yang benar.
 */
export function declineOtc(s: GameState, patientId: string, opts: { pio?: string[] } = {}): Result<{ justified: boolean; evaluation?: CaseEvaluation }> {
  const p = findPatient(s, patientId);
  if (!p || p.status !== 'serving') return fail('Pasien tidak sedang dilayani.');
  const c = p.complaintId && p.variantId ? findCase(p.complaintId, p.variantId) : undefined;
  if (c && !decisionGivesMedicine(c.variant.keputusan)) {
    if (p.caseDone) return fail('Kasus pasien ini sudah diputuskan.');
    if (p.saleId) {
      const sale = findSale(s, p.saleId);
      if (sale?.status === 'open') cancelSale(s, sale.id, 'Tidak jadi membeli', { skipPatient: true });
    }
    const evaluation = gradePlayerCase(s, p, c, { decision: 'beri', items: [], pio: opts.pio ?? [], violations: [] });
    notify(s, 'info', STOCK_EMPTY_NOTICE);
    // Reputasi kasus diberikan saat tutup hari (caseLog), bukan saat dinyatakan.
    finishPatient(s, p, 'served', 0, { reputation: false });
    return ok({ justified: true, evaluation });
  }
  const products = c ? [...c.variant.produkWajib.flat(), ...c.variant.produkOpsional] : p.requestedItems.map((r) => r.medicineId);
  const available = products.some((id) => stockOf(s, id, 'any') > 0);
  if (p.saleId) {
    const sale = findSale(s, p.saleId);
    if (sale?.status === 'open') cancelSale(s, sale.id, 'Tidak jadi membeli', { skipPatient: true });
  }
  if (available) {
    addReputation(s, -1.5);
    notify(s, 'warning', 'Sebenarnya produk yang sesuai tersedia. Pasien kecewa.');
  } else {
    addReputation(s, 0.2);
    notify(s, 'info', STOCK_EMPTY_NOTICE);
  }
  finishPatient(s, p, 'cancelled');
  return ok({ justified: !available });
}

/** Menjawab pertanyaan ketersediaan. Benar bila jawaban cocok dengan stok layak (rak + gudang). */
export function answerInquiry(s: GameState, patientId: string, answerAvailable: boolean): Result<{ correct: boolean; buys: boolean }> {
  const p = findPatient(s, patientId);
  if (!p || p.status !== 'serving' || p.category !== 'inquiry' || !p.inquiryMedicineId) return fail('Pasien tidak sedang bertanya ketersediaan.');
  const med = medicineById(s, p.inquiryMedicineId)!;
  const actual = stockOf(s, med.id, 'any') > 0;
  const correct = actual === answerAvailable;
  if (correct) {
    s.stats.inquiriesAnswered += 1;
    addXp(s, XP.inquiry);
    addReputation(s, 0.5);
  } else {
    p.wrongAttempts += 1;
    addReputation(s, -1.5);
    notify(s, 'warning', `Jawaban kurang tepat: ${med.name} ${actual ? 'sebenarnya tersedia' : 'sebenarnya tidak tersedia'}.`);
  }
  const canBuy = actual && answerAvailable && !med.prescriptionOnly && stockOf(s, med.id, 'shelf') > 0 && chance(s, 0.6);
  if (canBuy) {
    p.category = 'otc';
    p.requestedItems = [{ medicineId: med.id, qty: 1 }];
    p.need = `Membeli 1 ${med.unit} ${med.name}`;
    return ok({ correct, buys: true });
  }
  finishPatient(s, p, correct ? 'served' : 'cancelled');
  return ok({ correct, buys: false });
}

/** Menjawab pertanyaan informasi umum. */
export function answerInfo(s: GameState, patientId: string, optionIndex: number): Result<{ correct: boolean; explanation: string }> {
  const p = findPatient(s, patientId);
  if (!p || p.status !== 'serving' || p.category !== 'info') return fail('Pasien tidak sedang meminta informasi.');
  const topic = INFO_TOPICS.find((t) => t.id === p.infoTopicId);
  if (!topic) return fail('Topik tidak ditemukan.');
  const correct = optionIndex === topic.correct;
  if (correct) {
    s.stats.infoAnswered += 1;
    addXp(s, XP.inquiry);
    finishPatient(s, p, 'served');
  } else {
    p.wrongAttempts += 1;
    addReputation(s, -1);
    finishPatient(s, p, 'cancelled');
  }
  return ok({ correct, explanation: topic.explanation });
}

/** Pemain mempersilakan pasien kembali ke antrean (mis. saat perlu mengisi rak dulu). */
export function returnToQueue(s: GameState, patientId: string): Result {
  const p = findPatient(s, patientId);
  if (!p || p.status !== 'serving') return fail('Pasien tidak sedang dilayani.');
  p.status = 'waiting';
  s.queue.unshift(p.id);
  if (s.activePatientId === p.id) s.activePatientId = null;
  if (!p.scripted) p.patience = Math.max(1, p.patience - 5);
  return ok();
}

/** Penjadwalan kedatangan berikutnya. */
export function scheduleNextArrival(s: GameState) {
  s.nextPatientAt = s.time.now + arrivalInterval(s);
}

export function shouldSpawnRandom(s: GameState) {
  const m = minuteOfDay(s.time.now);
  if (s.time.phase !== 'open' || m >= TIME.lastArrivalMinute) return false;
  // Selama tutorial, pasien acak hanya ditahan selama pasien tutorial masih dilayani.
  if (s.tutorial.active && s.patients.some((p) => p.scripted && p.status !== 'done' && p.status !== 'left')) return false;
  return s.time.now >= s.nextPatientAt;
}
