import { describe, expect, it } from 'vitest';
import { analisisPosPantau, radiusDariMenit, type LokasiPos, type TitikPermintaan } from './posPantau';

// Dua kelompok kejadian berjauhan (±5 km). Dua pos sama-sama berada di kelompok barat.
const barat = { lat: -7.27, lng: 112.68 };
const timur = { lat: -7.27, lng: 112.725 };
const permintaan: TitikPermintaan[] = [
  { id: 'b1', ...barat, bobot: 3 },
  { id: 't1', ...timur, bobot: 5 },
  { id: 't2', lat: timur.lat + 0.002, lng: timur.lng, bobot: 2 },
];
const pos: LokasiPos[] = [
  { id: 'P1', nama: 'Pos 1', ...barat },
  { id: 'P2', nama: 'Pos 2', lat: barat.lat + 0.001, lng: barat.lng },
];
const kandidat: LokasiPos[] = [{ id: 'K1', nama: 'Kel. Timur', ...timur }];

describe('analisis pos pantau (MCLP)', () => {
  it('radius 5 menit ≈ 1,5 km pada asumsi 400 m/menit dan faktor jalan 1,3', () => {
    expect(Math.round(radiusDariMenit(5))).toBe(1538);
  });

  it('memindah pos yang tumpang tindih ke kelompok yang belum terjangkau', () => {
    const h = analisisPosPantau(permintaan, pos, kandidat, 5, 3);
    expect(h.sekarang.persen).toBeCloseTo(30);
    expect(h.pindah).toHaveLength(1);
    expect(h.pindah[0].ke.id).toBe('K1');
    expect(h.pindah[0].tambah).toBe(7);
    expect(h.usulan.persen).toBeCloseTo(100);
    expect(h.terjangkauUsulan.has('t1')).toBe(true);
  });

  it('tanpa izin memindah, usulan sama dengan posisi sekarang', () => {
    const h = analisisPosPantau(permintaan, pos, kandidat, 5, 0);
    expect(h.pindah).toHaveLength(0);
    expect(h.usulan.persen).toBe(h.sekarang.persen);
  });
});
