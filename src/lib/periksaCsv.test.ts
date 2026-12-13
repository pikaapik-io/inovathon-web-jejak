import { describe, expect, test } from 'vitest';
import { bacaTanggal, CSV_CONTOH, periksaCsv, uraiCsv, type HasilPeriksa } from './periksaCsv';

const KINI = Date.UTC(2026, 11, 13);
const periksa = (t: string) => periksaCsv(t, KINI) as HasilPeriksa;
const aturan = (t: string) => periksa(t).temuan.map((x) => x.aturan);

describe('pemeriksa CSV', () => {
  test('pemisah, tanda kutip, baris baru dalam kutip, dan BOM', () => {
    expect(uraiCsv('﻿a;b\r\n"x;1";"kata ""kutip""\nlanjut"\r\n\r\n')).toEqual({ pemisah: ';', baris: [['a', 'b'], ['x;1', 'kata "kutip"\nlanjut']] });
    expect(uraiCsv('a\tb\n1\t2').pemisah).toBe('\t');
    expect(uraiCsv('"a;b;c",d\n1,2').pemisah).toBe(',');
  });

  test('tanggal yang umum dipakai', () => {
    for (const s of ['2026-12-13', '13/12/2026', '13-12-26', '13 Desember 2026', 'Minggu, 13 Des 2026', '2026-12-13 08:30', '13/12/2026 08:30']) expect(bacaTanggal(s)?.toISOString().slice(0, 10), s).toBe('2026-12-13');
    for (const s of ['31/02/2026', '2026-13-01', 'kemarin', '45000']) expect(bacaTanggal(s), s).toBeNull();
  });

  test('menemukan tiap jenis cacat', () => {
    const k = 'tanggal,jenis_kejadian,kode_kelurahan,lat,lng\n';
    expect(aturan(k + '2026-12-01,Banjir,35.78.08.1004,-7.28,112.75')).toEqual([]);
    expect(aturan(k + '2026-12-01,Banjir,3578081004,"-7,28","112,75"')).toEqual([]);
    expect(aturan(k + '2026-12-01,-,35.78.08.1004,-7.28,112.75')[0]).toMatch(/kosong/);
    expect(aturan(k + '2027-12-01,Banjir,35.78.08.1004,-7.28,112.75')[0]).toMatch(/melewati hari ini/);
    expect(aturan(k + '2026-12-01,Banjir,35.78.99.9999,-7.28,112.75')[0]).toMatch(/Kemendagri/);
    expect(aturan(k + '2026-12-01,Banjir,35.78.08.1004,-6.2,106.8')[0]).toMatch(/luar Kota/);
    expect(aturan(k + '2026-12-01,Banjir,35.78.08.1004,-7.28')[0]).toMatch(/Jumlah kolom/);
  });

  test('berkas contoh: satu baris bisa punya beberapa cacat tetapi dihitung sekali', () => {
    const h = periksa(CSV_CONTOH);
    expect(h.baris).toBe(8);
    expect(h.baris_cacat).toBeLessThan(h.baris);
    expect(h.temuan.find((t) => t.aturan.startsWith('Baris ganda'))?.contoh).toEqual([3]);
  });

  test('berkas kosong ditolak dengan penjelasan', () => {
    expect(periksaCsv('')).toHaveProperty('galat');
    expect(periksaCsv('judul saja')).toHaveProperty('galat');
  });
});
