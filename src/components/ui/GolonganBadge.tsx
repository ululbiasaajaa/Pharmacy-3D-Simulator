import { GOLONGAN_INFO } from '@/domain/golongan';
import type { Medicine } from '@/domain/types';
import { Badge } from './primitives';

/**
 * Logo golongan obat seperti pada kemasan: lingkaran hijau (bebas), biru (bebas terbatas),
 * merah berhuruf K (keras/psikotropika, OWA diberi teks "OWA"), dan palang merah (narkotika).
 * OOT dan prekursor ditampilkan sebagai lencana teks. Produk non-obat tidak diberi logo.
 */
export function GolonganBadge({ med, size = 'sm' }: { med: Pick<Medicine, 'golongan' | 'owa' | 'oot' | 'prekursor' | 'peringatan'>; size?: 'sm' | 'md' }) {
  if (!med.golongan || med.golongan === 'non-obat') return null;
  const info = GOLONGAN_INFO[med.golongan] ?? GOLONGAN_INFO['non-obat'];
  const px = size === 'md' ? 22 : 16;
  const title = [info.label, med.owa && `OWA (${med.owa.keterangan})`, med.peringatan && `Peringatan ${med.peringatan}`].filter(Boolean).join(' · ');
  return (
    <span className="inline-flex items-center gap-1 align-middle" data-testid="golongan-badge" data-golongan={med.golongan}>
      <svg width={px} height={px} viewBox="0 0 20 20" role="img" aria-label={title} className="shrink-0">
        <title>{title}</title>
        {med.golongan === 'narkotika' ? (
          <>
            <circle cx="10" cy="10" r="8.6" fill="#fff" stroke={info.warna} strokeWidth="1.8" />
            <path d="M8.2 4.5h3.6v3.7h3.7v3.6h-3.7v3.7H8.2v-3.7H4.5V8.2h3.7z" fill={info.warna} />
          </>
        ) : (
          <>
            <circle cx="10" cy="10" r="8.8" fill={info.warna} stroke="#000" strokeWidth="1.6" />
            {(med.golongan === 'keras' || med.golongan === 'psikotropika') && (
              <text x="10" y="14.2" textAnchor="middle" fontSize="12" fontWeight="800" fontFamily="sans-serif" fill="#000">
                K
              </text>
            )}
          </>
        )}
      </svg>
      {med.owa && <Badge tone="red">OWA</Badge>}
      {med.oot && <Badge tone="amber">OOT</Badge>}
      {med.prekursor && <Badge tone="amber">Prekursor</Badge>}
    </span>
  );
}
