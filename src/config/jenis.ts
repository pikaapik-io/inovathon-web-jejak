// Jenis kejadian yang ditangani JEJAK, diturunkan dari kategori dataset BPBD Surabaya 2026 (Satu Data).
// Untuk tiap jenis: langkah penanganan, PD penanggung jawab tiap langkah, batas waktu, dan jumlah kejadian asli.
//
// Langkah memakai kode yang sama untuk semua jenis supaya SLA dan Buku Jejak tetap satu model:
//   SEDOT = tindakan di lokasi (sedot air, pemadaman, potong pohon, pertolongan pertama)
//   SURUT = masalah teratasi (air surut, api padam, jalan bisa dilewati, korban dievakuasi)
// Pembagian PD dan batas waktu = ASUMSI tim, dikonfirmasi bersama BPBD.

import type { NamaIkon } from '../components/Ikon';
import type { JenisKejadian, KodePD, Langkah } from '../types';

export interface LangkahJenis {
  label: string; // "Api padam"
  pendek: string; // teks tombol di HP: "API PADAM"
  aksi: string; // "api padam" → "Menunggu api padam"
  petunjuk?: string; // "Tekan saat api sudah padam"
  pd: KodePD[];
  ikon: NamaIkon;
}

export interface InfoJenis {
  label: string;
  kategori: 'Bencana Alam' | 'Bencana Non Alam' | 'Kedaruratan';
  ikon: NamaIkon;
  langkah: Partial<Record<Langkah, LangkahJenis>>;
  opsional: Langkah[];
  /** Batas menit dari lapor sampai berangkat / tiba / teratasi (ASUMSI). */
  batas: { berangkat: number; tiba: number; teratasi: number };
  /** Jumlah kejadian Jan–Okt 2026 di dataset BPBD (AKTUAL) dan kategori asalnya. */
  data2026: number;
  jenisData: string[];
  /** Tombol per PD di tampilan HP. */
  modePD: Partial<Record<KodePD, Langkah[]>>;
}

const LAPOR: LangkahJenis = { label: 'Laporan masuk', pendek: 'LAPOR', aksi: 'laporan masuk', pd: ['CC112', 'BPBD'], ikon: 'telepon' };
const SELESAI: LangkahJenis = { label: 'Kasus ditutup', pendek: 'TUTUP', aksi: 'kasus ditutup', pd: ['BPBD'], ikon: 'dokumen' };
const berangkat = (label: string, pd: KodePD[]): LangkahJenis => ({
  label, pendek: 'BERANGKAT', aksi: label.toLowerCase(), petunjuk: 'Tekan saat unit keluar dari pos', pd, ikon: 'truk',
});
const tiba = (label: string, pd: KodePD[]): LangkahJenis => ({
  label, pendek: 'TIBA', aksi: `${label.toLowerCase()} di lokasi`, petunjuk: 'Tekan saat unit sampai di lokasi', pd, ikon: 'pin',
});

const GENANGAN: InfoJenis = {
  label: 'Genangan',
  kategori: 'Bencana Alam',
  ikon: 'gelombang',
  langkah: {
    LAPOR,
    BERANGKAT: berangkat('Petugas berangkat', ['BPBD', 'DPKP']),
    TIBA: tiba('Petugas tiba', ['BPBD', 'DPKP']),
    SEDOT: { label: 'Air disedot', pendek: 'SEDOT', aksi: 'penyedotan air', petunjuk: 'Tekan saat mulai menyedot air', pd: ['DPKP'], ikon: 'pompa' },
    SURUT: { label: 'Air surut', pendek: 'AIR SURUT', aksi: 'air surut', petunjuk: 'Tekan saat jalan sudah tidak tergenang', pd: ['DSDABM'], ikon: 'air' },
    BANTUAN: { label: 'Bantuan warga', pendek: 'BANTUAN', aksi: 'bantuan warga', petunjuk: 'Tekan setelah bantuan diterima warga', pd: ['DINSOS'], ikon: 'warga' },
    SELESAI,
  },
  opsional: ['SEDOT', 'BANTUAN'],
  batas: { berangkat: 15, tiba: 30, teratasi: 240 },
  data2026: 185,
  jenisData: ['Genangan', 'Genangan Rob'],
  modePD: { DPKP: ['BERANGKAT', 'TIBA', 'SEDOT'], DSDABM: ['TIBA', 'SURUT'], DINSOS: ['BANTUAN'] },
};

