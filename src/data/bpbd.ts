// Data dari kunjungan ke BPBD Kota Surabaya (Desember 2026), diolah oleh scripts/build_data_bpbd.py
// dan scripts/build_risiko_krb.py. Label per berkas:
//   AKTUAL  posko terpadu, personel & wilayah layanan, rumah pompa, daftar peralatan, patahan, peta risiko (KRB)
//   CONTOH  lokasi faskes dan pos damkar (OpenStreetMap, belum dicek dinas terkait)
// Hal yang belum ada di berkas BPBD dan dibuat sebagai CONTOH ada di src/lib/sarana.ts dan src/lib/siaga.ts.

import poskoJson from './bpbd/posko.json';
import pompaJson from './bpbd/rumah_pompa.json';
import alatJson from './bpbd/peralatan.json';
import patahanJson from './bpbd/patahan.json';
import faskesJson from './bpbd/faskes.json';
import damkarJson from './bpbd/damkar.json';
import risikoJson from './bpbd/risiko_kelurahan.json';
import mutuJson from './bpbd/mutu_sumber.json';
import type { LabelData } from '../types';

export interface Posko {
  id: string; // PT-01 … PT-10 (asset_id bersama)
  nama: string;
  alamat: string;
  keterangan: string;
  lat: number;
  lng: number;
  kelurahan_code: string | null;
  personel: number;
  wilayah: { seluruh: string[]; sebagian: string[]; kolaborasi: string[] };
  sumber: string;
  label_data: LabelData;
}

export interface RumahPompa {
  asset_id: string; // RP-0001
  nama: string;
  alamat: string;
  lat: number;
  lng: number;
  kelurahan_code: string;
}

export interface Alat {
  id: string; // ALT-001
  kategori: string;
  nama: string;
  merk: string;
  jumlah: number;
  jumlah_teks: string;
  satuan: string;
  baik: number;
  rusak: number;
  kondisi_teks: string;
}

export interface Patahan {
  id: string;
  nama: string;
  segmen: string;
  panjang_m: number;
  mmax: number;
  lokasi: string;
  geologi: string;
  garis: [number, number][];
}

export interface Faskes {
  id: string;
  nama: string;
  jenis: 'PUSKESMAS' | 'RS' | 'RSUD';
  buka_24jam: boolean;
  lat: number;
  lng: number;
  kelurahan_code: string;
  osm_ref: string;
}

export interface PosDamkar {
  id: string;
  nama: string;
  lat: number;
  lng: number;
  kelurahan_code: string;
  osm_ref: string;
}

export type KodeBahaya =
  | 'BANJIR' | 'CUACA_EKSTREM' | 'GEMPA' | 'LIKUEFAKSI' | 'TSUNAMI' | 'GELOMBANG'
  | 'KEKERINGAN' | 'KARHUTLA' | 'GAGAL_TEKNOLOGI' | 'KLB' | 'MULTIBAHAYA';

/** [rata-rata indeks 0..1 pada area berwarna, cakupan area berpotensi 0..1, porsi area berindeks tinggi] */
export type NilaiRisiko = [number, number, number];

export const POSKO = poskoJson as unknown as Posko[];
export const poskoPerId = new Map(POSKO.map((p) => [p.id, p]));

const pompaMentah = pompaJson as unknown as { sumber: string; baris: [string, string, string, number, number, string][] };
export const RUMAH_POMPA: RumahPompa[] = pompaMentah.baris.map(([asset_id, nama, alamat, lat, lng, kelurahan_code]) => ({
  asset_id, nama, alamat, lat, lng, kelurahan_code,
}));
export const SUMBER_POMPA = pompaMentah.sumber;

const alatMentah = alatJson as { sumber: string; catatan: string; alat: Alat[] };
export const ALAT = alatMentah.alat;
export const SUMBER_ALAT = alatMentah.sumber;
export const alatPerId = new Map(ALAT.map((a) => [a.id, a]));

export const PATAHAN = (patahanJson as unknown as { patahan: Patahan[] }).patahan;
export const FASKES = (faskesJson as unknown as { faskes: Faskes[] }).faskes;
export const DAMKAR = (damkarJson as { pos: PosDamkar[] }).pos;

