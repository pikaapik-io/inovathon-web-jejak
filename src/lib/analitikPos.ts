// Halaman Analitik: titik rawan dari log kejadian dan usulan letak posko.
//
// Yang resmi: jumlah kejadian per jenis dan per wilayah kota, serta 10 ruas rawan kecelakaan (paparan CC112 2026).
// Yang perkiraan: pembagian angka itu ke tiap kelurahan, karena log resmi yang terbuka tidak memuat kelurahan.
//   - kejadian umum dibagi menurut kepadatan kegiatan (jalan dan tempat bernama, OpenStreetMap)
//   - kecelakaan di ruas rawan ditaruh di kelurahan yang dilewati ruas itu
//   - genangan dan angin/pohon memakai indeks peta risiko bencana
// Bila petugas memuat log sendiri (CSV berkoordinat atau berkode kelurahan), pembagian ini diganti hitungan langsung.

import dasarJson from '../data/analitik_dasar.json';
import { infoKelurahan, kelurahanDariTitik } from '../data';
import { CC112, indeksRisiko, POSKO } from '../data/bpbd';
import { uraiCsv } from './periksaCsv';

const DASAR = dasarJson as unknown as {
  jam: number;
  posko: string[];
  kelurahan: string[];
  calon: [number, number][];
  menit: number[][];
  aktivitas: Record<string, number>;
  ruas: Record<string, Record<string, number>>;
};

export const KEL = DASAR.kelurahan;
export const JAM_HITUNG = DASAR.jam;
const nomorKel = new Map(KEL.map((k, i) => [k, i]));

export type WilayahKota = 'Pusat' | 'Timur' | 'Barat' | 'Utara' | 'Selatan';
/** Pembagian kecamatan ke lima wilayah kota Surabaya. */
export const KECAMATAN_WILAYAH: Record<WilayahKota, string[]> = {
  Pusat: ['Tegalsari', 'Genteng', 'Bubutan', 'Simokerto'],
  Timur: ['Tambaksari', 'Gubeng', 'Rungkut', 'Tenggilis Mejoyo', 'Gunung Anyar', 'Sukolilo', 'Mulyorejo'],
  Barat: ['Benowo', 'Pakal', 'Asemrowo', 'Sukomanunggal', 'Tandes', 'Sambikerep', 'Lakarsantri'],
  Utara: ['Bulak', 'Kenjeran', 'Semampir', 'Pabean Cantian', 'Krembangan'],
  Selatan: ['Wonokromo', 'Wonocolo', 'Wiyung', 'Karang Pilang', 'Jambangan', 'Gayungan', 'Dukuh Pakis', 'Sawahan'],
};
const rapat = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');
const wilayahKec = new Map(Object.entries(KECAMATAN_WILAYAH).flatMap(([w, ks]) => ks.map((k) => [rapat(k), w as WilayahKota] as const)));
export const wilayahKelurahan = (kode: string): WilayahKota | undefined => wilayahKec.get(rapat(infoKelurahan(kode).kecamatan));
const WIL = KEL.map(wilayahKelurahan);

export type JenisLog = 'SEMUA' | 'KECELAKAAN' | 'KEBAKARAN' | 'GENANGAN' | 'ANGIN';
export const JENIS_LOG: { id: JenisLog; label: string; jumlah: number; cara: string }[] = [
  {
    id: 'SEMUA',
    label: 'Semua kejadian',
    jumlah: Object.values(CC112.kejadian_per_wilayah).reduce((a, b) => a + b, 0),
    cara: 'Jumlah per wilayah kota dari data resmi. Pembagian ke kelurahan adalah perkiraan dari kepadatan kegiatan, ruas rawan kecelakaan, dan peta risiko.',
  },
  { id: 'KECELAKAAN', label: 'Kecelakaan', jumlah: CC112.kejadian_per_jenis.Kecelakaan, cara: 'Kecelakaan di 10 ruas rawan (data resmi) ditaruh di kelurahan yang dilewati. Sisanya dibagi menurut wilayah dan kepadatan kegiatan.' },
  { id: 'KEBAKARAN', label: 'Kebakaran', jumlah: CC112.kejadian_per_jenis.Kebakaran, cara: 'Jumlah sekota dari data resmi, dibagi menurut porsi wilayah dan kepadatan kegiatan.' },
  { id: 'GENANGAN', label: 'Genangan', jumlah: CC112.kejadian_per_jenis.Genangan, cara: 'Jumlah sekota dari data resmi, dibagi menurut indeks banjir di peta risiko dan kepadatan kegiatan.' },
  { id: 'ANGIN', label: 'Angin & pohon', jumlah: CC112.kejadian_per_jenis['Angin kencang'], cara: 'Jumlah sekota dari data resmi, dibagi menurut indeks cuaca ekstrem di peta risiko dan kepadatan kegiatan.' },
];

