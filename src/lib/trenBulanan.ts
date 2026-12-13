// Jumlah kejadian per bulan dari Satu Data Surabaya (BPBD, 2026). Berkas asli, hanya angka rekap per bulan dan jenis.

import csv from '../data/bpbd_kejadian_2026.csv?raw';
import type { JenisLog } from './analitikPos';
import { uraiCsv } from './periksaCsv';

export const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const COCOK: Record<JenisLog, (j: string) => boolean> = {
  SEMUA: () => true,
  KECELAKAAN: (j) => j === 'kecelakaan',
  KEBAKARAN: (j) => j.startsWith('kebakaran'),
  GENANGAN: (j) => j.startsWith('genangan'),
  ANGIN: (j) => j.includes('angin kencang'),
};
export const KET_TREN: Record<JenisLog, string> = {
  SEMUA: 'kejadian semua jenis',
  KECELAKAAN: 'kecelakaan',
  KEBAKARAN: 'kebakaran bangunan dan lahan',
  GENANGAN: 'genangan, termasuk rob',
  ANGIN: 'pohon tumbang dan rumah rusak karena angin',
};

const { baris } = uraiCsv(csv);
const kolom = (n: string) => baris[0].findIndex((x) => x.trim() === n);
const [iJenis, iJumlah, iBulan] = [kolom('jenis_kejadian'), kolom('jumlah_kejadian'), kolom('periode')];

/** Bulan yang seluruh barisnya nol di berkas sumber dianggap belum diisi dan tidak ikut digambar. */
export function trenBulanan(jenis: JenisLog): { bulan: string; jumlah: number }[] {
  const semua = BULAN.map(() => 0);
  const pilih = BULAN.map(() => 0);
  for (const b of baris.slice(1)) {
    const i = BULAN.indexOf(b[iBulan].trim());
    const n = Number(b[iJumlah]) || 0;
    if (i < 0) continue;
    semua[i] += n;
    if (COCOK[jenis](b[iJenis].trim().toLowerCase().replace(/\s+/g, ' '))) pilih[i] += n;
  }
  return BULAN.map((bulan, i) => ({ bulan, jumlah: pilih[i] })).filter((_, i) => semua[i] > 0);
}
