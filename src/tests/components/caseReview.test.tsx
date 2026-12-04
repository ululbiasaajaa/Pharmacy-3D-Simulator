import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { CaseReview } from '@/components/panels/CaseReview';
import { useUi } from '@/stores/uiStore';
import { useGame } from '@/stores/gameStore';
import { evaluateOtcCase, findCase } from '@/domain/otcCases';
import type { CaseRecord } from '@/domain/types';

function rec(over: Partial<CaseRecord> & { id: string }, ev: Partial<CaseRecord['evaluation']> = {}): CaseRecord {
  const c = findCase('sakit-kepala', 'sakit-kepala-dewasa')!;
  const base = evaluateOtcCase({ complaint: c.complaint, variant: c.variant, asked: [], decision: 'beri', items: [], pio: [], violations: [] });
  return {
    day: 1, at: 100, patientName: 'Bu Sari', age: 30, gender: 'P', complaintId: 'sakit-kepala', variantId: 'sakit-kepala-dewasa',
    handledBy: 'player', handledByName: 'Pemain', asked: [], decision: 'beri', items: [], pio: [], settled: true,
    evaluation: { ...base, ...ev }, ...over,
  };
}

describe('CaseReview', () => {
  beforeEach(() => {
    useUi.getState().reset();
    useGame.getState().startNew({ mode: 'career', playerName: 'Uji', pharmacyName: 'Uji', seed: 5, skipTutorial: true });
  });

  it('tanpa kasus menampilkan keadaan kosong', () => {
    render(<CaseReview records={[]} />);
    expect(screen.getByText('Belum ada kasus swamedikasi hari ini.')).toBeInTheDocument();
  });

  it('ringkasan, nama pegawai, pola berulang, dan tautan referensi', () => {
    const records = [
      rec({ id: 'CS-1' }, { predikat: 'tepat', score: 100, terlewat: [] }),
      rec({ id: 'CS-2', handledBy: 'EMP-1', handledByName: 'Rina', items: [{ medicineId: 'ibu-200', qty: 1 }] }, { predikat: 'berbahaya', score: 20, terlewat: ['hamil-menyusui'], obatTidakTepat: [{ medicineId: 'ibu-200', alasan: 'NSAID tidak untuk ibu hamil', berbahaya: true }] }),
      rec({ id: 'CS-3' }, { predikat: 'kurang-tepat', score: 70, terlewat: ['hamil-menyusui'] }),
    ];
    render(<CaseReview records={records} />);
    expect(screen.getByTestId('case-summary')).toHaveTextContent('Berbahaya');
    expect(screen.getByTestId('case-summary')).toHaveTextContent('2× tidak menanyakan kehamilan');
    expect(screen.getByTestId('case-card-CS-2')).toHaveTextContent('Dilayani: Rina');
    expect(screen.getByTestId('case-card-CS-1')).toHaveTextContent('Dilayani: kamu');
    fireEvent.click(screen.getByTestId('case-ref-ibu-200'));
    expect(useUi.getState().panel).toBe('reference');
    expect(useUi.getState().args.medicineId).toBe('ibu-200');
  });

  it('pembelian biasa yang melanggar golongan tampil tanpa keluhan', () => {
    const r = rec({ id: 'CS-9', complaintId: null, variantId: null, items: [{ medicineId: 'amox-500', qty: 1 }] }, { pelanggaran: [{ kind: 'keras-tanpa-resep', medicineId: 'amox-500', qty: 1 }], predikat: 'tidak-tepat', score: 0 });
    render(<CaseReview records={[r]} />);
    const card = screen.getByTestId('case-card-CS-9');
    expect(card).toHaveTextContent('obat keras');
    expect(card).toHaveTextContent('Pembelian biasa');
  });
});