const jumlah = (a: number[]) => a.reduce((x, y) => x + y, 0);
const bagi = (total: number, bobot: number[]) => {
  const s = jumlah(bobot) || 1;
  return bobot.map((b) => (total * b) / s);
};
const AKTIVITAS = KEL.map((k) => DASAR.aktivitas[k] + 1);
/** Bagi `total` menurut porsi resmi tiap wilayah, lalu menurut kepadatan kegiatan di dalam wilayah. */
function bagiWilayah(total: number): number[] {
  const per = CC112.kejadian_per_wilayah;
  const semua = jumlah(Object.values(per));
  const hasil = KEL.map(() => 0);
  for (const [w, n] of Object.entries(per)) {
    const b = bagi((total * n) / semua, AKTIVITAS.map((a, i) => (WIL[i] === w ? a : 0)));
    b.forEach((x, i) => (hasil[i] += x));
  }
  return hasil;
}

function susunBeban(): Record<JenisLog, number[]> {
  const j = CC112.kejadian_per_jenis;
  const diRuas = KEL.map(() => 0);
  for (const [nama, n] of Object.entries(CC112.ruas_rawan))
    for (const [kode, porsi] of Object.entries(DASAR.ruas[nama] ?? {})) diRuas[nomorKel.get(kode)!] += n * porsi;
  const sisa = bagiWilayah(j.Kecelakaan - jumlah(diRuas));
  const KECELAKAAN = diRuas.map((x, i) => x + sisa[i]);
  const KEBAKARAN = bagiWilayah(j.Kebakaran);
  const GENANGAN = bagi(j.Genangan, KEL.map((k, i) => AKTIVITAS[i] * indeksRisiko(k, 'BANJIR')));
  const ANGIN = bagi(j['Angin kencang'], KEL.map((k, i) => AKTIVITAS[i] * indeksRisiko(k, 'CUACA_EKSTREM')));
  const total = JENIS_LOG[0].jumlah;
  const lain = bagiWilayah(total - j.Kecelakaan - j.Kebakaran - j.Genangan - j['Angin kencang']);
  // jumlah tiap wilayah dikembalikan persis ke angka resmi
  const kasar = lain.map((x, i) => x + KECELAKAAN[i] + KEBAKARAN[i] + GENANGAN[i] + ANGIN[i]);
  const SEMUA = kasar.map(() => 0);
  for (const [w, n] of Object.entries(CC112.kejadian_per_wilayah))
    bagi(n, kasar.map((x, i) => (WIL[i] === w ? x : 0))).forEach((x, i) => (SEMUA[i] += x));
  return { SEMUA, KECELAKAAN, KEBAKARAN, GENANGAN, ANGIN };
}
/** Perkiraan jumlah kejadian per kelurahan (urutan = KEL), Januari–November 2026. */
export const BEBAN: Record<JenisLog, number[]> = susunBeban();

// ------------------------------------------------------------------ log milik petugas
export interface LogSendiri {
  beban: number[];
  terpakai: number;
  /** baris tanpa lokasi yang bisa dibaca */
  dilewati: number;
}
const NAMA_LAT = /^(lat|latitude|lintang|y)$/;
const NAMA_LNG = /^(lng|lon|long|longitude|bujur|x)$/;
const NAMA_KODE = /^(kode_?kelurahan|kelurahan_?(code|kode)|kode_?wilayah|kode_?kel)$/;

