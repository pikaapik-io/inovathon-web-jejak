import { describe, expect, test } from 'vitest';
import { POSKO, indeksRisiko } from '../data/bpbd';
import { WAKIL_KECAMATAN, buatSkenario, type PrakiraanKota } from './cuaca';
import { wilayahPosko } from './rekomendasi';
import { indeksHujan, pusatKelurahan, statusKelurahan, statusPompa, usulanPraPosisi } from './siaga';

const MULAI = Date.UTC(2026, 11, 14, 0);

function cerah(): PrakiraanKota {
  const waktu = [MULAI, MULAI + 3 * 3600_000];
  const slot = waktu.map((w) => ({ waktu: w, tp: 0, kode: 1, ket: 'Cerah', ws: 5, wd: 'E', hu: 70, t: 31 }));
  return { sumber: 'SKENARIO', diambil: MULAI, waktu, catatan: [], perKecamatan: new Map(WAKIL_KECAMATAN.map((w) => [w.kecamatan, slot])) };
}

describe('peringatan dini prabencana', () => {
  test('satu kelurahan wakil untuk setiap 31 kecamatan', () => {
    expect(WAKIL_KECAMATAN).toHaveLength(31);
    expect(new Set(WAKIL_KECAMATAN.map((w) => w.adm4)).size).toBe(31);
  });

  test('indeks hujan 0 saat kering dan dibatasi 1', () => {
    expect(indeksHujan(0, 0, false)).toBe(0);
    expect(indeksHujan(500, 500, true)).toBe(1);
    expect(indeksHujan(30, 30, false)).toBeGreaterThan(indeksHujan(10, 10, false));
  });

  test('cuaca cerah: semua kelurahan dan rumah pompa normal', () => {
    const p = cerah();
    expect(statusKelurahan(p, MULAI).every((k) => k.tingkat === 'NORMAL')).toBe(true);
    expect(statusPompa(p, MULAI).every((s) => s.status === 'NORMAL')).toBe(true);
    expect(usulanPraPosisi(statusKelurahan(p, MULAI), statusPompa(p, MULAI))).toEqual([]);
  });

  test('hujan sama: kelurahan berisiko KRB lebih tinggi tidak pernah berstatus lebih rendah', () => {
    const p = buatSkenario('HUJAN_LEBAT', MULAI, pusatKelurahan);
    const puncak = p.waktu[3];
    const st = statusKelurahan(p, puncak);
    const perKec = new Map<string, typeof st>();
    for (const k of st) perKec.set(k.kecamatan, [...(perKec.get(k.kecamatan) ?? []), k]);
    for (const daftar of perKec.values())
      for (const a of daftar) for (const b of daftar) if (a.risikoBanjir > b.risikoBanjir) expect(a.skorBanjir).toBeGreaterThanOrEqual(b.skorBanjir);
  });

  test('skenario ekstrem memicu status Awas, pompa meluap, dan usulan posko penanggung jawab wilayah', () => {
    const p = buatSkenario('HUJAN_EKSTREM', MULAI, pusatKelurahan);
    const puncak = p.waktu[3];
    const kel = statusKelurahan(p, puncak);
    const pompa = statusPompa(p, puncak);
    expect(kel.some((k) => k.tingkat === 'AWAS')).toBe(true);
    expect(pompa.some((s) => s.status === 'MELUAP')).toBe(true);
    const usulan = usulanPraPosisi(kel, pompa);
    expect(usulan.length).toBeGreaterThan(0);
    for (const u of usulan) {
      expect(u.personel).toBeLessThanOrEqual(u.posko.personel);
      for (const k of u.kelurahan) expect(wilayahPosko(u.posko, k.kode)).not.toBeNull();
    }
    expect(POSKO.length).toBe(10);
    expect(indeksRisiko(kel[0].kode, 'BANJIR')).toBe(kel[0].risikoBanjir);
  });

  test('skenario dapat diulang', () => {
    const a = buatSkenario('HUJAN_SEDANG', MULAI, pusatKelurahan);
    const b = buatSkenario('HUJAN_SEDANG', MULAI, pusatKelurahan);
    expect([...b.perKecamatan.values()][4]).toEqual([...a.perKecamatan.values()][4]);
  });
});
