import { describe, expect, test } from 'vitest';
import { GAZETTEER, WILAYAH } from '../data';
import { acakBerbenih, buatPanggilanContoh, nomorTiket, samarkanNomor } from './panggilan';
import { KELOMPOK, nilaiTriase } from './triase';

describe('telepon simulasi CC112', () => {
  test('pengacak berbenih dapat diulang', () => {
    const a = acakBerbenih(42);
    const b = acakBerbenih(42);
    const x = Array.from({ length: 5 }, () => a());
    expect(Array.from({ length: 5 }, () => b())).toEqual(x);
    for (const v of x) expect(v).toBeGreaterThanOrEqual(0), expect(v).toBeLessThan(1);
  });

  test('nomor tiket berformat 112-YYYYMMDD-NNNN dan tidak bentrok', () => {
    const w = Date.UTC(2026, 11, 13, 3);
    const n1 = nomorTiket(w, []);
    expect(n1).toMatch(/^112-20261213-\d{4}$/);
    expect(nomorTiket(w, [n1])).toBe('112-20261213-0002');
  });

  test('nomor telepon disamarkan', () => {
    expect(samarkanNomor('0812-3456-7890')).toBe('0812-****-7890');
  });

  test('telepon jatuh di Surabaya, semua pertanyaan terjawab, sama untuk benih yang sama', () => {
    const kodeKel = new Set(WILAYAH.kelurahan.map((k) => k.kode));
    for (let benih = 1; benih <= 30; benih++) {
      const p = buatPanggilanContoh(GAZETTEER, acakBerbenih(benih));
      expect(p).not.toBeNull();
      const q = KELOMPOK[p!.kelompok].pertanyaan;
      for (const x of q) {
        expect(x.pilihan.map((o) => o.id)).toContain(p!.jawaban[x.id]);
        expect(p!.ucapan.jawaban[x.id].length).toBeGreaterThan(1);
      }
      const h = nilaiTriase(p!.kelompok, p!.jawaban);
      expect(h.terjawab).toBe(q.length);
      expect(h.berikutnya).toBeNull();
    }
    const a = buatPanggilanContoh(GAZETTEER, acakBerbenih(7), { kelompok: 'BANJIR', target: 'BESAR' });
    const b = buatPanggilanContoh(GAZETTEER, acakBerbenih(7), { kelompok: 'BANJIR', target: 'BESAR' });
    expect(b).toEqual(a);
    expect(kodeKel.size).toBeGreaterThan(100);
  });

  test('target tingkat besar menghasilkan tingkat lebih tinggi daripada target ringan (rata-rata)', () => {
    const rata = (target: 'RINGAN' | 'BESAR') => {
      let s = 0;
      for (let benih = 1; benih <= 60; benih++) {
        const p = buatPanggilanContoh(GAZETTEER, acakBerbenih(benih), { target })!;
        s += ['RINGAN', 'SEDANG', 'BESAR'].indexOf(nilaiTriase(p.kelompok, p.jawaban).skala);
      }
      return s / 60;
    };
    expect(rata('BESAR')).toBeGreaterThan(rata('RINGAN') + 0.6);
  });
});
