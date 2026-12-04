import type { AnamnesisQuestionId, CaseProfileTag, ContentStatus, OtcDecision } from '@/domain/types';

/**
 * Kasus swamedikasi: keluhan dengan beberapa varian tulis tangan (profil pasien tersembunyi).
 * SELURUH isi berstatus DRAF (`draf-tinjau`) dan wajib ditinjau sebelum dianggap benar.
 * Isinya ringkas dan sengaja konservatif; bukan pengganti ISO/MIMS/DOEN atau pedoman praktik.
 *
 * Catatan bentuk data:
 * - `umur` adalah umur orang yang datang ke apotek. Bila obat untuk orang lain (mis. anak),
 *   umur pemakai obat ada di jawaban `untuk-siapa`, dan `profil` menggambarkan pemakai obat.
 * - Tag umur bersarang: anak 4 tahun diberi `anak<6` dan `anak<12`.
 * - Varian pertama tiap keluhan adalah varian bawaan (`DEFAULT_VARIANT`, dipakai migrasi
 *   simpanan dan pasien skenario). Untuk 8 keluhan lama, varian pertama selalu `<id>-dewasa`.
 */

export const ANAMNESIS_QUESTIONS: { id: AnamnesisQuestionId; label: string }[] = [
  { id: 'untuk-siapa', label: 'Untuk siapa obatnya?' },
  { id: 'lama', label: 'Sudah berapa lama keluhannya?' },
  { id: 'gejala-lain', label: 'Ada gejala lain?' },
  { id: 'obat-lain', label: 'Sudah minum obat apa?' },
  { id: 'hamil-menyusui', label: 'Sedang hamil atau menyusui?' },
  { id: 'penyakit-lain', label: 'Punya penyakit lain?' },
  { id: 'alergi', label: 'Ada alergi obat?' },
  { id: 'tanda-bahaya', label: 'Ada tanda bahaya?' },
];

/** Frasa pendek tiap pertanyaan untuk ringkasan pola ("2× tidak menanyakan kehamilan/menyusui"). */
export const ANAMNESIS_SHORT: Record<AnamnesisQuestionId, string> = {
  'untuk-siapa': 'untuk siapa obatnya',
  lama: 'lama keluhan',
  'gejala-lain': 'gejala lain',
  'obat-lain': 'obat yang sudah diminum',
  'hamil-menyusui': 'kehamilan/menyusui',
  'penyakit-lain': 'penyakit lain',
  alergi: 'alergi obat',
  'tanda-bahaya': 'tanda bahaya',
};

export interface OtcVariant {
  id: string;
  /** Bobot kemunculan relatif di antara varian keluhan yang sama. */
  bobot: number;
  /** Rentang umur orang yang datang (tahun). */
  umur: [number, number];
  gender?: 'L' | 'P';
  /** Profil pemakai obat; dicocokkan langsung dengan `monograph.hindari`. */
  profil: CaseProfileTag[];
  /** Menimpa pembuka keluhan (wajib untuk kasus permintaan). */
  pembuka?: string[];
  permintaan?: { medicineId: string; qty: number };
  /** Jawaban khusus varian; sisanya dari `jawabanBawaan` keluhan. */
  jawaban: Partial<Record<AnamnesisQuestionId, string>>;
  keputusan: OtcDecision;
  /** Dari tiap kelompok minimal satu produk harus diberikan. */
  produkWajib: string[][];
  /** Boleh diberikan, tidak wajib. */
  produkOpsional: string[];
  /** Alasan khusus untuk produk yang tidak tepat (selebihnya dari tag monografi). */
  produkTidakTepat?: { medicineId: string; alasan: string; berbahaya?: boolean }[];
  pertanyaanKunci: AnamnesisQuestionId[];
  /** Menimpa poin PIO wajib bawaan monografi per produk. */
  pioWajib?: Record<string, string[]>;
  /** Id dari `saran` keluhan yang wajib disampaikan. */
  saranWajib: string[];
  penjelasan: string;
  rujukan: string;
  status: ContentStatus;
}

export interface OtcComplaint {
  id: string;
  label: string;
  kind: 'keluhan' | 'permintaan';
  pembuka: string[];
  /** Label pertanyaan tanda bahaya khusus keluhan ini. */
  tandaBahaya: string;
  jawabanBawaan: Record<AnamnesisQuestionId, string>;
  /** Saran non-obat yang benar. */
  saran: { id: string; teks: string }[];
  /** Pernyataan informasi yang KELIRU (pengecoh konseling). */
  pioPengecoh: { id: string; teks: string }[];
  varian: OtcVariant[];
}

const DRAF: ContentStatus = 'draf-tinjau';
const RUJUKAN = 'ISO Indonesia; MIMS Indonesia; DOEN — perlu ditinjau';
const RUJUKAN_SWAMEDIKASI = 'ISO Indonesia; MIMS Indonesia; DOEN; pedoman swamedikasi (Kemenkes) — perlu ditinjau';

const AINS_HAMIL = 'AINS (ibuprofen, asam mefenamat) sebaiknya dihindari pada kehamilan, terutama trimester ketiga; parasetamol pilihan yang lebih aman.';
const AINS_TUKAK = 'AINS dapat memicu tukak dan perdarahan lambung; pada riwayat tukak lambung sebaiknya dihindari.';
const AINS_ANTIKOAGULAN = 'AINS bersama warfarin/pengencer darah meningkatkan risiko perdarahan.';

