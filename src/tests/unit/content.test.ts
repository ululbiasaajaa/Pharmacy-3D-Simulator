import { describe, expect, it } from 'vitest';
import { MEDICINES } from '@/data/medicines';
import { MONOGRAPHS, monographOf } from '@/data/monographs';
import { REFERENCE_GUIDES } from '@/data/referenceGuides';
import { OTC_COMPLAINTS } from '@/data/otcCases';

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

describe('Konsistensi kasus swamedikasi', () => {
  const medIds = new Set(MEDICINES.map((m) => m.id));
  const variants = OTC_COMPLAINTS.flatMap((c) => c.varian.map((v) => ({ c, v })));

  it('setiap produk yang dirujuk kasus ada di katalog', () => {
    const missing: string[] = [];
    for (const { v } of variants) {
      const ids = [...v.produkWajib.flat(), ...v.produkOpsional, ...(v.produkTidakTepat ?? []).map((x) => x.medicineId), ...(v.permintaan ? [v.permintaan.medicineId] : [])];
      for (const id of ids) if (!medIds.has(id)) missing.push(`${v.id}: ${id}`);
    }
    expect(missing).toEqual([]);
  });

  it('setiap saranWajib ada di saran keluhan', () => {
    for (const { c, v } of variants) for (const id of v.saranWajib) expect(c.saran.map((x) => x.id), `${v.id}: ${id}`).toContain(id);
  });

  it('setiap kunci dan poin pioWajib ada di monografi produk itu', () => {
    for (const { v } of variants) {
      for (const [medId, points] of Object.entries(v.pioWajib ?? {})) {
        const mono = monographOf(medId);
        expect(mono, `${v.id}: monografi ${medId}`).toBeDefined();
        for (const pt of points) expect(mono!.pio.map((x) => x.id), `${v.id}: ${pt}`).toContain(pt);
      }
    }
  });

  it('tidak ada produk wajib/opsional yang monograph.hindari beririsan dengan profil varian', () => {
    const clashes: string[] = [];
    for (const { v } of variants) {
      for (const id of [...v.produkWajib.flat(), ...v.produkOpsional]) {
        const hit = (monographOf(id)?.hindari ?? []).filter((t) => v.profil.includes(t));
        if (hit.length) clashes.push(`${v.id}: ${id} (${hit.join(', ')})`);
      }
    }
    expect(clashes).toEqual([]);
  });

  it('setiap pertanyaan kunci punya jawaban khusus di varian', () => {
    for (const { v } of variants) for (const q of v.pertanyaanKunci) expect(v.jawaban[q], `${v.id}: ${q}`).toBeTruthy();
  });

  it('varian permintaan punya pembuka dan permintaan produk', () => {
    for (const { c, v } of variants) {
      if (c.kind !== 'permintaan') continue;
      expect(v.pembuka?.length, v.id).toBeGreaterThan(0);
      expect(v.permintaan, v.id).toBeDefined();
    }
  });

  it('id keluhan dan varian unik; id saran/pengecoh unik dan tidak bentrok dengan poin monografi', () => {
    const vIds = variants.map(({ v }) => v.id);
    expect(new Set(vIds).size).toBe(vIds.length);
    const cIds = OTC_COMPLAINTS.map((c) => c.id);
    expect(new Set(cIds).size).toBe(cIds.length);
    const monoIds = new Set(Object.values(MONOGRAPHS).flatMap((m) => m.pio.map((p) => p.id)));
    const seen = new Set<string>();
    for (const c of OTC_COMPLAINTS) {
      for (const x of [...c.saran, ...c.pioPengecoh]) {
        expect(seen.has(x.id), x.id).toBe(false);
        expect(monoIds.has(x.id), x.id).toBe(false);
        seen.add(x.id);
        expect(x.teks.trim()).not.toBe('');
      }
    }
  });

  it('varian lengkap: umur valid, keputusan konsisten dengan produk, penjelasan & rujukan, status draf', () => {
    for (const { c, v } of variants) {
      expect(v.umur[0], v.id).toBeLessThanOrEqual(v.umur[1]);
      expect(v.bobot, v.id).toBeGreaterThan(0);
      const gives = v.keputusan === 'beri' || v.keputusan === 'beri-dan-rujuk';
      expect(v.produkWajib.length > 0, v.id).toBe(gives);
      if (!gives) expect(v.produkOpsional, v.id).toEqual([]);
      if (v.keputusan === 'tolak') expect(c.kind, v.id).toBe('permintaan');
      expect(v.penjelasan.trim(), v.id).not.toBe('');
      expect(v.rujukan, v.id).toMatch(/ISO|MIMS|DOEN/);
      expect(v.status, v.id).toBe('draf-tinjau');
      expect((v.pembuka ?? c.pembuka).length, v.id).toBeGreaterThan(0);
    }
  });
});
