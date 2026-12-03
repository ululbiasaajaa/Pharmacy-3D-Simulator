import { describe, expect, it } from 'vitest';
import { optionOrder } from '@/domain/optionOrder';

describe('optionOrder', () => {
  it('menghasilkan permutasi 0..n-1', () => {
    for (const [seed, n] of [['a', 3], ['PS12hours', 5], ['x', 1]] as const) {
      expect([...optionOrder(seed, n)].sort((a, b) => a - b)).toEqual([...Array(n).keys()]);
    }
    expect(optionOrder('kosong', 0)).toEqual([]);
  });

  it('deterministik untuk seed yang sama', () => {
    expect(optionOrder('PS7storage', 3)).toEqual(optionOrder('PS7storage', 3));
  });

  it('posisi opsi pertama bervariasi antar-seed', () => {
    const pos = new Set(Array.from({ length: 30 }, (_, i) => optionOrder(`PS${i}hours`, 3).indexOf(0)));
    expect(pos.size).toBe(3);
  });
});
