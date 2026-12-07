// Deteksi laporan ganda: kejadian AKTIF di sel yang sama + 6 tetangga (k-ring) dalam DEDUP_MENIT.

import { PARAMS } from '../config/params';
import type { Kejadian } from '../types';
import { jarakM, sekitarSel } from './geo';

export interface Duplikat {
  kejadian: Kejadian;
  jarak_m: number;
  selisih_menit: number;
}

export function cariDuplikat(
  titik: { lat: number; lng: number; h3_cell: string },
  waktu: number,
  daftar: Kejadian[],
): Duplikat[] {
  const area = new Set(sekitarSel(titik.h3_cell, PARAMS.DEDUP_RING));
  return daftar
    .filter((k) => k.status === 'AKTIF' && area.has(k.h3_cell))
    .map((k) => ({
      kejadian: k,
      jarak_m: jarakM(titik, k),
      selisih_menit: Math.abs(waktu - Date.parse(k.waktu_lapor)) / 60000,
    }))
    .filter((d) => d.selisih_menit <= PARAMS.DEDUP_MENIT)
    .sort((a, b) => a.jarak_m - b.jarak_m || a.selisih_menit - b.selisih_menit);
}
