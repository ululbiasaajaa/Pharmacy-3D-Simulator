import { describe, expect, it } from 'vitest';
import { RHYTHM, acceptTap, markerPos, scoreTap } from '@/domain/rhythm';

describe('Mini-game ritme gerus/campur', () => {
  it('dipersingkat: 4 ketukan, periode 1,2 detik, jeda minimum 0,5 detik', () => {
    expect(RHYTHM.taps).toBe(4);
    expect(RHYTHM.periodSec).toBe(1.2);
    expect(RHYTHM.minGapSec).toBe(0.5);
  });

  it('menilai ketukan menurut zona', () => {
    expect(scoreTap(0.7)).toBe(1);
    expect(scoreTap(0.5)).toBe(0.5);
    expect(scoreTap(0.2)).toBe(0);
  });

  it('menolak ketukan yang terlalu rapat; batas tepat 0,5 detik diterima', () => {
    expect(acceptTap(null, 0)).toBe(true);
    expect(acceptTap(1.0, 1.2)).toBe(false);
    expect(acceptTap(1.0, 1.5)).toBe(true);
  });

  it('klik cepat beruntun hanya menghasilkan paling banyak satu ketukan hijau per putaran', () => {
    let last: number | null = null;
    let greenAccepted = 0;
    for (let i = 0; i * 0.05 <= 1.2; i++) {
      const t = i * 0.05;
      if (!acceptTap(last, t)) continue;
      last = t;
      if (scoreTap(markerPos(t)) === 1) greenAccepted++;
    }
    expect(greenAccepted).toBeLessThanOrEqual(1);
  });

  it('pemain yang mengetuk di puncak lulus sempurna dalam ±4 detik', () => {
    let last: number | null = null;
    const times = [0, 1, 2, 3].map((k) => 0.3 + k * RHYTHM.periodSec);
    for (const t of times) {
      expect(acceptTap(last, t)).toBe(true);
      expect(scoreTap(markerPos(t))).toBe(1);
      last = t;
    }
    expect(times[times.length - 1]).toBeLessThanOrEqual(5);
  });
});
