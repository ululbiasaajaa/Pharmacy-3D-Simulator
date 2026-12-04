import { describe, expect, it } from 'vitest';
import { MEDICINES } from '@/data/medicines';
import { golonganViolations, requiresPrescription, violationText } from '@/domain/golongan';
import { addSaleItem, openSale } from '@/domain/pos';
import type { Medicine } from '@/domain/types';
import { addBatch, clearStock, newState } from '../helpers';

const med = (id: string) => MEDICINES.find((m) => m.id === id)!;
const owa = { daftar: 'OWA uji', maksQty: 1, keterangan: 'maks. 10 tablet' };

describe('requiresPrescription', () => {
  it('keras tanpa OWA, psikotropika, dan narkotika memerlukan resep', () => {
    expect(requiresPrescription({ golongan: 'keras' })).toBe(true);
    expect(requiresPrescription({ golongan: 'keras', owa })).toBe(false);
    expect(requiresPrescription({ golongan: 'bebas-terbatas' })).toBe(false);
    expect(requiresPrescription({ golongan: 'bebas' })).toBe(false);
    expect(requiresPrescription({ golongan: 'psikotropika' })).toBe(true);
    expect(requiresPrescription({ golongan: 'narkotika' })).toBe(true);
  });
});

describe('golonganViolations', () => {
  const owaMed: Medicine = { ...med('ibu-400'), id: 'owa-uji', golongan: 'keras', owa };
  const ootMed: Medicine = { ...med('ctm-4'), id: 'oot-uji', golongan: 'bebas-terbatas', oot: true, batasWajar: 2 };
  const meds = [...MEDICINES, owaMed, ootMed];

  it('obat keras tanpa resep tercatat', () => {
    expect(golonganViolations(meds, [{ medicineId: 'amox-500', qty: 1 }], 'apoteker')).toEqual([{ kind: 'keras-tanpa-resep', medicineId: 'amox-500', qty: 1 }]);
  });

  it('OWA melebihi batas tercatat beserta batasnya', () => {
    expect(golonganViolations(meds, [{ medicineId: 'owa-uji', qty: 2 }], 'apoteker')).toEqual([{ kind: 'owa-lebih', medicineId: 'owa-uji', qty: 2, limit: 1 }]);
  });

  it('OWA dalam batas oleh apoteker tidak melanggar, oleh asisten melanggar', () => {
    expect(golonganViolations(meds, [{ medicineId: 'owa-uji', qty: 1 }], 'apoteker')).toEqual([]);
    expect(golonganViolations(meds, [{ medicineId: 'owa-uji', qty: 1 }], 'asisten')).toEqual([{ kind: 'owa-oleh-asisten', medicineId: 'owa-uji', qty: 1 }]);
  });

  it('OOT melebihi jumlah wajar tercatat', () => {
    expect(golonganViolations(meds, [{ medicineId: 'oot-uji', qty: 2 }], 'apoteker')).toEqual([]);
    expect(golonganViolations(meds, [{ medicineId: 'oot-uji', qty: 3 }], 'apoteker')).toEqual([{ kind: 'oot-berlebih', medicineId: 'oot-uji', qty: 3, limit: 2 }]);
  });

  it('prekursor melebihi jumlah wajar tercatat', () => {
    const pre: Medicine = { ...med('ctm-4'), id: 'pre-uji', golongan: 'bebas-terbatas', prekursor: true, batasWajar: 2 };
    expect(golonganViolations([pre], [{ medicineId: 'pre-uji', qty: 2 }], 'apoteker')).toEqual([]);
    expect(golonganViolations([pre], [{ medicineId: 'pre-uji', qty: 3 }], 'apoteker')).toEqual([{ kind: 'prekursor-berlebih', medicineId: 'pre-uji', qty: 3, limit: 2 }]);
  });

  it('produk OOT sekaligus prekursor: kedua pelanggaran tercatat bila melebihi', () => {
    const both: Medicine = { ...med('ctm-4'), id: 'both-uji', golongan: 'bebas-terbatas', oot: true, prekursor: true, batasWajar: 1 };
    expect(golonganViolations([both], [{ medicineId: 'both-uji', qty: 2 }], 'apoteker')).toEqual([
      { kind: 'oot-berlebih', medicineId: 'both-uji', qty: 2, limit: 1 },
      { kind: 'prekursor-berlebih', medicineId: 'both-uji', qty: 2, limit: 1 },
    ]);
  });

  it('psikotropika/narkotika tanpa resep tercatat', () => {
    const psi: Medicine = { ...med('amox-500'), id: 'psi-uji', golongan: 'psikotropika' };
    expect(golonganViolations([psi], [{ medicineId: 'psi-uji', qty: 1 }], 'apoteker')).toEqual([{ kind: 'psikotropika-narkotika-tanpa-resep', medicineId: 'psi-uji', qty: 1 }]);
  });

  it('jumlah baris produk yang sama dijumlahkan', () => {
    expect(golonganViolations(meds, [{ medicineId: 'owa-uji', qty: 1 }, { medicineId: 'owa-uji', qty: 1 }], 'apoteker')).toEqual([{ kind: 'owa-lebih', medicineId: 'owa-uji', qty: 2, limit: 1 }]);
  });

  it('obat bebas tidak melanggar', () => {
    expect(golonganViolations(meds, [{ medicineId: 'pct-500', qty: 3 }], 'apoteker')).toEqual([]);
  });

  it('violationText menyusun kalimat berbahasa Indonesia yang menyebut produk', () => {
    const t = violationText({ kind: 'owa-lebih', medicineId: 'owa-uji', qty: 2, limit: 1 }, owaMed);
    expect(t).toContain(owaMed.name);
    expect(t).toContain('maks. 10 tablet');
    expect(violationText({ kind: 'keras-tanpa-resep', medicineId: 'amox-500', qty: 1 }, med('amox-500'))).toMatch(/obat keras/i);
  });
});