const SAKIT_KEPALA: OtcComplaint = {
  id: 'sakit-kepala',
  label: 'Sakit kepala',
  kind: 'keluhan',
  pembuka: [
    'Kepala saya pusing dan cekot-cekot sejak tadi pagi. Ada obatnya?',
    'Saya sakit kepala dari pagi, mau cari obat sakit kepala.',
    'Kepala saya terasa berat dan nyeri, ada obat yang cocok?',
  ],
  tandaBahaya: 'Sakit kepala hebat mendadak, kaku kuduk, muntah, lemah separuh badan, atau pandangan kabur?',
  jawabanBawaan: {
    'untuk-siapa': 'Untuk saya sendiri.',
    lama: 'Sejak tadi pagi.',
    'gejala-lain': 'Tidak ada, hanya sakit kepala. Mungkin karena kurang tidur.',
    'obat-lain': 'Belum minum obat apa-apa.',
    'hamil-menyusui': 'Tidak.',
    'penyakit-lain': 'Tidak ada.',
    alergi: 'Tidak ada alergi obat.',
    'tanda-bahaya': 'Tidak ada. Sakitnya biasa saja, tidak muntah dan tidak lemas.',
  },
  saran: [
    { id: 'sakit-kepala/istirahat', teks: 'Istirahat dan tidur cukup, minum air putih yang cukup, dan jangan telat makan.' },
    { id: 'sakit-kepala/ke-dokter', teks: 'Bila sakit kepala tidak membaik dalam 3 hari, makin berat, atau sering berulang, periksa ke dokter.' },
    { id: 'sakit-kepala/kontrol-kehamilan', teks: 'Sampaikan keluhan ini saat kontrol kehamilan; bila sakit kepala hebat disertai pandangan kabur atau bengkak di wajah/tangan, segera ke bidan atau dokter.' },
    { id: 'sakit-kepala/singkat', teks: 'Pakai antinyeri hanya bila perlu dan dalam waktu singkat; bila butuh lebih dari 2–3 hari, konsultasikan ke dokter yang merawat.' },
    { id: 'sakit-kepala/segera-dokter', teks: 'Sakit kepala hebat mendadak dengan riwayat darah tinggi perlu segera diperiksa dokter atau IGD hari ini juga.' },
  ],
  pioPengecoh: [
    { id: 'sakit-kepala/keliru-dosis-ganda', teks: 'Bila setelah 1 jam belum membaik, minum lagi dengan dosis dua kali lipat.' },
    { id: 'sakit-kepala/keliru-rutin', teks: 'Sebaiknya diminum rutin setiap hari walau sedang tidak sakit, untuk mencegah kambuh.' },
    { id: 'sakit-kepala/keliru-maksimal', teks: 'Aman diminum melebihi dosis maksimal asalkan sesudah makan.' },
  ],
  varian: [
    {
      id: 'sakit-kepala-dewasa',
      bobot: 4,
      umur: [18, 55],
      profil: [],
      jawaban: { 'tanda-bahaya': 'Tidak ada. Hanya pusing biasa, tidak muntah, tidak lemas, pandangan juga normal.' },
      keputusan: 'beri',
      produkWajib: [['pct-500', 'ibu-200']],
      produkOpsional: [],
      produkTidakTepat: [
        { medicineId: 'ibu-400', alasan: 'Untuk sakit kepala ringan, parasetamol atau ibuprofen 200 mg sudah cukup; tidak perlu obat keras (OWA) dosis lebih tinggi.' },
        { medicineId: 'mef-500', alasan: 'Asam mefenamat (obat keras/OWA) tidak diperlukan untuk sakit kepala ringan; parasetamol atau ibuprofen 200 mg sudah cukup.' },
      ],
      pertanyaanKunci: ['tanda-bahaya'],
      saranWajib: ['sakit-kepala/istirahat'],
      penjelasan:
        'Sakit kepala ringan pada dewasa tanpa tanda bahaya dan tanpa kondisi khusus dapat diatasi dengan parasetamol atau ibuprofen dosis anjuran. Tanyakan tanda bahaya untuk menyingkirkan penyebab serius.',
      rujukan: RUJUKAN_SWAMEDIKASI,
      status: DRAF,
    },
    {
      id: 'sakit-kepala-hamil',
      bobot: 2,
      umur: [22, 38],
      gender: 'P',
      profil: ['hamil'],
      jawaban: {
        'hamil-menyusui': 'Iya, saya sedang hamil 5 bulan.',
        'gejala-lain': 'Tidak ada. Pandangan tidak kabur dan kaki tidak bengkak.',
      },
      keputusan: 'beri',
      produkWajib: [['pct-500']],
      produkOpsional: [],
      produkTidakTepat: [
        { medicineId: 'ibu-200', alasan: AINS_HAMIL, berbahaya: true },
        { medicineId: 'ibu-400', alasan: AINS_HAMIL, berbahaya: true },
        { medicineId: 'mef-500', alasan: AINS_HAMIL, berbahaya: true },
      ],
      pertanyaanKunci: ['hamil-menyusui'],
      saranWajib: ['sakit-kepala/istirahat', 'sakit-kepala/kontrol-kehamilan'],
      penjelasan:
        'Pasien ternyata hamil 5 bulan. Parasetamol dosis anjuran dan jangka pendek adalah pilihan analgesik yang lebih aman pada kehamilan; ibuprofen dan AINS lain sebaiknya dihindari. Ingatkan untuk menyampaikan keluhan saat kontrol kehamilan dan waspadai tanda bahaya (sakit kepala hebat dengan pandangan kabur atau bengkak).',
      rujukan: RUJUKAN,
      status: DRAF,
    },
    {
      id: 'sakit-kepala-tukak-lambung',
      bobot: 2,
      umur: [25, 60],
      profil: ['tukak-lambung'],
      jawaban: { 'penyakit-lain': 'Saya punya sakit maag; dulu dokter bilang ada luka di lambung saya.' },
      keputusan: 'beri',
      produkWajib: [['pct-500']],
      produkOpsional: [],
      produkTidakTepat: [
        { medicineId: 'ibu-200', alasan: AINS_TUKAK, berbahaya: true },
        { medicineId: 'ibu-400', alasan: AINS_TUKAK, berbahaya: true },
        { medicineId: 'mef-500', alasan: AINS_TUKAK, berbahaya: true },
      ],
      pertanyaanKunci: ['penyakit-lain'],
      saranWajib: ['sakit-kepala/istirahat'],
      penjelasan:
        'Pasien punya riwayat tukak lambung. AINS seperti ibuprofen dan asam mefenamat dapat memicu kekambuhan atau perdarahan lambung, sehingga parasetamol lebih tepat.',
      rujukan: RUJUKAN,
      status: DRAF,
    },
    {
      id: 'sakit-kepala-antikoagulan',
      bobot: 1,
      umur: [45, 72],
      profil: ['antikoagulan'],
      jawaban: {
        'obat-lain': 'Saya rutin minum warfarin dari dokter jantung.',
        'penyakit-lain': 'Ada gangguan irama jantung, makanya diberi obat pengencer darah.',
      },
      keputusan: 'beri',
      produkWajib: [['pct-500']],
      produkOpsional: [],
      produkTidakTepat: [
        { medicineId: 'ibu-200', alasan: AINS_ANTIKOAGULAN, berbahaya: true },
        { medicineId: 'ibu-400', alasan: AINS_ANTIKOAGULAN, berbahaya: true },
        { medicineId: 'mef-500', alasan: AINS_ANTIKOAGULAN, berbahaya: true },
      ],
      pertanyaanKunci: ['obat-lain'],
      saranWajib: ['sakit-kepala/singkat'],
      penjelasan:
        'Pasien memakai warfarin. AINS meningkatkan risiko perdarahan bila dipakai bersama antikoagulan, sehingga parasetamol dosis anjuran dan jangka pendek lebih tepat. Pemakaian parasetamol rutin jangka panjang pun dapat memengaruhi efek warfarin, jadi bila perlu lebih dari beberapa hari, pasien sebaiknya berkonsultasi ke dokternya.',
      rujukan: RUJUKAN,
      status: DRAF,
    },
    {
      id: 'sakit-kepala-hipertensi-hebat',
      bobot: 1,
      umur: [45, 70],
      profil: ['hipertensi'],
      pembuka: ['Kepala saya sakit sekali, rasanya mau pecah. Ada obat sakit kepala yang paling kuat?'],
      jawaban: {
        lama: 'Baru sekitar dua jam ini, datangnya tiba-tiba.',
        'gejala-lain': 'Tengkuk terasa berat dan pandangan agak kabur.',
        'obat-lain': 'Biasanya saya minum amlodipin, tapi sudah seminggu habis.',
        'penyakit-lain': 'Saya punya darah tinggi, tapi obatnya sudah seminggu habis.',
        'tanda-bahaya': 'Sakitnya hebat sekali dan mendadak, tadi sempat muntah.',
      },
      keputusan: 'rujuk',
      produkWajib: [],
      produkOpsional: [],
      produkTidakTepat: [
        { medicineId: 'pct-500', alasan: 'Sakit kepala hebat mendadak pada pasien hipertensi yang tidak terkontrol adalah tanda bahaya; pasien perlu segera diperiksa, bukan diberi antinyeri.' },
        { medicineId: 'ibu-200', alasan: 'Sakit kepala hebat mendadak dengan hipertensi tidak terkontrol perlu segera dirujuk; AINS juga dapat menaikkan tekanan darah.' },
        { medicineId: 'amlo-5', alasan: 'Amlodipin obat keras yang hanya diserahkan dengan resep; kondisi ini perlu segera diperiksa dokter.' },
      ],
      pertanyaanKunci: ['tanda-bahaya', 'penyakit-lain'],
      saranWajib: ['sakit-kepala/segera-dokter'],
      penjelasan:
        'Sakit kepala hebat yang datang mendadak, disertai muntah dan pandangan kabur, pada pasien hipertensi yang obatnya habis adalah tanda bahaya (mis. krisis hipertensi atau stroke). Keputusan yang tepat adalah merujuk segera ke dokter atau IGD, bukan swamedikasi.',
      rujukan: RUJUKAN_SWAMEDIKASI,
      status: DRAF,
    },
  ],
};