/** Hitung kejadian per kelurahan dari CSV. Hanya kolom lokasi yang dibaca; isi lain tidak disentuh. */
export function bacaLog(teks: string): LogSendiri | { galat: string } {
  const { baris } = uraiCsv(teks);
  if (baris.length < 2) return { galat: 'Berkas kosong atau hanya berisi judul kolom.' };
  const judul = baris[0].map((s) => s.trim().toLowerCase().replace(/[\s-]+/g, '_'));
  const iLat = judul.findIndex((s) => NAMA_LAT.test(s));
  const iLng = judul.findIndex((s) => NAMA_LNG.test(s));
  const iKode = judul.findIndex((s) => NAMA_KODE.test(s));
  if (iKode < 0 && (iLat < 0 || iLng < 0)) return { galat: 'Tidak ada kolom lokasi. Berkas perlu kolom lat dan lng, atau kode_kelurahan.' };
  const perDigit = new Map(KEL.map((k, i) => [k.replace(/\D/g, ''), i]));
  const beban = KEL.map(() => 0);
  let terpakai = 0;
  for (const b of baris.slice(1)) {
    let i = iKode >= 0 ? perDigit.get((b[iKode] ?? '').replace(/\D/g, '')) : undefined;
    if (i === undefined && iLat >= 0 && iLng >= 0 && b[iLat]?.trim() && b[iLng]?.trim()) {
      const e = kelurahanDariTitik(Number(b[iLat].trim().replace(',', '.')), Number(b[iLng].trim().replace(',', '.')));
      if (e) i = nomorKel.get(e.kelurahan_code);
    }
    if (i === undefined) continue;
    beban[i]++;
    terpakai++;
  }
  if (!terpakai) return { galat: 'Tidak ada baris dengan lokasi di dalam Surabaya yang bisa dibaca.' };
  return { beban, terpakai, dilewati: baris.length - 1 - terpakai };
}

/** Log buatan untuk mencoba fitur: 600 titik, sengaja lebih padat di barat dan pesisir utara. */
export function logContoh(): string {
  let s = 112;
  const acak = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const bobot = BEBAN.SEMUA.map((b, i) => b * (WIL[i] === 'Barat' ? 2.6 : WIL[i] === 'Utara' ? 1.8 : 0.7));
  const total = jumlah(bobot);
  const keluar = ['tanggal,jenis,kode_kelurahan'];
  for (let n = 0; n < 600; n++) {
    let r = acak() * total;
    let i = 0;
    while (i < bobot.length - 1 && (r -= bobot[i]) > 0) i++;
    keluar.push(`2026-${String(1 + Math.floor(acak() * 11)).padStart(2, '0')}-${String(1 + Math.floor(acak() * 28)).padStart(2, '0')},kejadian,${KEL[i]}`);
  }
  return keluar.join('\n');
}

// ------------------------------------------------------------------ letak posko
export interface Letak {
  /** PT-xx, atau "baru" untuk posko tambahan */
  id: string;
  nama: string;
  lat: number;
  lng: number;
  /** baris di matriks waktu */
  baris: number;
  /** kelurahan tujuan bila letaknya usulan */
  usulan?: string;
}
export const LETAK_KINI: Letak[] = POSKO.map((p) => ({ id: p.id, nama: p.nama.replace('Posko Terpadu ', 'Posko '), lat: p.lat, lng: p.lng, baris: DASAR.posko.indexOf(p.id) }));
/** Calon letak posko di kelurahan ke-j (urutan KEL): jalan terdekat dari pusat kegiatannya. */
export const titikCalon = (j: number): [number, number] => DASAR.calon[j];
const barisKel = (j: number) => DASAR.posko.length + j;

/** Menit tiba dari posko terdekat ke tiap kelurahan, beserta posko itu. */
export function layanan(letak: Letak[]): { menit: number[]; oleh: number[] } {
  const menit = KEL.map(() => Infinity);
  const oleh = KEL.map(() => -1);
  letak.forEach((p, n) => {
    const b = DASAR.menit[p.baris];
    for (let j = 0; j < KEL.length; j++)
      if (b[j] < menit[j]) {
        menit[j] = b[j];
        oleh[j] = n;
      }
  });
  return { menit, oleh };
}

export interface Ukuran {
  /** rata-rata menit tiba per kejadian */
  rata: number;
  /** porsi kejadian yang terjangkau dalam standar 7 menit */
  tepat: number;
  /** porsi kejadian yang menunggu lebih dari 20 menit */
  lama: number;
  terlama: { kode: string; menit: number };
}
export function ukur(letak: Letak[], beban: number[]): Ukuran {
  const { menit } = layanan(letak);
  const total = jumlah(beban) || 1;
  let w = 0, ok = 0, lama = 0, t = 0;
  for (let j = 0; j < KEL.length; j++) {
    w += menit[j] * beban[j];
    if (menit[j] <= CC112.standar_respons_menit) ok += beban[j];
    if (menit[j] > 20) lama += beban[j];
    if (menit[j] > menit[t]) t = j;
  }
  return { rata: w / total, tepat: ok / total, lama: lama / total, terlama: { kode: KEL[t], menit: menit[t] } };
}

