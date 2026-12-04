import { useMemo, useState } from 'react';
import { act } from '@/stores/gameStore';
import { Badge, Button, Callout, Empty, NumberStepper, inputClass } from '@/components/ui/primitives';
import { GolonganBadge } from '@/components/ui/GolonganBadge';
import { useFeedback, useGameState } from './shared';
import { addToPatientCart, declineOtc, sendToCheckout } from '@/domain/patients';
import { removeSaleItem, setSaleItemQty } from '@/domain/pos';
import { stockOf } from '@/domain/inventory';
import { tutorialSignal } from '@/domain/guidance';
import { violationText } from '@/domain/golongan';
import { answerFor, askAnamnesis, CASE_PREDIKAT_LABELS, counselingOptions, decideOtc, decisionGivesMedicine, findCase, OTC_DECISION_LABELS, requiredPio } from '@/domain/otcCases';
import { CATEGORY_LABELS as MED_CATEGORY } from '@/data/medicines';
import { ANAMNESIS_QUESTIONS, type OtcComplaint } from '@/data/otcCases';
import { monographOf } from '@/data/monographs';
import { formatMoney } from '@/domain/time';
import type { AnamnesisQuestionId, CaseEvaluation, CasePredikat, GameState, OtcDecision, Patient } from '@/domain/types';

/**
 * Layar pelayanan obat bebas: anamnesis → keputusan → produk → informasi obat → kasir.
 * Pasien pembelian biasa (tanpa kasus) hanya memakai pemilih produk dan keranjang.
 * Render dengan `key={p.id}` agar status antarmuka tidak terbawa ke pasien berikutnya.
 */

/** Urutan pilihan keputusan; `tolak` hanya untuk kasus permintaan. */
const DECISIONS: { id: OtcDecision; hint: string }[] = [
  { id: 'beri', hint: 'Swamedikasi dengan produk yang sesuai.' },
  {
    id: 'beri-dan-rujuk',
    hint: 'Obat untuk meredakan sambil menunggu pemeriksaan dokter.',
  },
  { id: 'saran-nonobat', hint: 'Cukup saran, tanpa obat.' },
  { id: 'rujuk', hint: 'Pasien perlu diperiksa dokter; tanpa obat.' },
  { id: 'tolak', hint: 'Tidak menyerahkan obat yang diminta.' },
];

/** Label tombol penyelesaian untuk keputusan tanpa penyerahan obat. */
const CONFIRM_LABELS: Partial<Record<OtcDecision, string>> = {
  'saran-nonobat': 'Sampaikan saran & selesaikan',
  rujuk: 'Rujuk ke dokter & selesaikan',
  tolak: 'Tolak permintaan & selesaikan',
};

const PREDIKAT_TONE: Record<CasePredikat, 'success' | 'warn' | 'error'> = {
  tepat: 'success',
  'kurang-tepat': 'warn',
  'tidak-tepat': 'error',
  berbahaya: 'error',
};

function questionLabel(id: AnamnesisQuestionId, complaint?: OtcComplaint) {
  if (id === 'tanda-bahaya' && complaint) return complaint.tandaBahaya;
  return ANAMNESIS_QUESTIONS.find((q) => q.id === id)?.label ?? id;
}

/** Teks poin informasi: monografi (`<medId>:<slug>`) atau saran/pengecoh keluhan. */
function pioText(id: string, complaint?: OtcComplaint) {
  const fromComplaint = [...(complaint?.saran ?? []), ...(complaint?.pioPengecoh ?? [])].find((x) => x.id === id);
  if (fromComplaint) return fromComplaint.teks;
  const medId = id.split(':')[0];
  return monographOf(medId)?.pio.find((x) => x.id === id)?.teks ?? id;
}

