import { CASE_REPUTATION, XP } from './config';
import { today } from './core';
import { nextId } from './ids';
import { addReputation, addXp } from './progression';
import type { CaseRecord, GameState } from './types';

/** Keputusan yang merupakan rujukan ke dokter (untuk statistik rujukan tepat). */
const REFERRALS = new Set(['rujuk', 'beri-dan-rujuk']);

/**
 * Mencatat hasil kasus swamedikasi (atau pembelian biasa yang melanggar aturan golongan).
 * Konsekuensi XP/reputasi TIDAK diberikan di sini, melainkan saat `settleCaseLog` (tutup hari).
 * Statistik kasus hanya menghitung kasus klinis (`complaintId` tidak null).
 */
export function recordCase(s: GameState, input: Omit<CaseRecord, 'id' | 'day' | 'at' | 'settled'>): CaseRecord {
  const record: CaseRecord = { ...input, id: nextId(s, 'CS'), day: today(s), at: s.time.now, settled: false };
  s.caseLog.push(record);
  if (record.complaintId !== null) {
    s.stats.otcCases += 1;
    if (record.evaluation.predikat === 'tepat') s.stats.otcCasesTepat += 1;
    const k = record.evaluation.keputusan;
    if (k.benar && REFERRALS.has(k.seharusnya)) s.stats.referralsCorrect += 1;
  }
  return record;
}

/** Perubahan reputasi satu kasus: per predikat ditambah per pelanggaran golongan. */
export function caseReputationDelta(r: CaseRecord): number {
  return CASE_REPUTATION[r.evaluation.predikat] + CASE_REPUTATION.perViolation * r.evaluation.pelanggaran.length;
}

/** XP pemain untuk satu kasus (pegawai tidak mendapat XP). */
export function caseXp(r: CaseRecord): number {
  return r.handledBy === 'player' ? Math.round((XP.otcCase * r.evaluation.score) / 100) : 0;
}

/**
 * Menyelesaikan SEMUA record yang belum diselesaikan (hari apa pun): memberi reputasi
 * (pemain maupun pegawai) dan XP (hanya pemain). Idempoten: record yang sudah
 * diselesaikan dilewati. Mengembalikan record yang diselesaikan pada panggilan ini.
 */
export function settleCaseLog(s: GameState): CaseRecord[] {
  const settled: CaseRecord[] = [];
  for (const r of s.caseLog) {
    if (r.settled) continue;
    const delta = caseReputationDelta(r);
    if (delta !== 0) addReputation(s, delta);
    addXp(s, caseXp(r));
    r.settled = true;
    settled.push(r);
  }
  return settled;
}
