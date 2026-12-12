// Data Pusat Komando CC112.
// AKTUAL  = dari berkas BPBD/Pemkot yang diberikan tim (posko, rumah pompa, patahan, daftar alat, peta risiko).
// CONTOH  = data rekaan untuk demo (unit armada per PD, riwayat genangan per kelurahan). Ganti dengan data asli
//           dengan format yang sama; semua perhitungan membaca dari sini.

import poskoJson from '../data/posko.json';
import pompaJson from '../data/rumah_pompa.json';
import patahanJson from '../data/patahan.json';
import alatJson from '../data/peralatan_bpbd.json';
import risikoJson from '../data/risiko_kelurahan.json';
import { ENTRI_KELURAHAN, WILAYAH } from '../data';
import type { FeatureCollection, MultiLineString } from 'geojson';
import type { KodePD, JenisKejadian, LabelData } from '../types';

export interface Posko {
  id: string;
  nama: string;
  singkat: string;
  alamat: string;
  keterangan: string;
  lat: number;
  lng: number;
  personel_bpbd: number;
  label_data: LabelData;
}
export const POSKO = poskoJson as Posko[];

export interface RumahPompa {
  id: string;
  nama: string;
  alamat: string;
  lat: number;
  lng: number;
}
export const RUMAH_POMPA: RumahPompa[] = (pompaJson as [string, string, number, number][]).map(([nama, alamat, lat, lng], i) => ({
  id: `RP-${String(i + 1).padStart(3, '0')}`,
  nama: nama.replace(/^PA /, 'Rumah Pompa '),
  alamat,
  lat,
  lng,
}));

export const PATAHAN = patahanJson as unknown as FeatureCollection<MultiLineString>;

export interface Alat {
  kategori: string;
  nama: string;
  merk: string;
  jumlah: number | null;
  satuan: string;
  kondisi: string;
}
export const ALAT_BPBD = alatJson as Alat[];

// ------------------------------------------------------------------ peta risiko (raster BPBD, diolah per kelurahan)
interface RisikoMentah {
  bounds: [[number, number], [number, number]];
  peta: Record<string, { nama: string; per: Record<string, { i: number; t: number; c: number }> }>;
}
const RISIKO = risikoJson as unknown as RisikoMentah;
/** [[lngBarat, latUtara], [lngTimur, latSelatan]] */
export const BATAS_RASTER = RISIKO.bounds;
export const PETA_RISIKO = Object.entries(RISIKO.peta).map(([slug, p]) => ({ slug, nama: p.nama.replace('Ekstream', 'Ekstrem') }));
/** Indeks risiko 0..1 (rata-rata piksel peta risiko BPBD di dalam batas kelurahan). */
export function indeksRisiko(slug: string, kode: string): number {
  return RISIKO.peta[slug]?.per[kode]?.i ?? 0;
}
/** Porsi luas kelurahan dengan indeks risiko ≥ 0,6 (tinggi). */
export function porsiRisikoTinggi(slug: string, kode: string): number {
  return RISIKO.peta[slug]?.per[kode]?.t ?? 0;
}

// ------------------------------------------------------------------ kelurahan & kecamatan
export interface Kel {
  kode: string;
  nama: string;
  kecamatan_kode: string;
  kecamatan: string;
  lat: number;
  lng: number;
}
const pusatKel = new Map(ENTRI_KELURAHAN.map((e) => [e.kelurahan_code, e]));
const namaKec = new Map(WILAYAH.kecamatan.map((k) => [k.kode, k.nama]));
export const KELURAHAN: Kel[] = WILAYAH.kelurahan
  .filter((k) => pusatKel.has(k.kode))
  .map((k) => ({
    kode: k.kode,
    nama: k.nama,
    kecamatan_kode: k.kecamatan_kode,
    kecamatan: namaKec.get(k.kecamatan_kode) ?? '',
    lat: pusatKel.get(k.kode)!.lat,
    lng: pusatKel.get(k.kode)!.lng,
  }));
