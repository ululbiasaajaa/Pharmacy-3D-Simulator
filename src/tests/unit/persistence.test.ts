import { beforeEach, describe, expect, it } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { deleteSave, listSaves, loadGame, parseSave, resetDbConnection, saveGame, toSaveRecord } from '@/services/persistence/saveService';
import { migrate, MigrationError } from '@/services/persistence/migrations';
import { loadSettings, persistSettings, DEFAULT_SETTINGS } from '@/services/persistence/settings';
import { SCHEMA_VERSION } from '@/domain/newGame';
import { gameStateSchema } from '@/services/persistence/saveSchema';
import type { GameState } from '@/domain/types';
import { advanceTime } from '@/domain/simulation';
import { newState } from '../helpers';

beforeEach(async () => {
  await resetDbConnection();
  globalThis.indexedDB = new IDBFactory();
});

describe('Simpan & muat', () => {
  it('menyimpan lalu memuat kembali state yang identik', async () => {
    const s = newState('career', { open: true, seed: 11 });
    advanceTime(s, 90);
    await saveGame('slot-1', s);
    const r = await loadGame('slot-1');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const expected = JSON.parse(JSON.stringify({ ...s, outbox: [] }));
    expect(r.state).toEqual(expected);
    expect(r.record.summary.day).toBe(1);
  });

  it('slot kosong dan penghapusan', async () => {
    expect((await loadGame('slot-2')).ok).toBe(false);
    await saveGame('slot-2', newState());
    expect((await listSaves()).find((x) => x.slot === 'slot-2')?.record).not.toBeNull();
    await deleteSave('slot-2');
    expect((await listSaves()).find((x) => x.slot === 'slot-2')?.record).toBeNull();
  });

  it('menolak data rusak dengan pesan yang jelas', () => {
    const rec = toSaveRecord('slot-1', newState());
    (rec.state as Record<string, unknown>).batches = [{ id: 'x', qty: -5 }];
    const r = parseSave(rec);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.corrupt).toBe(true);
      expect(r.error).toMatch(/rusak/);
    }
    expect(parseSave({ hello: 'world' }).ok).toBe(false);
    expect(parseSave(null).ok).toBe(false);
  });

  it('memigrasi simpanan skema lama (v0) ke versi terbaru', () => {
    const s = JSON.parse(JSON.stringify(newState())) as Record<string, unknown>;
    delete s.schemaVersion;
    delete (s.pharmacy as Record<string, unknown>).autoReorder;
    const migrated = migrate(s);
    expect(migrated.schemaVersion).toBe(SCHEMA_VERSION);
    expect((migrated.pharmacy as Record<string, unknown>).autoReorder).toBe(false);
  });

  it('menolak simpanan dari versi game yang lebih baru', () => {
    const s = JSON.parse(JSON.stringify(newState())) as Record<string, unknown>;
    s.schemaVersion = SCHEMA_VERSION + 5;
    expect(() => migrate(s)).toThrow(MigrationError);
  });
});

describe('Pengaturan', () => {
  it('memvalidasi dan mengganti nilai rusak dengan bawaan', () => {
    localStorage.setItem('pharmacy3d.settings.v1', JSON.stringify({ musicVolume: 99 }));
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
    persistSettings({ ...DEFAULT_SETTINGS, sfxVolume: 0.2, keys: { ...DEFAULT_SETTINGS.keys, interact: 'KeyF' } });
    const s = loadSettings();
    expect(s.sfxVolume).toBe(0.2);
    expect(s.keys.interact).toBe('KeyF');
  });
});

describe('migrasi 1→2', () => {
  function legacyState() {
    const s = newState('career', { seed: 5 });
    const raw = JSON.parse(JSON.stringify(s)) as Record<string, unknown>;
    delete raw.caseLog;
    const stats = raw.stats as Record<string, number>;
    for (const k of ['otcCases', 'otcCasesTepat', 'referralsCorrect', 'golonganViolations']) delete stats[k];
    raw.medicines = (raw.medicines as Record<string, unknown>[]).map((m) => {
      const { golongan, owa, oot, prekursor, peringatan, batasWajar, rujukan, dataStatus, ...rest } = m;
      void golongan; void owa; void oot; void prekursor; void peringatan; void batasWajar; void rujukan; void dataStatus;
      return rest;
    });
    (raw.medicines as Record<string, unknown>[]).push({ ...(raw.medicines as Record<string, unknown>[])[0], id: 'dmp-15', name: 'DMP lama' });
    (raw.batches as Record<string, unknown>[]).push({ id: 'b-dmp', medicineId: 'dmp-15', batchNo: 'X1', qty: 5, expiryDay: 200, unitCost: 100, receivedDay: 1, location: 'shelf', status: 'active' });
    (raw.purchaseOrders as Record<string, unknown>[]).push({ id: 'po-dmp', supplierId: 'x', items: [{ medicineId: 'dmp-15', qty: 3, unitCost: 100 }], status: 'ordered', total: 300 });
    (raw.patients as Record<string, unknown>[]).push({
      id: 'pt-1', name: 'Budi', age: 30, gender: 'L', category: 'otc', need: 'x', symptom: 'batuk', status: 'waiting',
      patience: 10, maxPatience: 10, money: 1000, requestedItems: [], arrivedAt: 0, visits: [], wrongAttempts: 0,
    });
    raw.schemaVersion = 1;
    return raw;
  }

  it('memigrasi simpanan skema 1 ke 2', () => {
    const parsed = gameStateSchema.parse(migrate(legacyState())) as unknown as GameState;
    expect(parsed.schemaVersion).toBe(2);
    expect(parsed.medicines.every((m) => !!m.golongan)).toBe(true);
    expect(parsed.medicines.some((m) => m.id === 'dmp-15')).toBe(false);
    expect(parsed.medicines.some((m) => m.id === 'dmp-syr')).toBe(true);
    const b = parsed.batches.find((x) => x.id === 'b-dmp')!;
    expect(b.medicineId).toBe('dmp-syr');
    expect(b.qty).toBe(5);
    expect(parsed.purchaseOrders.find((o) => o.id === 'po-dmp')!.items[0].medicineId).toBe('dmp-syr');
    const p = parsed.patients.find((x) => x.id === 'pt-1')!;
    expect(p.complaintId).toBe('batuk');
    expect(p.variantId).toBe('batuk-dewasa');
    expect('symptom' in p).toBe(false);
    expect(parsed.caseLog).toEqual([]);
    expect(parsed.stats.otcCases).toBe(0);
    expect(parsed.stats.golonganViolations).toBe(0);
    expect(parsed.dayStart.stats.referralsCorrect).toBe(0);
  });

  it('menambahkan produk pemasok yang belum ada tanpa mengubah harga lama', () => {
    const raw = legacyState();
    const sup = (raw.suppliers as { id: string; products: { medicineId: string; unitCost: number }[] }[])[0];
    const removed = sup.products.pop()!;
    const kept = sup.products[0];
    kept.unitCost = 12345;
    const parsed = migrate(raw) as unknown as GameState;
    const out = parsed.suppliers.find((x) => x.id === sup.id)!;
    expect(out.products.some((p) => p.medicineId === removed.medicineId)).toBe(true);
    expect(out.products.find((p) => p.medicineId === kept.medicineId)!.unitCost).toBe(12345);
  });

  it('simpanan skema 2 tidak berubah oleh migrate', () => {
    const s = JSON.parse(JSON.stringify(newState())) as Record<string, unknown>;
    expect(migrate(s)).toEqual(s);
  });
});
