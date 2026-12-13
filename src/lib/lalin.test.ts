import { beforeAll, describe, expect, test } from 'vitest';
import { geojsonLalin, ringkasLalin } from './lalin';
import { kepadatanJam, muatGraf, type Graf } from './rute';

let g: Graf;
beforeAll(async () => {
  g = await muatGraf();
}, 60_000);

describe('warna lalu lintas per jam', () => {
  test('dini hari hampir semuanya lancar, jam berangkat kerja lebih padat', () => {
    const malam = ringkasLalin(g, 3);
    const pagi = ringkasLalin(g, 7);
    expect(malam[0]).toBeGreaterThan(0.9);
    expect(pagi[2] + pagi[3]).toBeGreaterThan(malam[2] + malam[3] + 0.3);
    for (const r of [malam, pagi]) expect(r.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5);
  });

  test('puncak pagi dan sore lebih padat daripada siang', () => {
    expect(kepadatanJam(7)).toBeGreaterThan(kepadatanJam(13));
    expect(kepadatanJam(17)).toBeGreaterThan(kepadatanJam(13));
  });

  test('GeoJSON berisi garis [lng, lat] di Surabaya dengan tingkat 0..3', () => {
    const fc = geojsonLalin(g, 17);
    expect(fc.features.length).toBeGreaterThan(1000);
    const f = fc.features[0];
    expect([0, 1, 2, 3]).toContain(f.properties.t);
    const [lng, lat] = f.geometry.coordinates[0];
    expect(lng).toBeGreaterThan(112.5);
    expect(lat).toBeLessThan(-7);
  });

  test('hasil tetap (deterministik) untuk jam yang sama', () => {
    expect(geojsonLalin(g, 8).features.map((f) => f.properties.t)).toEqual(geojsonLalin(g, 8).features.map((f) => f.properties.t));
  });
});
