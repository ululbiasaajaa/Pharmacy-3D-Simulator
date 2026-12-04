import type { Golongan, Medicine, Violation } from './types';

/**
 * Aturan golongan obat untuk penyerahan TANPA resep (penjualan bebas).
 * Sistem tidak memblokir penyerahan; fungsi di sini hanya menilai dan menjelaskan pelanggaran.
 */

/** Satu-satunya sumber kebenaran untuk `Medicine.prescriptionOnly`. */
export function requiresPrescription(m: Pick<Medicine, 'golongan' | 'owa'>): boolean {
  if (m.golongan === 'psikotropika' || m.golongan === 'narkotika') return true;
  return m.golongan === 'keras' && !m.owa;
}

/**
 * Pelanggaran aturan golongan pada penyerahan tanpa resep. Baris produk yang sama dijumlahkan.
 * `by` = siapa yang menyerahkan: OWA hanya boleh diserahkan apoteker.
 */
export function golonganViolations(meds: Medicine[], items: { medicineId: string; qty: number }[], by: 'apoteker' | 'asisten'): Violation[] {
  const totals = new Map<string, number>();
  for (const i of items) totals.set(i.medicineId, (totals.get(i.medicineId) ?? 0) + i.qty);
  const out: Violation[] = [];
  for (const [medicineId, qty] of totals) {
    const m = meds.find((x) => x.id === medicineId);
    if (!m || qty <= 0) continue;
    if (m.golongan === 'psikotropika' || m.golongan === 'narkotika') out.push({ kind: 'psikotropika-narkotika-tanpa-resep', medicineId, qty });
    else if (m.golongan === 'keras' && !m.owa) out.push({ kind: 'keras-tanpa-resep', medicineId, qty });
    else if (m.golongan === 'keras' && m.owa) {
      if (by === 'asisten') out.push({ kind: 'owa-oleh-asisten', medicineId, qty });
      if (qty > m.owa.maksQty) out.push({ kind: 'owa-lebih', medicineId, qty, limit: m.owa.maksQty });
    }
    if (m.batasWajar !== undefined && qty > m.batasWajar) {
      // Produk bisa OOT sekaligus mengandung prekursor: kedua aturan berlaku.
      if (m.oot) out.push({ kind: 'oot-berlebih', medicineId, qty, limit: m.batasWajar });
      if (m.prekursor) out.push({ kind: 'prekursor-berlebih', medicineId, qty, limit: m.batasWajar });
    }
  }
  return out;
}

/** Keterangan logo golongan (warna = warna lingkaran pada kemasan). */
export const GOLONGAN_INFO: Record<Golongan, { label: string; warna: string; keterangan: string }> = {
  bebas: {
    label: 'Obat Bebas',
    warna: '#16a34a',
    keterangan: 'Lingkaran hijau bergaris tepi hitam. Dapat diserahkan tanpa resep dokter.',
  },
  'bebas-terbatas': {
    label: 'Obat Bebas Terbatas',
    warna: '#2563eb',
    keterangan: 'Lingkaran biru bergaris tepi hitam, disertai tanda peringatan P1–P6. Dapat diserahkan tanpa resep dalam jumlah terbatas.',
  },
  keras: {
    label: 'Obat Keras',
    warna: '#dc2626',
    keterangan:
      'Lingkaran merah bergaris tepi hitam dengan huruf K. Hanya dengan resep dokter, kecuali Obat Wajib Apotek (OWA) yang boleh diserahkan apoteker tanpa resep dalam jumlah terbatas.',
  },
  psikotropika: {
    label: 'Psikotropika',
    warna: '#dc2626',
    keterangan: 'Berlogo K seperti obat keras. Hanya dengan resep dokter; penyimpanan, pencatatan, dan pelaporan khusus.',
  },
  narkotika: {
    label: 'Narkotika',
    warna: '#dc2626',
    keterangan: 'Palang merah di dalam lingkaran. Hanya dengan resep dokter; penyimpanan, pencatatan, dan pelaporan khusus.',
  },
  'non-obat': {
    label: 'Non-obat',
    warna: '#64748b',
    keterangan: 'Alat kesehatan, bahan racik, atau produk lain di luar penggolongan obat (mis. obat tradisional).',
  },
};

/** Kalimat pelanggaran untuk peringatan langsung dan evaluasi akhir hari. */
export function violationText(v: Violation, med: Medicine): string {
  const n = (q: number) => `${q} ${med.unit}`;
  switch (v.kind) {
    case 'keras-tanpa-resep':
      return `${med.name} adalah obat keras dan bukan OWA, sehingga hanya boleh diserahkan dengan resep dokter.`;
    case 'psikotropika-narkotika-tanpa-resep':
      return `${med.name} termasuk ${GOLONGAN_INFO[med.golongan].label.toLowerCase()}; hanya boleh diserahkan dengan resep dokter.`;
    case 'owa-lebih':
      return `${med.name} termasuk Obat Wajib Apotek, tetapi ${n(v.qty)} melebihi batas ${n(v.limit ?? med.owa?.maksQty ?? 0)}${med.owa ? ` (${med.owa.daftar}: ${med.owa.keterangan})` : ''}.`;
    case 'owa-oleh-asisten':
      return `${med.name} termasuk Obat Wajib Apotek; penyerahannya tanpa resep wajib dilakukan apoteker, bukan asisten.`;
    case 'oot-berlebih':
      return `${med.name} termasuk obat-obat tertentu (OOT) yang sering disalahgunakan; ${n(v.qty)} melebihi jumlah wajar ${n(v.limit ?? 0)}.`;
    case 'prekursor-berlebih':
      return `${med.name} mengandung prekursor farmasi; ${n(v.qty)} melebihi jumlah wajar ${n(v.limit ?? 0)}.`;
  }
}
