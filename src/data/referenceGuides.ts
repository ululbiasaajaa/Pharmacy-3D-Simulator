import { GOLONGAN_INFO } from '@/domain/golongan';
import type { ContentStatus, Golongan, Medicine } from '@/domain/types';

/**
 * Halaman panduan buku referensi. Seluruh isi berstatus DRAF (`draf-tinjau`) dan wajib ditinjau.
 */
export type ReferenceGuideId = 'golongan' | 'peringatan-p' | 'anamnesis' | 'tanda-bahaya' | 'owa';

export interface ReferenceGuide {
  id: ReferenceGuideId;
  judul: string;
  isi: { subjudul?: string; teks: string[] }[];
  rujukan: string;
  status: ContentStatus;
}

/** Teks tanda peringatan pada obat bebas terbatas (kotak hitam, tulisan putih). */
export const PERINGATAN_P_TEKS: Record<NonNullable<Medicine['peringatan']>, string> = {
  P1: 'Awas! Obat Keras. Bacalah aturan memakainya.',
  P2: 'Awas! Obat Keras. Hanya untuk kumur, jangan ditelan.',
  P3: 'Awas! Obat Keras. Hanya untuk bagian luar dari badan.',
  P4: 'Awas! Obat Keras. Hanya untuk dibakar.',
  P5: 'Awas! Obat Keras. Tidak boleh ditelan.',
  P6: 'Awas! Obat Keras. Obat wasir, jangan ditelan.',
};

const GOLONGAN_TAMBAHAN: Partial<Record<Golongan, string>> = {
  bebas: 'Obat bebas umumnya aman untuk swamedikasi bila dipakai sesuai aturan pada kemasan. Contoh: parasetamol, antasida, vitamin.',
  'bebas-terbatas':
    'Obat bebas terbatas sebenarnya termasuk obat keras, tetapi masih dapat dijual tanpa resep dalam jumlah terbatas, dengan tanda peringatan P1–P6 pada kemasan. Contoh: CTM, ibuprofen 200 mg.',
  keras: 'Penyerahan obat keras tanpa resep (yang bukan OWA) adalah pelanggaran. Contoh: antibiotik, obat hipertensi, obat diabetes.',
  psikotropika: 'Contoh: diazepam, alprazolam. Disimpan di lemari khusus dan dilaporkan berkala.',
  narkotika: 'Contoh: kodein, morfin. Disimpan di lemari khusus dan dilaporkan berkala.',
};

const GOLONGAN_URUT: Golongan[] = ['bebas', 'bebas-terbatas', 'keras', 'psikotropika', 'narkotika', 'non-obat'];

