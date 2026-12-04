/**
 * Aturan mini-game ritme menggerus/mencampur di laboratorium racik.
 * Murni (waktu diberikan pemanggil dalam detik) agar dapat diuji tanpa UI.
 */
export const RHYTHM = {
  /** Jumlah ketukan per langkah. */
  taps: 4,
  /** Lama satu bolak-balik penanda (detik). */
  periodSec: 1.2,
  /** Ketukan yang lebih rapat dari ini terhadap ketukan sebelumnya tidak dihitung (anti-spam). */
  minGapSec: 0.5,
  /** Ambang zona hijau (nilai penuh). */
  green: 0.7,
  /** Ambang zona kuning (setengah nilai). */
  amber: 0.45,
} as const;

/** Posisi penanda pada bilah, 0..1, untuk waktu t (detik) sejak stasiun dibuka. */
export function markerPos(tSec: number): number {
  return (Math.sin((2 * Math.PI * tSec) / RHYTHM.periodSec) + 1) / 2;
}

export function scoreTap(pos: number): 0 | 0.5 | 1 {
  if (pos >= RHYTHM.green) return 1;
  if (pos >= RHYTHM.amber) return 0.5;
  return 0;
}

/** Ketukan dihitung bila ini ketukan pertama atau jaraknya dari ketukan sebelumnya ≥ jeda minimum. */
export function acceptTap(lastTapSec: number | null, nowSec: number): boolean {
  return lastTapSec === null || nowSec - lastTapSec >= RHYTHM.minGapSec;
}
