// Kebutuhan penanganan per jenis kejadian dan skala: personel, kendaraan, sarana, OPD yang dilibatkan.
// SEMUA ANGKA = ASUMSI tim (disusun dari daftar peralatan Darlog BPBD dan alur CC112), wajib dikalibrasi
// dengan SOP BPBD. Kode alat (ALT-xxx) = baris daftar Peralatan Darlog yang diterima dari BPBD.

import type { JenisKejadian } from '../types';

export type Skala = 'RINGAN' | 'SEDANG' | 'BESAR';
export const URUTAN_SKALA: Skala[] = ['RINGAN', 'SEDANG', 'BESAR'];
export const KATA_SKALA: Record<Skala, string> = { RINGAN: 'Ringan', SEDANG: 'Sedang', BESAR: 'Besar' };
export const KET_SKALA: Record<Skala, string> = {
  RINGAN: '1 titik, 1–2 korban / 1 rumah',
  SEDANG: 'beberapa rumah / ruas jalan',
  BESAR: 'satu RW atau lebih, perlu evakuasi',
};

/** Butir sarana: kode alat Darlog, jumlah per skala [ringan, sedang, besar]. */
export interface ButirSarana {
  alat: string[]; // kode alat yang bisa dipakai (pilihan setara), contoh dua baris "Chainsaw"
  label: string;
  jumlah: [number, number, number];
  /** hanya dibawa malam hari (18.00–05.59) */
  malam?: boolean;
}

export interface Kebutuhan {
  personel: [number, number, number];
  /** Moda utama: MOTOR = TRC motor + P3K (alur CC112), MOBIL = mobil rescue/pikap/truk */
  moda: 'MOTOR' | 'MOBIL';
  kendaraan: [string, string, string];
  sarana: ButirSarana[];
  /** Barang yang dibawa tetapi tidak tercatat di daftar Darlog. */
  diluarDarlog: string[];
  /** Butuh pos damkar (DPKP), rumah pompa (DSDABM), faskes rujukan, bantuan sosial. */
  damkar: boolean;
  pompa: boolean;
  faskes: boolean;
  dinsos: [boolean, boolean, boolean];
  /** Mitra di luar 5 PD JEJAK yang perlu dihubungi (dari daftar integrasi CC112). */
  mitra: string[];
}

const HT: ButirSarana = { alat: ['ALT-119'], label: 'Handy talky', jumlah: [1, 2, 3] };
const LAMPU_MALAM: ButirSarana = { alat: ['ALT-006'], label: 'Lampu sorot LED', jumlah: [1, 2, 4], malam: true };
const RAMBU: ButirSarana = { alat: ['ALT-130'], label: 'Traffic cone', jumlah: [3, 4, 6] };
const LAMPU_LALIN: ButirSarana = { alat: ['ALT-015', 'ALT-012'], label: 'Lampu lalin', jumlah: [1, 2, 3] };

