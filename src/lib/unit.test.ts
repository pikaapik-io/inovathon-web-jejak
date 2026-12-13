import { describe, expect, test } from 'vitest';
import { aksiUnit, langkahUnit, majukanUnit, statusGabungan, type StatusUnit, type UnitTugas } from './unit';

const unit = (x: Partial<UnitTugas> = {}): UnitTugas => ({
  id: 'PT-03', opd: 'BPBD', nama: 'Posko', tugas: '', jenis: 'LAPANGAN', pimpin: true, wajib: true, bawaan: true, status: 'DIKIRIM', waktu_status: {}, ...x,
});
const st = (jenis: UnitTugas['jenis'], ...s: StatusUnit[]) => s.map((status) => unit({ jenis, status }));

describe('status unit lintas OPD', () => {
  test('status hanya maju, langkah yang terlewati ikut diberi waktu', () => {
    const u = majukanUnit(unit(), 'TIBA', 1000, () => 'BPBD/PT03/1213/001');
    expect(u.waktu_status).toEqual({ DIKIRIM: 1000, DITERIMA: 1000, BERANGKAT: 1000, TIBA: 1000 });
    expect(u.nomor_lokal).toBe('BPBD/PT03/1213/001');
    expect(majukanUnit(u, 'BERANGKAT', 2000, () => 'x')).toBe(u);
  });

  test('nomor lokal terbit sekali; mitra tidak punya nomor', () => {
    const a = majukanUnit(unit(), 'DITERIMA', 1, () => 'A');
    expect(majukanUnit(a, 'BERANGKAT', 2, () => 'B').nomor_lokal).toBe('A');
    expect(majukanUnit(unit({ opd: 'MITRA' }), 'DITERIMA', 1, () => 'A').nomor_lokal).toBeUndefined();
  });

  test('unit pendukung tidak pernah tercatat tiba', () => {
    const u = majukanUnit(unit({ jenis: 'DUKUNG', opd: 'DINKES' }), 'SELESAI', 5, () => 'A');
    expect(u.waktu_status.TIBA).toBeUndefined();
    expect(langkahUnit(u)).not.toContain('TIBA');
  });

  test('tombol berikutnya mengikuti urutan sampai selesai', () => {
    for (const jenis of ['LAPANGAN', 'DUKUNG'] as const) {
      let u = unit({ jenis });
      const lalu: StatusUnit[] = [u.status];
      for (let a = aksiUnit(u); a; a = aksiUnit(u)) {
        u = majukanUnit(u, a.ke, 1, () => 'A');
        lalu.push(u.status);
      }
      expect(lalu).toEqual(langkahUnit(u));
    }
  });

  test('status gabungan: selesai hanya bila semua unit selesai', () => {
    expect(statusGabungan(st('LAPANGAN', 'SELESAI', 'BERANGKAT'))).toBe('TIBA');
    expect(statusGabungan(st('LAPANGAN', 'SELESAI', 'SELESAI'))).toBe('SELESAI');
    expect(statusGabungan(st('LAPANGAN', 'DIKIRIM', 'BERANGKAT'))).toBe('BERANGKAT');
    // rumah sakit yang sudah bekerja bukan berarti tim sudah di jalan
    expect(statusGabungan([...st('LAPANGAN', 'DIKIRIM'), ...st('DUKUNG', 'BERANGKAT')])).toBe('DITERIMA');
    expect(statusGabungan([])).toBe('DIKIRIM');
  });
});
