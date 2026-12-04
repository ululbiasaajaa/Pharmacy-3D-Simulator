import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  checkAiAvailable,
  localReview,
  localTutorHint,
  patientLine,
  performanceReview,
  resetAiAvailability,
  sanitizeAiText,
  setAiEnabled,
} from '@/services/ai/aiService';
import { spawnPatient } from '@/domain/patients';
import { closeDay } from '@/domain/simulation';
import { recordCase } from '@/domain/caseLog';
import { evaluateOtcCase, findCase } from '@/domain/otcCases';
import { newState } from '../helpers';

afterEach(() => {
  vi.unstubAllGlobals();
  setAiEnabled(false);
  resetAiAvailability();
});

describe('Layanan AI opsional', () => {
  it('pemeriksaan proxy: tersedia hanya bila /health menjawab ok', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, model: 'x' }) }));
    expect(await checkAiAvailable()).toBe(true);
    // Hosting statis tanpa proxy (mis. Vercel) menjawab 404.
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 404, json: async () => ({}) }));
    expect(await checkAiAvailable()).toBe(false);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    expect(await checkAiAvailable()).toBe(false);
  });

  it('tidak memanggil AI bila proxy tidak tersedia walau pengaturan AI aktif', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 404, json: async () => ({}) }));
    await checkAiAvailable();
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    setAiEnabled(true);
    const s = newState('career', { open: true });
    closeDay(s);
    expect((await performanceReview(s.reports[0])).source).toBe('local');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('memakai teks lokal bila AI dimatikan (tanpa memanggil jaringan)', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const s = newState('career', { open: true });
    const p = spawnPatient(s, { category: 'otc', complaintId: 'maag' })!;
    const r = await patientLine(s, p);
    expect(r.source).toBe('local');
    expect(r.text).toMatch(/perih|maag/);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('AI menerima kalimat pembuka dari varian kasus, bukan hanya label keluhan', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true }) }));
    await checkAiAvailable();
    const fetchSpy = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ text: 'Permisi, saya mau beli amoksisilin.', source: 'ai' }) });
    vi.stubGlobal('fetch', fetchSpy);
    setAiEnabled(true);
    const s = newState('career', { open: true });
    const p = spawnPatient(s, { category: 'otc', complaintId: 'minta-amoksisilin', variantId: 'minta-amoksisilin-tenggorokan' })!;
    await patientLine(s, p);
    const body = JSON.parse(fetchSpy.mock.calls[0][1].body as string);
    expect(body.kind).toBe('patient-dialog');
    expect(body.context.need).toBe('Saya mau beli amoksisilin satu strip. Tenggorokan saya sakit, biasanya sembuh pakai itu.');
  });

  it('jatuh ke teks lokal bila proxy gagal', async () => {
    setAiEnabled(true);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const s = newState('career', { open: true });
    closeDay(s);
    const r = await performanceReview(s.reports[0]);
    expect(r.source).toBe('local');
    expect(r.text).toBe(localReview(s.reports[0]));
  });

  it('memakai teks AI yang valid & tersanitasi, menolak respons tidak valid', async () => {
    const s = newState('career', { open: true });
    closeDay(s);
    setAiEnabled(true);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ text: 'Hari yang <b>bagus</b>! https://x.y', source: 'ai' }) }));
    const r = await performanceReview(s.reports[0]);
    expect(r).toEqual({ text: 'Hari yang bagus!', source: 'ai' });
  });

  it('respons berformat salah diabaikan', async () => {
    setAiEnabled(true);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ nope: 1 }) }));
    const s = newState('career', { open: true });
    closeDay(s);
    expect((await performanceReview(s.reports[0])).source).toBe('local');
  });

  it('sanitasi menolak teks yang tampak seperti instruksi dosis', () => {
    expect(sanitizeAiText('Minum 500 mg tablet 3 kali per hari')).toBeNull();
    expect(sanitizeAiText('  Halo   apa kabar  ')).toBe('Halo apa kabar');
  });

  it('ulasan lokal berasal dari data laporan', () => {
    const s = newState('career', { open: true });
    closeDay(s);
    const text = localReview(s.reports[0]);
    expect(text).toContain(`Hari ${s.reports[0].day}`);
    expect(text).toContain(`${s.reports[0].patientsServed} pasien`);
  });

  it('petunjuk tutor lokal berbasis kondisi permainan', () => {
    const s = newState('career');
    expect(localTutorHint(s)).toMatch(/buka apotek/i);
  });

  describe('ulasan kasus', () => {
    function reportWithCases(predikat: Array<'tepat' | 'berbahaya'>) {
      const s = newState('career', { open: true });
      s.nextPatientAt = Number.POSITIVE_INFINITY;
      const c = findCase('sakit-kepala', 'sakit-kepala-dewasa')!;
      for (const p of predikat) {
        const evaluation = { ...evaluateOtcCase({ complaint: c.complaint, variant: c.variant, asked: [], decision: 'beri', items: [], pio: [], violations: [] }), predikat: p };
        recordCase(s, { patientName: 'Uji', age: 30, gender: 'L', complaintId: c.complaint.id, variantId: c.variant.id, handledBy: 'player', handledByName: 'Uji', asked: [], decision: 'beri', items: [], pio: [], evaluation });
      }
      closeDay(s);
      return s.reports[0];
    }

    it('ulasan lokal menyebut jumlah kasus tepat dan berbahaya secara suportif', () => {
      const text = localReview(reportWithCases(['tepat', 'tepat', 'berbahaya']));
      expect(text).toMatch(/2 kasus tepat/);
      expect(text).toMatch(/1 kasus berbahaya/);
    });

    it('tanpa kasus berbahaya tidak menyebut "berbahaya"; laporan lama tanpa caseReviews tetap valid', () => {
      expect(localReview(reportWithCases(['tepat']))).not.toMatch(/berbahaya/);
      const r = { ...reportWithCases([]), caseReviews: undefined };
      expect(() => localReview(r)).not.toThrow();
      expect(localReview(r)).not.toMatch(/kasus/);
    });

    it('konteks AI memuat jumlah kasus tepat dan berbahaya', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true }) }));
      await checkAiAvailable();
      const fetchSpy = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ text: 'Kerja bagus hari ini.', source: 'ai' }) });
      vi.stubGlobal('fetch', fetchSpy);
      setAiEnabled(true);
      await performanceReview(reportWithCases(['tepat', 'berbahaya']));
      const body = JSON.parse(fetchSpy.mock.calls[0][1].body as string);
      expect(body.context.facts).toMatch(/kasus tepat 1/);
      expect(body.context.facts).toMatch(/kasus berbahaya 1/);
    });
  });
});
