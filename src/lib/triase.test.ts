import { describe, expect, test } from 'vitest';
import { KELOMPOK, nilaiTriase, URUT_KELOMPOK } from './triase';

describe('penilaian tingkat bahaya (triase) CC112', () => {
  test('semua kelompok punya pertanyaan dengan pilihan unik', () => {
    expect(URUT_KELOMPOK.length).toBe(Object.keys(KELOMPOK).length);
    for (const k of URUT_KELOMPOK) {
      const info = KELOMPOK[k];
      expect(info.pertanyaan.length).toBeGreaterThanOrEqual(3);
      const idQ = info.pertanyaan.map((q) => q.id);
      expect(new Set(idQ).size).toBe(idQ.length);
      for (const q of info.pertanyaan) {
        const idP = q.pilihan.map((p) => p.id);
        expect(new Set(idP).size).toBe(idP.length);
      }
    }
  });

  test('genangan semata kaki = ringan, jenis GENANGAN', () => {
    const h = nilaiTriase('BANJIR', { tinggi: 'kaki', rumah: 'tidak', luas: 'gang', tren: 'tetap', korban: 'tidak', rentan: 'tidak' });
    expect(h.skala).toBe('RINGAN');
    expect(h.jenis).toBe('GENANGAN');
    expect(h.nyawa).toBe(false);
    expect(h.berikutnya).toBeNull();
  });

  test('banjir sepinggang masuk banyak rumah = besar', () => {
    const h = nilaiTriase('BANJIR', { tinggi: 'pinggang', rumah: 'banyak', luas: 'beberapa_rt' });
    expect(h.skala).toBe('BESAR');
    expect(h.jenis).toBe('BANJIR');
    expect(h.alasan[0]).toBe('air sepinggang');
  });

  test('air sedada langsung besar walau pertanyaan lain belum dijawab', () => {
    expect(nilaiTriase('BANJIR', { tinggi: 'dada' }).skala).toBe('BESAR');
  });

  test('nyawa terancam minimal sedang', () => {
    const h = nilaiTriase('DARURAT_MEDIS', { kondisi: 'sadar', napas: 'tidak_tahu', usia: 'dewasa', jumlah: 'satu' });
    expect(h.skala).toBe('RINGAN');
    const h2 = nilaiTriase('POHON_TUMBANG', { menimpa: 'orang' });
    expect(h2.nyawa).toBe(true);
    expect(h2.skala).toBe('SEDANG');
  });

  test('tidak bernapas = besar dan nyawa terancam', () => {
    const h = nilaiTriase('DARURAT_MEDIS', { kondisi: 'tidak_sadar', napas: 'tidak' });
    expect(h.skala).toBe('BESAR');
    expect(h.nyawa).toBe(true);
  });

  test('cukup setelah dua pertanyaan pertama, pertanyaan berikutnya urut', () => {
    const a = nilaiTriase('KEBAKARAN', { objek: 'rumah' });
    expect(a.cukup).toBe(false);
    expect(a.berikutnya?.id).toBe('api');
    const b = nilaiTriase('KEBAKARAN', { objek: 'rumah', api: 'kecil' });
    expect(b.cukup).toBe(true);
    expect(b.berikutnya?.id).toBe('orang');
  });

  test('air surut menurunkan poin', () => {
    const naik = nilaiTriase('BANJIR', { tinggi: 'lutut', rumah: 'beberapa', tren: 'naik' });
    const surut = nilaiTriase('BANJIR', { tinggi: 'lutut', rumah: 'beberapa', tren: 'surut' });
    expect(naik.poin).toBeGreaterThan(surut.poin);
  });
});
