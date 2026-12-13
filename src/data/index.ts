// Pemuat data statis. Ganti gazetteer.json / assets.json dengan file tim (format sama, lihat README.md di folder ini).

import gazetteerJson from './gazetteer.json';
import asetJson from './assets.json';
import wilayahJson from './wilayah.json';
import batasJson from './batas_wilayah.json';
import { jarakM, selH3 } from '../lib/geo';
import type { Aset, EntriGazetteer, Wilayah } from '../types';

export const GAZETTEER = gazetteerJson as unknown as EntriGazetteer[];

type AsetMentah = Omit<Aset, 'h3_cell'> & { h3_cell?: string };
export const ASET: Aset[] = (asetJson as unknown as AsetMentah[]).map((a) => ({
  ...a,
  h3_cell: a.h3_cell ?? selH3(a.lat, a.lng),
}));

export const WILAYAH = wilayahJson as unknown as Wilayah;

const kelurahanPerKode = new Map(WILAYAH.kelurahan.map((k) => [k.kode, k]));
const kecamatanPerKode = new Map(WILAYAH.kecamatan.map((k) => [k.kode, k]));

export function infoKelurahan(kode: string): { kelurahan: string; kecamatan: string } {
  const kel = kelurahanPerKode.get(kode);
  const kec = kel ? kecamatanPerKode.get(kel.kecamatan_kode) : undefined;
  return { kelurahan: kel?.nama ?? kode, kecamatan: kec?.nama ?? '' };
}

export const ENTRI_KELURAHAN = GAZETTEER.filter((e) => e.jenis === 'KELURAHAN');

/** Kelurahan untuk titik bebas (klik peta): entri kelurahan dengan titik pusat terdekat (sesuai brief). */
export function kelurahanTerdekat(lat: number, lng: number): EntriGazetteer {
  let terbaik = ENTRI_KELURAHAN[0];
  let jarak = Infinity;
  for (const e of ENTRI_KELURAHAN) {
    const d = jarakM({ lat, lng }, e);
    if (d < jarak) {
      jarak = d;
      terbaik = e;
    }
  }
  return terbaik;
}

// ------------------------------------------------------------------ batas wilayah (OSM, disederhanakan ±25 m)
type Cincin = [number, number][]; // [lat, lng]
interface BatasMentah {
  kota: Cincin[];
  kelurahan: Record<string, { luar: Cincin[]; dalam: Cincin[] }>;
}
const BATAS = batasJson as unknown as BatasMentah;

/** Garis batas Kota Surabaya, format Leaflet [lat, lng][] per cincin. */
export const GARIS_KOTA: Cincin[] = BATAS.kota;

function dalamCincin(lat: number, lng: number, c: Cincin): boolean {
  let di = false;
  for (let i = 0, j = c.length - 1; i < c.length; j = i++) {
    const [yi, xi] = c[i];
    const [yj, xj] = c[j];
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) di = !di;
  }
  return di;
}

const kotakKelurahan = Object.entries(BATAS.kelurahan).map(([kode, p]) => {
  const semua = p.luar.flat();
  return {
    kode,
    p,
    latMin: Math.min(...semua.map((q) => q[0])),
    latMax: Math.max(...semua.map((q) => q[0])),
    lngMin: Math.min(...semua.map((q) => q[1])),
    lngMax: Math.max(...semua.map((q) => q[1])),
  };
});
const entriKelurahanPerKode = new Map(ENTRI_KELURAHAN.map((e) => [e.kelurahan_code, e]));

/** Cincin luar batas satu kelurahan (untuk disorot di peta). */
export function batasKelurahan(kode: string): Cincin[] {
  return BATAS.kelurahan[kode]?.luar ?? [];
}

/** Semua kode kelurahan yang punya poligon batas. */
export const KODE_KELURAHAN_BERBATAS = Object.keys(BATAS.kelurahan);

/** Titik berada di dalam batas administratif Kota Surabaya (bukan sekadar kotak BBOX). */
export function dalamKota(lat: number, lng: number): boolean {
  return GARIS_KOTA.some((c) => dalamCincin(lat, lng, c));
}

/**
 * Kelurahan yang memuat titik (poligon batas OSM). Bila titik jatuh di celah antar-poligon hasil
 * penyederhanaan, dipakai kelurahan dengan titik pusat terdekat. null bila di luar kota.
 */
export function kelurahanDariTitik(lat: number, lng: number): EntriGazetteer | null {
  if (!dalamKota(lat, lng)) return null;
  for (const k of kotakKelurahan) {
    if (lat < k.latMin || lat > k.latMax || lng < k.lngMin || lng > k.lngMax) continue;
    if (k.p.luar.some((c) => dalamCincin(lat, lng, c)) && !k.p.dalam.some((c) => dalamCincin(lat, lng, c))) {
      const e = entriKelurahanPerKode.get(k.kode);
      if (e) return e;
    }
  }
  return kelurahanTerdekat(lat, lng);
}

/** Nama tampilan entri, termasuk nomor segmen untuk jalan panjang. */
export function namaEntri(e: Pick<EntriGazetteer, 'nama' | 'segmen'>): string {
  return e.segmen ? `${e.nama} · segmen ${e.segmen}` : e.nama;
}

export const asetPerId = new Map(ASET.map((a) => [a.asset_id, a]));

// Dataset BPBD asli (AKTUAL) — taruh file di src/data/bpbd_kejadian_2026.csv; tombol di Gerbang Mutu aktif otomatis.
const berkasCsv = import.meta.glob('./*.csv', { query: '?raw', import: 'default' }) as Record<string, () => Promise<string>>;
const JALUR_CSV_BPBD = './bpbd_kejadian_2026.csv';
export const ADA_CSV_BPBD = JALUR_CSV_BPBD in berkasCsv;
export async function muatCsvBPBD(): Promise<string | null> {
  const muat = berkasCsv[JALUR_CSV_BPBD];
  return muat ? muat() : null;
}
