import { describe, expect, it } from 'vitest';
import { createNewGame } from '@/domain/newGame';
import { advanceTime, openPharmacy, postProcess } from '@/domain/simulation';
import { evaluateLesson, startLesson, tutorialAwaits, tutorialSignal } from '@/domain/guidance';
import { addToPatientCart, callNextPatient } from '@/domain/patients';
import { askAnamnesis, decideOtc, findCase, requiredPio } from '@/domain/otcCases';
import { completeSale } from '@/domain/pos';
import { LESSONS } from '@/data/lessons';
import { newState } from '../helpers';
import { finishPatient } from '@/domain/progression';
import { TUTORIAL_STEPS } from '@/data/tutorial';
import type { GameState } from '@/domain/types';

function tutorialState(): GameState {
  return createNewGame({ mode: 'career', playerName: 'Tester', pharmacyName: 'Apotek Uji', seed: 42 });
}

const stepId = (s: GameState) => TUTORIAL_STEPS[s.tutorial.step]?.id;
const activePatients = (s: GameState) => s.patients.filter((p) => p.status !== 'done' && p.status !== 'left');

describe('Tutorial', () => {
  it('sinyal gerak tetap diterima walaupun pemain sudah berjalan sebelum langkah Bergerak', () => {
    const s = tutorialState();
    expect(stepId(s)).toBe('welcome');
    // Pemain berjalan dulu sebelum menekan "Mengerti": sinyal belum ditunggu.
    expect(tutorialAwaits(s, 'moved')).toBe(false);
    tutorialSignal(s, 'moved');
    expect(stepId(s)).toBe('welcome');
    tutorialSignal(s, 'ack');
    expect(stepId(s)).toBe('move');
    expect(tutorialAwaits(s, 'moved')).toBe(true);
    tutorialSignal(s, 'moved');
    expect(stepId(s)).toBe('open');
  });

  it('membuka apotek saat tutorial masih di langkah awal langsung memunculkan pasien tutorial', () => {
    const s = tutorialState();
    expect(stepId(s)).toBe('welcome');
    expect(openPharmacy(s).ok).toBe(true);
    postProcess(s);
    expect(stepId(s)).toBe('serve');
    const scripted = activePatients(s).filter((p) => p.scripted);
    expect(scripted).toHaveLength(1);
  });

  it('pasien acak ditahan selama pasien tutorial belum dilayani', () => {
    const s = tutorialState();
    openPharmacy(s);
    postProcess(s);
    advanceTime(s, 90);
    expect(activePatients(s).every((p) => p.scripted)).toBe(true);
  });

  it('pasien acak tetap datang bila pasien tutorial sudah pergi walau tutorial belum selesai', () => {
    const s = tutorialState();
    openPharmacy(s);
    postProcess(s);
    const scripted = s.patients.find((p) => p.scripted)!;
    finishPatient(s, scripted, 'cancelled');
    advanceTime(s, 90);
    postProcess(s);
    expect(s.tutorial.active).toBe(true);
    expect(s.patients.some((p) => !p.scripted)).toBe(true);
  });
});

describe('Pelajaran 1: Pelayanan Obat Bebas', () => {
  it('mengajarkan dengarkan → tanya → putuskan → informasi obat → kasir dan menilai kasusnya', () => {
    const def = LESSONS.find((l) => l.id === 'lesson-otc')!;
    expect(def.steps.join(' ')).toMatch(/[Tt]anya/);
    expect(def.steps.join(' ')).toMatch(/[Pp]utus/);
    expect(def.steps.join(' ')).toMatch(/[Ii]nformasi obat/);
    expect(def.objectives.map((o) => o.stat)).toContain('otcCases');
    expect([def.summary, ...def.intro].join(' ')).not.toMatch(/aturan simulasi/);

    const s = newState('learning', { open: true });
    expect(startLesson(s, 'lesson-otc').ok).toBe(true);
    const p = s.patients.find((x) => x.scripted)!;
    expect(p.variantId).toBe('sakit-kepala-dewasa');
    callNextPatient(s, p.id);
    askAnamnesis(s, p.id, 'tanda-bahaya');
    addToPatientCart(s, p.id, 'pct-500', 1);
    const c = findCase(p.complaintId!, p.variantId!)!;
    expect(decideOtc(s, p.id, { decision: 'beri', pio: requiredPio(c.variant, ['pct-500']) }).ok).toBe(true);
    completeSale(s, p.saleId!, 'cash');
    evaluateLesson(s);
    expect(s.lessons.completed).toContain('lesson-otc');
    expect(s.stats.otcCasesTepat).toBe(1);
    const lines = s.lessons.feedback.at(-1)!.lines;
    expect(lines).toContain('Kasus swamedikasi dinilai Tepat.');
    expect(lines.some((l) => /kasus swamedikasi dinilai Tepat\. Tinjau/.test(l))).toBe(false);
  });

  it('kasus yang belum tepat memberi baris umpan balik peninjauan, bukan baris Tepat', () => {
    const s = newState('learning', { open: true });
    startLesson(s, 'lesson-otc');
    const p = s.patients.find((x) => x.scripted)!;
    callNextPatient(s, p.id);
    // Tanpa anamnesis dan tanpa informasi obat: nilai di bawah ambang Tepat.
    addToPatientCart(s, p.id, 'pct-500', 1);
    const r = decideOtc(s, p.id, { decision: 'beri', pio: [] });
    expect(r.ok && r.value!.predikat).not.toBe('tepat');
    completeSale(s, p.saleId!, 'cash');
    evaluateLesson(s);
    expect(s.lessons.completed).toContain('lesson-otc');
    expect(s.stats.otcCasesTepat).toBe(0);
    const lines = s.lessons.feedback.at(-1)!.lines;
    expect(lines).toContain('0 dari 1 kasus swamedikasi dinilai Tepat. Tinjau umpan balik kasus untuk melihat yang terlewat.');
    expect(lines).not.toContain('Kasus swamedikasi dinilai Tepat.');
  });

  it('langkah tutorial "Layani pasien" mengajak bertanya sebelum memilih obat', () => {
    const serve = TUTORIAL_STEPS.find((st) => st.id === 'serve')!;
    expect(serve.text).toMatch(/[Tt]anya/);
    expect(serve.text).toMatch(/informasi obat/);
  });
});