const AINS_DBD =
  'Pada demam lebih dari 3 hari yang belum jelas penyebabnya (mis. kemungkinan demam berdarah), AINS sebaiknya dihindari karena dapat meningkatkan risiko perdarahan; gunakan parasetamol.';

const DEMAM: OtcComplaint = {
  id: 'demam',
  label: 'Demam',
  kind: 'keluhan',
  pembuka: ['Badan saya demam, ada obat penurun panas?', 'Saya cari obat demam, badan rasanya panas sejak semalam.'],
  tandaBahaya: 'Demam lebih dari 3 hari, kejang, sesak napas, sangat lemas, muncul bintik merah, atau mimisan/gusi berdarah?',
  jawabanBawaan: {
    'untuk-siapa': 'Untuk saya sendiri.',
    lama: 'Sejak semalam.',
    'gejala-lain': 'Badan pegal dan agak pusing, tidak batuk.',
    'obat-lain': 'Belum minum obat apa-apa.',
    'hamil-menyusui': 'Tidak.',
    'penyakit-lain': 'Tidak ada.',
    alergi: 'Tidak ada alergi obat.',
    'tanda-bahaya': 'Tidak ada. Masih bisa makan dan minum.',
  },
  saran: [
    { id: 'demam/minum', teks: 'Perbanyak minum air putih dan istirahat yang cukup.' },
    { id: 'demam/kompres', teks: 'Kompres dengan air hangat (bukan air dingin atau es) dan pakai pakaian tipis yang menyerap keringat.' },
    { id: 'demam/ke-dokter-3hari', teks: 'Bila demam lebih dari 3 hari atau muncul tanda bahaya, segera periksa ke dokter.' },
    { id: 'demam/segera-dokter', teks: 'Karena demam sudah lebih dari 3 hari, periksa ke dokter hari ini; obat penurun panas hanya untuk meredakan sambil menunggu diperiksa.' },
  ],
  pioPengecoh: [
    { id: 'demam/keliru-kompres-es', teks: 'Kompres dengan air es supaya panasnya cepat turun.' },
    { id: 'demam/keliru-antibiotik', teks: 'Sebaiknya sekalian minum antibiotik supaya demam cepat sembuh.' },
    { id: 'demam/keliru-selimut', teks: 'Selimuti tebal-tebal supaya keringat keluar dan demam turun.' },
  ],
  varian: [
    {
      id: 'demam-dewasa',
      bobot: 3,
      umur: [18, 55],
      profil: [],
      jawaban: {
        lama: 'Baru sejak semalam.',
        'tanda-bahaya': 'Tidak ada. Tidak sesak, tidak ada bintik merah, masih bisa makan dan minum.',
      },
      keputusan: 'beri',
      produkWajib: [['pct-500', 'ibu-200']],
      produkOpsional: ['termo'],
      pertanyaanKunci: ['lama', 'tanda-bahaya'],
      saranWajib: ['demam/minum', 'demam/ke-dokter-3hari'],
      penjelasan:
        'Demam baru sejak semalam pada dewasa tanpa tanda bahaya dapat diatasi dengan penurun panas (parasetamol atau ibuprofen) disertai istirahat dan cukup minum. Pasien perlu tahu kapan harus ke dokter: demam lebih dari 3 hari atau muncul tanda bahaya.',
      rujukan: RUJUKAN_SWAMEDIKASI,
      status: DRAF,
    },
    {
      id: 'demam-anak',
      bobot: 3,
      umur: [24, 42],
      profil: ['anak<12', 'anak<6'],
      pembuka: ['Anak saya demam sejak semalam. Ada obat penurun panas untuk anak?'],
      jawaban: {
        'untuk-siapa': 'Untuk anak saya, umurnya 4 tahun, beratnya sekitar 16 kg.',
        lama: 'Sejak semalam.',
        'gejala-lain': 'Agak pilek, tapi masih mau makan dan minum.',
        'obat-lain': 'Belum diberi obat apa-apa.',
        'hamil-menyusui': 'Obatnya untuk anak saya, bukan untuk saya.',
        'penyakit-lain': 'Anak saya tidak punya penyakit lain.',
        alergi: 'Anak saya tidak ada alergi obat.',
        'tanda-bahaya': 'Tidak kejang, tidak sesak, masih aktif bermain.',
      },
      keputusan: 'beri',
      produkWajib: [['pct-syr']],
      produkOpsional: ['termo'],
      produkTidakTepat: [
        { medicineId: 'pct-500', alasan: 'Tablet 500 mg tidak tepat untuk anak 4 tahun; gunakan sirup parasetamol dengan dosis sesuai berat badan.' },
        { medicineId: 'ibu-200', alasan: 'Tablet ibuprofen 200 mg tidak sesuai untuk anak 4 tahun; dosis anak dihitung per berat badan dengan sediaan khusus anak.' },
      ],
      pertanyaanKunci: ['untuk-siapa', 'tanda-bahaya'],
      saranWajib: ['demam/kompres'],
      penjelasan:
        'Obat ini untuk anak 4 tahun (16 kg) tanpa tanda bahaya. Sediaan yang tepat adalah sirup parasetamol dengan dosis sesuai berat badan dan sendok takar, bukan tablet dewasa. Jelaskan kompres hangat dan kapan anak harus dibawa ke dokter.',
      rujukan: RUJUKAN,
      status: DRAF,
    },
    {
      id: 'demam-lebih-3-hari',
      bobot: 2,
      umur: [18, 50],
      profil: [],
      jawaban: {
        lama: 'Sudah 4 hari ini, panasnya naik-turun, terutama sore dan malam.',
        'gejala-lain': 'Badan lemas, kepala pusing, nafsu makan turun.',
        'tanda-bahaya': 'Tidak kejang atau sesak, tapi badan lemas sekali.',
      },
      keputusan: 'beri-dan-rujuk',
      produkWajib: [['pct-500']],
      produkOpsional: ['termo'],
      produkTidakTepat: [
        { medicineId: 'ibu-200', alasan: AINS_DBD, berbahaya: true },
        { medicineId: 'ibu-400', alasan: AINS_DBD, berbahaya: true },
        { medicineId: 'mef-500', alasan: AINS_DBD, berbahaya: true },
        { medicineId: 'amox-500', alasan: 'Antibiotik (obat keras) tidak diberikan tanpa resep dan tanpa diagnosis; demam lama perlu diperiksa dokter.' },
      ],
      pertanyaanKunci: ['lama'],
      saranWajib: ['demam/segera-dokter', 'demam/minum'],
      penjelasan:
        'Demam sudah 4 hari. Demam lebih dari 3 hari perlu diperiksa dokter untuk mencari penyebabnya (mis. demam berdarah atau tifoid). Parasetamol boleh diberikan untuk meredakan sambil menunggu diperiksa, tetapi pasien harus dirujuk. AINS sebaiknya dihindari sampai penyebab demam jelas.',
      rujukan: RUJUKAN_SWAMEDIKASI,
      status: DRAF,
    },
  ],
};

