import { describe, expect, it } from 'vitest';
import { MEDICINES } from '@/data/medicines';
import { MONOGRAPHS, monographOf } from '@/data/monographs';
import { REFERENCE_GUIDES } from '@/data/referenceGuides';

const drugs = MEDICINES.filter((m) => m.golongan !== 'non-obat');

describe('Konsistensi monografi', () => {
  it('setiap produk obat (bukan non-obat) punya monografi', () => {
    const missing = drugs.filter((m) => !monographOf(m.id)).map((m) => m.id);
    expect(missing).toEqual([]);
  });

  it('kunci monografi sama dengan medicineId dan menunjuk produk yang ada', () => {
    for (const [key, mono] of Object.entries(MONOGRAPHS)) {
      expect(mono.medicineId).toBe(key);
      expect(MEDICINES.some((m) => m.id === key)).toBe(true);
    }
  });

  it('id poin pio unik secara global dan diawali <medicineId>:', () => {
    const seen = new Set<string>();
    for (const mono of Object.values(MONOGRAPHS)) {
      for (const p of mono.pio) {
        expect(p.id.startsWith(`${mono.medicineId}:`)).toBe(true);
        expect(p.id.length).toBeGreaterThan(mono.medicineId.length + 1);
        expect(seen.has(p.id)).toBe(false);
        seen.add(p.id);
        expect(p.teks.trim()).not.toBe('');
      }
    }
  });

  it('setiap monografi punya minimal satu poin pio wajib', () => {
    for (const mono of Object.values(MONOGRAPHS)) expect(mono.pio.some((p) => p.wajib)).toBe(true);
  });

  it('rujukan tidak kosong dan status draf-tinjau', () => {
    for (const mono of Object.values(MONOGRAPHS)) {
      expect(mono.rujukan.trim()).not.toBe('');
      expect(mono.status).toBe('draf-tinjau');
      expect(mono.indikasi.trim()).not.toBe('');
      expect(mono.dosis.dewasa.trim()).not.toBe('');
    }
  });
});

describe('Panduan referensi', () => {
  it('memuat lima halaman panduan dengan rujukan', () => {
    expect(REFERENCE_GUIDES.map((g) => g.id).sort()).toEqual(['anamnesis', 'golongan', 'owa', 'peringatan-p', 'tanda-bahaya']);
    for (const g of REFERENCE_GUIDES) {
      expect(g.rujukan.trim()).not.toBe('');
      expect(g.status).toBe('draf-tinjau');
      expect(g.isi.length).toBeGreaterThan(0);
    }
  });

  it('halaman peringatan-p memuat P1–P6', () => {
    const p = REFERENCE_GUIDES.find((g) => g.id === 'peringatan-p')!;
    const text = p.isi.flatMap((s) => [s.subjudul ?? '', ...s.teks]).join('\n');
    for (const n of [1, 2, 3, 4, 5, 6]) expect(text).toContain(`P${n}`);
    expect(text).toContain('Awas! Obat Keras');
    expect(text).toContain('Bacalah aturan memakainya');
  });
});
