import { describe, expect, test } from 'vitest';
import { CC112 } from '../data/bpbd';
import { bebanPanggilan, jarakKeGaris, PARAMS_PATAHAN, semuaZonaPatahan, slotMulai } from './prediksi';

describe('prediksi', () => {
  test('slot cuaca yang sedang berjalan', () => {
    expect([5, 10, 19, 99].map((t) => slotMulai([10, 20, 30], t))).toEqual([0, 0, 0, 2]);
  });

  test('jarak titik ke garis', () => {
    const garis: [number, number][] = [[-7.3, 112.7], [-7.3, 112.8]];
    expect(jarakKeGaris({ lat: -7.3, lng: 112.75 }, garis)).toBeCloseTo(0, 3);
    expect(jarakKeGaris({ lat: -7.29, lng: 112.75 }, garis)).toBeCloseTo(1105.7, 0);
    expect(jarakKeGaris({ lat: -7.3, lng: 112.81 }, garis)).toBeGreaterThan(1000);
  });

  test('zona patahan hanya memuat yang dalam radius, urut prioritas', () => {
    for (const z of semuaZonaPatahan()) {
      expect(z.kelurahan.length).toBeGreaterThan(0);
      for (const x of [...z.kelurahan, ...z.sarana]) expect(x.jarak_m).toBeLessThanOrEqual(PARAMS_PATAHAN.ZONA_M);
      expect(z.kelurahan.map((k) => k.skor)).toEqual(z.kelurahan.map((k) => k.skor).sort((a, b) => b - a));
    }
  });

  test('beban panggilan per jam berjumlah rata-rata harian', () => {
    const b = bebanPanggilan();
    expect(b).toHaveLength(24);
    expect(b.reduce((a, x) => a + x, 0)).toBeCloseTo(CC112.panggilan_per_hari, 6);
  });
});