const risiko = risikoJson as unknown as {
  sumber: string;
  catatan: string;
  bahaya: { kode: KodeBahaya; nama: string }[];
  nilai: Record<string, Partial<Record<KodeBahaya, NilaiRisiko>>>;
};
export const DAFTAR_BAHAYA = risiko.bahaya;
export const SUMBER_RISIKO = risiko.sumber;

/**
 * Indeks risiko satu bahaya di satu kelurahan, 0..1. Rata-rata indeks dikali cakupan area berpotensi
 * (cakupan ≥ 50% dianggap penuh), agar kelurahan yang hanya tersentuh sedikit tidak ikut tinggi.
 */
export function indeksRisiko(kelurahan_code: string, bahaya: KodeBahaya): number {
  const n = risiko.nilai[kelurahan_code]?.[bahaya];
  if (!n) return 0;
  return n[0] * Math.min(1, n[1] / 0.5);
}

export function nilaiRisiko(kelurahan_code: string, bahaya: KodeBahaya): NilaiRisiko | undefined {
  return risiko.nilai[kelurahan_code]?.[bahaya];
}

export type KelasRisiko = 'RENDAH' | 'SEDANG' | 'TINGGI';
/** Kelas mengikuti legenda peta KRB: 0–0,3 rendah, 0,3–0,6 sedang, > 0,6 tinggi. */
export const kelasRisiko = (i: number): KelasRisiko => (i > 0.6 ? 'TINGGI' : i >= 0.3 ? 'SEDANG' : 'RENDAH');

export interface TemuanSumber {
  aturan: string;
  jumlah: number;
  pesan: string;
}
export const MUTU_SUMBER = mutuJson as Record<string, { nama: string; baris: number; temuan: TemuanSumber[] }>;

// ------------------------------------------------------------------ paparan Command Center 112 (AKTUAL)
/** Statistik dari paparan "Command Center 112 Kota Surabaya 2026" (Jan–Nov 2026). */
export const CC112 = {
  sumber: 'Paparan Command Center 112 Kota Surabaya 2026 (BPBD & Diskominfo)',
  standar_respons_menit: 7,
  panggilan_per_hari: 554,
  durasi_bicara_detik: 50,
  operator: { regu: 4, personel: 19, saluran: 19 },
  alur: [
    'Laporan masuk lewat 112, telepon, atau RIG/HT',
    'Operator memverifikasi lokasi dan kejadian',
    'Ringkasan dicatat di SIPPHONE (tiket dibuka) beserta koordinat',
    'Sistem S.I.A.G.A meneruskan ke Satgas PB OPD dan posko terdekat',
    'Satgas menangani; hasil dicatat, tiket ditutup',
  ],
  kejadian_per_jenis: {
    'Darurat medis': 13934,
    Kecelakaan: 8582,
    Kebakaran: 903,
    'Masalah hewan': 482,
    'Darurat lainnya': 426,
    'Angin kencang': 322,
    'Penemuan jenazah': 286,
    Genangan: 186,
    'Rumah rusak (lapuk)': 115,
    Psikososial: 99,
    'Pohon tumbang (lapuk)': 80,
    'Orang tersesat': 11,
    'Orang tenggelam': 10,
  } as Record<string, number>,
  kejadian_per_wilayah: { Timur: 7235, Selatan: 6879, Barat: 4180, Pusat: 4043, Utara: 3101 } as Record<string, number>,
  /** Kecelakaan per jam, indeks 0 = pukul 00.00–00.59 (paparan hal. kecelakaan per jam). */
  kecelakaan_per_jam: [273, 217, 185, 186, 211, 243, 515, 613, 576, 427, 358, 326, 399, 371, 384, 400, 394, 332, 380, 363, 351, 343, 387, 348],
  /** Ruas dengan kecelakaan terbanyak (jumlah kejadian). */
  ruas_rawan: {
    'Ahmad Yani': 506,
    'Ir. Soekarno': 229,
    Diponegoro: 218,
    Kenjeran: 189,
    'Raya Darmo': 141,
    'Kedung Cowek': 126,
    Mastrip: 113,
    'Mayjend Sungkono': 112,
    'Basuki Rahmat': 110,
    Margomulyo: 85,
  } as Record<string, number>,
} as const;
