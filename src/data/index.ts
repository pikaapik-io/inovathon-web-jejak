// Pemuat data statis. Ganti gazetteer.json / assets.json dengan file tim (format sama, lihat README.md di folder ini).

import gazetteerJson from './gazetteer.json';
import asetJson from './assets.json';
import wilayahJson from './wilayah.json';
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