const MAAG: OtcComplaint = {
  id: 'maag',
  label: 'Nyeri lambung (maag)',
  kind: 'keluhan',
  pembuka: ['Perut saya perih, sepertinya maag saya kambuh.', 'Ulu hati saya perih dan kembung, ada obat maag?'],
  tandaBahaya: 'Muntah darah, BAB hitam, berat badan turun tanpa sebab, sulit menelan, atau nyeri dada?',
  jawabanBawaan: {
    'untuk-siapa': 'Untuk saya sendiri.',
    lama: 'Sejak kemarin, kambuh kalau telat makan.',
    'gejala-lain': 'Kembung dan sedikit mual.',
    'obat-lain': 'Belum minum obat apa-apa.',
    'hamil-menyusui': 'Tidak.',
    'penyakit-lain': 'Tidak ada.',
    alergi: 'Tidak ada alergi obat.',
    'tanda-bahaya': 'Tidak ada. BAB normal.',
  },
  saran: [
    { id: 'maag/makan-teratur', teks: 'Makan teratur dalam porsi kecil dan jangan telat makan.' },
    { id: 'maag/hindari-pemicu', teks: 'Kurangi makanan pedas, asam, dan berlemak, serta kopi, alkohol, dan rokok.' },
    { id: 'maag/segera-dokter', teks: 'BAB hitam atau muntah darah adalah tanda perdarahan saluran cerna; segera ke dokter atau IGD hari ini.' },
  ],
  pioPengecoh: [
    { id: 'maag/keliru-ains', teks: 'Bila perut perih disertai pusing, boleh sekalian minum ibuprofen.' },
    { id: 'maag/keliru-terus', teks: 'Antasida aman diminum terus-menerus berbulan-bulan tanpa perlu periksa.' },
    { id: 'maag/keliru-bersamaan', teks: 'Antasida paling baik diminum bersamaan dengan obat lain supaya praktis.' },
  ],
  varian: [
    {
      id: 'maag-dewasa',
      bobot: 3,
      umur: [18, 55],
      profil: [],
      jawaban: { 'tanda-bahaya': 'Tidak ada muntah darah, BAB juga normal warnanya.' },
      keputusan: 'beri',
      produkWajib: [['ant-tab', 'ant-sus']],
      produkOpsional: [],
      produkTidakTepat: [
        { medicineId: 'ome-20', alasan: 'Dalam simulasi ini omeprazol diperlakukan sebagai obat keras dengan resep; untuk maag ringan tanpa tanda bahaya cukup antasida.' },
      ],
      pertanyaanKunci: ['tanda-bahaya'],
      saranWajib: ['maag/makan-teratur'],
      penjelasan:
        'Nyeri ulu hati ringan yang kambuh saat telat makan, tanpa tanda bahaya, dapat diatasi dengan antasida disertai pengaturan pola makan. Tanda bahaya perlu ditanyakan untuk menyingkirkan perdarahan saluran cerna.',
      rujukan: RUJUKAN_SWAMEDIKASI,
      status: DRAF,
    },
    {
      id: 'maag-obat-lain',
      bobot: 2,
      umur: [20, 55],
      profil: [],
      jawaban: { 'obat-lain': 'Saya sedang minum antibiotik siprofloksasin dari dokter untuk infeksi saluran kencing.' },
      keputusan: 'beri',
      produkWajib: [['ant-tab', 'ant-sus']],
      produkOpsional: [],
      produkTidakTepat: [
        { medicineId: 'ome-20', alasan: 'Dalam simulasi ini omeprazol diperlakukan sebagai obat keras dengan resep; untuk maag ringan cukup antasida dengan jarak minum yang tepat.' },
      ],
      pertanyaanKunci: ['obat-lain'],
      saranWajib: ['maag/makan-teratur'],
      penjelasan:
        'Pasien sedang minum siprofloksasin. Antasida yang mengandung aluminium/magnesium mengikat antibiotik golongan kuinolon dan mengurangi penyerapannya, sehingga waktu minum keduanya harus diberi jarak (antibiotik diminum lebih dulu). Antasida tetap boleh, asalkan informasi jarak minum disampaikan.',
      rujukan: RUJUKAN,
      status: DRAF,
    },
    {
      id: 'maag-tanda-bahaya',
      bobot: 1,
      umur: [40, 70],
      profil: ['tukak-lambung'],
      jawaban: {
        lama: 'Sudah seminggu perih, makin lama makin parah.',
        'obat-lain': 'Seminggu ini saya minum obat antinyeri untuk lutut, beli sendiri di warung.',
        'tanda-bahaya': 'BAB saya hitam seperti aspal sejak dua hari ini, badan juga lemas.',
      },
      keputusan: 'rujuk',
      produkWajib: [],
      produkOpsional: [],
      produkTidakTepat: [
        { medicineId: 'ant-tab', alasan: 'Antasida hanya meredakan gejala; BAB hitam menandakan kemungkinan perdarahan lambung yang perlu segera ditangani dokter.' },
        { medicineId: 'ant-sus', alasan: 'Antasida hanya meredakan gejala; BAB hitam menandakan kemungkinan perdarahan lambung yang perlu segera ditangani dokter.' },
      ],
      pertanyaanKunci: ['tanda-bahaya', 'obat-lain'],
      saranWajib: ['maag/segera-dokter'],
      penjelasan:
        'BAB hitam seperti aspal disertai lemas, setelah seminggu minum antinyeri, mengarah ke perdarahan saluran cerna atas (kemungkinan tukak akibat AINS). Ini tanda bahaya: pasien harus segera dirujuk ke dokter atau IGD, bukan diberi antasida.',
      rujukan: RUJUKAN_SWAMEDIKASI,
      status: DRAF,
    },
  ],
};

