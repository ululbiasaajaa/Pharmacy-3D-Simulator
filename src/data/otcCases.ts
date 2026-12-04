/**
 * Varian kasus bawaan untuk tiap keluhan lama. Dipakai migrasi simpanan 1→2 dan
 * saat memunculkan pasien keluhan. Diganti oleh data kasus lengkap pada Task 4.
 */
export const DEFAULT_VARIANT: Record<string, string> = {
  'sakit-kepala': 'sakit-kepala-dewasa',
  demam: 'demam-dewasa',
  maag: 'maag-dewasa',
  batuk: 'batuk-dewasa',
  pilek: 'pilek-dewasa',
  'luka-ringan': 'luka-ringan-dewasa',
  'daya-tahan': 'daya-tahan-dewasa',
  gatal: 'gatal-dewasa',
};
