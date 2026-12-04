import { mulberry32 } from './rng';

/** Hash FNV-1a 32-bit untuk menurunkan state RNG dari sebuah string. */
function hashString(seed: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Urutan tampil opsi pilihan ganda: permutasi deterministik 0..n-1 dari sebuah seed
 * (mis. id pasien + id topik). Tidak memakai RNG permainan, jadi tidak mengubah state
 * maupun format simpanan, dan urutannya tetap sama setelah simpan/muat.
 */
export function optionOrder(seed: string, n: number): number[] {
  const order = Array.from({ length: n }, (_, i) => i);
  let state = hashString(seed);
  for (let i = n - 1; i > 0; i--) {
    const r = mulberry32(state);
    state = r.next;
    const j = Math.floor(r.value * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}
