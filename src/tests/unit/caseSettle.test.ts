import { describe, expect, it } from 'vitest';
import { recordCase } from '@/domain/caseLog';
import { closeDay } from '@/domain/simulation';
import { evaluateOtcCase, findCase } from '@/domain/otcCases';
import { parseSave, toSaveRecord } from '@/services/persistence/saveService';
import { MISSIONS } from '@/data/missions';
import { ACHIEVEMENTS } from '@/data/achievements';
import type { GameState } from '@/domain/types';
import { newState } from '../helpers';

function record(s: GameState, predikat: 'tepat' | 'berbahaya', handledBy = 'player') {
  const c = findCase('sakit-kepala', 'sakit-kepala-dewasa')!;
  const evaluation = { ...evaluateOtcCase({ complaint: c.complaint, variant: c.variant, asked: [], decision: 'beri', items: [], pio: [], violations: [] }), predikat, score: predikat === 'tepat' ? 100 : 20 };
  return recordCase(s, {
    patientName: 'Uji', age: 30, gender: 'L', complaintId: 'sakit-kepala', variantId: 'sakit-kepala-dewasa',
    handledBy, handledByName: handledBy === 'player' ? 'Pemain' : 'Rina', asked: [], decision: 'beri', items: [], pio: [], evaluation,
  });
}

function repAfterClose(withCases: boolean) {
  const s = newState('career', { open: true });
  s.nextPatientAt = Number.POSITIVE_INFINITY;
  s.progression.reputation = 50;
  if (withCases) {
    record(s, 'tepat');
    record(s, 'berbahaya', 'EMP-1');
  }
  expect(closeDay(s).ok).toBe(true);
  return s;
}

describe('Penyelesaian kasus saat tutup hari', () => {
  it('reputasi berubah +0,5 −3 dibanding tanpa kasus; laporan memuat 2 kasus; caseLog kosong', () => {
    const base = repAfterClose(false);
    const s = repAfterClose(true);
    expect(s.progression.reputation - base.progression.reputation).toBeCloseTo(-2.5, 5);
    expect(s.reports.at(-1)!.caseReviews).toHaveLength(2);
    expect(s.caseLog).toHaveLength(0);
    expect(base.reports.at(-1)!.caseReviews ?? []).toHaveLength(0);
  });

  it('closeDay kedua gagal dan muat-ulang simpanan tidak mengubah reputasi lagi', () => {
    const s = repAfterClose(true);
    const rep = s.progression.reputation;
    expect(closeDay(s).ok).toBe(false);
    expect(s.progression.reputation).toBe(rep);
    s.nextPatientAt = 9999;
    const res = parseSave(JSON.parse(JSON.stringify(toSaveRecord('auto', s))));
    if (!res.ok) throw new Error(res.error);
    const loaded = res.state;
    expect(loaded.progression.reputation).toBe(rep);
    expect(loaded.reports.at(-1)!.caseReviews).toHaveLength(2);
    expect(loaded.caseLog).toHaveLength(0);
  });
});

describe('Misi & pencapaian kasus', () => {
  it('misi rujukan tepat dan pencapaian kasus tepat terdaftar', () => {
    expect(MISSIONS.find((m) => m.objective.type === 'refer-patients')?.objective.target).toBe(2);
    expect(ACHIEVEMENTS.find((a) => a.stat === 'otcCasesTepat')?.threshold).toBe(10);
  });
});