export const KEBUTUHAN: Record<JenisKejadian, Kebutuhan> = {
  DARURAT_MEDIS: {
    personel: [2, 2, 4],
    moda: 'MOTOR',
    kendaraan: ['2 motor TRC', '2 motor TRC + 1 ambulans', '2 motor TRC + 2 ambulans'],
    sarana: [
      { alat: ['ALT-082'], label: 'Tabung oksigen', jumlah: [1, 1, 2] },
      { alat: ['ALT-088'], label: 'Tandu lipat', jumlah: [1, 1, 2] },
      HT,
    ],
    diluarDarlog: ['Tas P3K', 'AED (bila ada)'],
    damkar: false,
    pompa: false,
    faskes: true,
    dinsos: [false, false, false],
    mitra: ['Puskesmas / RS rujukan (PSC 112)'],
  },
  KECELAKAAN: {
    personel: [2, 3, 5],
    moda: 'MOTOR',
    kendaraan: ['2 motor TRC', '2 motor TRC + 1 ambulans', '2 motor TRC + 2 ambulans + mobil rescue'],
    sarana: [
      { alat: ['ALT-088'], label: 'Tandu lipat', jumlah: [1, 1, 2] },
      { alat: ['ALT-082'], label: 'Tabung oksigen', jumlah: [1, 1, 2] },
      RAMBU,
      LAMPU_LALIN,
      HT,
    ],
    diluarDarlog: ['Tas P3K', 'Neck collar / bidai'],
    damkar: false,
    pompa: false,
    faskes: true,
    dinsos: [false, false, false],
    mitra: ['Satlantas Polrestabes', 'RS rujukan (PSC 112)'],
  },
  KEBAKARAN: {
    personel: [2, 3, 5],
    moda: 'MOBIL',
    kendaraan: ['1 mobil rescue', '1 mobil rescue + 1 ambulans', '2 mobil rescue + 1 ambulans'],
    sarana: [
      { alat: ['ALT-122'], label: 'APAR powder', jumlah: [2, 3, 4] },
      { alat: ['ALT-123'], label: 'APAR CO2', jumlah: [0, 1, 2] },
      { alat: ['ALT-063', 'ALT-062'], label: 'Helm PMK', jumlah: [2, 3, 5] },
      { alat: ['ALT-068'], label: 'SCBA (alat bantu napas)', jumlah: [0, 1, 2] },
      { alat: ['ALT-088'], label: 'Tandu lipat', jumlah: [1, 1, 2] },
      { alat: ['ALT-082'], label: 'Tabung oksigen', jumlah: [1, 1, 2] },
      HT,
    ],
    diluarDarlog: ['Tas P3K'],
    damkar: true,
    pompa: false,
    faskes: true,
    dinsos: [false, true, true],
    mitra: ['PLN (putus aliran listrik)', 'PGN (bila ada pipa gas)'],
  },
  KEBAKARAN_LAHAN: {
    personel: [2, 4, 6],
    moda: 'MOBIL',
    kendaraan: ['1 pikap', '1 pikap + 1 mobil rescue', '2 pikap + 1 mobil rescue'],
    sarana: [
      { alat: ['ALT-122'], label: 'APAR powder', jumlah: [2, 3, 4] },
      { alat: ['ALT-044', 'ALT-045', 'ALT-049'], label: 'Mesin alkon', jumlah: [1, 1, 2] },
      { alat: ['ALT-052'], label: 'Selang penyemprot', jumlah: [1, 1, 2] },
      { alat: ['ALT-102'], label: 'Tandon lipat 1.000 L', jumlah: [1, 1, 2] },
      { alat: ['ALT-097'], label: 'Sekop', jumlah: [2, 4, 6] },
      HT,
      LAMPU_MALAM,
    ],
    diluarDarlog: ['Gepyok / pemukul api'],
    damkar: true,
    pompa: false,
    faskes: false,
    dinsos: [false, false, false],
    mitra: [],
  },
  POHON_TUMBANG: {
    personel: [3, 4, 6],
    moda: 'MOBIL',
    kendaraan: ['1 pikap', '1 pikap + 1 truk', '2 pikap + 1 truk'],
    sarana: [
      { alat: ['ALT-078', 'ALT-077', 'ALT-079'], label: 'Chainsaw', jumlah: [2, 2, 4] },
      { alat: ['ALT-054'], label: 'Tali karmantel (meter)', jumlah: [30, 50, 100] },
      { alat: ['ALT-061'], label: 'Helm rescue', jumlah: [3, 4, 6] },
      { alat: ['ALT-104', 'ALT-105'], label: 'Tangga', jumlah: [0, 1, 1] },
      RAMBU,
      LAMPU_LALIN,
      HT,
      LAMPU_MALAM,
    ],
    diluarDarlog: [],
    damkar: false,
    pompa: false,
    faskes: false,
    dinsos: [false, false, true],
    mitra: ['DLH / pengelola pohon kota', 'PLN (bila mengenai kabel)', 'Dishub (pengalihan lalu lintas)'],
  },
  RUMAH_RUSAK: {
    personel: [2, 3, 5],
    moda: 'MOBIL',
    kendaraan: ['1 pikap', '1 pikap', '2 pikap'],
    sarana: [
      { alat: ['ALT-065', 'ALT-064'], label: 'Helm proyek', jumlah: [2, 3, 5] },
      { alat: ['ALT-103', 'ALT-104'], label: 'Tangga', jumlah: [1, 1, 2] },
      { alat: ['ALT-110'], label: 'Laser distance meter (asesmen)', jumlah: [1, 1, 1] },
      { alat: ['ALT-097'], label: 'Sekop', jumlah: [0, 2, 4] },
      HT,
    ],
    diluarDarlog: ['Terpal', 'Formulir asesmen'],
    damkar: false,
    pompa: false,
    faskes: false,
    dinsos: [true, true, true],
    mitra: ['DPRKPP (perbaikan rumah)'],
  },
  GENANGAN: {
    personel: [2, 3, 5],
    moda: 'MOBIL',
    kendaraan: ['1 pikap', '1 pikap', '2 pikap'],
    sarana: [
      { alat: ['ALT-044', 'ALT-045', 'ALT-049', 'ALT-047'], label: 'Mesin alkon', jumlah: [1, 2, 3] },
      { alat: ['ALT-051'], label: 'Selang penyedotan', jumlah: [1, 1, 2] },
      { alat: ['ALT-001', 'ALT-003', 'ALT-004'], label: 'Genset', jumlah: [0, 1, 1] },
      RAMBU,
      HT,
      LAMPU_MALAM,
    ],
    diluarDarlog: [],
    damkar: true,
    pompa: true,
    faskes: false,
    dinsos: [false, false, true],
    mitra: [],
  },
  BANJIR: {
    personel: [4, 6, 10],
    moda: 'MOBIL',
    kendaraan: ['1 truk', '1 truk + 1 pikap', '2 truk + 2 pikap'],
    sarana: [
      { alat: ['ALT-020', 'ALT-018', 'ALT-019'], label: 'Perahu karet', jumlah: [1, 2, 3] },
      { alat: ['ALT-025', 'ALT-024'], label: 'Mesin perahu 25 PK', jumlah: [1, 2, 3] },
      { alat: ['ALT-021'], label: 'Pelampung', jumlah: [10, 20, 40] },
      { alat: ['ALT-022'], label: 'Ring buoy', jumlah: [2, 2, 4] },
      { alat: ['ALT-053'], label: 'Tali lempar', jumlah: [1, 2, 3] },
      { alat: ['ALT-044', 'ALT-045', 'ALT-049', 'ALT-047'], label: 'Mesin alkon', jumlah: [1, 2, 3] },
      { alat: ['ALT-001', 'ALT-003', 'ALT-004'], label: 'Genset', jumlah: [1, 1, 2] },
      { alat: ['ALT-073', 'ALT-074'], label: 'Tenda 4×4 (pengungsian)', jumlah: [0, 1, 3] },
      HT,
      LAMPU_MALAM,
    ],
    diluarDarlog: ['Logistik makanan siap saji (Dinsos)'],
    damkar: true,
    pompa: true,
    faskes: false,
    dinsos: [true, true, true],
    mitra: ['PLN (amankan gardu terendam)', 'PDAM (air bersih)'],
  },
};

export const LABEL_KEBUTUHAN = 'ASUMSI';