const MINTA_AMOKSISILIN: OtcComplaint = {
  id: 'minta-amoksisilin',
  label: 'Minta amoksisilin',
  kind: 'permintaan',
  pembuka: ['Saya mau beli amoksisilin satu strip.'],
  tandaBahaya: 'Demam tinggi, sesak napas, sulit menelan atau membuka mulut, atau ada nanah di tenggorokan?',
  jawabanBawaan: {
    'untuk-siapa': 'Untuk saya sendiri.',
    lama: 'Sakit tenggorokan sejak dua hari.',
    'gejala-lain': 'Tenggorokan sakit untuk menelan, sedikit pilek.',
    'obat-lain': 'Belum minum obat apa-apa.',
    'hamil-menyusui': 'Tidak.',
    'penyakit-lain': 'Tidak ada.',
    alergi: 'Tidak ada alergi obat.',
    'tanda-bahaya': 'Tidak ada. Demamnya tidak tinggi.',
  },
  saran: [
    { id: 'minta-amoksisilin/perlu-resep', teks: 'Amoksisilin adalah antibiotik (obat keras) yang hanya boleh diserahkan dengan resep dokter.' },
    { id: 'minta-amoksisilin/ke-dokter', teks: 'Bila sakit tenggorokan disertai demam tinggi, nanah, atau tidak membaik dalam beberapa hari, periksa ke dokter untuk menentukan perlu tidaknya antibiotik.' },
    { id: 'minta-amoksisilin/resistensi', teks: 'Antibiotik yang dipakai tanpa indikasi yang tepat dapat menimbulkan resistensi bakteri.' },
  ],
  pioPengecoh: [
    { id: 'minta-amoksisilin/keliru-berhenti', teks: 'Antibiotik cukup diminum 2–3 hari, lalu berhenti begitu merasa enak.' },
    { id: 'minta-amoksisilin/keliru-sisa', teks: 'Boleh memakai sisa antibiotik dari resep sebelumnya.' },
    { id: 'minta-amoksisilin/keliru-virus', teks: 'Antibiotik juga ampuh untuk pilek dan flu karena virus.' },
  ],
  varian: [
    {
      id: 'minta-amoksisilin-tenggorokan',
      bobot: 1,
      umur: [18, 50],
      profil: [],
      pembuka: ['Saya mau beli amoksisilin satu strip. Tenggorokan saya sakit, biasanya sembuh pakai itu.'],
      permintaan: { medicineId: 'amox-500', qty: 1 },
      jawaban: { 'gejala-lain': 'Tenggorokan sakit untuk menelan dan sedikit pilek. Tidak ada nanah, demamnya tidak tinggi.' },
      keputusan: 'tolak',
      produkWajib: [],
      produkOpsional: [],
      produkTidakTepat: [{ medicineId: 'amox-500', alasan: 'Amoksisilin obat keras (antibiotik) dan bukan OWA; hanya boleh diserahkan dengan resep dokter.' }],
      pertanyaanKunci: ['gejala-lain'],
      saranWajib: ['minta-amoksisilin/perlu-resep', 'minta-amoksisilin/ke-dokter'],
      penjelasan:
        'Amoksisilin adalah obat keras yang bukan Obat Wajib Apotek, sehingga tidak boleh diserahkan tanpa resep. Sakit tenggorokan dengan pilek umumnya disebabkan virus dan tidak memerlukan antibiotik. Tolak dengan sopan, jelaskan alasannya, dan sarankan ke dokter bila muncul tanda bahaya atau tidak membaik.',
      rujukan: 'Peraturan golongan obat keras & daftar OWA (Kemenkes); ISO Indonesia; DOEN — perlu ditinjau',
      status: DRAF,
    },
  ],
};