export const kelPerKode = new Map(KELURAHAN.map((k) => [k.kode, k]));
export const KECAMATAN = WILAYAH.kecamatan;

// ------------------------------------------------------------------ unit armada (CONTOH)
export type JenisUnit =
  | 'MOTOR_TRC' // motor Tim Reaksi Cepat + P3K (standar respons 7 menit, paparan CC112)
  | 'RESCUE' // kendaraan rescue double cabin BPBD
  | 'PERAHU' // perahu karet + mesin (dibawa kendaraan)
  | 'LOGISTIK' // truk logistik / tenda / genset
  | 'DAMKAR' // mobil pemadam DPKP
  | 'TANGKI' // tangki air / suplai DPKP
  | 'POMPA_MOBILE' // pompa mobile DSDABM
  | 'AMBULANS' // ambulans PSC 112 / puskesmas
  | 'DAPUR_UMUM' // dapur umum / logistik warga Dinsos
  | 'PATROLI'; // pengaturan lalu lintas Dishub

export const INFO_UNIT: Record<JenisUnit, { label: string; pd: KodePD; warna: string; moda: 'motorcycle' | 'car' | 'truck'; ikon: string }> = {
  MOTOR_TRC: { label: 'Motor TRC + P3K', pd: 'BPBD', warna: '#f59e0b', moda: 'motorcycle', ikon: 'M' },
  RESCUE: { label: 'Rescue BPBD', pd: 'BPBD', warna: '#f97316', moda: 'car', ikon: 'R' },
  PERAHU: { label: 'Perahu karet', pd: 'BPBD', warna: '#38bdf8', moda: 'car', ikon: 'P' },
  LOGISTIK: { label: 'Truk logistik', pd: 'BPBD', warna: '#a3a3a3', moda: 'truck', ikon: 'L' },
  DAMKAR: { label: 'Mobil pemadam', pd: 'DPKP', warna: '#ef4444', moda: 'truck', ikon: 'D' },
  TANGKI: { label: 'Tangki air', pd: 'DPKP', warna: '#fb7185', moda: 'truck', ikon: 'T' },
  POMPA_MOBILE: { label: 'Pompa mobile', pd: 'DSDABM', warna: '#22d3ee', moda: 'truck', ikon: 'S' },
  AMBULANS: { label: 'Ambulans', pd: 'DINKES', warna: '#f8fafc', moda: 'car', ikon: '+' },
  DAPUR_UMUM: { label: 'Dapur umum', pd: 'DINSOS', warna: '#a78bfa', moda: 'truck', ikon: 'U' },
  PATROLI: { label: 'Patroli lalu lintas', pd: 'DISHUB', warna: '#4ade80', moda: 'car', ikon: 'J' },
};

export const WARNA_PD: Record<KodePD, string> = {
  BPBD: '#f97316',
  DPKP: '#ef4444',
  DSDABM: '#22d3ee',
  DINSOS: '#a78bfa',
  DINKES: '#f8fafc',
  DISHUB: '#4ade80',
  CC112: '#facc15',
};

export interface Unit {
  id: string;
  jenis: JenisUnit;
  pd: KodePD;
  nama: string;
  /** Nama markas (posko / pos / rumah pompa). */
  markas: string;
  lat: number;
  lng: number;
  personel: number;
  /** Kapasitas utama dalam kalimat pendek. */
  kapasitas: string;
  /** Angka kapasitas untuk perbandingan (orang, liter, liter/detik, porsi). */
  kapasitasNilai: number;
  /** Peralatan yang biasa dibawa (nama sama dengan daftar alat BPBD bila ada). */
  membawa: string[];
  label_data: LabelData;
  catatan?: string;
}

