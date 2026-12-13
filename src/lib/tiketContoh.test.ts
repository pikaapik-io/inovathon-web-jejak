import { describe, expect, test } from 'vitest';
import { GAZETTEER, WILAYAH } from '../data';
import { acakBerbenih, buatTiketContoh, nomorTiket } from './tiketContoh';

describe('tiket contoh SIPPHONE', () => {
  test('pengacak berbenih dapat diulang', () => {
    const a = acakBerbenih(42);
    const b = acakBerbenih(42);
    const x = Array.from({ length: 5 }, () => a());
    expect(Array.from({ length: 5 }, () => b())).toEqual(x);
    for (const v of x) expect(v).toBeGreaterThanOrEqual(0), expect(v).toBeLessThan(1);
  });

  test('nomor tiket berformat SIP-YYYYMMDD-NNNN dan tidak bentrok', () => {
    const w = Date.UTC(2026, 11, 13, 3);
    const n1 = nomorTiket(w, []);
    expect(n1).toMatch(/^SIP-20261213-\d{4}$/);
    expect(nomorTiket(w, [n1])).not.toBe(n1);
  });

  test('tiket jatuh di kelurahan Surabaya dan sama untuk benih yang sama', () => {
    const w = Date.UTC(2026, 11, 13, 3);
    const kodeKel = new Set(WILAYAH.kelurahan.map((k) => k.kode));
    const t1 = buatTiketContoh(GAZETTEER, w, [], acakBerbenih(7), { jenis: 'BANJIR', skala: 'SEDANG' });
    const t2 = buatTiketContoh(GAZETTEER, w, [], acakBerbenih(7), { jenis: 'BANJIR', skala: 'SEDANG' });
    expect(t1).not.toBeNull();
    expect(t1!.jenis).toBe('BANJIR');
    expect(kodeKel.has(t1!.lokasi.kelurahan_code)).toBe(true);
    expect(t2!.lokasi).toEqual(t1!.lokasi);
  });
});
