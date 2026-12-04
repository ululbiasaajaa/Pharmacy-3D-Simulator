import { useEffect, useState } from 'react';
import { act } from '@/stores/gameStore';
import { useUi } from '@/stores/uiStore';
import { Badge, Button, Empty, Modal, ProgressBar, Tabs } from '@/components/ui/primitives';
import { useFeedback, useGameState, SimNote } from './shared';
import { PrescriptionWizard } from './PrescriptionWizard';
import { OtcService } from './OtcService';
import { ReferenceBook } from './ReferencePanel';
import { answerInfo, answerInquiry, callNextPatient, CATEGORY_LABELS, findPatient, returnToQueue, STATUS_LABELS } from '@/domain/patients';
import { acceptCompoundingRequest, declineCompoundingRequest, findRecipe, missingIngredients, recipeAvailable } from '@/domain/compounding';
import { stockOf } from '@/domain/inventory';
import { isFeatureUnlocked } from '@/domain/progression';
import { optionOrder } from '@/domain/optionOrder';
import { INFO_TOPICS } from '@/data/medicines';
import { formatMoney } from '@/domain/time';
import { patientFarewell, patientLine } from '@/services/ai/aiService';
import type { Patient } from '@/domain/types';

function PatientCard({ p }: { p: Patient }) {
  const game = useGameState();
  const dialogue = useUi((s) => s.dialogue[p.id]);
  const setDialogue = useUi((s) => s.setDialogue);
  useEffect(() => {
    if (dialogue) return;
    let alive = true;
    void patientLine(game, p).then((d) => alive && setDialogue(p.id, d));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.id]);
  const ratio = p.maxPatience ? p.patience / p.maxPatience : 1;
  return (
    <div className="rounded-xl border border-ink-600 bg-ink-850 p-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-base font-semibold text-white" data-testid="active-patient-name">
            {p.name}
          </div>
          <div className="text-muted text-xs">
            {p.gender === 'L' ? 'Laki-laki' : 'Perempuan'}, {p.age} th · {p.paymentMethod === 'cash' ? 'Tunai' : p.paymentMethod === 'card' ? 'Kartu' : 'Digital'}
          </div>
        </div>
        <Badge tone={p.category === 'prescription' || p.category === 'refill' ? 'blue' : p.category === 'compounding' ? 'violet' : 'slate'}>{CATEGORY_LABELS[p.category]}</Badge>
      </div>
      <div className="mt-2">
        <div className="text-muted mb-1 flex justify-between text-[11px]">
          <span>Kesabaran</span>
          <span>{p.scripted ? 'skenario (tidak berkurang)' : `${Math.round(ratio * 100)}%`}</span>
        </div>
        <ProgressBar value={ratio * 100} tone={ratio > 0.6 ? 'green' : ratio > 0.3 ? 'amber' : 'red'} label="Kesabaran pasien" />
      </div>
      <div className="mt-3 rounded-lg bg-ink-900 px-3 py-2 text-sm text-slate-100" data-testid="patient-dialogue">
        💬 “{dialogue?.text ?? '…'}” {dialogue?.source === 'ai' && <span className="text-muted text-[10px]">(AI)</span>}
      </div>
      <div className="text-muted mt-2 text-xs">Kebutuhan: {p.need}</div>
    </div>
  );
}