const posko = (singkat: string) => POSKO.find((p) => p.singkat === singkat)!;
const rp = (nama: string) => RUMAH_POMPA.find((r) => r.nama.toLowerCase().includes(nama.toLowerCase())) ?? RUMAH_POMPA[0];
const kel = (nama: string) => KELURAHAN.find((k) => k.nama.toLowerCase() === nama.toLowerCase()) ?? KELURAHAN[0];

function buatUnit(): Unit[] {
  const u: Unit[] = [];
  let n = 0;
  const id = (p: string) => `${p}-${String(++n).padStart(2, '0')}`;

  // BPBD: tiap posko terpadu (lokasi & personel AKTUAL; jumlah kendaraan CONTOH)
  for (const p of POSKO) {
    const motor = p.personel_bpbd >= 6 ? 2 : 1;
    for (let i = 1; i <= motor; i++)
      u.push({
        id: id('TRC'), jenis: 'MOTOR_TRC', pd: 'BPBD', nama: `TRC ${p.singkat} ${i}`, markas: p.nama, lat: p.lat, lng: p.lng,
        personel: 2, kapasitas: '2 petugas, P3K, APD', kapasitasNilai: 2,
        membawa: ['Tabung Oksigen', 'Tandu Lipat', 'Velbet BPBD', 'Hand Talky', 'Thermogun'], label_data: 'CONTOH',
      });
    u.push({
      id: id('RSC'), jenis: 'RESCUE', pd: 'BPBD', nama: `Rescue ${p.singkat}`, markas: p.nama, lat: p.lat, lng: p.lng,
      personel: Math.max(2, p.personel_bpbd - motor * 2), kapasitas: `${Math.max(2, p.personel_bpbd - motor * 2)} petugas, alat potong, tali`, kapasitasNilai: Math.max(2, p.personel_bpbd - motor * 2),
      membawa: ['Chainsaw', 'Tali Kernmantel', 'Lampu Sorot Led', 'Genset', 'Mesin Alkon', 'Selang Penyedotan', 'Trafic Cone', 'Tangga'], label_data: 'CONTOH',
    });
  }
  for (const s of ['Jemursari', 'Surabaya Utara', 'Kedung Cowek', 'Surabaya Timur', 'Surabaya Barat']) {
    const p = posko(s);
    u.push({
      id: id('PRH'), jenis: 'PERAHU', pd: 'BPBD', nama: `Perahu ${p.singkat}`, markas: p.nama, lat: p.lat, lng: p.lng,
      personel: 4, kapasitas: 'perahu karet 8 orang + mesin 25 PK', kapasitasNilai: 8,
      membawa: ['Perahu Karet PVC', 'Mesin Perahu 25 PH', 'Pelampung', 'Ring Buoy', 'Dayung'], label_data: 'CONTOH',
    });
  }
  const jm = posko('Jemursari');
  u.push({
    id: id('LOG'), jenis: 'LOGISTIK', pd: 'BPBD', nama: 'Truk Logistik BPBD', markas: jm.nama, lat: jm.lat, lng: jm.lng,
    personel: 3, kapasitas: 'tenda, genset, lighting tower, velbet', kapasitasNilai: 3,
    membawa: ['Tenda', 'Genset', 'Lighting Tower', 'Velbet BPBD', 'Tandon'], label_data: 'CONTOH',
  });

  // DPKP: pos pemadam (lokasi CONTOH: memakai titik posko/kantor yang ada; ganti dengan daftar pos DPKP)
  const posDamkar: [string, number, number][] = [
    ['Pos Damkar Wiyung (PMK Wiyung)', posko('Wiyung').lat, posko('Wiyung').lng],
    ['Pos Damkar Pusat', kel('Bubutan').lat, kel('Bubutan').lng],
    ['Pos Damkar Timur', kel('Rungkut Kidul').lat, kel('Rungkut Kidul').lng],
    ['Pos Damkar Utara', kel('Kenjeran').lat, kel('Kenjeran').lng],
    ['Pos Damkar Barat', kel('Tandes').lat, kel('Tandes').lng],
    ['Pos Damkar Selatan', kel('Jambangan').lat, kel('Jambangan').lng],
  ];
  posDamkar.forEach(([nama, lat, lng], i) => {
    u.push({
      id: id('DMK'), jenis: 'DAMKAR', pd: 'DPKP', nama: `Damkar ${nama.replace('Pos Damkar ', '').replace(' (PMK Wiyung)', '')}`, markas: nama, lat, lng,
      personel: 6, kapasitas: 'tangki 5.000 L, pompa 1.500 L/menit', kapasitasNilai: 5000,
      membawa: ['Selang', 'Apar', 'Chainsaw', 'Tangga', 'Alat sedot air'], label_data: 'CONTOH',
      catatan: i === 0 ? 'Markas = PMK Wiyung (AKTUAL, sama dengan Posko Terpadu Wiyung)' : 'Lokasi pos = titik pusat kelurahan (CONTOH)',
    });
    if (i < 3)
      u.push({
        id: id('TGK'), jenis: 'TANGKI', pd: 'DPKP', nama: `Suplai Air ${nama.replace('Pos Damkar ', '').replace(' (PMK Wiyung)', '')}`, markas: nama, lat, lng,
        personel: 3, kapasitas: 'tangki 10.000 L', kapasitasNilai: 10000, membawa: ['Selang'], label_data: 'CONTOH',
      });
  });

  // DSDABM: pompa mobile disiagakan di rumah pompa (lokasi rumah pompa AKTUAL)
  for (const nama of ['Kenari', 'Bratang', 'Kutisari', 'Darmokali', 'Morokrembangan', 'Kalisari']) {
    const r = rp(nama);
    u.push({
      id: id('PMP'), jenis: 'POMPA_MOBILE', pd: 'DSDABM', nama: `Pompa Mobile ${r.nama.replace('Rumah Pompa ', '')}`, markas: r.nama, lat: r.lat, lng: r.lng,
      personel: 3, kapasitas: 'pompa 250 L/detik + selang 100 m', kapasitasNilai: 250,
      membawa: ['Pompa mobile', 'Selang Penyedotan', 'Genset'], label_data: 'CONTOH',
    });
  }

  // Dinkes / PSC 112: ambulans di puskesmas rawat inap (nama dari paparan CC112; titik = pusat kelurahan, CONTOH)
  for (const nama of ['Tanah Kali Kedinding', 'Jagir', 'Medokan Ayu', 'Kedurus', 'Simolawang', 'Balongsari', 'Gunung Anyar']) {
    const k = kel(nama);
    u.push({
      id: id('AMB'), jenis: 'AMBULANS', pd: 'DINKES', nama: `Ambulans PKM ${k.nama}`, markas: `PKM ${k.nama}`, lat: k.lat, lng: k.lng,
      personel: 3, kapasitas: '1 pasien tandu + 2 nakes', kapasitasNilai: 1,
      membawa: ['Tabung Oksigen', 'Tandu Strecher', 'AED'], label_data: 'CONTOH',
    });
  }

  // Dinsos: dapur umum / logistik warga
  for (const [s, ket] of [['Surabaya Pusat', 'Gudang Dinsos Pusat'], ['Surabaya Timur', 'Gudang Dinsos Timur']] as const) {
    const p = posko(s);
    u.push({
      id: id('DPU'), jenis: 'DAPUR_UMUM', pd: 'DINSOS', nama: `Dapur Umum ${p.singkat.replace('Surabaya ', '')}`, markas: ket, lat: p.lat + 0.0015, lng: p.lng + 0.0015,
      personel: 6, kapasitas: '500 porsi / hari, selimut, matras', kapasitasNilai: 500,
      membawa: ['Alat Masak', 'Velbet Kemensos', 'Tenda'], label_data: 'CONTOH',
    });
  }

  // Dishub: patroli (Posko Selatan = Kantor Dishub, AKTUAL)
  for (const s of ['Surabaya Selatan', 'Surabaya Pusat', 'Dukuh Pakis']) {
    const p = posko(s);
    u.push({
      id: id('DSH'), jenis: 'PATROLI', pd: 'DISHUB', nama: `Patroli Dishub ${p.singkat.replace('Surabaya ', '')}`, markas: p.nama, lat: p.lat, lng: p.lng,
      personel: 2, kapasitas: 'rekayasa lalu lintas, cone, rambu', kapasitasNilai: 2,
      membawa: ['Trafic Cone', 'Rambu portabel'], label_data: 'CONTOH',
    });
  }
  return u;
}

