import { describe, expect, test } from 'vitest';
import { CC112 } from '../data/bpbd';
import { BEBAN, bacaLog, JENIS_LOG, KEL, layanan, LETAK_KINI, logContoh, titikRawan, ukur, usulkanLetak, wilayahKelurahan } from './analitikPos';
import { trenBulanan } from './trenBulanan';

const jumlah = (a: number[]) => a.reduce((x, y) => x + y, 0);

describe('beban kejadian per kelurahan', () => {
  test('semua kelurahan masuk salah satu wilayah kota', () => {
    expect(KEL).toHaveLength(153);
    expect(KEL.filter((k) => !wilayahKelurahan(k))).toEqual([]);
  });

  test('jumlah per jenis sama dengan angka resmi', () => {
    for (const j of JENIS_LOG) expect(jumlah(BEBAN[j.id])).toBeCloseTo(j.jumlah, 3);
  });

  test('jumlah per wilayah sama dengan paparan CC112', () => {
    for (const [w, n] of Object.entries(CC112.kejadian_per_wilayah))
      expect(jumlah(BEBAN.SEMUA.filter((_, i) => wilayahKelurahan(KEL[i]) === w))).toBeCloseTo(n, 3);
  });
});

describe('usulan letak posko', () => {
  test('semua kelurahan punya waktu tiba yang masuk akal', () => {
    for (const m of layanan(LETAK_KINI).menit) {
      expect(m).toBeGreaterThan(3);
      expect(m).toBeLessThan(60);
    }
  });

  test('tiap langkah memperbaiki rata-rata, dan satu posko dipindah paling banyak sekali', () => {
    for (const j of JENIS_LOG) {
      const { letak, usulan } = usulkanLetak(BEBAN[j.id], 3, 2);
      expect(letak).toHaveLength(LETAK_KINI.length + usulan.filter((u) => u.jenis === 'TAMBAH').length);
      for (const u of usulan) expect(u.sesudah.rata).toBeLessThan(u.sebelum.rata);
      const pindah = usulan.flatMap((u) => (u.dari ? [u.dari.id] : []));
      expect(new Set(pindah).size).toBe(pindah.length);
      expect(new Set(usulan.map((u) => u.kode)).size).toBe(usulan.length);
      expect(ukur(letak, BEBAN[j.id]).rata).toBeCloseTo(usulan[usulan.length - 1].sesudah.rata, 6);
    }
  });

  test('menambah posko tidak pernah memperlambat kelurahan mana pun', () => {
    for (const u of usulkanLetak(BEBAN.SEMUA, 0, 2).usulan) expect(u.melambat).toEqual([]);
  });

  test('tanpa izin memindah atau menambah, letak tidak berubah', () => {
    expect(usulkanLetak(BEBAN.SEMUA, 0, 0)).toEqual({ letak: LETAK_KINI, usulan: [] });
  });
});

describe('log milik petugas', () => {
  test('menerima koordinat atau kode kelurahan, baris tanpa lokasi dilewati', () => {
    const h = bacaLog(`nama;lat;lng;kode_kelurahan\nA;-7,2575;112,7521;\nB;;;${KEL[3]}\nC;;;\nD;-6.2;106.8;`);
    if ('galat' in h) throw new Error(h.galat);
    expect(h).toMatchObject({ terpakai: 2, dilewati: 2 });
    expect(h.beban[3]).toBeGreaterThanOrEqual(1);
    // isi kolom lain tidak ikut terbawa
    expect(JSON.stringify(h)).not.toMatch(/"A"|"B"/);
  });

  test('berkas tanpa kolom lokasi ditolak dengan alasan', () => {
    expect(bacaLog('tanggal,jenis\n2026-01-01,Banjir')).toHaveProperty('galat');
    expect(bacaLog('')).toHaveProperty('galat');
  });

  test('log contoh terbaca utuh dan titik rawannya berurutan', () => {
    const h = bacaLog(logContoh());
    if ('galat' in h) throw new Error(h.galat);
    expect(h).toMatchObject({ terpakai: 600, dilewati: 0 });
    const r = titikRawan(h.beban).map((t) => t.jumlah);
    expect(r).toEqual([...r].sort((a, b) => b - a));
  });
});

test('tren bulanan: bulan yang masih kosong di berkas sumber tidak digambar', () => {
  const t = trenBulanan('GENANGAN');
  expect(t).toHaveLength(10);
  expect(t[0]).toMatchObject({ bulan: 'Januari' });
  expect(t[0].jumlah).toBeGreaterThanOrEqual(52);
});
