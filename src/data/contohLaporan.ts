import type { SumberLaporan } from '../types';

/** Lima contoh ucapan alamat untuk menguji penerjemah lokasi (geocode.test.ts). Label: CONTOH. */
export const CONTOH_LAPORAN: { teks: string; sumber: SumberLaporan; harapan: string; uji: string }[] = [
  {
    teks: 'Banjir depan SD Negeri Kertajaya, air setinggi lutut',
    sumber: 'CC112',
    harapan: 'LANDMARK, pita TINGGI',
    uji: 'Kasus biasa',
  },
  {
    teks: 'Genangan Jl Raya Darmo depan RS Darmo, mobil mogok',
    sumber: 'CC112',
    harapan: 'LANDMARK, pita TINGGI',
    uji: 'Kasus biasa',
  },
  {
    teks: 'air naik di jl ahmad yani dekat royal',
    sumber: 'WARGA_WA',
    harapan: 'JALAN, pita SEDANG, 3 kandidat',
    uji: 'Alamat kurang pasti',
  },
  {
    teks: 'kebanjiran gang belakang masjid deket pasar',
    sumber: 'WARGA_WA',
    harapan: 'Pita RENDAH, klik manual',
    uji: 'Alamat ambigu',
  },
  {
    teks: 'Darmo dekat RS banjir 30cm',
    sumber: 'MEDSOS',
    harapan: 'Saran gabung ke kejadian no. 2',
    uji: 'Laporan ganda (kirim setelah no. 2)',
  },
];