export const UNIT: Unit[] = buatUnit();
export const unitPerId = new Map(UNIT.map((u) => [u.id, u]));

// ------------------------------------------------------------------ riwayat genangan/banjir per kelurahan (CONTOH)
// Dibangkitkan dari indeks risiko banjir BPBD (AKTUAL) × pola musim hujan, dengan benih tetap supaya sama
// di setiap komputer. Ganti dengan riwayat kejadian ber-lokasi dari aplikasi SIAGA 112 bila tersedia.

/** Pengali musiman Jan..Des (musim hujan Nov–Mar). */
export const POLA_MUSIM = [1.9, 1.8, 1.4, 0.8, 0.35, 0.15, 0.08, 0.06, 0.12, 0.35, 1.0, 1.7];
export const TAHUN_RIWAYAT = [2022, 2023, 2024, 2025, 2026];

function rng(benih: number) {
  let a = benih >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function poisson(lambda: number, r: () => number): number {
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= r();
  } while (p > L && k < 50);
  return k - 1;
}

export interface TitikRiwayat {
  id: string;
  kode: string;
  tahun: number;
  bulan: number; // 0..11
  lat: number;
  lng: number;
  tinggi_cm: number;
}

function buatRiwayat(): { titik: TitikRiwayat[]; perKel: Map<string, number[]> } {
  const r = rng(20261212);
  const titik: TitikRiwayat[] = [];
  const perKel = new Map<string, number[]>();
  for (const k of KELURAHAN) {
    const idx = indeksRisiko('banjir', k.kode);
    const tinggi = porsiRisikoTinggi('banjir', k.kode);
    // laju dasar per bulan rata-rata (kejadian/bulan)
    const laju = 0.02 + 0.55 * idx ** 2.2 + 0.5 * tinggi;
    const bulanan = new Array(12).fill(0);
    for (const th of TAHUN_RIWAYAT) {
      const sampai = th === 2026 ? 11 : 12;
      for (let b = 0; b < sampai; b++) {
        const n = poisson(laju * POLA_MUSIM[b], r);
        bulanan[b] += n;
        for (let i = 0; i < n; i++)
          titik.push({
            id: `RW-${k.kode}-${th}${b}-${i}`,
            kode: k.kode,
            tahun: th,
            bulan: b,
            lat: k.lat + (r() - 0.5) * 0.008,
            lng: k.lng + (r() - 0.5) * 0.008,
            tinggi_cm: Math.round(10 + r() * 40 + idx * 30),
          });
      }
    }
    perKel.set(k.kode, bulanan);
  }
  return { titik, perKel };
}