function InquiryService({ p }: { p: Patient }) {
  const game = useGameState();
  const fb = useFeedback();
  const med = game.medicines.find((m) => m.id === p.inquiryMedicineId);
  const [checked, setChecked] = useState(false);
  return (
    <div>
      {fb.node}
      <p className="mb-2 text-sm">
        Pasien menanyakan ketersediaan <strong>{med?.name}</strong>. Periksa stok (rak + gudang) sebelum menjawab.
      </p>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={() => setChecked(true)}>
          🔎 Cek stok di sistem
        </Button>
        {checked && med && (
          <span className="text-sm">
            Rak: <strong>{stockOf(game, med.id, 'shelf')}</strong> · Gudang: <strong>{stockOf(game, med.id, 'warehouse')}</strong> (stok layak)
          </span>
        )}
      </div>
      <div className="flex gap-2">
        <Button variant="success" onClick={() => {
          const r = act((s) => answerInquiry(s, p.id, true));
          if (r?.ok) fb.setMsg({ tone: r.value!.correct ? 'success' : 'error', text: r.value!.correct ? (r.value!.buys ? 'Benar! Pasien ingin membeli — tambahkan produk ke keranjang.' : 'Jawaban benar.') : 'Jawaban kurang tepat.' });
          else fb.show(r);
        }}>
          Ya, tersedia
        </Button>
        <Button variant="danger" onClick={() => {
          const r = act((s) => answerInquiry(s, p.id, false));
          if (r?.ok) fb.setMsg({ tone: r.value!.correct ? 'success' : 'error', text: r.value!.correct ? 'Jawaban benar.' : 'Jawaban kurang tepat.' });
          else fb.show(r);
        }}>
          Tidak tersedia
        </Button>
      </div>
    </div>
  );
}

function InfoService({ p }: { p: Patient }) {
  const fb = useFeedback();
  const topic = INFO_TOPICS.find((t) => t.id === p.infoTopicId);
  if (!topic) return null;
  return (
    <div>
      {fb.node}
      <p className="mb-2 text-sm font-medium">“{topic.question}”</p>
      <div className="flex flex-col gap-2">
        {/* Urutan opsi diacak per pasien agar jawaban tidak bisa ditebak dari posisinya. */}
        {optionOrder(p.id + topic.id, topic.options.length).map((orig, pos) => (
          <Button key={orig} className="justify-start text-left" data-testid={`info-option-${pos}`} onClick={() => {
            const r = act((s) => answerInfo(s, p.id, orig));
            if (r?.ok) fb.setMsg({ tone: r.value!.correct ? 'success' : 'error', text: `${r.value!.correct ? 'Tepat.' : 'Kurang tepat.'} ${r.value!.explanation}` });
          }}>
            {topic.options[orig]}
          </Button>
        ))}
      </div>
      <SimNote>Informasi umum untuk permainan, bukan saran medis.</SimNote>
    </div>
  );
}

function CompoundingIntake({ p }: { p: Patient }) {
  const game = useGameState();
  const fb = useFeedback();
  const recipeId = p.compoundingOrderId?.startsWith('pending:') ? p.compoundingOrderId.slice(8) : '';
  const recipe = findRecipe(recipeId);
  if (!recipe) return null;
  const unlocked = isFeatureUnlocked(game, 'compounding');
  const equip = recipeAvailable(game, recipe);
  const missing = missingIngredients(game, recipe);
  return (
    <div>
      {fb.node}
      <div className="rounded-lg border border-ink-600 p-3 text-sm">
        <div className="font-semibold">{recipe.name}</div>
        <div className="text-muted text-xs">{recipe.description}</div>
        <div className="mt-2 text-xs">Harga racikan: {formatMoney(recipe.price)} + jasa peracikan</div>
        <ul className="mt-2 space-y-0.5 text-xs">
          <li>{unlocked ? '✔' : '✖'} Laboratorium peracikan {unlocked ? 'tersedia' : 'belum terbuka (Level 3)'}</li>
          <li>{equip ? '✔' : '✖'} Peralatan {equip ? 'memadai' : 'belum memadai (Peralatan Racik Lanjutan)'}</li>
          <li>{missing.length === 0 ? '✔ Bahan tersedia' : `✖ Bahan kurang: ${missing.map((m) => game.medicines.find((x) => x.id === m.medicineId)?.name).join(', ')}`}</li>
        </ul>
      </div>
      <div className="mt-3 flex gap-2">
        <Button variant="primary" disabled={!unlocked || !equip || missing.length > 0} onClick={() => fb.show(act((s) => acceptCompoundingRequest(s, p.id)), 'Pesanan dibuat. Kerjakan di Meja Peracikan.')} data-testid="accept-compounding">
          Terima pesanan racikan
        </Button>
        <Button variant="danger" onClick={() => {
          const r = act((s) => declineCompoundingRequest(s, p.id));
          if (r?.ok) fb.setMsg({ tone: r.value!.justified ? 'info' : 'warn', text: r.value!.justified ? 'Penolakan wajar: racikan memang belum dapat dibuat.' : 'Racikan sebenarnya dapat dibuat. Pasien kecewa.' });
        }}>
          Tolak dengan sopan
        </Button>
      </div>
      <SimNote>{recipe.disclaimer}</SimNote>
    </div>
  );
}

