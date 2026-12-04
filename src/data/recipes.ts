import type { CompoundingRecipe, CompoundingStep } from '@/domain/types';

const DISCLAIMER =
  'Skenario latihan permainan. Komposisi dan langkah disederhanakan dan tidak menggantikan pelatihan, standar, atau prosedur peracikan nyata.';

export const RECIPES: CompoundingRecipe[] = [
  {
    id: 'rcp-zno-salep',
    name: 'Salep Seng Oksida 10% (latihan)',
    description: 'Buat 50 g salep: seng oksida digerus halus lalu dicampur bertahap dengan basis vaselin.',
    ingredients: [
      { medicineId: 'zno', amount: 5, tolerance: 0.05 },
      { medicineId: 'vas-alb', amount: 45, tolerance: 0.05 },
    ],
    steps: ['weigh', 'grind', 'mix', 'container', 'label'],
    container: 'Pot salep 50 g',
    containerOptions: ['Pot salep 50 g', 'Botol sirup 60 mL', 'Kertas puyer'],
    labelInstructions: 'Obat luar. Oleskan tipis sesuai petunjuk.',
    price: 35_000,
    requiredEquipmentLevel: 0,
    disclaimer: DISCLAIMER,
    techniqueChecks: [
      {
        id: 'zno-grind',
        step: 'grind',
        question: 'Bagaimana menyiapkan ZnO sebelum dicampur basis?',
        options: ['ZnO digerus halus dulu di mortir, baru basis ditambahkan', 'Langsung dicampur ke seluruh vaselin sekaligus', 'Dilarutkan dulu dalam air panas'],
        correct: 0,
        explanation: 'ZnO tidak larut dalam basis. Partikelnya harus dihaluskan dulu agar salep tidak terasa kasar dan tersebar merata.',
      },
      {
        id: 'zno-mix',
        step: 'mix',
        question: 'Bagaimana memasukkan vaselin?',
        options: [
          'Sebagian kecil vaselin digerus bersama ZnO sampai homogen (levigasi), lalu sisa vaselin ditambahkan sedikit demi sedikit',
          'Seluruh vaselin dimasukkan sekaligus lalu diaduk cepat',
          'Vaselin dicairkan di atas api langsung lalu ZnO ditaburkan sekaligus',
        ],
        correct: 0,
        explanation: 'Levigasi dengan sebagian kecil basis, lalu penambahan sisa basis sedikit demi sedikit, mencegah ZnO menggumpal sehingga salep homogen.',
      },
    ],
  },
  {
    id: 'rcp-bedak-salisil',
    name: 'Bedak Salisil 2% (latihan)',
    description: 'Buat 100 g serbuk tabur: asam salisilat digerus lalu dicampur homogen dengan talkum.',
    ingredients: [
      { medicineId: 'sal-acid', amount: 2, tolerance: 0.05 },
      { medicineId: 'talk', amount: 98, tolerance: 0.05 },
    ],
    steps: ['weigh', 'grind', 'mix', 'container', 'label'],
    container: 'Botol bedak tabur',
    containerOptions: ['Botol bedak tabur', 'Pot salep 50 g', 'Botol sirup 60 mL'],
    labelInstructions: 'Obat luar. Taburkan tipis pada kulit.',
    price: 30_000,
    requiredEquipmentLevel: 0,
    disclaimer: DISCLAIMER,
    techniqueChecks: [
      {
        id: 'salisil-grind',
        step: 'grind',
        question: 'Asam salisilat berupa hablur jarum yang sulit dihaluskan. Apa yang dilakukan?',
        options: ['Ditetesi sedikit etanol 95%, lalu digerus sampai halus', 'Digerus kering sekuat tenaga sampai mortir panas', 'Dilarutkan dalam air lalu dicampur talk'],
        correct: 0,
        explanation: 'Asam salisilat berupa hablur jarum yang sulit digerus kering. Sedikit etanol 95% membantu menghaluskannya dan akan menguap saat digerus.',
      },
      {
        id: 'salisil-mix',
        step: 'mix',
        question: 'Bagaimana mencampur 2 g asam salisilat dengan 98 g talk?',
        options: [
          'Talk ditambahkan sedikit demi sedikit (pengenceran bertahap), digerus homogen, lalu diayak',
          'Asam salisilat ditaburkan di atas seluruh talk lalu dikocok',
          'Dicampur di wadah tanpa digerus',
        ],
        correct: 0,
        explanation: 'Bahan yang jumlahnya sedikit harus diencerkan bertahap dengan talk agar tersebar merata, lalu diayak.',
      },
    ],
  },
  {
    id: 'rcp-puyer-vitc',
    name: 'Serbuk Terbagi Vitamin C (latihan)',
    description: 'Campur asam askorbat dengan laktosa hingga homogen, lalu bagi rata menjadi 10 bungkus.',
    ingredients: [
      { medicineId: 'asc-pow', amount: 5, tolerance: 0.04 },
      { medicineId: 'lakt', amount: 5, tolerance: 0.06 },
    ],
    steps: ['weigh', 'grind', 'mix', 'divide', 'container', 'label'],
    container: 'Kertas puyer',
    containerOptions: ['Kertas puyer', 'Pot salep 50 g', 'Botol bedak tabur'],
    divideInto: 10,
    labelInstructions: 'Sesuai petunjuk pada etiket skenario.',
    price: 40_000,
    requiredEquipmentLevel: 1,
    disclaimer: DISCLAIMER,
    techniqueChecks: [
      {
        id: 'vitc-grind',
        step: 'grind',
        question: 'Asam askorbat mudah teroksidasi dan menyerap lembap. Apa yang diperhatikan saat menggerus?',
        options: [
          'Gerus secukupnya, kerjakan cepat, lalu segera kemas dalam wadah tertutup dan terlindung cahaya',
          'Digerus lama sambil dipanaskan',
          'Dibasahi air agar tidak berdebu',
        ],
        correct: 0,
        explanation: 'Vitamin C mudah rusak oleh panas, cahaya, dan lembap. Kerjakan cepat dan segera kemas dalam wadah tertutup yang terlindung cahaya.',
      },
      {
        id: 'vitc-divide',
        step: 'divide',
        question: 'Bagaimana membagi serbuk menjadi 10 bungkus?',
        options: [
          'Setelah campuran homogen, serbuk dibagi sama banyak (ditimbang atau dibagi rata) di atas kertas perkamen',
          'Dibagi kira-kira dengan sendok tanpa memastikan sama rata',
          'Dibagi langsung tanpa digerus dan dicampur dulu',
        ],
        correct: 0,
        explanation: 'Setiap bungkus harus berisi dosis yang sama, jadi serbuk dibagi rata setelah campurannya homogen.',
      },
    ],
  },
];

export const STEP_LABELS: Record<CompoundingStep, string> = {
  weigh: 'Menimbang bahan',
  grind: 'Menggerus di mortir',
  mix: 'Mencampur hingga homogen',
  divide: 'Membagi serbuk',
  container: 'Memasukkan ke wadah',
  label: 'Membuat etiket',
};