const RIW = buatRiwayat();
export const RIWAYAT_GENANGAN = RIW.titik;
/** Jumlah kejadian per bulan (Jan..Des) per kelurahan, dijumlah 2022–2026. */
export const RIWAYAT_PER_KEL = RIW.perKel;

/** Kerawanan genangan musim hujan per kelurahan 0..1: gabungan frekuensi riwayat dan indeks risiko BPBD. */
export const KERAWANAN: Map<string, number> = (() => {
  const musimHujan = (b: number[]) => b[0] + b[1] + b[2] + b[10] + b[11];
  const maks = Math.max(...[...RIWAYAT_PER_KEL.values()].map(musimHujan), 1);
  return new Map(
    KELURAHAN.map((k) => [k.kode, 0.6 * (musimHujan(RIWAYAT_PER_KEL.get(k.kode)!) / maks) + 0.4 * indeksRisiko('banjir', k.kode)]),
  );
})();

/** Kebutuhan unit per jenis kejadian (ASUMSI tim, dikonfirmasi BPBD). */
export interface Peran {
  kode: string;
  label: string;
  jenis: JenisUnit[];
  jumlah: number;
  wajib: boolean;
  alasan: string;
}

export function kebutuhanUnit(jenis: JenisKejadian, tinggiCm = 0): Peran[] {
  const trc: Peran = { kode: 'TRC', label: 'Validasi & pertolongan pertama', jenis: ['MOTOR_TRC'], jumlah: 1, wajib: true, alasan: 'Motor TRC paling cepat menembus macet (standar respons 7 menit).' };
  const amb: Peran = { kode: 'AMB', label: 'Ambulans', jenis: ['AMBULANS'], jumlah: 1, wajib: true, alasan: 'Ada potensi korban luka.' };
  const lalin: Peran = { kode: 'LALIN', label: 'Pengaturan lalu lintas', jenis: ['PATROLI'], jumlah: 1, wajib: false, alasan: 'Jalan tertutup / rawan macet di sekitar lokasi.' };
  switch (jenis) {
    case 'GENANGAN':
      return [
        trc,
        { kode: 'POMPA', label: 'Penyedotan air', jenis: ['POMPA_MOBILE'], jumlah: 1, wajib: true, alasan: 'Genangan di jalan: pompa mobile DSDABM terdekat.' },
        { kode: 'SEDOT', label: 'Bantuan sedot (Damkar)', jenis: ['DAMKAR'], jumlah: 1, wajib: tinggiCm >= 40, alasan: 'Genangan ≥ 40 cm: tambah unit sedot DPKP.' },
        ...(tinggiCm >= 50 ? [{ kode: 'DAPUR', label: 'Bantuan warga', jenis: ['DAPUR_UMUM'] as JenisUnit[], jumlah: 1, wajib: false, alasan: 'Air masuk rumah: siapkan makanan siap saji.' }] : []),
      ];
    case 'BANJIR':
      return [
        trc,
        { kode: 'EVAK', label: 'Evakuasi air', jenis: ['PERAHU'], jumlah: 1, wajib: true, alasan: 'Banjir: perahu karet untuk evakuasi warga.' },
        { kode: 'POMPA', label: 'Penyedotan air', jenis: ['POMPA_MOBILE'], jumlah: 2, wajib: true, alasan: 'Debit besar: dua pompa mobile.' },
        { kode: 'DAPUR', label: 'Dapur umum', jenis: ['DAPUR_UMUM'], jumlah: 1, wajib: true, alasan: 'Warga mengungsi: makanan & selimut.' },
        { kode: 'LOG', label: 'Tenda & penerangan', jenis: ['LOGISTIK'], jumlah: 1, wajib: false, alasan: 'Posko pengungsian sementara.' },
        { ...amb, wajib: false },
      ];
    case 'KEBAKARAN':
      return [
        { kode: 'DMK', label: 'Pemadaman', jenis: ['DAMKAR'], jumlah: 2, wajib: true, alasan: 'Kebakaran bangunan: minimal dua mobil pemadam.' },
        { kode: 'AIR', label: 'Suplai air', jenis: ['TANGKI'], jumlah: 1, wajib: true, alasan: 'Cadangan air untuk pemadaman lanjutan.' },
        amb,
        { ...lalin, wajib: true },
        { kode: 'RSC', label: 'Rescue & pendataan', jenis: ['RESCUE'], jumlah: 1, wajib: false, alasan: 'Pendataan korban & kerusakan.' },
      ];
    case 'KEBAKARAN_LAHAN':
      return [
        { kode: 'DMK', label: 'Pemadaman', jenis: ['DAMKAR'], jumlah: 1, wajib: true, alasan: 'Lahan kosong: satu mobil pemadam.' },
        { kode: 'AIR', label: 'Suplai air', jenis: ['TANGKI'], jumlah: 1, wajib: false, alasan: 'Lahan luas: tambahan air.' },
        trc,
      ];
    case 'POHON_TUMBANG':
      return [
        { kode: 'RSC', label: 'Pemotongan pohon', jenis: ['RESCUE', 'DAMKAR'], jumlah: 1, wajib: true, alasan: 'Butuh chainsaw dan tali.' },
        { ...lalin, wajib: true },
        { ...trc, wajib: false },
      ];
    case 'RUMAH_RUSAK':
      return [
        { kode: 'RSC', label: 'Rescue & asesmen', jenis: ['RESCUE'], jumlah: 1, wajib: true, alasan: 'Asesmen struktur dan pencarian korban.' },
        { kode: 'DMK', label: 'Bantuan Damkar', jenis: ['DAMKAR'], jumlah: 1, wajib: false, alasan: 'Bila ada korban terjebak.' },
        { kode: 'DAPUR', label: 'Bantuan warga', jenis: ['DAPUR_UMUM'], jumlah: 1, wajib: false, alasan: 'Keluarga kehilangan tempat tinggal.' },
        { ...amb, wajib: false },
      ];
    case 'KECELAKAAN':
      return [amb, { ...trc, label: 'Pertolongan pertama' }, { ...lalin, wajib: true }];
    case 'DARURAT_MEDIS':
      return [amb, { ...trc, label: 'Pertolongan pertama (P3K)' }];
  }
}

