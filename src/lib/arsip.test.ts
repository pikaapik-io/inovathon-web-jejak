import { describe, expect, it } from 'vitest';
import { buatContohBulan, bulanKunci, geserBulan, namaBulan, ringkas } from './arsip';
import { buatXlsx } from './xlsx';

const tempat = [
  { kelurahan_nama: 'Gubeng', kecamatan_nama: 'Gubeng', nama: 'Jl. Raya Gubeng' },
  { kelurahan_nama: 'Keputih', kecamatan_nama: 'Sukolilo', nama: 'Jl. Keputih' },
];

describe('arsip rekap bulanan', () => {
  it('menghitung bulan dalam WIB', () => {
    // 30 Nov 2026 20:00 UTC = 1 Des 03:00 WIB
    expect(bulanKunci(Date.UTC(2026, 10, 30, 20))).toBe('2026-12');
    expect(geserBulan('2026-01', -1)).toBe('2025-12');
    expect(namaBulan('2026-11')).toBe('November 2026');
  });

  it('data contoh berbenih, hanya di bulan itu, dan ringkasannya konsisten', () => {
    const a = buatContohBulan('2026-11', tempat, Date.UTC(2027, 0, 1));
    const b = buatContohBulan('2026-11', tempat, Date.UTC(2027, 0, 1));
    expect(a.length).toBeGreaterThan(60);
    expect(a.map((x) => x.id)).toEqual(b.map((x) => x.id));
    expect(new Set(a.map((x) => x.id)).size).toBe(a.length);
    expect(a.every((x) => bulanKunci(x.waktu_kirim) === '2026-11')).toBe(true);
    const r = ringkas(a, '2026-11');
    expect(r.total).toBe(a.length);
    expect(r.perHari.length).toBe(30);
    expect(r.perHari.reduce((x, y) => x + y, 0)).toBe(a.length);
    expect(r.sesuaiStandar + r.terlambat).toBe(r.denganTiba);
  });

  it('tidak membuat contoh untuk bulan yang belum dimulai', () => {
    expect(buatContohBulan('2027-02', tempat, Date.UTC(2027, 0, 1))).toEqual([]);
  });

  it('berkas xlsx berupa ZIP yang sah', () => {
    const isi = buatXlsx([{ nama: 'Uji', baris: [['a', 1], ['<b&c>', 2.5]] }]);
    expect([...isi.slice(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
    const teks = new TextDecoder().decode(isi);
    expect(teks).toContain('&lt;b&amp;c&gt;');
    expect(teks).toContain('<v>2.5</v>');
  });
});