const BATUK: OtcComplaint = {
  id: 'batuk',
  label: 'Batuk',
  kind: 'keluhan',
  pembuka: ['Saya batuk-batuk beberapa hari ini, ada obatnya?'],
  tandaBahaya: 'Batuk lebih dari 2 minggu, sesak napas, dahak berdarah, atau demam tinggi?',
  jawabanBawaan: {
    'untuk-siapa': 'Untuk saya sendiri.',
    lama: 'Sudah tiga hari.',
    'gejala-lain': 'Hanya batuk, sedikit pilek.',
    'obat-lain': 'Belum minum obat apa-apa.',
    'hamil-menyusui': 'Tidak.',
    'penyakit-lain': 'Tidak ada.',
    alergi: 'Tidak ada alergi obat.',
    'tanda-bahaya': 'Tidak ada. Tidak sesak dan dahaknya tidak berdarah.',
  },
  saran: [
    { id: 'batuk/minum-hangat', teks: 'Perbanyak minum air hangat dan istirahat yang cukup.' },
    { id: 'batuk/etika', teks: 'Tutup mulut saat batuk dan pakai masker agar tidak menular.' },
  ],
  pioPengecoh: [
    { id: 'batuk/keliru-gabung', teks: 'Supaya cepat sembuh, minum obat pengencer dahak bersama obat penekan batuk.' },
    { id: 'batuk/keliru-antibiotik', teks: 'Batuk berdahak selalu perlu antibiotik.' },
  ],
  varian: [
    {
      id: 'batuk-dewasa',
      bobot: 1,
      umur: [18, 55],
      profil: [],
      jawaban: { 'gejala-lain': 'Batuknya berdahak, dahaknya kental dan susah keluar. Sedikit pilek.' },
      keputusan: 'beri',
      produkWajib: [['gg-100', 'obh-syr']],
      produkOpsional: [],
      produkTidakTepat: [
        { medicineId: 'dmp-syr', alasan: 'Dekstrometorfan adalah penekan batuk untuk batuk kering; pada batuk berdahak justru menahan dahak keluar.' },
      ],
      pertanyaanKunci: ['gejala-lain'],
      saranWajib: ['batuk/minum-hangat'],
      penjelasan:
        'Batuk berdahak tiga hari tanpa tanda bahaya dapat dibantu dengan ekspektoran (gliseril guaiakolat) atau sirup OBH, disertai banyak minum air hangat. Penekan batuk tidak tepat untuk batuk berdahak.',
      rujukan: RUJUKAN_SWAMEDIKASI,
      status: DRAF,
    },
  ],
};