/** Sarpras yang disarankan dibawa per jenis kejadian: kata kunci → dicocokkan dengan daftar alat BPBD (AKTUAL). */
const KATA_SARPRAS: Record<JenisKejadian, string[]> = {
  GENANGAN: ['Mesin Alkon', 'Selang Penyedotan', 'Lampu Sorot', 'Genset', 'Trafic Cone', 'Hand Talky'],
  BANJIR: ['Perahu Karet', 'Mesin Perahu 25', 'Pelampung', 'Ring Buoy', 'Dayung', 'Tenda', 'Velbet', 'Genset', 'Lighting Tower', 'Mega Phone'],
  KEBAKARAN: ['Apar', 'Tabung Oksigen', 'Tandu', 'Lampu Sorot', 'Mega Phone', 'Trafic Cone'],
  KEBAKARAN_LAHAN: ['Apar', 'Mesin Sprayer', 'Tandon', 'Mesin Alkon'],
  POHON_TUMBANG: ['Chainsaw', 'Tali', 'Tangga', 'Trafic Cone', 'Lampu Sorot', 'Chain Block'],
  RUMAH_RUSAK: ['Chain Block', 'Tripod Rescue', 'Webing', 'Lampu Sorot', 'Genset', 'Terpal', 'Tandu'],
  KECELAKAAN: ['Tandu', 'Tabung Oksigen', 'Trafic Cone', 'Lampu Sorot'],
  DARURAT_MEDIS: ['Tabung Oksigen', 'Tandu', 'Kursi Roda', 'Thermogun'],
};

export function sarprasDisarankan(jenis: JenisKejadian): { kata: string; alat: Alat[]; total: number }[] {
  return KATA_SARPRAS[jenis].map((kata) => {
    const alat = ALAT_BPBD.filter((a) => a.nama.toLowerCase().includes(kata.toLowerCase()));
    return { kata, alat, total: alat.reduce((s, a) => s + (a.jumlah ?? 0), 0) };
  });
}