export const JENIS: Record<JenisKejadian, InfoJenis> = {
  GENANGAN,
  BANJIR: { ...GENANGAN, label: 'Banjir' },
  KEBAKARAN: {
    label: 'Kebakaran',
    kategori: 'Bencana Non Alam',
    ikon: 'api',
    langkah: {
      LAPOR,
      BERANGKAT: berangkat('Damkar berangkat', ['DPKP']),
      TIBA: tiba('Damkar tiba', ['DPKP']),
      SEDOT: { label: 'Pemadaman', pendek: 'PADAMKAN', aksi: 'pemadaman', petunjuk: 'Tekan saat mulai memadamkan', pd: ['DPKP'], ikon: 'api' },
      SURUT: { label: 'Api padam', pendek: 'API PADAM', aksi: 'api padam', petunjuk: 'Tekan saat api sudah padam', pd: ['DPKP'], ikon: 'selesai' },
      BANTUAN: { label: 'Bantuan korban', pendek: 'BANTUAN', aksi: 'bantuan korban', petunjuk: 'Tekan setelah bantuan diterima korban', pd: ['DINSOS'], ikon: 'warga' },
      SELESAI,
    },
    opsional: ['SEDOT', 'BANTUAN'],
    // Waktu tanggap kebakaran 15 menit mengikuti SPM sub-urusan kebakaran (Permendagri 114/2018).
    batas: { berangkat: 5, tiba: 15, teratasi: 90 },
    data2026: 577,
    jenisData: ['Kebakaran', 'Gagal Teknologi'],
    modePD: { DPKP: ['BERANGKAT', 'TIBA', 'SEDOT', 'SURUT'], DINSOS: ['BANTUAN'] },
  },
  KEBAKARAN_LAHAN: {
    label: 'Kebakaran lahan',
    kategori: 'Bencana Alam',
    ikon: 'api',
    langkah: {
      LAPOR,
      BERANGKAT: berangkat('Damkar berangkat', ['DPKP']),
      TIBA: tiba('Damkar tiba', ['DPKP']),
      SEDOT: { label: 'Pemadaman', pendek: 'PADAMKAN', aksi: 'pemadaman', petunjuk: 'Tekan saat mulai memadamkan', pd: ['DPKP'], ikon: 'api' },
      SURUT: { label: 'Api padam', pendek: 'API PADAM', aksi: 'api padam', petunjuk: 'Tekan saat api sudah padam', pd: ['DPKP'], ikon: 'selesai' },
      SELESAI,
    },
    opsional: ['SEDOT'],
    batas: { berangkat: 10, tiba: 30, teratasi: 120 },
    data2026: 312,
    jenisData: ['Kebakaran Lahan'],
    modePD: { DPKP: ['BERANGKAT', 'TIBA', 'SEDOT', 'SURUT'] },
  },
  POHON_TUMBANG: {
    label: 'Pohon tumbang',
    kategori: 'Bencana Alam',
    ikon: 'pohon',
    langkah: {
      LAPOR,
      BERANGKAT: berangkat('Tim berangkat', ['BPBD']),
      TIBA: tiba('Tim tiba', ['BPBD']),
      SEDOT: { label: 'Pohon dipotong', pendek: 'POTONG', aksi: 'pemotongan pohon', petunjuk: 'Tekan saat mulai memotong', pd: ['BPBD'], ikon: 'pohon' },
      SURUT: { label: 'Jalan bisa dilewati', pendek: 'JALAN LANCAR', aksi: 'jalan bisa dilewati', petunjuk: 'Tekan saat jalan sudah bersih', pd: ['DSDABM'], ikon: 'selesai' },
      SELESAI,
    },
    opsional: ['SEDOT'],
    batas: { berangkat: 15, tiba: 30, teratasi: 120 },
    data2026: 354,
    jenisData: ['Pohon Tumbang Akibat Angin Kencang', 'Pohon Tumbang Akibat Lapuk', 'Pohon Tumbang'],
    modePD: { BPBD: ['BERANGKAT', 'TIBA', 'SEDOT'], DSDABM: ['SURUT'] },
  },
  RUMAH_RUSAK: {
    label: 'Rumah rusak',
    kategori: 'Bencana Alam',
    ikon: 'rumah',
    langkah: {
      LAPOR,
      BERANGKAT: berangkat('Tim asesmen berangkat', ['BPBD']),
      TIBA: tiba('Tim asesmen tiba', ['BPBD']),
      SURUT: { label: 'Asesmen selesai', pendek: 'ASESMEN', aksi: 'asesmen kerusakan', petunjuk: 'Tekan setelah kerusakan dicatat', pd: ['BPBD'], ikon: 'dokumen' },
      BANTUAN: { label: 'Bantuan perbaikan', pendek: 'BANTUAN', aksi: 'bantuan perbaikan', petunjuk: 'Tekan setelah bantuan diserahkan', pd: ['DINSOS'], ikon: 'warga' },
      SELESAI,
    },
    opsional: ['BANTUAN'],
    batas: { berangkat: 30, tiba: 60, teratasi: 180 },
    data2026: 144,
    jenisData: ['Rumah Rusak Akibat Angin Kencang', 'Rumah Rusak Akibat Lapuk'],
    modePD: { BPBD: ['BERANGKAT', 'TIBA', 'SURUT'], DINSOS: ['BANTUAN'] },
  },
  KECELAKAAN: {
    label: 'Kecelakaan',
    kategori: 'Kedaruratan',
    ikon: 'mobil',
    langkah: {
      LAPOR,
      BERANGKAT: berangkat('Ambulans berangkat', ['BPBD']),
      TIBA: tiba('Ambulans tiba', ['BPBD']),
      SEDOT: { label: 'Pertolongan pertama', pendek: 'TOLONG', aksi: 'pertolongan pertama', petunjuk: 'Tekan saat pertolongan dimulai', pd: ['BPBD'], ikon: 'medis' },
      SURUT: { label: 'Korban dievakuasi', pendek: 'EVAKUASI', aksi: 'evakuasi korban', petunjuk: 'Tekan saat korban dibawa ke rumah sakit', pd: ['BPBD'], ikon: 'selesai' },
      SELESAI,
    },
    opsional: ['SEDOT'],
    batas: { berangkat: 5, tiba: 15, teratasi: 60 },
    data2026: 7711,
    jenisData: ['Kecelakaan'],
    modePD: { BPBD: ['BERANGKAT', 'TIBA', 'SEDOT', 'SURUT'] },
  },
  DARURAT_MEDIS: {
    label: 'Darurat medis',
    kategori: 'Kedaruratan',
    ikon: 'medis',
    langkah: {
      LAPOR,
      BERANGKAT: berangkat('Ambulans berangkat', ['BPBD']),
      TIBA: tiba('Ambulans tiba', ['BPBD']),
      SEDOT: { label: 'Pertolongan pertama', pendek: 'TOLONG', aksi: 'pertolongan pertama', petunjuk: 'Tekan saat pertolongan dimulai', pd: ['BPBD'], ikon: 'medis' },
      SURUT: { label: 'Pasien dirujuk', pendek: 'DIRUJUK', aksi: 'rujukan pasien', petunjuk: 'Tekan saat pasien diserahkan ke rumah sakit', pd: ['BPBD'], ikon: 'selesai' },
      SELESAI,
    },
    opsional: ['SEDOT'],
    batas: { berangkat: 5, tiba: 15, teratasi: 60 },
    data2026: 13356,
    jenisData: ['Darurat Medis'],
    modePD: { BPBD: ['BERANGKAT', 'TIBA', 'SEDOT', 'SURUT'] },
  },
};

