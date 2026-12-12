import { describe, expect, it } from 'vitest';
import { KELURAHAN, KERAWANAN, POSKO, RUMAH_POMPA, UNIT, kebutuhanUnit, sarprasDisarankan, indeksRisiko } from './data';
import { hitungPeringatan, simulasiHujan } from './cuaca';
import { perkiraanCepat, titikPadaGaris } from './rute';

describe('data Pusat Komando', () => {
  it('memuat data BPBD (AKTUAL)', () => {
    expect(POSKO).toHaveLength(10);
    expect(POSKO.reduce((s, p) => s + p.personel_bpbd, 0)).toBe(50);
    expect(RUMAH_POMPA).toHaveLength(83);
    expect(KELURAHAN).toHaveLength(153);
  });
  it('setiap unit punya id unik dan berada di Surabaya', () => {
    expect(new Set(UNIT.map((u) => u.id)).size).toBe(UNIT.length);
    for (const u of UNIT) {
      expect(u.lat).toBeGreaterThan(-7.36);
      expect(u.lat).toBeLessThan(-7.14);
      expect(u.lng).toBeGreaterThan(112.58);
      expect(u.lng).toBeLessThan(112.86);
    }
  });
  it('indeks risiko & kerawanan dalam 0..1', () => {
    for (const k of KELURAHAN) {
      expect(indeksRisiko('banjir', k.kode)).toBeGreaterThanOrEqual(0);
      expect(KERAWANAN.get(k.kode)!).toBeLessThanOrEqual(1);
    }
  });
  it('kebutuhan unit sesuai jenis', () => {
    expect(kebutuhanUnit('KEBAKARAN').find((p) => p.kode === 'DMK')?.jumlah).toBe(2);
    expect(kebutuhanUnit('GENANGAN', 20).find((p) => p.kode === 'SEDOT')?.wajib).toBe(false);
    expect(kebutuhanUnit('GENANGAN', 60).find((p) => p.kode === 'SEDOT')?.wajib).toBe(true);
    expect(sarprasDisarankan('BANJIR').find((s) => s.kata === 'Perahu Karet')!.total).toBeGreaterThan(0);
  });
});

describe('peringatan dini', () => {
  it('tanpa data cuaca semua NORMAL', () => {
    expect(hitungPeringatan(null, Date.now()).every((p) => p.status === 'NORMAL')).toBe(true);
  });
  it('simulasi hujan lebat memunculkan SIAGA di kelurahan rawan', () => {
    const p = hitungPeringatan(simulasiHujan(null, 'SEMUA', 60), Date.now());
    const siaga = p.filter((x) => x.status === 'SIAGA');
    expect(siaga.length).toBeGreaterThan(0);
    expect(siaga.every((x) => x.kerawanan >= 0.45)).toBe(true);
    expect(p[0].status).toBe('SIAGA');
  });
});

describe('rute', () => {
  it('titik pada garis', () => {
    expect(titikPadaGaris([[0, 0], [10, 0]], 0.5)).toEqual([5, 0]);
    expect(titikPadaGaris([[0, 0], [10, 0]], 2)).toEqual([10, 0]);
  });
  it('perkiraan: motor lebih cepat dari truk', () => {
    const a = { lat: -7.26, lng: 112.74 };
    const b = { lat: -7.3, lng: 112.78 };
    expect(perkiraanCepat(a, b, 'motorcycle').detik).toBeLessThan(perkiraanCepat(a, b, 'truck').detik);
  });
});
