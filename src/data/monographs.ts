import type { CaseProfileTag, ContentStatus } from '@/domain/types';

/**
 * Monografi obat untuk buku referensi dan evaluasi kasus.
 * SELURUH isi berstatus DRAF (`draf-tinjau`) dan wajib ditinjau sebelum dianggap benar.
 * Isinya ringkas dan sengaja konservatif; bukan pengganti ISO/MIMS/DOEN atau label produk.
 */
export interface PioPoint {
  /** `<medicineId>:<slug>`, unik secara global; dipakai sebagai pilihan konseling. */
  id: string;
  teks: string;
  /** Poin yang wajib disampaikan saat penyerahan. */
  wajib: boolean;
}

export interface Monograph {
  medicineId: string;
  indikasi: string;
  dosis: { dewasa: string; anak?: string };
  kontraindikasi: string[];
  perhatian: string[];
  efekSamping: string[];
  interaksi: string[];
  pio: PioPoint[];
  penyimpanan: string;
  /** Profil pasien yang sebaiknya tidak diberi produk ini (untuk penilaian & penjelasan kasus). */
  hindari: CaseProfileTag[];
  rujukan: string;
  status: ContentStatus;
}

export const CASE_TAG_LABELS: Record<CaseProfileTag, string> = {
  hamil: 'Hamil',
  menyusui: 'Menyusui',
  'bayi<2': 'Bayi/anak < 2 tahun',
  'anak<6': 'Anak < 6 tahun',
  'anak<12': 'Anak < 12 tahun',
  lansia: 'Lansia',
  'tukak-lambung': 'Tukak/perdarahan lambung',
  hipertensi: 'Hipertensi',
  antikoagulan: 'Memakai antikoagulan',
  asma: 'Asma',
  'gangguan-hati': 'Gangguan hati',
  'gangguan-ginjal': 'Gangguan ginjal',
  diabetes: 'Diabetes',
  'alergi-nsaid': 'Alergi aspirin/AINS',
  'alergi-penisilin': 'Alergi penisilin',
  pengemudi: 'Mengemudi/mengoperasikan mesin',
};

type Draft = Omit<Monograph, 'medicineId' | 'status' | 'pio' | 'rujukan' | 'penyimpanan'> & {
  /** Poin PIO sebagai [slug, teks, wajib]. */
  pio: [string, string, boolean][];
  rujukan?: string;
  penyimpanan?: string;
};

const RUJUKAN_UMUM = 'ISO Indonesia; MIMS Indonesia; DOEN — perlu ditinjau';
const SIMPAN_UMUM = 'Simpan di bawah 30 °C, di tempat kering, terlindung dari cahaya, dan jauh dari jangkauan anak.';

/** Kelompok AINS (ibuprofen, asam mefenamat). */
const AINS_HINDARI: CaseProfileTag[] = ['tukak-lambung', 'alergi-nsaid', 'antikoagulan', 'hamil', 'asma', 'gangguan-ginjal', 'gangguan-hati'];
const AINS_KONTRAINDIKASI = [
  'Alergi terhadap obat ini, aspirin, atau AINS lain (termasuk asma, urtikaria, atau rinitis yang dipicu AINS).',
  'Tukak atau perdarahan saluran cerna aktif, atau riwayat berulang.',
  'Gangguan hati, ginjal, atau gagal jantung berat.',
  'Kehamilan trimester ketiga.',
];
const AINS_EFEK = ['Nyeri ulu hati, mual, gangguan pencernaan.', 'Perdarahan atau tukak saluran cerna (jarang, risiko naik pada lansia dan dosis tinggi).', 'Reaksi alergi kulit atau sesak napas.', 'Retensi cairan; gangguan fungsi ginjal.'];
const AINS_INTERAKSI = [
  'Antikoagulan (mis. warfarin) dan antiplatelet: risiko perdarahan meningkat.',
  'Aspirin atau AINS lain dan kortikosteroid: risiko tukak lambung meningkat.',
  'Antihipertensi (ACE-inhibitor, ARB, diuretik): efek penurun tekanan darah berkurang, risiko gangguan ginjal.',
];

