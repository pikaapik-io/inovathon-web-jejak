// Gazetteer seluruh kota (OpenStreetMap, label CONTOH): ±14 ribu ruas jalan bernama dan ±6.600 tempat
// penting di 153 kelurahan. Dibuat oleh scripts/build_gazetteer_luas.py. Berkasnya ±2 MB, jadi dimuat
// belakangan (dynamic import) hanya saat halaman yang memerlukannya dibuka.

import type { EntriGazetteer } from '../types';
import { infoKelurahan } from './index';

type Baris = [string, 'J' | 'L', number, number, number, string, string[], string, string, number];
interface BerkasLuas {
  sumber: string;
  kelurahan: string[];
  entri: Baris[];
}

function ubah(b: BerkasLuas): EntriGazetteer[] {
  const info = b.kelurahan.map((kode) => ({ kode, ...infoKelurahan(kode) }));
  return b.entri.map(([nama, j, ki, lat, lng, segmen, alias, kategori, osm, panjang], i) => {
    const kel = info[ki];
    return {
      id: `GZ-OSM-${String(i + 1).padStart(5, '0')}`,
      nama,
      ...(segmen ? { segmen } : {}),
      alias,
      jenis: j === 'J' ? 'JALAN' : 'LANDMARK',
      kelurahan_code: kel.kode,
      kelurahan_nama: kel.kelurahan,
      kecamatan_nama: kel.kecamatan,
      lat,
      lng,
      label_data: 'CONTOH',
      terverifikasi: false,
      sumber: b.sumber,
      osm_ref: osm,
      ...(panjang ? { panjang_ruas_m: panjang } : {}),
      ...(kategori ? { kategori } : {}),
    } satisfies EntriGazetteer;
  });
}

let janji: Promise<EntriGazetteer[]> | null = null;

/** Muat sekali; pemanggilan berikutnya memakai hasil yang sama. */
export function muatGazetteerLuas(): Promise<EntriGazetteer[]> {
  janji ??= import('./gazetteer_luas.json').then((m) => ubah(m.default as unknown as BerkasLuas));
  return janji;
}