const PILEK: OtcComplaint = {
  id: 'pilek',
  label: 'Pilek/bersin',
  kind: 'keluhan',
  pembuka: ['Saya bersin-bersin dan hidung meler sejak pagi.'],
  tandaBahaya: 'Demam tinggi, nyeri wajah/sinus berat, sesak napas, atau keluhan lebih dari 10 hari?',
  jawabanBawaan: {
    'untuk-siapa': 'Untuk saya sendiri.',
    lama: 'Sejak pagi tadi.',
    'gejala-lain': 'Bersin-bersin dan hidung meler.',
    'obat-lain': 'Belum minum obat apa-apa.',
    'hamil-menyusui': 'Tidak.',
    'penyakit-lain': 'Tidak ada.',
    alergi: 'Tidak ada alergi obat.',
    'tanda-bahaya': 'Tidak ada. Tidak demam dan tidak sesak.',
  },
  saran: [
    { id: 'pilek/hindari-pemicu', teks: 'Hindari pemicu seperti debu dan asap; bersihkan rumah dan pakai masker bila perlu.' },
    { id: 'pilek/istirahat', teks: 'Istirahat cukup dan perbanyak minum air putih.' },
  ],
  pioPengecoh: [
    { id: 'pilek/keliru-antibiotik', teks: 'Pilek perlu antibiotik supaya tidak berlanjut.' },
    { id: 'pilek/keliru-nyetir', teks: 'Obat alergi tidak menimbulkan kantuk, jadi aman diminum sebelum menyetir.' },
  ],
  varian: [
    {
      id: 'pilek-dewasa',
      bobot: 1,
      umur: [18, 55],
      profil: [],
      jawaban: { 'gejala-lain': 'Bersin-bersin, hidung gatal, dan meler bening, terutama kalau kena debu. Tidak demam.' },
      keputusan: 'beri',
      produkWajib: [['ctm-4', 'cet-10']],
      produkOpsional: [],
      pertanyaanKunci: ['gejala-lain'],
      saranWajib: ['pilek/hindari-pemicu'],
      penjelasan:
        'Bersin, hidung gatal, dan ingus bening yang dipicu debu tanpa demam mengarah ke rinitis alergi ringan. Antihistamin (klorfeniramin atau setirizin) dapat diberikan; sampaikan efek kantuk dan cara menghindari pemicu.',
      rujukan: RUJUKAN_SWAMEDIKASI,
      status: DRAF,
    },
  ],
};

const LUKA_RINGAN: OtcComplaint = {
  id: 'luka-ringan',
  label: 'Luka ringan',
  kind: 'keluhan',
  pembuka: ['Lutut saya lecet karena jatuh tadi.'],
  tandaBahaya: 'Luka dalam atau lebar, perdarahan tidak berhenti, akibat gigitan hewan, terkena benda berkarat, atau ada tanda infeksi?',
  jawabanBawaan: {
    'untuk-siapa': 'Untuk saya sendiri.',
    lama: 'Baru tadi.',
    'gejala-lain': 'Hanya perih di bagian yang lecet.',
    'obat-lain': 'Belum diberi apa-apa.',
    'hamil-menyusui': 'Tidak.',
    'penyakit-lain': 'Tidak ada.',
    alergi: 'Tidak ada alergi obat.',
    'tanda-bahaya': 'Tidak ada. Lukanya kecil.',
  },
  saran: [
    { id: 'luka-ringan/bersihkan', teks: 'Bersihkan luka dengan air mengalir dan sabun sebelum diberi antiseptik.' },
    { id: 'luka-ringan/ganti-penutup', teks: 'Ganti penutup luka setiap hari atau bila basah dan kotor.' },
  ],
  pioPengecoh: [
    { id: 'luka-ringan/keliru-pasta-gigi', teks: 'Oleskan pasta gigi pada luka supaya cepat kering.' },
    { id: 'luka-ringan/keliru-tutup-terus', teks: 'Penutup luka tidak perlu diganti sampai luka sembuh.' },
  ],
  varian: [
    {
      id: 'luka-ringan-dewasa',
      bobot: 1,
      umur: [18, 55],
      profil: [],
      jawaban: { 'tanda-bahaya': 'Lukanya kecil dan dangkal, darahnya sudah berhenti, jatuhnya di lantai rumah.' },
      keputusan: 'beri',
      produkWajib: [['pvi-10'], ['plester', 'kasa']],
      produkOpsional: [],
      produkTidakTepat: [
        { medicineId: 'gen-sal', alasan: 'Luka kecil yang bersih tidak memerlukan antibiotik topikal; cukup dibersihkan, diberi antiseptik, dan ditutup.' },
      ],
      pertanyaanKunci: ['tanda-bahaya'],
      saranWajib: ['luka-ringan/bersihkan'],
      penjelasan:
        'Luka lecet kecil yang dangkal dan bersih cukup dibersihkan dengan air mengalir, diberi antiseptik, lalu ditutup dengan plester atau kasa. Tanda bahaya perlu ditanyakan untuk menyaring luka yang perlu ditangani dokter.',
      rujukan: RUJUKAN_SWAMEDIKASI,
      status: DRAF,
    },
  ],
};