export interface Usulan {
  jenis: 'PINDAH' | 'TAMBAH';
  dari: Letak | null;
  ke: Letak;
  kode: string;
  jarak_km: number;
  sebelum: Ukuran;
  sesudah: Ukuran;
  /** kelurahan yang paling terbantu: menit sebelum → sesudah */
  terbantu: { kode: string; dari: number; ke: number }[];
  /** kelurahan yang jadi lebih lama, diurutkan dari tambahan waktu terbesar */
  melambat: { kode: string; dari: number; ke: number }[];
}

const jarakKm = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) =>
  Math.hypot((a.lat - b.lat) * 110.57, (a.lng - b.lng) * 111.32 * Math.cos((a.lat * Math.PI) / 180));

/** Usulan di bawah perbaikan rata-rata ini (menit) tidak ditampilkan: tidak sepadan dengan biaya pindah. */
export const PERBAIKAN_MIN = 0.05;

/**
 * Cari letak yang paling mengurangi rata-rata waktu tiba: langkah demi langkah, tiap langkah mencoba semua
 * kelurahan untuk tiap posko. Tiap posko dipindah paling banyak sekali.
 */
export function usulkanLetak(beban: number[], pindah: number, tambah: number): { letak: Letak[]; usulan: Usulan[] } {
  let letak = LETAK_KINI;
  const usulan: Usulan[] = [];
  const total = jumlah(beban) || 1;
  const langkah = (jenis: Usulan['jenis']): boolean => {
    const kini = ukur(letak, beban);
    let terbaik = { skor: kini.rata - PERBAIKAN_MIN, n: -1, j: -1 };
    const calonPindah = jenis === 'PINDAH' ? letak.map((_, n) => n).filter((n) => !letak[n].usulan) : [-1];
    for (const n of calonPindah) {
      const { menit } = layanan(n < 0 ? letak : letak.filter((_, i) => i !== n));
      for (let j = 0; j < KEL.length; j++) {
        if (letak.some((p, i) => i !== n && p.usulan === KEL[j])) continue;
        const b = DASAR.menit[barisKel(j)];
        let w = 0;
        for (let i = 0; i < KEL.length; i++) w += Math.min(menit[i], b[i]) * beban[i];
        if (w / total < terbaik.skor) terbaik = { skor: w / total, n, j };
      }
    }
    if (terbaik.j < 0) return false;
    const kode = KEL[terbaik.j];
    const dari = terbaik.n < 0 ? null : letak[terbaik.n];
    const ke: Letak = { id: dari?.id ?? `baru-${usulan.length}`, nama: dari?.nama ?? 'Posko baru', lat: titikCalon(terbaik.j)[0], lng: titikCalon(terbaik.j)[1], baris: barisKel(terbaik.j), usulan: kode };
    const baru = dari ? letak.map((p) => (p === dari ? ke : p)) : [...letak, ke];
    const a = layanan(letak).menit;
    const b = layanan(baru).menit;
    const ubah = KEL.map((k, i) => ({ kode: k, dari: a[i], ke: b[i], bobot: (a[i] - b[i]) * beban[i] }));
    usulan.push({
      jenis,
      dari,
      ke,
      kode,
      jarak_km: dari ? jarakKm(dari, ke) : 0,
      sebelum: kini,
      sesudah: ukur(baru, beban),
      terbantu: ubah.filter((u) => u.dari - u.ke >= 1).sort((x, y) => y.bobot - x.bobot).slice(0, 3).map(({ kode: k, dari: d, ke: e }) => ({ kode: k, dari: d, ke: e })),
      melambat: ubah.filter((u) => u.ke - u.dari >= 1).sort((x, y) => y.ke - y.dari - (x.ke - x.dari)).map(({ kode: k, dari: d, ke: e }) => ({ kode: k, dari: d, ke: e })),
    });
    letak = baru;
    return true;
  };
  for (let i = 0; i < pindah && langkah('PINDAH'); i++);
  for (let i = 0; i < tambah && langkah('TAMBAH'); i++);
  return { letak, usulan };
}

export interface TitikRawan {
  kode: string;
  jumlah: number;
  menit: number;
  oleh: string;
}
/** Kelurahan dengan kejadian terbanyak beserta waktu tiba posko terdekat saat ini. */
export function titikRawan(beban: number[], letak: Letak[] = LETAK_KINI): TitikRawan[] {
  const { menit, oleh } = layanan(letak);
  return KEL.map((kode, i) => ({ kode, jumlah: beban[i], menit: menit[i], oleh: letak[oleh[i]].nama })).sort((a, b) => b.jumlah - a.jumlah);
}
