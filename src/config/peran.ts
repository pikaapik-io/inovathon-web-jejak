// Siapa memakai JEJAK, untuk apa, dan lewat jalur apa. Dipakai halaman Masuk, header, menu, dan tampilan HP.

import type { NamaIkon } from '../components/Ikon';
import type { Kanal, KodePD, Peran } from '../types';

export interface InfoPeran {
  judul: string;
  instansi: string;
  /** Satu kalimat: apa yang orang ini lakukan di JEJAK. */
  tugas: string;
  /** Hal yang TIDAK perlu dilakukan (mengurangi kekhawatiran "nambah kerjaan"). */
  tidakPerlu: string;
  /** Halaman pertama setelah memilih peran. */
  beranda: string;
  /** Menu yang relevan untuk peran ini (yang lain masuk "Menu lain"). */
  menu: string[];
  ikon: NamaIkon;
  /** Warna identitas peran: dipakai di kartu Masuk dan seluruh tampilan HP agar tiap peran mudah dibedakan. */
  warna: string;
  /** Diisi untuk peran yang memakai HP: kode di alamat /pd/:kode dan PD yang dicatat. */
  hp?: { kode: string; pd: KodePD; regu: string };
}

export const INFO_PERAN: Record<Peran, InfoPeran> = {
  OPERATOR: {
    judul: 'Operator Pusdalops',
    instansi: 'BPBD',
    tugas: 'Menerima tiket dari SIPPHONE, memilih opsi pengerahan yang disarankan sistem, lalu membuka tiket ke semua OPD.',
    tidakPerlu: 'Tidak perlu menebak posko, jumlah orang, atau jalan yang dipakai; tidak perlu menelepon satu per satu dinas.',
    beranda: '/keputusan',
    menu: ['/keputusan', '/siaga', '/', '/lapor', '/jejak', '/cara-kerja'],
    ikon: 'monitor',
    warna: '#111111',
  },
  PIMPINAN: {
    judul: 'Pimpinan',
    instansi: 'BPBD / BRIDA',
    tugas: 'Melihat gambaran situasi kota, kecepatan penanganan, dan letak pos pantau untuk mengambil keputusan.',
    tidakPerlu: 'Tidak perlu menunggu rekap manual berhari-hari.',
    beranda: '/',
    menu: ['/keputusan', '/siaga', '/', '/jejak', '/analisis', '/validasi'],
    ikon: 'grafik',
    warna: '#334155',
  },
  TRC: {
    judul: 'Tim Reaksi Cepat',
    instansi: 'BPBD · ambulans dan tim lapangan',
    tugas: 'Menangani kecelakaan, darurat medis, pohon tumbang, dan asesmen rumah rusak. Cukup ketuk tombol saat berangkat, tiba, dan selesai.',
    tidakPerlu: 'Tidak perlu lapor ulang lewat radio atau grup WhatsApp; Pusdalops langsung melihatnya di peta.',
    beranda: '/pd/trc',
    menu: ['/cara-kerja'],
    ikon: 'medis',
    warna: '#0F766E',
    hp: { kode: 'trc', pd: 'BPBD', regu: 'TRC Regu 1' },
  },
  DPKP: {
    judul: 'Petugas Damkar',
    instansi: 'DPKP · Pemadam Kebakaran',
    tugas: 'Memadamkan kebakaran dan menyedot genangan. Status berangkat, tiba, dan api padam terkirim dari aplikasi armada DPKP.',
    tidakPerlu: 'Tidak perlu input ulang. Tombol di HP hanya cadangan bila aplikasi belum tersambung.',
    beranda: '/pd/dpkp',
    menu: ['/cara-kerja'],
    ikon: 'api',
    warna: '#C2410C',
    hp: { kode: 'dpkp', pd: 'DPKP', regu: 'Regu 3' },
  },
  DSDABM: {
    judul: 'Petugas Pompa & Jalan',
    instansi: 'DSDABM · Sumber Daya Air & Bina Marga',
    tugas: 'Menyalakan pompa, memastikan air surut, dan membuka jalan setelah pohon tumbang.',
    tidakPerlu: 'Tidak perlu pindah aplikasi. Cukup satu ketukan bila sistem belum tersambung.',
    beranda: '/pd/dsdabm',
    menu: ['/cara-kerja'],
    ikon: 'air',
    warna: '#1D4ED8',
    hp: { kode: 'dsdabm', pd: 'DSDABM', regu: 'Petugas rumah pompa' },
  },
  DINSOS: {
    judul: 'Petugas Dinsos',
    instansi: 'Dinas Sosial',
    tugas: 'Menyalurkan bantuan ke warga terdampak genangan, kebakaran, dan rumah rusak, lalu mencatatnya dengan satu ketukan.',
    tidakPerlu: 'Tidak perlu mengirim data pribadi warga; NIK hanya dicocokkan dalam bentuk sandi (hash).',
    beranda: '/pd/dinsos',
    menu: ['/cara-kerja'],
    ikon: 'warga',
    warna: '#7C3AED',
    hp: { kode: 'dinsos', pd: 'DINSOS', regu: 'Tim Dinsos' },
  },
  WALI_DATA: {
    judul: 'Wali Data',
    instansi: 'Diskominfo',
    tugas: 'Memeriksa mutu data sebelum terbit di Satu Data dan menjaga daftar kode bersama.',
    tidakPerlu: 'Tidak perlu memeriksa baris demi baris: kesalahan ditandai otomatis.',
    beranda: '/mutu',
    menu: ['/mutu', '/registri', '/cara-kerja'],
    ikon: 'perisai',
    warna: '#475569',
  },
};

export const URUTAN_PERAN: Peran[] = ['OPERATOR', 'PIMPINAN', 'WALI_DATA', 'TRC', 'DPKP', 'DSDABM', 'DINSOS'];

/** Peran yang memakai tampilan HP, berurutan. */
export const PERAN_HP: Peran[] = URUTAN_PERAN.filter((p) => INFO_PERAN[p].hp);

/** Cari peran dari kode di alamat /pd/:kode. */
export const peranDariKodeHP = (kode: string): Peran | undefined => PERAN_HP.find((p) => INFO_PERAN[p].hp!.kode === kode.toLowerCase());

/** Nama sistem asal per PD (generik; nama aplikasi asli dikonfirmasi saat uji bersama PD). */
export const SISTEM_PD: Record<KodePD, string> = {
  CC112: 'Command Center 112',
  DPKP: 'Aplikasi armada DPKP',
  DSDABM: 'Sistem operasional DSDABM',
  DINSOS: 'HP petugas Dinsos',
  BPBD: 'Pusdalops BPBD',
};

/** Cara sebuah catatan masuk, dalam bahasa awam. */
export function kataKanal(kanal: Kanal, pd: KodePD): { teks: string; otomatis: boolean } {
  if (kanal === 'WEBHOOK') return { teks: `otomatis dari ${SISTEM_PD[pd]}`, otomatis: true };
  if (kanal === 'BOT') return { teks: 'lewat bot WhatsApp', otomatis: false };
  if (pd === 'BPBD') return { teks: 'dicatat BPBD (operator / tim lapangan)', otomatis: false };
  return { teks: `diketuk petugas ${pd === 'DINSOS' ? 'Dinsos' : pd} di HP`, otomatis: false };
}
