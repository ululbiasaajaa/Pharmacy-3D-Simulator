import type { GameStats } from '@/domain/types';

export type LessonSetup = 'otc' | 'rx-basic' | 'rx-issue' | 'fefo' | 'procure' | 'compound';

export interface LessonDef {
  id: string;
  title: string;
  summary: string;
  intro: string[];
  steps: string[];
  setup: LessonSetup;
  objectives: { stat: keyof GameStats; target: number; label: string }[];
  source: string;
}

/**
 * Pelajaran Learning Mode. Konten adalah penyederhanaan alur kerja untuk
 * permainan; ditandai sebagai contoh simulasi, bukan pedoman praktik.
 */
export const LESSONS: LessonDef[] = [
  {
    id: 'lesson-otc',
    title: '1. Pelayanan Obat Bebas & Kasir',
    summary: 'Dengarkan keluhan, tanyakan hal penting, putuskan, sampaikan informasi obat, lalu selesaikan pembayaran.',
    intro: [
      'Pasien datang dengan keluhan ringan. Keluhan yang sama bisa butuh penanganan berbeda: obat yang aman untuk satu orang belum tentu aman untuk orang lain.',
      'Sebelum memilih obat, tanyakan: untuk siapa obatnya, sudah berapa lama, gejala lain, obat yang sedang diminum, kondisi khusus (hamil/menyusui, penyakit lain, alergi), dan tanda bahaya. Setiap jawaban tercatat di kartu pasien.',
      'Lalu putuskan: beri obat, beri obat sambil menyarankan ke dokter, beri saran tanpa obat, atau rujuk ke dokter. Bila memberi obat, centang informasi obat yang kamu sampaikan kepada pasien sebelum mengirimnya ke kasir.',
      'Di Mode Pembelajaran, penilaian kasus dan penjelasannya langsung tampil setelah kamu memutuskan.',
    ],
    steps: [
      'Buka Meja Pelayanan (E) dan dengarkan keluhan pasien',
      'Tanyakan hal penting: untuk siapa, kondisi khusus, obat lain, tanda bahaya',
      'Putuskan: beri obat, beri saran, atau rujuk ke dokter',
      'Pilih produk dan centang informasi obat yang disampaikan',
      'Kirim ke kasir dan selesaikan pembayaran di Mesin Kasir',
    ],
    setup: 'otc',
    objectives: [
      { stat: 'otcCases', target: 1, label: 'Putuskan 1 kasus swamedikasi' },
      { stat: 'salesCompleted', target: 1, label: 'Selesaikan 1 transaksi' },
    ],
    source: 'Contoh simulasi — kasus dan penilaiannya berstatus draf (perlu ditinjau); pola tanya mengikuti WWHAM/ASMETHOD.',
  },
  {
    id: 'lesson-rx',
    title: '2. Pelayanan Resep',
    summary: 'Periksa resep, pilih produk dan batch, siapkan etiket, lalu serahkan.',
    intro: [
      'Alur resep dalam permainan: terima → periksa kelengkapan → cocokkan obat → pilih batch (FEFO) → jumlah → etiket → pemeriksaan akhir → serahkan.',
      'Sistem akan memvalidasi pekerjaanmu dan menjelaskan kesalahan.',
    ],
    steps: ['Terima resep di Meja Pelayanan', 'Centang pemeriksaan kelengkapan', 'Cocokkan setiap item dengan katalog', 'Pilih batch & jumlah', 'Siapkan etiket', 'Serahkan obat'],
    setup: 'rx-basic',
    objectives: [{ stat: 'prescriptionsDispensed', target: 1, label: 'Layani 1 resep' }],
    source: 'Contoh simulasi — alur disederhanakan untuk permainan.',
  },
  {
    id: 'lesson-rx-issue',
    title: '3. Memeriksa Kelengkapan Resep',
    summary: 'Temukan informasi yang kurang pada resep dan ambil tindakan yang tepat.',
    intro: [
      'Tidak semua resep lengkap. Periksa identitas pasien, penulis resep, kekuatan obat, dan aturan pakai.',
      'Jika ada masalah, laporkan jenis masalahnya lalu lakukan konfirmasi (simulasi) sebelum melanjutkan.',
    ],
    steps: ['Terima resep', 'Laporkan masalah kelengkapan yang ditemukan', 'Konfirmasi ke penulis resep (simulasi)', 'Lanjutkan pelayanan'],
    setup: 'rx-issue',
    objectives: [{ stat: 'issuesDetected', target: 1, label: 'Temukan 1 masalah resep' }],
    source: 'Contoh simulasi.',
  },
  {
    id: 'lesson-fefo',
    title: '4. FEFO & Kedaluwarsa',
    summary: 'Gunakan batch yang paling dekat kedaluwarsa terlebih dahulu dan musnahkan batch kedaluwarsa.',
    intro: [
      'FEFO (First Expired, First Out): batch dengan tanggal kedaluwarsa paling dekat — yang masih layak — digunakan lebih dahulu.',
      'Batch yang sudah kedaluwarsa tidak boleh diserahkan dan harus dimusnahkan (dicatat sebagai kerugian).',
    ],
    steps: ['Buka Lemari Gudang atau Rak Obat', 'Temukan batch berstatus KEDALUWARSA', 'Musnahkan batch tersebut', 'Layani resep dengan batch FEFO'],
    setup: 'fefo',
    objectives: [
      { stat: 'expiredDisposed', target: 1, label: 'Musnahkan 1 batch kedaluwarsa' },
      { stat: 'prescriptionsDispensed', target: 1, label: 'Layani 1 resep' },
    ],
    source: 'Prinsip FEFO umum dalam manajemen persediaan; penerapan di sini adalah contoh simulasi.',
  },
  {
    id: 'lesson-procure',
    title: '5. Pengadaan Barang',
    summary: 'Pesan barang yang habis ke pemasok, tunggu kiriman, lalu terima ke gudang.',
    intro: [
      'Vitamin C habis. Buka Komputer → Pengadaan, pilih pemasok dengan mempertimbangkan harga dan waktu kirim.',
      'Saat barang tiba, terima ke gudang lalu pindahkan ke rak.',
    ],
    steps: ['Buka Komputer', 'Pilih pemasok & jumlah', 'Konfirmasi pesanan', 'Tunggu kiriman (percepat waktu jika perlu)', 'Terima barang'],
    setup: 'procure',
    objectives: [{ stat: 'ordersReceived', target: 1, label: 'Terima 1 pengiriman' }],
    source: 'Contoh simulasi.',
  },
  {
    id: 'lesson-compound',
    title: '6. Peracikan',
    summary: 'Timbang bahan, gerus, campur, masukkan ke wadah, dan buat etiket.',
    intro: [
      'Ruang peracikan memungkinkan pembuatan sediaan sesuai instruksi skenario.',
      'Ketelitian menimbang dan urutan kerja menentukan nilai. Semua resep racikan adalah skenario latihan.',
    ],
    steps: ['Pergi ke Meja Peracikan', 'Pilih pesanan racikan', 'Timbang setiap bahan', 'Gerus & campur', 'Pilih wadah & buat etiket'],
    setup: 'compound',
    objectives: [{ stat: 'compoundingCompleted', target: 1, label: 'Selesaikan 1 racikan' }],
    source: 'Skenario latihan permainan; tidak menggantikan pelatihan peracikan.',
  },
];