function ProductPicker({ game, patient, disabled, onResult }: { game: GameState; patient: Patient; disabled?: boolean; onResult: (r: ReturnType<typeof addToPatientCart> | undefined) => void }) {
  const [q, setQ] = useState('');
  const [qty, setQty] = useState(1);
  const list = useMemo(
    () =>
      game.medicines
        .filter((m) => m.active && m.category !== 'bahan-racik')
        .filter((m) => !q || `${m.name} ${m.genericName}`.toLowerCase().includes(q.toLowerCase()))
        .slice(0, 40),
    [game.medicines, q],
  );
  return (
    <div>
      <div className="mb-2 flex gap-2">
        <input className={inputClass} placeholder="Nama atau zat aktif…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari produk" data-testid="product-search" />
        <NumberStepper value={qty} onChange={setQty} min={1} max={10} label="Jumlah" />
      </div>
      <div className="scroll-thin max-h-56 space-y-1 overflow-y-auto pr-1">
        {list.map((m) => {
          const shelf = stockOf(game, m.id, 'shelf');
          return (
            <div key={m.id} className="flex items-center justify-between gap-2 rounded-lg border border-ink-700 px-2 py-1.5 text-sm">
              <div className="min-w-0">
                <div className="truncate font-medium">
                  {m.name} <GolonganBadge med={m} />
                  {m.peringatan && (
                    <>
                      {' '}
                      <Badge>{m.peringatan}</Badge>
                    </>
                  )}
                </div>
                <div className="text-muted text-xs">
                  {MED_CATEGORY[m.category]} · {formatMoney(m.sellPrice)}/{m.unit} · rak {shelf}
                </div>
              </div>
              <Button
                size="sm"
                disabled={disabled || shelf <= 0}
                title={shelf <= 0 ? 'Stok rak kosong' : undefined}
                aria-label={`Tambah ${m.name}`}
                onClick={() => onResult(act((s) => addToPatientCart(s, patient.id, m.id, qty)))}
                data-testid={`add-${m.id}`}
              >
                + Tambah
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Cart({ game, saleId }: { game: GameState; saleId?: string }) {
  const fb = useFeedback();
  const sale = saleId ? game.sales.find((x) => x.id === saleId && x.status === 'open') : undefined;
  if (!sale || sale.items.length === 0) return <Empty>Belum ada produk di keranjang.</Empty>;
  return (
    <div className="space-y-2">
      {fb.node}
      {sale.items.map((it) => {
        const m = game.medicines.find((x) => x.id === it.medicineId);
        return (
          <div key={it.medicineId} className="flex items-center justify-between gap-2 text-sm">
            <div className="min-w-0 truncate">{m?.name}</div>
            <div className="flex items-center gap-2">
              <NumberStepper value={it.qty} min={0} max={20} label={m?.name} onChange={(v) => fb.show(act((s) => setSaleItemQty(s, sale.id, it.medicineId, v)))} />
              <span className="w-24 text-right tabular-nums">{formatMoney(it.qty * it.unitPrice)}</span>
              <Button size="sm" variant="ghost" aria-label={`Hapus ${m?.name ?? 'item'}`} onClick={() => act((s) => removeSaleItem(s, sale.id, it.medicineId))}>
                ✕
              </Button>
            </div>
          </div>
        );
      })}
      <div className="border-t border-ink-700 pt-2 text-sm">
        <div className="flex justify-between">
          <span>Subtotal</span>
          <span className="tabular-nums">{formatMoney(sale.subtotal)}</span>
        </div>
        {sale.discount > 0 && (
          <div className="flex justify-between text-emerald-300">
            <span>Diskon promo</span>
            <span className="tabular-nums">−{formatMoney(sale.discount)}</span>
          </div>
        )}
        <div className="flex justify-between font-semibold">
          <span>Total</span>
          <span className="tabular-nums">{formatMoney(sale.total)}</span>
        </div>
      </div>
    </div>
  );
}

/** Umpan balik langsung Mode Pembelajaran setelah kasus diputuskan. */
function CaseFeedback({ evaluation, complaint, game }: { evaluation: CaseEvaluation; complaint?: OtcComplaint; game: GameState }) {
  const medName = (id: string) => game.medicines.find((m) => m.id === id)?.name ?? id;
  const e = evaluation;
  return (
    <div className="mb-3" data-testid="case-feedback">
      <Callout tone={PREDIKAT_TONE[e.predikat]} title={`Predikat: ${CASE_PREDIKAT_LABELS[e.predikat]} · nilai ${e.score}`}>
        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs">
          <li>
            Keputusan: {OTC_DECISION_LABELS[e.keputusan.dipilih]}
            {e.keputusan.benar ? ' — sudah tepat.' : ` — seharusnya: ${OTC_DECISION_LABELS[e.keputusan.seharusnya]}.`}
          </li>
          {e.terlewat.length > 0 && <li>Pertanyaan penting yang terlewat: {e.terlewat.map((q) => questionLabel(q, complaint)).join('; ')}</li>}
          {e.obatTidakTepat.map((o) => (
            <li key={o.medicineId}>
              {o.berbahaya ? 'Berbahaya' : 'Kurang tepat'}: {medName(o.medicineId)} — {o.alasan}
            </li>
          ))}
          {e.obatKurang.length > 0 && <li>Produk yang seharusnya diberikan: {e.obatKurang.map((g) => g.map(medName).join(' atau ')).join('; ')}</li>}
          {e.pelanggaran.map((v, i) => {
            const med = game.medicines.find((m) => m.id === v.medicineId);
            return <li key={`${v.medicineId}-${i}`}>Pelanggaran aturan golongan: {med ? violationText(v, med) : v.medicineId}</li>;
          })}
          {e.pioTerlewat.length > 0 && <li>Informasi yang belum disampaikan: {e.pioTerlewat.map((id) => pioText(id, complaint)).join(' · ')}</li>}
          {e.pioKeliru.length > 0 && <li>Informasi keliru yang disampaikan: {e.pioKeliru.map((id) => pioText(id, complaint)).join(' · ')}</li>}
        </ul>
        <p className="mt-2 text-xs">{e.penjelasan}</p>
        <p className="mt-1 text-[11px] opacity-80">Rujukan: {e.rujukan}</p>
      </Callout>
    </div>
  );
}

export function OtcService({ p }: { p: Patient }) {
  const game = useGameState();
  const fb = useFeedback();
  const kasus = useMemo(() => (p.complaintId && p.variantId ? findCase(p.complaintId, p.variantId) : undefined), [p.complaintId, p.variantId]);
  const [decision, setDecision] = useState<OtcDecision | null>(null);
  const [checked, setChecked] = useState<string[]>([]);
  const [lastAsked, setLastAsked] = useState<AnamnesisQuestionId | null>(null);
  const [evaluation, setEvaluation] = useState<CaseEvaluation | null>(null);

  const sale = p.saleId ? game.sales.find((x) => x.id === p.saleId && x.status === 'open') : undefined;
  const cartIds = sale?.items.filter((i) => i.qty > 0).map((i) => i.medicineId) ?? [];
  const serving = p.status === 'serving';
  const learning = game.mode === 'learning';
  // Menambah produk sebelum memilih keputusan berarti memberi obat.
  const effective: OtcDecision | null = decision ?? (cartIds.length ? 'beri' : null);
  const gives = !kasus || effective === null || decisionGivesMedicine(effective);

  const handsOver = effective !== null && decisionGivesMedicine(effective);
  // Pilihan konseling: produk di keranjang (bila memberi obat), saran keluhan, dan pengecoh.
  const options = !kasus || !effective ? [] : handsOver ? (cartIds.length ? counselingOptions(p, cartIds) : []) : counselingOptions(p, []);
  // Ruling D: penanda wajib untuk E2E, tidak ditampilkan kepada pemain.
  const required = new Set(kasus && effective ? requiredPio(kasus.variant, handsOver ? cartIds : []) : []);

  if (!serving) {
    return (
      <div>
        {fb.node}
        {learning && evaluation && <CaseFeedback evaluation={evaluation} complaint={kasus?.complaint} game={game} />}
      </div>
    );
  }

  const ask = (q: AnamnesisQuestionId) => {
    const r = act((s) => askAnamnesis(s, p.id, q));
    if (r?.ok) setLastAsked(q);
    else fb.show(r);
  };

  const finish = (r: ReturnType<typeof decideOtc> | undefined) => {
    if (r?.ok && r.value) setEvaluation(r.value);
    fb.show(r);
  };

  const pio = () => {
    const ids = new Set(options.map((o) => o.id));
    return checked.filter((id) => ids.has(id));
  };

  const sendCheckout = () => {
    const r = act((s) => {
      const res = kasus ? decideOtc(s, p.id, { decision: effective ?? 'beri', pio: pio() }) : sendToCheckout(s, p.id);
      if (res.ok) tutorialSignal(s, 'sent-to-checkout');
      return res;
    });
    if (kasus) finish(r as ReturnType<typeof decideOtc> | undefined);
    else fb.show(r);
  };

  const confirmDecision = () => {
    if (!effective) return;
    finish(act((s) => decideOtc(s, p.id, { decision: effective, pio: pio() })));
  };

  const toggle = (id: string) => setChecked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const decisions = kasus ? DECISIONS.filter((d) => d.id !== 'tolak' || kasus.complaint.kind === 'permintaan') : [];
  const asked = ANAMNESIS_QUESTIONS.filter((q) => p.asked?.includes(q.id));

  return (
    <div>
      {fb.node}
      <div className={kasus ? 'grid gap-4 lg:grid-cols-2' : ''}>
        {kasus && (
          <section aria-labelledby={`anamnesis-${p.id}`} className="space-y-3">
            <h3 id={`anamnesis-${p.id}`} className="text-sm font-semibold">
              Tanyakan kepada pasien
            </h3>
            {learning && (
              <Callout tone="info">
                <span>Tanyakan dulu: untuk siapa, kondisi khusus, obat lain</span>
              </Callout>
            )}
            <div className="flex flex-wrap gap-1.5">
              {ANAMNESIS_QUESTIONS.map((q) => {
                const done = p.asked?.includes(q.id);
                return (
                  <Button key={q.id} size="sm" variant={done ? 'ghost' : 'secondary'} title={q.id === 'tanda-bahaya' ? kasus.complaint.tandaBahaya : undefined} onClick={() => ask(q.id)} data-testid={`ask-${q.id}`}>
                    {done && <span aria-hidden>✓</span>}
                    {q.label}
                  </Button>
                );
              })}
            </div>
            {lastAsked && (
              <div className="rounded-lg bg-ink-900 px-3 py-2 text-sm text-slate-100" data-testid="anamnesis-reply" aria-live="polite">
                <div className="text-muted text-xs">{questionLabel(lastAsked, kasus.complaint)}</div>
                💬 “{answerFor(kasus.complaint, kasus.variant, lastAsked)}”
              </div>
            )}
            <div className="rounded-xl border border-ink-600 bg-ink-850 p-3" data-testid="patient-card">
              <div className="mb-2 text-sm font-semibold">Kartu pasien</div>
              <dl className="space-y-1.5 text-sm">
                <div>
                  <dt className="text-muted text-xs">Yang datang</dt>
                  <dd>
                    {p.gender === 'L' ? 'Laki-laki' : 'Perempuan'}, {p.age} th
                  </dd>
                </div>
                {asked.map((q) => (
                  <div key={q.id} data-testid={`answer-${q.id}`}>
                    <dt className="text-muted text-xs">{questionLabel(q.id, kasus.complaint)}</dt>
                    <dd>{answerFor(kasus.complaint, kasus.variant, q.id)}</dd>
                  </div>
                ))}
              </dl>
              {asked.length === 0 && <p className="text-muted mt-2 text-xs">Belum ada jawaban. Ajukan pertanyaan untuk melengkapi kartu ini.</p>}
            </div>
          </section>
        )}

        <section className="space-y-3">
          {kasus && (
            <fieldset className="rounded-xl border border-ink-600 p-3">
              <legend className="px-1 text-sm font-semibold">Keputusan</legend>
              <div className="space-y-1">
                {decisions.map((d) => (
                  <label key={d.id} className="flex cursor-pointer items-start gap-2 rounded-lg px-1 py-1 text-sm hover:bg-ink-800">
                    <input type="radio" name={`decision-${p.id}`} value={d.id} checked={effective === d.id} onChange={() => setDecision(d.id)} className="mt-0.5 accent-brand-500" data-testid={`decision-${d.id}`} />
                    <span>
                      {OTC_DECISION_LABELS[d.id]}
                      <span className="text-muted block text-xs">{d.hint}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          {gives && (
            <>
              <div>
                <div className="mb-1 text-sm font-semibold">Pilih produk</div>
                <ProductPicker
                  game={game}
                  patient={p}
                  onResult={(r) => {
                    if (r && !r.ok) fb.show(r);
                    else if (r?.ok && kasus && !decision) setDecision('beri');
                  }}
                />
              </div>
              <div className="rounded-xl border border-ink-600 bg-ink-850 p-3">
                <div className="mb-2 text-sm font-semibold">Keranjang</div>
                <Cart game={game} saleId={p.saleId} />
              </div>
            </>
          )}

          {options.length > 0 && (
            <fieldset className="rounded-xl border border-ink-600 p-3">
              <legend className="px-1 text-sm font-semibold">Informasi untuk pasien</legend>
              <p className="text-muted mb-2 text-xs">Centang poin yang kamu sampaikan kepada pasien.</p>
              <div className="space-y-1">
                {options.map((o) => (
                  <label key={o.id} className="flex cursor-pointer items-start gap-2 rounded-lg px-1 py-1 text-sm hover:bg-ink-800">
                    <input
                      type="checkbox"
                      checked={checked.includes(o.id)}
                      onChange={() => toggle(o.id)}
                      className="mt-0.5 accent-brand-500"
                      data-testid={`pio-${o.id}`}
                      data-required={required.has(o.id) ? 'true' : 'false'}
                    />
                    <span>{o.teks}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {gives ? (
              <Button variant="primary" className="flex-1" disabled={cartIds.length === 0} onClick={sendCheckout} data-testid="send-checkout">
                Kirim ke kasir →
              </Button>
            ) : (
              <Button variant="primary" className="flex-1" onClick={confirmDecision} data-testid="confirm-decision">
                {CONFIRM_LABELS[effective!] ?? 'Selesaikan pelayanan'}
              </Button>
            )}
            {(!kasus || handsOver) && (
              <Button
                variant="danger"
                onClick={() => {
                  const r = act((s) => declineOtc(s, p.id, { pio: pio() }));
                  if (r?.ok && r.value?.evaluation) setEvaluation(r.value.evaluation);
                  fb.show(r, 'Pasien dipersilakan pergi.');
                }}
                data-testid="decline-otc"
                title="Produk yang sesuai tidak tersedia di apotek"
              >
                Nyatakan stok kosong
              </Button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