/** Urutan tampil (dari yang paling sering melibatkan banyak dinas ke kedaruratan satu dinas). */
export const URUTAN_JENIS: JenisKejadian[] = ['GENANGAN', 'KEBAKARAN', 'POHON_TUMBANG', 'RUMAH_RUSAK', 'KEBAKARAN_LAHAN', 'KECELAKAAN', 'DARURAT_MEDIS'];

/** Total kejadian Jan–Okt 2026 di dataset BPBD (semua jenis, AKTUAL). */
export const TOTAL_DATA_2026 = 23734;

export const infoJenis = (j: JenisKejadian | undefined): InfoJenis => JENIS[j ?? 'GENANGAN'] ?? GENANGAN;

const URUTAN: Langkah[] = ['LAPOR', 'BERANGKAT', 'TIBA', 'SEDOT', 'SURUT', 'BANTUAN', 'SELESAI'];

/** Langkah yang berlaku untuk jenis ini, berurutan. */
export const langkahJenis = (j: JenisKejadian | undefined): Langkah[] => URUTAN.filter((l) => infoJenis(j).langkah[l]);

/** Langkah wajib (tampil sebagai titik progres). */
export const langkahUtama = (j: JenisKejadian | undefined): Langkah[] => langkahJenis(j).filter((l) => !infoJenis(j).opsional.includes(l));

export function infoLangkah(j: JenisKejadian | undefined, l: Langkah): LangkahJenis {
  return infoJenis(j).langkah[l] ?? GENANGAN.langkah[l]!;
}

/** Berapa dinas yang terlibat — dipakai untuk menjelaskan mengapa genangan jadi pilot. */
export function jumlahPD(j: JenisKejadian): number {
  const s = new Set<KodePD>();
  for (const l of Object.values(infoJenis(j).langkah)) l?.pd.forEach((p) => p !== 'CC112' && s.add(p));
  return s.size;
}