export const REFERENCE_GUIDES: ReferenceGuide[] = [
  {
    id: 'golongan',
    judul: 'Golongan obat dan logonya',
    isi: [
      {
        teks: [
          'Setiap obat di Indonesia digolongkan menurut keamanannya, dan golongannya ditandai dengan logo pada kemasan. Golongan menentukan siapa yang boleh menyerahkan obat dan apakah perlu resep dokter.',
        ],
      },
      ...GOLONGAN_URUT.map((g) => ({
        subjudul: GOLONGAN_INFO[g].label,
        teks: [GOLONGAN_INFO[g].keterangan, ...(GOLONGAN_TAMBAHAN[g] ? [GOLONGAN_TAMBAHAN[g]] : [])],
      })),
      {
        subjudul: 'Obat-obat tertentu (OOT) dan prekursor',
        teks: [
          'OOT adalah obat yang sering disalahgunakan (mis. dekstrometorfan, tramadol, triheksifenidil). Serahkan hanya dalam jumlah wajar dan waspadai pembelian berulang atau dalam jumlah besar.',
          'Obat yang mengandung prekursor farmasi (mis. pseudoefedrin, efedrin) dapat diselewengkan menjadi bahan narkotika; jumlah penyerahan juga dibatasi dan dicatat.',
        ],
      },
    ],
    rujukan: 'Permenkes 917/1993 tentang wajib daftar obat jadi; peraturan BPOM tentang OOT dan prekursor farmasi; ISO Indonesia — perlu ditinjau',
    status: 'draf-tinjau',
  },
  {
    id: 'peringatan-p',
    judul: 'Tanda peringatan P1–P6',
    isi: [
      {
        teks: [
          'Obat bebas terbatas wajib mencantumkan tanda peringatan berupa kotak persegi panjang berwarna hitam dengan tulisan putih. Isi peringatan disampaikan ke pasien saat penyerahan.',
        ],
      },
      ...(Object.keys(PERINGATAN_P_TEKS) as (keyof typeof PERINGATAN_P_TEKS)[]).map((p) => ({ subjudul: p, teks: [`${p}: ${PERINGATAN_P_TEKS[p]}`] })),
    ],
    rujukan: 'SK Menkes No. 6355/Dirjen/SK/69 tentang tanda peringatan obat bebas terbatas; ISO Indonesia — perlu ditinjau',
    status: 'draf-tinjau',
  },
  {
    id: 'anamnesis',
    judul: 'Menggali informasi: WWHAM & ASMETHOD',
    isi: [
      {
        teks: [
          'Sebelum memilih obat swamedikasi, tanyakan dahulu kondisi pasien. Dua kerangka yang sering dipakai adalah WWHAM (ringkas) dan ASMETHOD (lebih lengkap).',
        ],
      },
      {
        subjudul: 'WWHAM',
        teks: [
          'Who — untuk siapa obatnya? (umur, hamil/menyusui, kondisi khusus)',
          'What — apa gejalanya?',
          'How long — sudah berapa lama?',
          'Action — apa yang sudah dilakukan atau obat apa yang sudah dicoba?',
          'Medication — obat lain apa yang sedang dipakai?',
        ],
      },
      {
        subjudul: 'ASMETHOD',
        teks: [
          'Age/appearance — umur dan penampilan pasien.',
          'Self or someone else — untuk diri sendiri atau orang lain?',
          'Medication — obat yang rutin dipakai.',
          'Extra medicines — obat lain yang sudah dicoba untuk keluhan ini.',
          'Time persisting — lama keluhan.',
          'History — riwayat penyakit (mis. maag, hipertensi, asma, diabetes, gangguan hati/ginjal) dan alergi obat.',
          'Other symptoms — gejala lain yang menyertai.',
          'Danger symptoms — tanda bahaya yang mengharuskan rujukan ke dokter.',
        ],
      },
      {
        subjudul: 'Pertanyaan yang sering terlewat',
        teks: ['Apakah sedang hamil atau menyusui?', 'Apakah punya alergi obat (mis. aspirin/AINS, penisilin)?', 'Apakah sedang memakai obat pengencer darah?', 'Apakah pekerjaannya mengemudi atau mengoperasikan mesin?'],
      },
    ],
    rujukan: 'Blenkinsopp & Paxton, Symptoms in the Pharmacy; ISO Indonesia — perlu ditinjau',
    status: 'draf-tinjau',
  },
  {
    id: 'owa',
    judul: 'Obat Wajib Apotek (OWA)',
    isi: [
      {
        teks: [
          'OWA adalah obat keras yang boleh diserahkan apoteker di apotek tanpa resep dokter, dengan jenis dan jumlah yang dibatasi menurut daftar OWA.',
        ],
      },
      {
        subjudul: 'Daftar OWA',
        teks: ['OWA 1: Kepmenkes No. 347/1990.', 'OWA 2: Permenkes No. 924/1993.', 'OWA 3: Kepmenkes No. 1176/1999.'],
      },
      {
        subjudul: 'Kewajiban apoteker saat menyerahkan OWA',
        teks: [
          'Menyerahkan sendiri; tidak boleh diwakilkan kepada asisten atau tenaga lain.',
          'Memenuhi batas jenis dan jumlah obat per pasien sesuai daftar OWA.',
          'Mencatat data pasien dan obat yang diserahkan.',
          'Memberikan informasi obat: dosis dan aturan pakai, kontraindikasi, efek samping, dan hal yang perlu diperhatikan.',
        ],
      },
    ],
    rujukan: 'Kepmenkes 347/1990 (OWA 1); Permenkes 924/1993 (OWA 2); Kepmenkes 1176/1999 (OWA 3) — perlu ditinjau',
    status: 'draf-tinjau',
  },
  {
    id: 'tanda-bahaya',
    judul: 'Tanda bahaya: kapan harus dirujuk',
    isi: [
      {
        teks: [
          'Swamedikasi hanya untuk keluhan ringan. Bila ada tanda bahaya, pasien dirujuk ke dokter atau fasilitas kesehatan, dengan atau tanpa obat untuk meredakan gejala sementara.',
        ],
      },
      {
        subjudul: 'Tanda bahaya umum',
        teks: [
          'Demam lebih dari 3 hari, demam sangat tinggi, atau demam pada bayi di bawah 3 bulan.',
          'Sesak napas, nyeri dada, atau bibir kebiruan.',
          'Penurunan kesadaran, kejang, sakit kepala hebat mendadak, atau leher kaku.',
          'Muntah darah, BAB hitam atau berdarah.',
          'Tanda kekurangan cairan berat: sangat lemas, mata cekung, jarang buang air kecil.',
          'Bengkak di wajah, bibir, atau lidah setelah memakai obat (reaksi alergi berat).',
          'Keluhan tidak membaik setelah swamedikasi beberapa hari, atau terus kambuh.',
          'Pasien sangat muda, lanjut usia, hamil, atau memiliki penyakit kronis dengan keluhan yang tidak biasa.',
        ],
      },
    ],
    rujukan: 'ISO Indonesia; Blenkinsopp & Paxton, Symptoms in the Pharmacy — perlu ditinjau',
    status: 'draf-tinjau',
  },
];

export function guideOf(id: string): ReferenceGuide | undefined {
  return REFERENCE_GUIDES.find((g) => g.id === id);
}