const DRAFTS: Record<string, Draft> = {
  'pct-500': {
    indikasi: 'Meredakan nyeri ringan sampai sedang (sakit kepala, sakit gigi, nyeri otot) dan menurunkan demam.',
    dosis: {
      dewasa: '500–1.000 mg (1–2 tablet) tiap 4–6 jam bila perlu; maksimal 4.000 mg (8 tablet) per hari.',
      anak: '6–12 tahun: 250–500 mg (½–1 tablet) tiap 4–6 jam bila perlu, maksimal 4 kali sehari. Anak lebih kecil sebaiknya memakai sediaan sirup.',
    },
    kontraindikasi: ['Alergi terhadap parasetamol.', 'Gangguan fungsi hati berat.'],
    perhatian: [
      'Gangguan hati atau ginjal dan peminum alkohol: risiko kerusakan hati lebih tinggi; sebaiknya konsultasi dokter.',
      'Banyak obat flu dan batuk kombinasi juga mengandung parasetamol; hitung total dosis.',
      'Dapat dipakai pada kehamilan dan menyusui dalam dosis anjuran dan jangka pendek.',
    ],
    efekSamping: ['Jarang pada dosis anjuran; dapat terjadi reaksi alergi kulit.', 'Kerusakan hati berat bila melebihi dosis maksimal.'],
    interaksi: ['Alkohol: meningkatkan risiko kerusakan hati.', 'Warfarin: pemakaian parasetamol rutin jangka panjang dapat memperkuat efek antikoagulan.', 'Produk lain yang mengandung parasetamol: risiko dosis berlebih.'],
    pio: [
      ['dosis', 'Minum 1–2 tablet tiap 4–6 jam bila perlu; jangan lebih dari 8 tablet dalam sehari.', true],
      ['produk-lain', 'Jangan diminum bersama obat lain yang juga mengandung parasetamol (mis. obat flu kombinasi).', true],
      ['ke-dokter', 'Bila demam tidak turun dalam 3 hari atau nyeri tidak membaik, segera periksa ke dokter.', true],
      ['alkohol', 'Hindari minuman beralkohol selama memakai obat ini.', false],
      ['makan', 'Boleh diminum sebelum atau sesudah makan.', false],
    ],
    hindari: ['gangguan-hati'],
  },
  'pct-syr': {
    indikasi: 'Menurunkan demam dan meredakan nyeri ringan pada anak.',
    dosis: {
      dewasa: 'Sediaan ditujukan untuk anak; dewasa lebih tepat memakai tablet 500 mg.',
      anak: '10–15 mg/kg BB per kali, tiap 4–6 jam bila perlu, maksimal 4 kali sehari. Pakai sendok takar dan ikuti tabel dosis menurut umur/berat badan pada kemasan.',
    },
    kontraindikasi: ['Alergi terhadap parasetamol.', 'Gangguan fungsi hati berat.'],
    perhatian: [
      'Bayi di bawah 3 bulan yang demam harus diperiksa dokter, bukan diobati sendiri.',
      'Pastikan anak tidak sedang memakai produk lain yang mengandung parasetamol.',
      'Gangguan hati atau ginjal: konsultasi dokter.',
    ],
    efekSamping: ['Jarang pada dosis anjuran; dapat terjadi reaksi alergi kulit.', 'Kerusakan hati bila melebihi dosis maksimal.'],
    interaksi: ['Produk lain yang mengandung parasetamol: risiko dosis berlebih.'],
    pio: [
      ['sendok-takar', 'Gunakan sendok takar yang tersedia di kemasan, bukan sendok makan atau sendok teh rumah tangga.', true],
      ['dosis', 'Berikan sesuai umur/berat badan anak tiap 4–6 jam bila perlu; tidak lebih dari 4 kali sehari.', true],
      ['ke-dokter', 'Bila demam lebih dari 3 hari, anak tampak lemas, kejang, atau bayi di bawah 3 bulan demam, segera bawa ke dokter.', true],
      ['tutup', 'Tutup botol rapat setelah dipakai; perhatikan batas penggunaan setelah dibuka sesuai kemasan.', false],
    ],
    hindari: ['gangguan-hati'],
  },
  'ibu-200': {
    indikasi: 'Meredakan nyeri ringan sampai sedang (sakit kepala, nyeri haid, sakit gigi, nyeri otot) dan menurunkan demam.',
    dosis: {
      dewasa: '200–400 mg (1–2 tablet) tiap 4–6 jam bila perlu; maksimal 1.200 mg (6 tablet) per hari untuk swamedikasi.',
      anak: 'Anak di bawah 12 tahun sebaiknya memakai sediaan sirup sesuai berat badan (5–10 mg/kg BB per kali, tiap 6–8 jam); tidak untuk bayi di bawah 6 bulan.',
    },
    kontraindikasi: AINS_KONTRAINDIKASI,
    perhatian: [
      'Riwayat maag/tukak lambung, asma, hipertensi, gangguan jantung, ginjal, atau hati.',
      'Lansia lebih rentan mengalami efek samping lambung dan ginjal.',
      'Hindari pada kehamilan, terutama trimester ketiga; parasetamol lebih aman.',
    ],
    efekSamping: AINS_EFEK,
    interaksi: AINS_INTERAKSI,
    pio: [
      ['sesudah-makan', 'Minum sesudah makan untuk mengurangi rasa perih di lambung.', true],
      ['dosis', 'Minum 1–2 tablet tiap 4–6 jam bila perlu; jangan lebih dari 6 tablet sehari.', true],
      ['berhenti', 'Hentikan dan segera ke dokter bila muncul nyeri lambung hebat, muntah darah, BAB hitam, ruam, atau sesak napas.', true],
      ['ke-dokter', 'Bila nyeri tidak membaik dalam beberapa hari atau demam lebih dari 3 hari, periksa ke dokter.', false],
      ['ains-lain', 'Jangan diminum bersama obat antinyeri golongan AINS lain (mis. asam mefenamat, aspirin).', false],
    ],
    hindari: AINS_HINDARI,
  },
  'ibu-400': {
    indikasi: 'Meredakan nyeri ringan sampai sedang (nyeri haid, sakit gigi, nyeri otot dan sendi) dan menurunkan demam.',
    dosis: {
      dewasa: '400 mg (1 tablet) tiap 6–8 jam bila perlu; maksimal 1.200 mg (3 tablet) per hari untuk swamedikasi.',
      anak: 'Tidak dianjurkan untuk anak di bawah 12 tahun; pakai sediaan anak sesuai berat badan.',
    },
    kontraindikasi: AINS_KONTRAINDIKASI,
    perhatian: [
      'Obat keras yang termasuk OWA: diserahkan apoteker tanpa resep maksimal 10 tablet, disertai pencatatan dan informasi obat.',
      'Riwayat maag/tukak lambung, asma, hipertensi, gangguan jantung, ginjal, atau hati.',
      'Lansia lebih rentan mengalami efek samping lambung dan ginjal.',
      'Hindari pada kehamilan, terutama trimester ketiga.',
    ],
    efekSamping: AINS_EFEK,
    interaksi: AINS_INTERAKSI,
    pio: [
      ['sesudah-makan', 'Minum sesudah makan untuk mengurangi rasa perih di lambung.', true],
      ['dosis', 'Minum 1 tablet tiap 6–8 jam bila perlu; jangan lebih dari 3 tablet sehari.', true],
      ['berhenti', 'Hentikan dan segera ke dokter bila muncul nyeri lambung hebat, muntah darah, BAB hitam, ruam, atau sesak napas.', true],
      ['ke-dokter', 'Bila nyeri tidak membaik dalam beberapa hari, periksa ke dokter.', false],
      ['ains-lain', 'Jangan diminum bersama obat antinyeri golongan AINS lain.', false],
    ],
    hindari: AINS_HINDARI,
  },
  'mef-500': {
    indikasi: 'Meredakan nyeri ringan sampai sedang, misalnya nyeri haid (dismenore), sakit gigi, dan nyeri otot.',
    dosis: {
      dewasa: 'Awal 500 mg, lalu 500 mg tiap 8 jam bila perlu, sesudah makan. Pemakaian tanpa resep dibatasi beberapa hari saja.',
      anak: 'Tidak dianjurkan untuk anak di bawah 14 tahun tanpa saran dokter.',
    },
    kontraindikasi: [...AINS_KONTRAINDIKASI, 'Penyakit radang usus.'],
    perhatian: [
      'Obat keras yang termasuk OWA: diserahkan apoteker tanpa resep dalam jumlah terbatas, disertai pencatatan dan informasi obat.',
      'Riwayat maag/tukak lambung, asma, gangguan ginjal atau hati, lansia.',
      'Hentikan bila timbul diare atau ruam kulit.',
    ],
    efekSamping: [...AINS_EFEK, 'Diare.'],
    interaksi: AINS_INTERAKSI,
    pio: [
      ['sesudah-makan', 'Minum sesudah makan.', true],
      ['dosis', 'Minum 1 kaplet tiap 8 jam bila perlu; jangan lebih dari 3 kaplet sehari.', true],
      ['berhenti', 'Hentikan dan segera ke dokter bila muncul diare, ruam, nyeri lambung hebat, BAB hitam, atau sesak napas.', true],
      ['singkat', 'Pakai hanya bila perlu dan dalam waktu singkat; bila nyeri haid sangat berat atau terus berulang, periksa ke dokter.', false],
    ],
    hindari: [...AINS_HINDARI, 'anak<12', 'anak<6', 'bayi<2'],
  },
  'ant-tab': {
    indikasi: 'Meredakan gejala kelebihan asam lambung: perih/nyeri ulu hati, kembung, mual, rasa panas di dada.',
    dosis: {
      dewasa: '1–2 tablet dikunyah, 3–4 kali sehari; umumnya di antara waktu makan dan menjelang tidur, atau saat gejala muncul.',
      anak: '6–12 tahun: ½–1 tablet dikunyah 3–4 kali sehari. Di bawah 6 tahun atas saran dokter.',
    },
    kontraindikasi: ['Gangguan ginjal berat.', 'Hipofosfatemia.'],
    perhatian: ['Gangguan ginjal: aluminium dan magnesium dapat menumpuk.', 'Jangan dipakai terus-menerus lebih dari 2 minggu tanpa saran dokter.'],
    efekSamping: ['Sembelit (aluminium) atau diare (magnesium).'],
    interaksi: ['Mengurangi penyerapan banyak obat (mis. tetrasiklin, kuinolon, sediaan besi, digoksin); beri jarak sekitar 2 jam.'],
    pio: [
      ['kunyah', 'Kunyah tablet sampai halus sebelum ditelan.', true],
      ['jarak-obat', 'Beri jarak sekitar 2 jam dengan obat lain karena antasida dapat mengganggu penyerapannya.', true],
      ['ke-dokter', 'Bila keluhan tidak membaik dalam 2 minggu, atau ada muntah darah, BAB hitam, berat badan turun, atau sulit menelan, segera ke dokter.', true],
      ['pola-makan', 'Makan teratur dalam porsi kecil; kurangi makanan pedas, asam, berlemak, kopi, dan rokok.', false],
    ],
    hindari: ['gangguan-ginjal', 'bayi<2'],
  },
  'ant-sus': {
    indikasi: 'Meredakan gejala kelebihan asam lambung: perih/nyeri ulu hati, kembung, mual, rasa panas di dada.',
    dosis: {
      dewasa: '1–2 sendok takar (5–10 mL) 3–4 kali sehari; umumnya di antara waktu makan dan menjelang tidur, atau saat gejala muncul.',
      anak: '6–12 tahun: ½–1 sendok takar (2,5–5 mL) 3–4 kali sehari. Di bawah 6 tahun atas saran dokter.',
    },
    kontraindikasi: ['Gangguan ginjal berat.', 'Hipofosfatemia.'],
    perhatian: ['Gangguan ginjal: aluminium dan magnesium dapat menumpuk.', 'Jangan dipakai terus-menerus lebih dari 2 minggu tanpa saran dokter.'],
    efekSamping: ['Sembelit (aluminium) atau diare (magnesium).'],
    interaksi: ['Mengurangi penyerapan banyak obat (mis. tetrasiklin, kuinolon, sediaan besi, digoksin); beri jarak sekitar 2 jam.'],
    pio: [
      ['kocok', 'Kocok botol dahulu sebelum dipakai.', true],
      ['jarak-obat', 'Beri jarak sekitar 2 jam dengan obat lain karena antasida dapat mengganggu penyerapannya.', true],
      ['ke-dokter', 'Bila keluhan tidak membaik dalam 2 minggu, atau ada muntah darah, BAB hitam, berat badan turun, atau sulit menelan, segera ke dokter.', true],
      ['sendok-takar', 'Gunakan sendok takar yang tersedia.', false],
    ],
    hindari: ['gangguan-ginjal', 'bayi<2'],
  },
  'ome-20': {
    indikasi: 'Tukak lambung dan duodenum, refluks gastroesofageal (GERD), dan dispepsia terkait asam, sesuai diagnosis dokter.',
    dosis: { dewasa: '20 mg sekali sehari sebelum makan pagi; lama terapi dan dosis sesuai resep dokter.' },
    kontraindikasi: ['Alergi terhadap omeprazol atau PPI lain.'],
    perhatian: [
      'Gejala alarm (muntah darah, BAB hitam, berat badan turun, sulit menelan) perlu pemeriksaan dokter.',
      'Pemakaian jangka panjang: risiko kekurangan magnesium dan vitamin B12, serta patah tulang.',
    ],
    efekSamping: ['Sakit kepala, diare, mual, nyeri perut, kembung.'],
    interaksi: ['Klopidogrel: efek antiplatelet dapat berkurang.', 'Mengurangi penyerapan ketokonazol, itrakonazol, dan sediaan besi.'],
    pio: [
      ['sebelum-makan', 'Minum 30–60 menit sebelum makan pagi.', true],
      ['telan-utuh', 'Telan kapsul utuh; jangan dikunyah atau dibuka.', true],
      ['sesuai-resep', 'Minum sesuai lama terapi dari dokter; jangan menambah dosis sendiri.', false],
    ],
    hindari: [],
  },
  'vitc-500': {
    indikasi: 'Suplemen untuk membantu memenuhi kebutuhan vitamin C.',
    dosis: { dewasa: '1 tablet (500 mg) sehari.', anak: 'Tablet 500 mg tidak ditujukan untuk anak; pakai sediaan anak.' },
    kontraindikasi: ['Riwayat batu ginjal oksalat (dosis tinggi).'],
    perhatian: ['Dosis tinggi jangka panjang dapat meningkatkan risiko batu ginjal dan gangguan lambung.', 'Suplemen tidak menggantikan makanan bergizi seimbang.'],
    efekSamping: ['Rasa tidak nyaman di lambung, diare pada dosis tinggi.'],
    interaksi: ['Meningkatkan penyerapan zat besi.'],
    pio: [
      ['dosis', 'Cukup 1 tablet sehari; dosis lebih tinggi tidak memberi manfaat tambahan.', true],
      ['sesudah-makan', 'Minum sesudah makan bila lambung sensitif.', false],
    ],
    hindari: [],
  },
  'vitb-kom': {
    indikasi: 'Suplemen untuk membantu memenuhi kebutuhan vitamin B.',
    dosis: { dewasa: '1 tablet sehari.', anak: 'Sesuai petunjuk kemasan atau saran tenaga kesehatan.' },
    kontraindikasi: ['Alergi terhadap salah satu komponen.'],
    perhatian: ['Suplemen tidak menggantikan makanan bergizi seimbang.'],
    efekSamping: ['Urine berwarna kuning terang (normal, karena vitamin B2).', 'Jarang: gangguan pencernaan ringan.'],
    interaksi: ['Vitamin B6 dosis tinggi dapat mengurangi efek levodopa.'],
    pio: [
      ['dosis', 'Minum 1 tablet sehari sesudah makan.', true],
      ['urine', 'Urine bisa berwarna kuning terang; ini normal dan tidak berbahaya.', false],
    ],
    hindari: [],
  },
  'multi-syr': {
    indikasi: 'Suplemen untuk membantu memenuhi kebutuhan vitamin anak.',
    dosis: { dewasa: 'Sediaan ditujukan untuk anak.', anak: 'Sesuai tabel umur pada kemasan, umumnya 1 sendok takar (5 mL) sehari.' },
    kontraindikasi: ['Alergi terhadap salah satu komponen.'],
    perhatian: ['Jangan melebihi dosis: vitamin A dan D berlebih dapat menimbulkan keracunan.', 'Suplemen tidak menggantikan makanan bergizi seimbang.'],
    efekSamping: ['Jarang: mual atau gangguan pencernaan ringan.'],
    interaksi: ['Hindari pemakaian bersama suplemen lain yang mengandung vitamin A/D tanpa saran tenaga kesehatan.'],
    pio: [
      ['dosis', 'Berikan sesuai dosis untuk umur anak dengan sendok takar; jangan melebihi dosis.', true],
      ['jauhkan', 'Simpan jauh dari jangkauan anak agar tidak diminum berlebihan.', false],
    ],
    hindari: [],
  },
  'fe-fol': {
    indikasi: 'Mencegah dan membantu mengatasi anemia kekurangan zat besi dan asam folat, termasuk pada ibu hamil dan remaja putri.',
    dosis: { dewasa: '1 tablet sehari (ibu hamil: 1 tablet sehari selama kehamilan, sesuai program tablet tambah darah).', anak: 'Sesuai saran tenaga kesehatan.' },
    kontraindikasi: ['Anemia yang bukan karena kekurangan zat besi (mis. talasemia) dan kelebihan zat besi (hemokromatosis).'],
    perhatian: ['Riwayat tukak lambung: dapat mengiritasi lambung.', 'Keracunan zat besi berbahaya bagi anak kecil.'],
    efekSamping: ['Mual, nyeri ulu hati, sembelit atau diare.', 'Tinja berwarna hitam (normal).'],
    interaksi: ['Antasida, teh, kopi, dan susu mengurangi penyerapan zat besi.', 'Zat besi mengurangi penyerapan tetrasiklin, kuinolon, dan levotiroksin; beri jarak 2 jam.'],
    pio: [
      ['tinja-hitam', 'Tinja dapat berwarna hitam selama minum obat ini; ini normal.', true],
      ['hindari-teh', 'Jangan diminum bersama teh, kopi, atau susu; beri jarak 1–2 jam. Minum dengan air putih atau air jeruk.', true],
      ['mual', 'Bila mual, minum sesudah makan atau menjelang tidur malam.', false],
      ['jauhkan', 'Simpan jauh dari jangkauan anak; tertelan banyak berbahaya bagi anak.', false],
    ],
    hindari: [],
  },
  'gg-100': {
    indikasi: 'Ekspektoran untuk membantu mengencerkan dahak pada batuk berdahak.',
    dosis: {
      dewasa: '1–2 tablet (100–200 mg) 3–4 kali sehari.',
      anak: '6–12 tahun: ½–1 tablet 3–4 kali sehari; 2–6 tahun: ½ tablet 3–4 kali sehari. Di bawah 2 tahun atas saran dokter.',
    },
    kontraindikasi: ['Alergi terhadap gliseril guaiakolat.'],
    perhatian: ['Bukan untuk batuk kering.', 'Batuk yang lama atau disertai demam tinggi, sesak, atau darah perlu pemeriksaan dokter.'],
    efekSamping: ['Jarang: mual, muntah, pusing.'],
    interaksi: ['Tidak dianjurkan dipakai bersama penekan batuk (antitusif) karena dahak justru tertahan.'],
    pio: [
      ['banyak-minum', 'Perbanyak minum air putih agar dahak lebih encer.', true],
      ['ke-dokter', 'Bila batuk lebih dari 2 minggu, atau disertai demam tinggi, sesak napas, atau dahak berdarah, segera ke dokter.', true],
      ['berdahak', 'Obat ini untuk batuk berdahak, bukan batuk kering.', false],
    ],
    hindari: ['bayi<2'],
  },
  'obh-syr': {
    indikasi: 'Meredakan batuk (terutama batuk berdahak ringan).',
    dosis: { dewasa: '1 sendok makan (15 mL) 3–4 kali sehari.', anak: '6–12 tahun: 1 sendok takar (5 mL) 3–4 kali sehari; di bawah 6 tahun atas saran dokter.' },
    kontraindikasi: ['Alergi terhadap salah satu komponen.', 'Gangguan hati atau ginjal berat (amonium klorida).'],
    perhatian: ['Mengandung gula; perhatikan pada penderita diabetes.', 'Akar manis (succus liquiritiae) dalam jumlah besar dapat menaikkan tekanan darah.', 'Batuk lama perlu pemeriksaan dokter.'],
    efekSamping: ['Mual atau gangguan pencernaan ringan.'],
    interaksi: ['Belum ada interaksi bermakna yang umum dilaporkan pada dosis anjuran; tetap tanyakan obat lain yang dipakai.'],
    pio: [
      ['dosis', 'Minum 1 sendok makan 3–4 kali sehari dengan takaran yang tepat.', true],
      ['ke-dokter', 'Bila batuk lebih dari 2 minggu, atau disertai demam tinggi, sesak napas, atau dahak berdarah, segera ke dokter.', true],
      ['kocok', 'Kocok dahulu dan tutup botol rapat setelah dipakai.', false],
    ],
    hindari: ['bayi<2', 'gangguan-hati', 'gangguan-ginjal'],
  },
  'dmp-syr': {
    indikasi: 'Meredakan batuk kering (tidak berdahak) yang mengganggu.',
    dosis: {
      dewasa: 'Dewasa dan anak > 12 tahun: 10 mL (2 sendok takar) 3 kali sehari; ikuti dosis pada kemasan.',
      anak: '6–12 tahun: 5 mL (1 sendok takar) 3 kali sehari. Tidak dianjurkan untuk anak di bawah 6 tahun tanpa saran dokter.',
    },
    kontraindikasi: [
      'Sedang atau dalam 2 minggu terakhir memakai antidepresan golongan MAOI.',
      'Batuk berdahak, batuk pada asma atau PPOK.',
      'Glaukoma sudut sempit dan pembesaran prostat (difenhidramin).',
    ],
    perhatian: [
      'Termasuk obat-obat tertentu (OOT) yang sering disalahgunakan: serahkan dalam jumlah wajar dan waspadai pembelian berulang.',
      'Menimbulkan kantuk; tidak dianjurkan bagi pengemudi atau operator mesin.',
      'Lansia lebih rentan terhadap kantuk, bingung, dan efek antikolinergik.',
      'Ibu hamil dan menyusui sebaiknya konsultasi dokter.',
    ],
    efekSamping: ['Kantuk, pusing.', 'Mulut kering, penglihatan kabur, sulit buang air kecil.', 'Mual.'],
    interaksi: [
      'MAOI dan antidepresan serotonergik (mis. SSRI): risiko sindrom serotonin.',
      'Alkohol, obat tidur, dan antihistamin lain: kantuk bertambah berat.',
    ],
    pio: [
      ['kantuk', 'Obat ini menyebabkan kantuk; jangan mengemudi atau mengoperasikan mesin setelah meminumnya.', true],
      ['dosis', 'Minum sesuai dosis dengan sendok takar; jangan melebihi dosis.', true],
      ['batuk-kering', 'Hanya untuk batuk kering; bila batuk berdahak, obat ini tidak tepat.', true],
      ['ke-dokter', 'Bila batuk lebih dari 1 minggu, atau disertai demam tinggi atau sesak napas, segera ke dokter.', false],
      ['alkohol', 'Hindari alkohol dan obat penenang selama memakai obat ini.', false],
    ],
    hindari: ['pengemudi', 'lansia', 'menyusui', 'hamil', 'asma', 'bayi<2', 'anak<6'],
  },
  'ctm-4': {
    indikasi: 'Meredakan gejala alergi: bersin, hidung berair, mata gatal berair, gatal-gatal/biduran.',
    dosis: {
      dewasa: '1 tablet (4 mg) 3–4 kali sehari; maksimal 24 mg per hari.',
      anak: '6–12 tahun: ½ tablet (2 mg) 3–4 kali sehari, maksimal 12 mg per hari. Di bawah 6 tahun atas saran dokter.',
    },
    kontraindikasi: ['Bayi baru lahir dan prematur.', 'Ibu menyusui.', 'Glaukoma sudut sempit, pembesaran prostat, retensi urin.'],
    perhatian: [
      'Menimbulkan kantuk; tidak dianjurkan bagi pengemudi atau operator mesin.',
      'Lansia lebih rentan terhadap kantuk, bingung, dan efek antikolinergik.',
      'Epilepsi, asma, gangguan hati.',
    ],
    efekSamping: ['Kantuk, pusing.', 'Mulut kering, penglihatan kabur, sulit buang air kecil, sembelit.'],
    interaksi: ['Alkohol, obat tidur, dan obat penenang: kantuk bertambah berat.', 'MAOI: efek antikolinergik meningkat.'],
    pio: [
      ['kantuk', 'Obat ini menyebabkan kantuk; jangan mengemudi atau mengoperasikan mesin setelah meminumnya.', true],
      ['dosis', 'Minum 1 tablet 3–4 kali sehari; jangan lebih dari 6 tablet sehari.', true],
      ['alkohol', 'Hindari alkohol dan obat penenang selama memakai obat ini.', false],
      ['ke-dokter', 'Bila muncul bengkak di wajah/bibir atau sesak napas, segera ke fasilitas kesehatan.', false],
    ],
    hindari: ['pengemudi', 'lansia', 'menyusui', 'bayi<2'],
  },
  'cet-10': {
    indikasi: 'Meredakan gejala rinitis alergi (bersin, hidung gatal dan berair) dan biduran (urtikaria).',
    dosis: {
      dewasa: 'Dewasa dan anak ≥ 12 tahun: 10 mg (1 tablet) sekali sehari.',
      anak: '6–12 tahun: 5 mg (½ tablet) 2 kali sehari atau 10 mg sekali sehari. 2–6 tahun memakai sediaan sirup.',
    },
    kontraindikasi: ['Alergi terhadap setirizin atau hidroksizin.', 'Gangguan ginjal berat.'],
    perhatian: [
      'Obat keras yang termasuk OWA: diserahkan apoteker tanpa resep maksimal 10 tablet.',
      'Kantuk lebih ringan dibanding CTM, tetapi tetap dapat terjadi pada sebagian orang.',
      'Gangguan ginjal: dosis perlu disesuaikan.',
      'Ibu hamil dan menyusui sebaiknya konsultasi dokter.',
    ],
    efekSamping: ['Kantuk ringan, lelah, sakit kepala, mulut kering.'],
    interaksi: ['Alkohol dan obat penenang: kantuk dapat bertambah.'],
    pio: [
      ['sekali-sehari', 'Minum 1 tablet sekali sehari, sebaiknya malam hari.', true],
      ['kantuk', 'Pada sebagian orang dapat menimbulkan kantuk; hati-hati saat mengemudi.', true],
      ['alkohol', 'Hindari alkohol selama memakai obat ini.', false],
      ['ke-dokter', 'Bila keluhan tidak membaik dalam beberapa hari, atau muncul bengkak di wajah/bibir atau sesak napas, segera ke dokter.', false],
    ],
    hindari: ['bayi<2'],
  },
  'pvi-10': {
    indikasi: 'Antiseptik untuk mencegah infeksi pada luka ringan (lecet, luka iris kecil).',
    dosis: { dewasa: 'Oleskan tipis pada luka yang sudah dibersihkan, 1–3 kali sehari.', anak: 'Sama dengan dewasa; hindari pemakaian luas pada bayi baru lahir.' },
    kontraindikasi: ['Alergi iodium.', 'Gangguan tiroid.', 'Pemakaian pada luka luas atau bersama terapi iodium radioaktif.'],
    perhatian: ['Pemakaian luas atau lama pada ibu hamil, menyusui, dan bayi baru lahir dapat memengaruhi fungsi tiroid.', 'Gangguan ginjal bila dipakai pada area luas.'],
    efekSamping: ['Iritasi atau reaksi alergi kulit.'],
    interaksi: ['Jangan dicampur dengan antiseptik lain (mis. hidrogen peroksida) pada luka yang sama.'],
    pio: [
      ['luar', 'Hanya untuk pemakaian luar; jangan ditelan.', true],
      ['bersihkan', 'Bersihkan luka dengan air mengalir dahulu, lalu oleskan tipis.', true],
      ['ke-dokter', 'Bila luka dalam, luas, akibat gigitan hewan, atau bernanah/bengkak/demam, segera ke dokter.', true],
      ['noda', 'Dapat menimbulkan noda cokelat pada kain.', false],
    ],
    hindari: [],
  },
  'kal-los': {
    indikasi: 'Meredakan gatal ringan pada kulit, misalnya biang keringat, gigitan serangga, dan iritasi ringan.',
    dosis: { dewasa: 'Oleskan pada kulit yang gatal 2–3 kali sehari atau bila perlu.', anak: 'Sama dengan dewasa.' },
    kontraindikasi: ['Alergi terhadap salah satu komponen.'],
    perhatian: ['Jangan dioleskan pada luka terbuka, mata, atau selaput lendir.'],
    efekSamping: ['Kulit terasa kering; jarang iritasi.'],
    interaksi: ['Tidak ada interaksi bermakna yang umum diketahui.'],
    pio: [
      ['kocok', 'Kocok botol dahulu sebelum dipakai.', true],
      ['luar', 'Hanya untuk kulit; hindari mata, mulut, dan luka terbuka.', true],
      ['ke-dokter', 'Bila ruam meluas, bernanah, disertai demam, atau tidak membaik dalam beberapa hari, periksa ke dokter.', false],
    ],
    hindari: [],
  },
  'gen-sal': {
    indikasi: 'Infeksi bakteri ringan pada kulit (mis. impetigo, luka kecil yang terinfeksi).',
    dosis: { dewasa: 'Oleskan tipis pada area yang terinfeksi 3–4 kali sehari.', anak: 'Sama dengan dewasa, pada area kecil.' },
    kontraindikasi: ['Alergi terhadap gentamisin atau aminoglikosida lain.'],
    perhatian: [
      'Obat keras yang termasuk OWA: diserahkan apoteker tanpa resep maksimal 1 tube.',
      'Jangan dipakai pada luka luas atau dalam jangka panjang (penyerapan ke tubuh, resistensi bakteri, infeksi jamur).',
      'Salep kulit; bukan untuk mata.',
    ],
    efekSamping: ['Iritasi, gatal, atau kemerahan setempat.'],
    interaksi: ['Tidak bermakna pada pemakaian di area kecil.'],
    pio: [
      ['oles-tipis', 'Bersihkan dan keringkan kulit, oleskan tipis, lalu cuci tangan.', true],
      ['ke-dokter', 'Bila tidak membaik dalam sekitar 1 minggu atau infeksi meluas, segera ke dokter.', true],
      ['bukan-mata', 'Jangan dipakai pada mata.', false],
      ['teratur', 'Pakai teratur sesuai anjuran; jangan dipakai bergantian dengan orang lain.', false],
    ],
    hindari: [],
  },
  oralit: {
    indikasi: 'Mencegah dan mengatasi kekurangan cairan (dehidrasi) akibat diare atau muntah.',
    dosis: {
      dewasa: '1 sachet dilarutkan dalam 200 mL air matang. Dewasa: sekitar 300–400 mL setiap kali buang air besar cair.',
      anak: 'Setiap kali BAB cair: < 1 tahun 50–100 mL; 1–4 tahun 100–200 mL; ≥ 5 tahun 200–300 mL. Berikan sedikit-sedikit tetapi sering.',
    },
    kontraindikasi: ['Muntah terus-menerus yang tidak bisa minum, dehidrasi berat, atau gagal ginjal (perlu penanganan di fasilitas kesehatan).'],
    perhatian: ['Anak dengan diare juga dianjurkan mendapat zinc sesuai saran tenaga kesehatan.', 'Lanjutkan makan dan ASI seperti biasa.'],
    efekSamping: ['Jarang: muntah bila diminum terlalu cepat.'],
    interaksi: ['Tidak ada interaksi bermakna yang umum diketahui.'],
    pio: [
      ['cara-larut', 'Larutkan 1 sachet dalam 200 mL (1 gelas) air matang; jangan dengan teh, susu, atau air panas.', true],
      ['buang-24-jam', 'Larutan yang tidak habis dalam 24 jam harus dibuang.', true],
      ['ke-dokter', 'Segera ke dokter bila tinja berdarah, demam tinggi, muntah terus, sangat lemas, jarang buang air kecil, atau diare lebih dari 3 hari.', true],
      ['sedikit-sering', 'Minum sedikit-sedikit tetapi sering, terutama bila disertai muntah.', false],
    ],
    hindari: [],
  },
  'amox-500': {
    indikasi: 'Infeksi bakteri yang peka terhadap amoksisilin, sesuai diagnosis dan resep dokter.',
    dosis: { dewasa: '250–500 mg tiap 8 jam sesuai resep dokter.', anak: 'Sesuai berat badan dan resep dokter (umumnya sediaan sirup).' },
    kontraindikasi: ['Alergi terhadap penisilin.'],
    perhatian: ['Riwayat alergi terhadap sefalosporin atau antibiotik lain.', 'Gangguan ginjal berat: dosis perlu disesuaikan.'],
    efekSamping: ['Diare, mual.', 'Ruam kulit; reaksi alergi berat (jarang).'],
    interaksi: ['Alopurinol: risiko ruam kulit meningkat.', 'Warfarin: efek antikoagulan dapat meningkat.'],
    pio: [
      ['habiskan', 'Minum sampai habis sesuai resep walaupun sudah merasa sembuh.', true],
      ['teratur', 'Minum teratur tiap 8 jam.', true],
      ['alergi', 'Hentikan dan segera ke dokter bila muncul ruam, gatal, bengkak, atau sesak napas.', true],
      ['diare', 'Diare ringan bisa terjadi; bila berat atau berdarah, hubungi dokter.', false],
    ],
    hindari: ['alergi-penisilin'],
  },
  'amlo-5': {
    indikasi: 'Hipertensi dan angina, sesuai resep dokter.',
    dosis: { dewasa: 'Awal 5 mg sekali sehari; dapat dinaikkan sampai 10 mg sekali sehari sesuai dokter.' },
    kontraindikasi: ['Alergi terhadap amlodipin atau dihidropiridin lain.', 'Hipotensi berat, syok kardiogenik, stenosis aorta berat.'],
    perhatian: ['Gangguan hati: dosis perlu hati-hati.', 'Kehamilan dan menyusui: keamanan belum cukup data; hanya atas pertimbangan dokter.'],
    efekSamping: ['Bengkak pergelangan kaki.', 'Sakit kepala, pusing, wajah kemerahan, berdebar.'],
    interaksi: ['Simvastatin: batasi dosis simvastatin (risiko gangguan otot).', 'Penghambat CYP3A4 (mis. ketokonazol, klaritromisin): kadar amlodipin naik.'],
    pio: [
      ['rutin', 'Minum sekali sehari pada jam yang sama setiap hari.', true],
      ['jangan-berhenti', 'Jangan berhenti atau mengubah dosis tanpa saran dokter walaupun tekanan darah sudah normal.', true],
      ['bengkak', 'Bengkak di pergelangan kaki dapat terjadi; sampaikan ke dokter bila mengganggu.', false],
      ['kontrol', 'Periksa tekanan darah secara rutin.', false],
    ],
    hindari: ['hamil'],
  },
  'amlo-10': {
    indikasi: 'Hipertensi dan angina, sesuai resep dokter.',
    dosis: { dewasa: '10 mg sekali sehari (dosis maksimal) sesuai dokter.' },
    kontraindikasi: ['Alergi terhadap amlodipin atau dihidropiridin lain.', 'Hipotensi berat, syok kardiogenik, stenosis aorta berat.'],
    perhatian: ['Gangguan hati: dosis perlu hati-hati.', 'Kehamilan dan menyusui: keamanan belum cukup data; hanya atas pertimbangan dokter.'],
    efekSamping: ['Bengkak pergelangan kaki.', 'Sakit kepala, pusing, wajah kemerahan, berdebar.'],
    interaksi: ['Simvastatin: batasi dosis simvastatin (risiko gangguan otot).', 'Penghambat CYP3A4 (mis. ketokonazol, klaritromisin): kadar amlodipin naik.'],
    pio: [
      ['rutin', 'Minum sekali sehari pada jam yang sama setiap hari.', true],
      ['jangan-berhenti', 'Jangan berhenti atau mengubah dosis tanpa saran dokter walaupun tekanan darah sudah normal.', true],
      ['bengkak', 'Bengkak di pergelangan kaki dapat terjadi; sampaikan ke dokter bila mengganggu.', false],
      ['kontrol', 'Periksa tekanan darah secara rutin.', false],
    ],
    hindari: ['hamil'],
  },
  'met-500': {
    indikasi: 'Diabetes melitus tipe 2, bersama pengaturan makan dan aktivitas fisik, sesuai resep dokter.',
    dosis: { dewasa: 'Awal 500 mg 1–2 kali sehari bersama atau sesudah makan, dinaikkan bertahap sesuai dokter.' },
    kontraindikasi: ['Gangguan ginjal berat.', 'Gangguan hati berat, alkoholisme.', 'Asidosis metabolik, kondisi kekurangan oksigen (mis. gagal jantung akut, syok).'],
    perhatian: ['Hentikan sementara sebelum pemeriksaan dengan kontras iodium atau operasi, sesuai dokter.', 'Pemakaian lama: dapat menurunkan kadar vitamin B12.'],
    efekSamping: ['Mual, diare, nyeri perut, rasa logam di mulut (terutama di awal terapi).', 'Asidosis laktat (sangat jarang, berbahaya).'],
    interaksi: ['Alkohol: risiko asidosis laktat dan hipoglikemia.', 'Kontras iodium: risiko gangguan ginjal dan asidosis laktat.'],
    pio: [
      ['bersama-makan', 'Minum bersama atau segera sesudah makan untuk mengurangi mual.', true],
      ['rutin', 'Minum teratur sesuai resep dan periksa gula darah secara rutin.', true],
      ['bahaya', 'Segera ke fasilitas kesehatan bila sangat lemas, nyeri otot, sesak napas, atau muntah terus.', false],
      ['pola-hidup', 'Tetap atur pola makan dan aktivitas fisik.', false],
    ],
    hindari: ['gangguan-ginjal', 'gangguan-hati'],
  },
  'sim-10': {
    indikasi: 'Menurunkan kolesterol (hiperkolesterolemia) dan mencegah penyakit kardiovaskular, sesuai resep dokter.',
    dosis: { dewasa: '10–40 mg sekali sehari pada malam hari, sesuai dokter.' },
    kontraindikasi: ['Penyakit hati aktif.', 'Kehamilan dan menyusui.', 'Pemakaian bersama penghambat CYP3A4 kuat (mis. itrakonazol, ketokonazol, klaritromisin) atau gemfibrozil.'],
    perhatian: ['Risiko gangguan otot meningkat pada dosis tinggi, lansia, gangguan ginjal, dan hipotiroid.'],
    efekSamping: ['Nyeri otot, gangguan pencernaan, sakit kepala.', 'Kerusakan otot (rabdomiolisis) dan peningkatan enzim hati (jarang).'],
    interaksi: ['Amlodipin: batasi dosis simvastatin.', 'Penghambat CYP3A4 kuat dan gemfibrozil: risiko kerusakan otot.', 'Jus grapefruit dalam jumlah besar.'],
    pio: [
      ['malam', 'Minum sekali sehari pada malam hari.', true],
      ['nyeri-otot', 'Segera hubungi dokter bila timbul nyeri atau lemah otot yang tidak jelas sebabnya, apalagi bila urine berwarna gelap.', true],
      ['diet', 'Tetap jalani diet rendah lemak dan aktivitas fisik.', false],
      ['grapefruit', 'Hindari jus grapefruit dalam jumlah besar.', false],
    ],
    hindari: ['hamil', 'menyusui', 'gangguan-hati'],
  },
  'ins-pen': {
    indikasi: 'Diabetes melitus yang memerlukan insulin, sesuai resep dokter.',
    dosis: { dewasa: 'Dosis individual sesuai resep dokter; disuntikkan di bawah kulit (subkutan).', anak: 'Sesuai resep dokter.' },
    kontraindikasi: ['Sedang mengalami hipoglikemia.', 'Alergi terhadap insulin atau komponennya.'],
    perhatian: ['Gangguan ginjal atau hati: kebutuhan insulin dapat berubah.', 'Pola makan, aktivitas, dan sakit dapat mengubah kadar gula darah.'],
    efekSamping: ['Hipoglikemia (gula darah rendah).', 'Benjolan atau cekungan di lokasi suntik bila tidak dirotasi; berat badan naik.'],
    interaksi: ['Beta-bloker: gejala hipoglikemia dapat tertutupi.', 'Alkohol: risiko hipoglikemia.', 'Kortikosteroid: kadar gula darah naik.'],
    pio: [
      ['simpan-dingin', 'Pen yang belum dipakai disimpan di lemari es (2–8 °C), jangan dibekukan.', true],
      ['hipoglikemia', 'Kenali tanda gula darah rendah (gemetar, keringat dingin, lapar, berdebar); segera makan atau minum yang manis.', true],
      ['pen-terpakai', 'Pen yang sedang dipakai boleh disimpan di suhu ruang (di bawah 30 °C) dan dibuang setelah batas hari pada kemasan.', false],
      ['rotasi', 'Ganti-ganti lokasi suntikan dan gunakan jarum baru setiap kali suntik.', false],
    ],
    penyimpanan: 'Sebelum dipakai: lemari es 2–8 °C, jangan dibekukan. Setelah mulai dipakai: suhu ruang di bawah 30 °C sesuai batas waktu pada kemasan.',
    hindari: [],
  },
};

export const MONOGRAPHS: Record<string, Monograph> = Object.fromEntries(
  Object.entries(DRAFTS).map(([medicineId, d]) => [
    medicineId,
    {
      ...d,
      medicineId,
      pio: d.pio.map(([slug, teks, wajib]) => ({ id: `${medicineId}:${slug}`, teks, wajib })),
      penyimpanan: d.penyimpanan ?? SIMPAN_UMUM,
      rujukan: d.rujukan ?? RUJUKAN_UMUM,
      status: 'draf-tinjau' as const,
    },
  ]),
);

export function monographOf(medicineId: string): Monograph | undefined {
  return MONOGRAPHS[medicineId];
}
