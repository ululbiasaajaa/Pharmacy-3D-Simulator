import { SCHEMA_VERSION } from '@/domain/newGame';
import { DEFAULT_VARIANT } from '@/data/otcCases';
import { MEDICINES } from '@/data/medicines';
import { SUPPLIERS } from '@/data/suppliers';

type Raw = Record<string, unknown>;

/**
 * Migrasi skema simpanan. Setiap fungsi memindahkan data dari versi N ke N+1.
 * Tambahkan entri baru di sini saat struktur GameState berubah.
 */
const MIGRATIONS: Record<number, (s: Raw) => Raw> = {
  // Versi 0 (prarilis) → 1: memastikan field yang ditambahkan belakangan tersedia.
  0: (s) => ({
    ...s,
    pharmacy: { autoReorder: false, debtDays: 0, unlockedRooms: [], ...(s.pharmacy as Raw) },
    lessons: { activeLessonId: null, baseline: {}, completed: [], feedback: [], ...(s.lessons as Raw) },
    schemaVersion: 1,
  }),
  // Versi 1 → 2: golongan obat, caseLog, statistik kasus, DMP 15 mg → sirup, keluhan → complaintId/variantId.
  1: (s) => {
    const arr = (v: unknown): Raw[] => (Array.isArray(v) ? (v as Raw[]) : []);
    const GOLONGAN_FIELDS = ['golongan', 'owa', 'oot', 'prekursor', 'peringatan', 'batasWajar', 'rujukan', 'dataStatus', 'prescriptionOnly'] as const;
    const OLD = 'dmp-15';
    const NEW = 'dmp-syr';

    const catalog = new Map(MEDICINES.map((m) => [m.id, m as unknown as Raw]));
    const existing = arr(s.medicines).filter((m) => m.id !== OLD);
    const medicines = existing.map((m) => {
      const c = catalog.get(m.id as string);
      if (!c) return m;
      const merged: Raw = { ...m };
      for (const f of GOLONGAN_FIELDS) {
        if (f in c) merged[f] = c[f];
        else delete merged[f];
      }
      return merged;
    });
    const have = new Set(medicines.map((m) => m.id));
    for (const c of MEDICINES) if (!have.has(c.id)) medicines.push({ ...(c as unknown as Raw) });

    const batches = arr(s.batches).map((b) => (b.medicineId === OLD ? { ...b, medicineId: NEW } : b));
    const purchaseOrders = arr(s.purchaseOrders).map((o) => {
      if (o.status === 'received' || o.status === 'cancelled') return o;
      return { ...o, items: arr(o.items).map((i) => (i.medicineId === OLD ? { ...i, medicineId: NEW } : i)) };
    });
    const sales = arr(s.sales).map((x) => {
      if (x.status !== 'open') return x;
      return { ...x, items: arr(x.items).map((i) => (i.medicineId === OLD ? { ...i, medicineId: NEW } : i)) };
    });
    const suppliers = arr(s.suppliers).map((sp) => {
      const seen = new Set<string>();
      const products = arr(sp.products)
        .map((pr) => (pr.medicineId === OLD ? { ...pr, medicineId: NEW } : pr))
        .filter((pr) => (seen.has(pr.medicineId as string) ? false : (seen.add(pr.medicineId as string), true)));
      // Sinkronkan dengan data pemasok terkini: tambahkan produk katalog yang belum ada (harga lama tidak diubah).
      const def = SUPPLIERS.find((d) => d.id === sp.id);
      if (def) {
        for (const pr of def.products) {
          if (!seen.has(pr.medicineId) && catalog.has(pr.medicineId)) {
            seen.add(pr.medicineId);
            products.push({ ...pr });
          }
        }
      }
      return { ...sp, products };
    });
    const patients = arr(s.patients).map((p) => {
      const { symptom, ...rest } = p;
      const out: Raw = { ...rest, requestedItems: arr(p.requestedItems).map((i) => (i.medicineId === OLD ? { ...i, medicineId: NEW } : i)) };
      if (typeof symptom === 'string') {
        out.complaintId = symptom;
        if (DEFAULT_VARIANT[symptom]) out.variantId = DEFAULT_VARIANT[symptom];
      }
      return out;
    });

    const newStats = { otcCases: 0, otcCasesTepat: 0, referralsCorrect: 0, golonganViolations: 0 };
    const dayStart = s.dayStart as Raw | undefined;
    return {
      ...s,
      medicines,
      batches,
      purchaseOrders,
      sales,
      suppliers,
      patients,
      caseLog: arr(s.caseLog),
      stats: { ...newStats, ...(s.stats as Raw) },
      ...(dayStart ? { dayStart: { ...dayStart, stats: { ...newStats, ...(dayStart.stats as Raw) } } } : {}),
      schemaVersion: 2,
    };
  },
};

export class MigrationError extends Error {}

export function migrate(raw: unknown): Raw {
  if (!raw || typeof raw !== 'object') throw new MigrationError('Data simpanan kosong atau bukan objek.');
  let s = raw as Raw;
  let v = typeof s.schemaVersion === 'number' ? s.schemaVersion : 0;
  if (v > SCHEMA_VERSION) throw new MigrationError(`Simpanan berasal dari versi game yang lebih baru (skema ${v}).`);
  while (v < SCHEMA_VERSION) {
    const fn = MIGRATIONS[v];
    if (!fn) throw new MigrationError(`Tidak ada migrasi dari skema ${v}.`);
    s = fn(s);
    v = s.schemaVersion as number;
  }
  return s;
}