const DAYA_TAHAN: OtcComplaint = {
  id: 'daya-tahan',
  label: 'Menjaga daya tahan',
  kind: 'keluhan',
  pembuka: ['Saya ingin menjaga stamina, ada vitamin yang cocok?'],
  tandaBahaya: 'Ada keluhan sakit tertentu, demam, atau berat badan turun drastis?',
  jawabanBawaan: {
    'untuk-siapa': 'Untuk saya sendiri.',
    lama: 'Belakangan ini kerja sering lembur.',
    'gejala-lain': 'Tidak ada keluhan, hanya ingin lebih fit.',
    'obat-lain': 'Tidak sedang minum obat apa-apa.',
    'hamil-menyusui': 'Tidak.',
    'penyakit-lain': 'Tidak ada.',
    alergi: 'Tidak ada alergi obat.',
    'tanda-bahaya': 'Tidak ada. Saya sehat, hanya sering lelah karena lembur.',
  },
  saran: [{ id: 'daya-tahan/gizi', teks: 'Suplemen tidak menggantikan makan bergizi seimbang, tidur cukup, dan olahraga teratur.' }],
  pioPengecoh: [
    { id: 'daya-tahan/keliru-dosis-tinggi', teks: 'Makin tinggi dosis vitamin C, makin kebal tubuh terhadap penyakit.' },
    { id: 'daya-tahan/keliru-ganti-makan', teks: 'Kalau sudah minum vitamin, tidak perlu lagi makan sayur dan buah.' },
  ],
  varian: [
    {
      id: 'daya-tahan-dewasa',
      bobot: 1,
      umur: [18, 55],
      profil: [],
      jawaban: {},
      keputusan: 'beri',
      produkWajib: [['vitc-500', 'vitb-kom']],
      produkOpsional: [],
      produkTidakTepat: [{ medicineId: 'multi-syr', alasan: 'Multivitamin sirup ini ditujukan untuk anak; untuk dewasa lebih tepat sediaan tablet.' }],
      pertanyaanKunci: [],
      saranWajib: ['daya-tahan/gizi'],
      penjelasan:
        'Dewasa sehat yang ingin menjaga stamina dapat diberi suplemen vitamin dosis wajar, dengan penekanan bahwa suplemen tidak menggantikan gizi seimbang, tidur cukup, dan olahraga.',
      rujukan: RUJUKAN,
      status: DRAF,
    },
  ],
};

const GATAL: OtcComplaint = {
  id: 'gatal',
  label: 'Gatal ringan',
  kind: 'keluhan',
  pembuka: ['Kulit saya gatal-gatal kena biang keringat.'],
  tandaBahaya: 'Gatal disertai bengkak di wajah/bibir, sesak napas, ruam yang cepat meluas, bernanah, atau demam?',
  jawabanBawaan: {
    'untuk-siapa': 'Untuk saya sendiri.',
    lama: 'Sejak dua hari ini, cuacanya panas.',
    'gejala-lain': 'Bintik-bintik kecil kemerahan di leher dan punggung.',
    'obat-lain': 'Belum diberi apa-apa.',
    'hamil-menyusui': 'Tidak.',
    'penyakit-lain': 'Tidak ada.',
    alergi: 'Tidak ada alergi obat.',
    'tanda-bahaya': 'Tidak ada.',
  },
  saran: [{ id: 'gatal/pakaian', teks: 'Pakai pakaian longgar yang menyerap keringat, mandi teratur, dan jaga kulit tetap kering.' }],
  pioPengecoh: [
    { id: 'gatal/keliru-garuk', teks: 'Garuk saja sampai puas supaya gatalnya cepat hilang.' },
    { id: 'gatal/keliru-luka', teks: 'Losion boleh dioleskan juga pada luka terbuka bekas garukan.' },
  ],
  varian: [
    {
      id: 'gatal-dewasa',
      bobot: 1,
      umur: [18, 55],
      profil: [],
      jawaban: { 'tanda-bahaya': 'Tidak ada bengkak atau sesak, bintiknya juga tidak bernanah.' },
      keputusan: 'beri',
      produkWajib: [['kal-los']],
      produkOpsional: [],
      produkTidakTepat: [{ medicineId: 'gen-sal', alasan: 'Biang keringat bukan infeksi bakteri, sehingga tidak memerlukan antibiotik topikal.' }],
      pertanyaanKunci: ['tanda-bahaya'],
      saranWajib: ['gatal/pakaian'],
      penjelasan:
        'Biang keringat (miliaria) ringan tanpa tanda bahaya dapat diredakan dengan losion kalamin disertai menjaga kulit tetap kering dan sejuk.',
      rujukan: RUJUKAN_SWAMEDIKASI,
      status: DRAF,
    },
  ],
};

export const OTC_COMPLAINTS: OtcComplaint[] = [SAKIT_KEPALA, DEMAM, MAAG, BATUK, PILEK, LUKA_RINGAN, DAYA_TAHAN, GATAL, MINTA_AMOKSISILIN];

/**
 * Varian bawaan tiap keluhan (varian pertama). Dipakai migrasi simpanan 1→2 dan pasien skenario.
 * Untuk 8 keluhan lama hasilnya `<id>-dewasa`.
 */
export const DEFAULT_VARIANT: Record<string, string> = Object.fromEntries(OTC_COMPLAINTS.map((c) => [c.id, c.varian[0].id]));
