import { describe, expect, test } from 'vitest';
import { ALAT, POSKO } from '../data/bpbd';
import { ID_GUDANG, STOK_POSKO, stokTersedia, totalStok } from './sarana';

describe('pembagian alat ke posko', () => {
  test('jumlah per posko = jumlah kondisi baik di daftar Darlog (tidak ada alat hilang atau bertambah)', () => {
    for (const a of ALAT) expect(totalStok(a.id), a.id).toBe(Math.max(0, a.baik));
  });

  test('setiap posko punya catatan stok dan gudang induk ada di daftar posko', () => {
    expect(POSKO.map((p) => p.id)).toContain(ID_GUDANG);
    for (const p of POSKO) expect(STOK_POSKO.has(p.id)).toBe(true);
  });

  test('alat yang sedang dipakai mengurangi stok, tidak pernah negatif', () => {
    const [pid, stok] = [...STOK_POSKO.entries()].find(([, m]) => m.size > 0)!;
    const [aid, n] = [...stok.entries()][0];
    expect(stokTersedia(pid, aid)).toBe(n);
    expect(stokTersedia(pid, aid, new Map([[pid, new Map([[aid, 1]])]]))).toBe(n - 1);
    expect(stokTersedia(pid, aid, new Map([[pid, new Map([[aid, n + 5]])]]))).toBe(0);
  });
});
