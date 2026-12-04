import { useMemo, useState, type ReactNode } from 'react';
import { useUi } from '@/stores/uiStore';
import { Badge, Modal, inputClass } from '@/components/ui/primitives';
import { GolonganBadge } from '@/components/ui/GolonganBadge';
import { MEDICINES } from '@/data/medicines';
import { CASE_TAG_LABELS, monographOf } from '@/data/monographs';
import { PERINGATAN_P_TEKS, REFERENCE_GUIDES, guideOf } from '@/data/referenceGuides';
import { GOLONGAN_INFO } from '@/domain/golongan';
import type { ContentStatus, Golongan, Medicine } from '@/domain/types';

type Selection = { kind: 'med'; id: string } | { kind: 'page'; id: string };

/** Produk yang punya monografi (semua produk selain non-obat). */
const BOOK_MEDICINES = MEDICINES.filter((m) => m.golongan !== 'non-obat' && monographOf(m.id));
const FILTER_GOLONGAN: Golongan[] = ['bebas', 'bebas-terbatas', 'keras', 'psikotropika', 'narkotika'];

function initialSelection(initialMedicineId?: string, initialPage?: string): Selection {
  if (initialMedicineId && monographOf(initialMedicineId)) return { kind: 'med', id: initialMedicineId };
  if (initialPage && guideOf(initialPage)) return { kind: 'page', id: initialPage };
  return { kind: 'page', id: REFERENCE_GUIDES[0].id };
}

function DraftBadge({ status }: { status: ContentStatus }) {
  if (status !== 'draf-tinjau') return null;
  return (
    <Badge tone="amber" title="Isi ini masih draf dan belum ditinjau">
      draf — belum ditinjau
    </Badge>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-1">
      <h4 className="text-muted text-[11px] font-semibold uppercase tracking-wide">{title}</h4>
      {children}
    </section>
  );
}

function Bullets({ items }: { items: string[] }) {
  if (items.length === 0) return <p className="text-muted text-xs">—</p>;
  return (
    <ul className="list-disc space-y-0.5 pl-4 text-sm">
      {items.map((t) => (
        <li key={t}>{t}</li>
      ))}
    </ul>
  );
}

function Rujukan({ text }: { text: string }) {
  return <p className="text-muted border-t border-ink-700 pt-2 text-[11px]">Rujukan: {text}</p>;
}