describe('Integritas katalog golongan', () => {
  it('setiap produk punya golongan dan prescriptionOnly diturunkan dari golongan', () => {
    for (const m of MEDICINES) {
      expect(m.golongan, m.id).toBeTruthy();
      expect(m.prescriptionOnly, m.id).toBe(requiresPrescription(m));
      expect(m.dataStatus, m.id).toBe('draf-tinjau');
    }
  });

  it('bahan racik dan alat kesehatan bergolongan non-obat', () => {
    for (const m of MEDICINES.filter((x) => x.category === 'bahan-racik' || x.form === 'alat')) expect(m.golongan, m.id).toBe('non-obat');
  });

  it('DMP tablet tunggal diganti sirup kombinasi berstatus OOT', () => {
    expect(MEDICINES.some((m) => m.id === 'dmp-15')).toBe(false);
    const dmp = med('dmp-syr');
    expect(dmp).toBeDefined();
    expect(dmp.oot).toBe(true);
    expect(dmp.batasWajar).toBe(1);
  });

  it('setiap obat bebas terbatas punya tanda peringatan, setiap OWA punya batas', () => {
    for (const m of MEDICINES.filter((x) => x.golongan === 'bebas-terbatas')) expect(m.peringatan, m.id).toMatch(/^P[1-6]$/);
    for (const m of MEDICINES.filter((x) => x.owa)) {
      expect(m.golongan, m.id).toBe('keras');
      expect(m.owa!.maksQty, m.id).toBeGreaterThan(0);
    }
  });
});

describe('Penyerahan tidak diblokir sistem', () => {
  it('obat keras dapat ditambahkan ke transaksi kasir (dicatat sebagai pelanggaran di tempat lain)', () => {
    const s = newState('career', { open: true });
    clearStock(s, 'amox-500');
    addBatch(s, 'amox-500', 5, 100);
    const sale = openSale(s, { source: 'pos' });
    expect(addSaleItem(s, sale.id, 'amox-500', 1).ok).toBe(true);
  });
});