function QueueList() {
  const game = useGameState();
  const fb = useFeedback();
  const waiting = game.queue.map((id) => findPatient(game, id)).filter(Boolean) as Patient[];
  const others = game.patients.filter((p) => p.status === 'checkout' || p.status === 'awaiting' || (p.status === 'serving' && p.servedBy !== 'player'));
  return (
    <div>
      {fb.node}
      {waiting.length === 0 ? (
        <Empty>{game.time.phase === 'open' ? 'Belum ada pasien dalam antrean.' : 'Apotek belum dibuka.'}</Empty>
      ) : (
        <ol className="space-y-1.5" data-testid="queue-list">
          {waiting.map((p, i) => (
            <li key={p.id} className="flex items-center justify-between gap-2 rounded-lg border border-ink-700 px-3 py-2 text-sm">
              <div>
                <span className="text-muted mr-2">#{i + 1}</span>
                <span className="font-medium">{p.name}</span> <Badge>{CATEGORY_LABELS[p.category]}</Badge>
                <div className="mt-1 w-40">
                  <ProgressBar value={p.patience} max={p.maxPatience} tone={p.patience / p.maxPatience > 0.6 ? 'green' : p.patience / p.maxPatience > 0.3 ? 'amber' : 'red'} label="Kesabaran" />
                </div>
              </div>
              <Button size="sm" variant="primary" disabled={!!game.activePatientId} onClick={() => fb.show(act((s) => callNextPatient(s, p.id)), 'Pasien dipanggil ke meja pelayanan.')}>
                Layani
              </Button>
            </li>
          ))}
        </ol>
      )}
      {others.length > 0 && (
        <div className="mt-4">
          <div className="text-muted mb-1 text-xs font-semibold uppercase">Pasien lain</div>
          <ul className="space-y-1 text-sm">
            {others.map((p) => (
              <li key={p.id} className="flex justify-between rounded border border-ink-700 px-2 py-1">
                <span>{p.name}</span>
                <span className="text-muted">
                  {STATUS_LABELS[p.status]}
                  {p.servedBy && p.servedBy !== 'player' ? ` · ${game.employees.find((e) => e.id === p.servedBy)?.name ?? 'pegawai'}` : ''}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function ServicePanel({ initialTab }: { initialTab?: string }) {
  const game = useGameState();
  const close = useUi((s) => s.closePanel);
  const [tab, setTab] = useState<'current' | 'queue'>(initialTab === 'queue' ? 'queue' : 'current');
  const fb = useFeedback();
  // Tetap tampilkan pasien yang baru selesai dilayani agar hasil (skor/validasi) terbaca.
  // Saat dibuka ulang di Mode Pembelajaran, kembali ke kasus terakhir agar umpan baliknya masih terbaca.
  const [viewId, setViewId] = useState<string | null>(() => {
    if (game.activePatientId) return game.activePatientId;
    if (game.mode !== 'learning') return null;
    const last = [...game.caseLog].reverse().find((r) => r.handledBy === 'player' && r.complaintId !== null && r.patientId);
    return last?.patientId && findPatient(game, last.patientId) ? last.patientId : null;
  });
  useEffect(() => {
    if (game.activePatientId) setViewId(game.activePatientId);
  }, [game.activePatientId]);
  const p = findPatient(game, game.activePatientId ?? viewId);
  const finished = !!p && p.status !== 'serving';
  // Buku referensi dibuka di panel samping tanpa menutup kasus yang sedang berjalan.
  const [showRef, setShowRef] = useState(false);
  return (
    <Modal
      title="Meja Pelayanan"
      subtitle={`Antrean: ${game.queue.length} pasien · ${game.time.phase === 'open' ? 'apotek buka' : 'apotek belum buka'}`}
      onClose={close}
      testId="panel-service"
      width={showRef ? 'max-w-7xl' : 'max-w-6xl'}
    >
      <div className={showRef ? 'grid gap-4 xl:grid-cols-[1fr_340px]' : undefined}>
        <div className="min-w-0">
          <div className="mb-2 flex justify-end">
            <Button size="sm" variant="ghost" aria-pressed={showRef} aria-controls={showRef ? 'service-reference' : undefined} onClick={() => setShowRef((v) => !v)} data-testid="toggle-reference">
              📖 {showRef ? 'Tutup buku referensi' : 'Buka buku referensi'}
            </Button>
          </div>
          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'current', label: p ? `Melayani: ${p.name}` : 'Pasien saat ini' },
              { id: 'queue', label: `Antrean (${game.queue.length})` },
            ]}
          />
          {tab === 'queue' && <QueueList />}
          {tab === 'current' && (
            <>
              {fb.node}
              {!p ? (
                <div className="space-y-3">
                  <Empty>Tidak ada pasien di meja pelayanan.</Empty>
                  <div className="flex justify-center">
                    <Button variant="primary" disabled={game.time.phase !== 'open' || game.queue.length === 0} onClick={() => fb.show(act((s) => callNextPatient(s)), 'Pasien dipanggil ke meja pelayanan.')} data-testid="call-next">
                      Panggil pasien berikutnya
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
                  <div className="space-y-2">
                    <PatientCard p={p} />
                    {!finished && (
                      <Button size="sm" variant="ghost" onClick={() => fb.show(act((s) => returnToQueue(s, p.id)), 'Pasien dipersilakan menunggu kembali.')}>
                        ↩ Persilakan menunggu dulu
                      </Button>
                    )}
                  </div>
                  <div>
                    {finished && (
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-brand-600 bg-brand-900/40 px-3 py-2 text-sm" role="status" data-testid="service-finished">
                        <span>
                          Pelayanan {p.name} selesai — status: <strong>{STATUS_LABELS[p.status]}</strong>
                          <span className="mt-0.5 block text-xs text-slate-200" data-testid="patient-farewell">
                            💬 “{patientFarewell(p)}”
                          </span>
                        </span>
                        <Button
                          size="sm"
                          variant="primary"
                          disabled={game.queue.length === 0 || game.time.phase !== 'open'}
                          onClick={() => {
                            const r = act((s) => callNextPatient(s));
                            if (r?.ok) setViewId(r.value!.id);
                            else fb.show(r);
                          }}
                          data-testid="next-patient"
                        >
                          Pasien berikutnya →
                        </Button>
                      </div>
                    )}
                    {(p.category === 'otc' || p.category === 'canceller') && <OtcService key={p.id} p={p} />}
                    {p.category === 'inquiry' && <InquiryService p={p} />}
                    {p.category === 'info' && <InfoService p={p} />}
                    {(p.category === 'prescription' || p.category === 'refill') && p.prescriptionId && <PrescriptionWizard key={p.prescriptionId} rxId={p.prescriptionId} />}
                    {p.category === 'compounding' && <CompoundingIntake p={p} />}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
        {showRef && (
          <aside id="service-reference" aria-label="Buku referensi" className="rounded-xl border border-ink-600 bg-ink-850 p-3" data-testid="service-reference">
            <div className="mb-2 text-sm font-semibold">📖 Buku referensi</div>
            <ReferenceBook compact />
          </aside>
        )}
      </div>
    </Modal>
  );
}
