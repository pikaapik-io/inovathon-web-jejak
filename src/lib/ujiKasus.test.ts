import { describe, expect, it } from 'vitest';
import { jalankanUjiKasus } from './ujiKasus';

const T0 = Date.parse('2026-12-08T16:00:00+07:00');

describe('uji kasus untuk validasi (Bimtek: kasus biasa dan kasus sulit)', () => {
  const hasil = jalankanUjiKasus(T0);

  it('ada kasus biasa dan kasus sulit', () => {
    expect(hasil.filter((k) => k.jenis === 'BIASA').length).toBeGreaterThanOrEqual(2);
    expect(hasil.filter((k) => k.jenis === 'SULIT').length).toBeGreaterThanOrEqual(5);
    expect(new Set(hasil.map((k) => k.id)).size).toBe(hasil.length);
  });

  for (const k of hasil) {
    it(`${k.id} ${k.judul}: lulus`, () => {
      expect(k.masukan.length).toBeGreaterThan(0);
      expect(k.proses.length).toBeGreaterThan(0);
      expect(k.keluaran.length).toBeGreaterThan(0);
      expect(k.lulus, JSON.stringify(k.proses, null, 1)).toBe(true);
    });
  }
});