function MedicineContent({ med }: { med: Medicine }) {
  const mono = monographOf(med.id)!;
  const info = GOLONGAN_INFO[med.golongan];
  return (
    <div className="space-y-3">
      <div>
        <h3 className="flex flex-wrap items-center gap-2 text-base font-semibold text-white">
          {med.name} <GolonganBadge med={med} size="md" />
        </h3>
        <div className="text-muted text-xs">
          {med.genericName} · {med.strength} · {med.form}
        </div>
        <div className="mt-1 flex flex-wrap gap-1">
          <Badge>{info.label}</Badge>
          <DraftBadge status={mono.status} />
        </div>
      </div>
      {(med.owa || med.oot || med.prekursor || med.peringatan) && (
        <ul className="space-y-0.5 rounded-lg border border-ink-700 bg-ink-900/40 px-3 py-2 text-xs">
          {med.owa && (
            <li>
              <strong>OWA</strong> — {med.owa.daftar}; {med.owa.keterangan}. Hanya diserahkan apoteker.
            </li>
          )}
          {med.oot && (
            <li>
              <strong>OOT</strong> — obat yang sering disalahgunakan; serahkan dalam jumlah wajar.
            </li>
          )}
          {med.prekursor && (
            <li>
              <strong>Prekursor</strong> — jumlah penyerahan dibatasi dan dicatat.
            </li>
          )}
          {med.peringatan && (
            <li>
              <strong>Peringatan {med.peringatan}</strong> — {PERINGATAN_P_TEKS[med.peringatan]}
            </li>
          )}
        </ul>
      )}
      <Section title="Indikasi">
        <p className="text-sm">{mono.indikasi}</p>
      </Section>
      <Section title="Dosis">
        <p className="text-sm">
          <span className="text-muted">Dewasa: </span>
          {mono.dosis.dewasa}
        </p>
        {mono.dosis.anak && (
          <p className="text-sm">
            <span className="text-muted">Anak: </span>
            {mono.dosis.anak}
          </p>
        )}
      </Section>
      <Section title="Kontraindikasi">
        <Bullets items={mono.kontraindikasi} />
      </Section>
      <Section title="Perhatian">
        <Bullets items={mono.perhatian} />
      </Section>
      {mono.hindari.length > 0 && (
        <Section title="Hindari pada">
          <div className="flex flex-wrap gap-1">
            {mono.hindari.map((t) => (
              <Badge key={t} tone="red">
                {CASE_TAG_LABELS[t]}
              </Badge>
            ))}
          </div>
        </Section>
      )}
      <Section title="Efek samping">
        <Bullets items={mono.efekSamping} />
      </Section>
      <Section title="Interaksi">
        <Bullets items={mono.interaksi} />
      </Section>
      <Section title="Informasi untuk pasien (PIO)">
        <ul className="space-y-1 text-sm">
          {mono.pio.map((p) => (
            <li key={p.id} className="flex items-start gap-2">
              <span aria-hidden>{p.wajib ? '★' : '•'}</span>
              <span>
                {p.teks} {p.wajib && <Badge tone="blue">wajib</Badge>}
              </span>
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Penyimpanan">
        <p className="text-sm">{mono.penyimpanan}</p>
      </Section>
      <Rujukan text={mono.rujukan} />
    </div>
  );
}

function GuideContent({ id }: { id: string }) {
  const g = guideOf(id)!;
  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-base font-semibold text-white">{g.judul}</h3>
        <div className="mt-1 flex flex-wrap gap-1">
          <Badge>Panduan</Badge>
          <DraftBadge status={g.status} />
        </div>
      </div>
      {g.isi.map((s, i) => (
        <section key={s.subjudul ?? i} className="space-y-1">
          {s.subjudul && <h4 className="text-sm font-semibold text-white">{s.subjudul}</h4>}
          {s.teks.map((t) => (
            <p key={t} className="text-sm">
              {t}
            </p>
          ))}
        </section>
      ))}
      <Rujukan text={g.rujukan} />
    </div>
  );
}

const itemClass = (active: boolean) =>
  `flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-sm ${active ? 'border-brand-400 bg-brand-900/40' : 'border-ink-700 hover:bg-ink-800'}`;

/**
 * Buku referensi: daftar panduan dan monografi obat (kiri) serta isinya (kanan).
 * Isi statis dari data; tidak bergantung pada state permainan.
 */
export function ReferenceBook({ initialMedicineId, initialPage, compact }: { initialMedicineId?: string; initialPage?: string; compact?: boolean }) {
  const [sel, setSel] = useState<Selection>(() => initialSelection(initialMedicineId, initialPage));
  const [q, setQ] = useState('');
  const [gol, setGol] = useState<Golongan | 'all'>('all');
  const query = q.trim().toLowerCase();
  const guides = useMemo(() => REFERENCE_GUIDES.filter((g) => !query || g.judul.toLowerCase().includes(query) || g.id.includes(query)), [query]);
  const meds = useMemo(
    () => BOOK_MEDICINES.filter((m) => (gol === 'all' || m.golongan === gol) && (!query || m.name.toLowerCase().includes(query) || m.id.toLowerCase().includes(query))),
    [gol, query],
  );
  const selectedMed = sel.kind === 'med' ? BOOK_MEDICINES.find((m) => m.id === sel.id) : undefined;

  return (
    <div className={`grid gap-4 ${compact ? '' : 'lg:grid-cols-[280px_1fr]'}`}>
      <div className="space-y-2">
        <input className={inputClass} placeholder="Cari obat atau panduan…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari di buku referensi" data-testid="ref-search" />
        <select className={inputClass} value={gol} onChange={(e) => setGol(e.target.value as Golongan | 'all')} aria-label="Filter golongan" data-testid="ref-golongan">
          <option value="all">Semua golongan</option>
          {FILTER_GOLONGAN.map((g) => (
            <option key={g} value={g}>
              {GOLONGAN_INFO[g].label}
            </option>
          ))}
        </select>
        <div className={`scroll-thin space-y-3 overflow-y-auto pr-1 ${compact ? 'max-h-[30vh]' : 'max-h-[60vh]'}`}>
          {guides.length > 0 && (
            <div>
              <div className="text-muted mb-1 text-[11px] font-semibold uppercase">Panduan</div>
              <ul className="space-y-1">
                {guides.map((g) => (
                  <li key={g.id}>
                    <button type="button" data-testid={`ref-page-${g.id}`} onClick={() => setSel({ kind: 'page', id: g.id })} className={itemClass(sel.kind === 'page' && sel.id === g.id)}>
                      <span className="truncate">{g.judul}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div>
            <div className="text-muted mb-1 text-[11px] font-semibold uppercase">Monografi obat</div>
            {meds.length === 0 ? (
              <p className="text-muted text-xs">Tidak ada obat yang cocok. Ubah kata kunci atau filter golongan.</p>
            ) : (
              <ul className="space-y-1">
                {meds.map((m) => (
                  <li key={m.id}>
                    <button type="button" data-testid={`ref-med-${m.id}`} onClick={() => setSel({ kind: 'med', id: m.id })} className={itemClass(sel.kind === 'med' && sel.id === m.id)}>
                      <span className="min-w-0 truncate">{m.name}</span>
                      <GolonganBadge med={m} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
      <div className="rounded-xl border border-ink-600 bg-ink-850 p-3" data-testid="ref-content">
        {selectedMed ? <MedicineContent med={selectedMed} /> : sel.kind === 'page' ? <GuideContent id={sel.id} /> : null}
      </div>
    </div>
  );
}

export function ReferencePanel({ medicineId, page }: { medicineId?: string; page?: string }) {
  const close = useUi((s) => s.closePanel);
  return (
    <Modal title="Buku Referensi" subtitle="Monografi obat dan panduan pelayanan · isi draf, perlu ditinjau" onClose={close} testId="panel-reference">
      <ReferenceBook initialMedicineId={medicineId} initialPage={page} />
    </Modal>
  );
}
