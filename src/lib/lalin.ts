// Warna kemacetan jalan untuk peta (hijau / kuning / merah / merah tua), seperti peta lalu lintas umum.
// BUKAN data langsung: tingkat keramaian dihitung dari pola kecelakaan per jam CC112 2026 (proksi kepadatan),
// kelas jalan, dan 10 ruas rawan CC112 (lihat rute.ts). Variasi antarwilayah dibuat tetap (deterministik)
// supaya kemacetan tampak berkelompok seperti kenyataan, bukan seragam per kelas jalan. Label: ASUMSI.

import { kepadatanJam, tingkatRamai, titikSisi, type Graf } from './rute';

export type TingkatLalin = 0 | 1 | 2 | 3;
export const WARNA_LALIN = ['#1FA65A', '#F2A516', '#E0452F', '#8E1B1B'] as const;
export const KATA_LALIN = ['Lancar', 'Ramai', 'Padat', 'Macet'] as const;

/** Kelas jalan yang diberi warna lalu lintas (jalan kecil tidak, seperti peta lalu lintas umum). */
const KELAS_LALIN: Record<string, number> = { motorway: 5, trunk: 4, primary: 3, secondary: 2, tertiary: 1 };

function hash(a: number, b: number): number {
  let x = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35);
  x ^= x >>> 15;
  x = Math.imul(x, 0x27d4eb2d);
  x ^= x >>> 13;
  return (x >>> 0) / 4294967296;
}

/** Variasi -0,5..0,5 yang halus dalam ruang (petak ±400 m) dan berbeda tiap jam. */
function variasi(lat: number, lng: number, jam: number): number {
  const gx = (lng - 112.5) / 0.004;
  const gy = (lat + 7.5) / 0.004;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = gx - x0;
  const fy = gy - y0;
  const s = (i: number, j: number) => hash(i * 131 + jam, j * 197 - jam);
  const a = s(x0, y0) * (1 - fx) + s(x0 + 1, y0) * fx;
  const b = s(x0, y0 + 1) * (1 - fx) + s(x0 + 1, y0 + 1) * fx;
  return a * (1 - fy) + b * fy - 0.5;
}

export function tingkatLalin(g: Graf, e: number, jam: number): TingkatLalin {
  const lat = (g.lat[g.ea[e]] + g.lat[g.eb[e]]) / 2;
  const lng = (g.lng[g.ea[e]] + g.lng[g.eb[e]]) / 2;
  const r = tingkatRamai(g, e, jam) * 0.85 + variasi(lat, lng, Math.floor(jam)) * 0.5 * (0.3 + kepadatanJam(jam));
  return r < 0.42 ? 0 : r < 0.62 ? 1 : r < 0.8 ? 2 : 3;
}

export interface FiturLalin {
  type: 'Feature';
  properties: { t: TingkatLalin; k: number };
  geometry: { type: 'LineString'; coordinates: [number, number][] };
}

/** GeoJSON jalan utama berwarna lalu lintas pada jam tertentu (koordinat [lng, lat]). */
export function geojsonLalin(g: Graf, jam: number): { type: 'FeatureCollection'; features: FiturLalin[] } {
  const features: FiturLalin[] = [];
  for (let e = 0; e < g.m; e++) {
    const k = KELAS_LALIN[g.kelasList[g.kelas[e]]];
    if (!k) continue;
    features.push({
      type: 'Feature',
      properties: { t: tingkatLalin(g, e, jam), k },
      geometry: { type: 'LineString', coordinates: titikSisi(g, e, true).map(([la, ln]) => [ln, la]) },
    });
  }
  return { type: 'FeatureCollection', features };
}

/** Porsi tiap tingkat lalu lintas di jalan utama (untuk legenda "kota saat ini"). */
export function ringkasLalin(g: Graf, jam: number): [number, number, number, number] {
  const n = [0, 0, 0, 0] as [number, number, number, number];
  let total = 0;
  for (let e = 0; e < g.m; e++) {
    if (!KELAS_LALIN[g.kelasList[g.kelas[e]]]) continue;
    n[tingkatLalin(g, e, jam)] += g.panjang[e];
    total += g.panjang[e];
  }
  return n.map((x) => x / Math.max(1, total)) as [number, number, number, number];
}
