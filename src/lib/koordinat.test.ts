import { describe, expect, it } from 'vitest';
import { dalamKota, kelurahanDariTitik } from '../data';
import { hasilKoordinat, hasilManual } from './geocode';
import { jarakM } from './geo';
import { bacaKoordinat, dekodePlusCode, enkodePlusCode, pulihkanPlusCode } from './koordinat';

const titik = (t: string) => {
  const b = bacaKoordinat(t);
  if (!b || !('titik' in b)) throw new Error(`tidak terbaca: ${t}`);
  return b.titik;
};

describe('membaca koordinat dari pelapor', () => {
  it('angka desimal, termasuk koma desimal, tanpa minus, dan urutan terbalik', () => {
    for (const t of ['-7.2575, 112.7521', '-7,2575 112,7521', '7.2575, 112.7521', '112.7521, -7.2575', 'lat -7.2575 lng 112.7521']) {
      const p = titik(t);
      expect(p.lat).toBeCloseTo(-7.2575, 4);
      expect(p.lng).toBeCloseTo(112.7521, 4);
      expect(p.asal).toBe('ANGKA');
    }
  });

  it('tautan Google Maps, OpenStreetMap, dan geo:', () => {
    expect(titik('https://maps.google.com/?q=-7.265500,112.746100')).toMatchObject({ lat: -7.2655, lng: 112.7461, asal: 'TAUTAN' });
    expect(titik('https://www.google.com/maps/@-7.2655,112.7461,17z')).toMatchObject({ lat: -7.2655, lng: 112.7461 });
    // tautan tempat: titik tempat (!3d/!4d) lebih pasti daripada pusat tampilan (@)
    expect(titik('https://www.google.com/maps/place/Tugu/@-7.2457,112.7378,17z/data=!3m1!8m2!3d-7.2458!4d112.7379')).toMatchObject({ lat: -7.2458, lng: 112.7379 });
    expect(titik('https://www.openstreetmap.org/?mlat=-7.2655&mlon=112.7461#map=17/-7.2655/112.7461')).toMatchObject({ lat: -7.2655, lng: 112.7461 });
    expect(titik('geo:-7.2655,112.7461')).toMatchObject({ lat: -7.2655, lng: 112.7461 });
  });

  it('derajat-menit-detik (Inggris dan Indonesia)', () => {
    for (const t of [`7°15'27.0"S 112°45'07.6"E`, `7°15'27" LS 112°45'7" BT`]) {
      const p = titik(t);
      expect(p.asal).toBe('DMS');
      expect(p.lat).toBeCloseTo(-7.2575, 3);
      expect(p.lng).toBeCloseTo(112.752, 3);
    }
  });

  it('plus code lengkap dan pendek', () => {
    const kode = enkodePlusCode(-7.2655, 112.7461);
    expect(kode).toMatch(/^6P4J[23456789CFGHJMPQRVWX]{4}\+[23456789CFGHJMPQRVWX]{2}$/);
    expect(jarakM(dekodePlusCode(kode)!, { lat: -7.2655, lng: 112.7461 })).toBeLessThan(15);
    const pendek = kode.slice(4);
    expect(jarakM(pulihkanPlusCode(pendek, { lat: -7.2575, lng: 112.7521 })!, { lat: -7.2655, lng: 112.7461 })).toBeLessThan(15);
    expect(titik(`lokasi ${pendek} Surabaya`).asal).toBe('PLUS_CODE');
  });

  it('tautan pendek diberi pesan, teks biasa tidak dianggap koordinat', () => {
    const b = bacaKoordinat('https://maps.app.goo.gl/abc123');
    expect(b && 'galat' in b).toBe(true);
    expect(bacaKoordinat('banjir depan SD Kertajaya gang 3')).toBeNull();
    expect(bacaKoordinat('banjir rt 2 rw 5 tinggi 30 cm no 22+')).toBeNull();
  });
});

describe('batas wilayah', () => {
  it('kelurahan dari poligon batas, titik di luar kota ditolak', () => {
    expect(kelurahanDariTitik(-7.2458, 112.7379)?.nama).toBe('Alun-alun Contong'); // Tugu Pahlawan
    expect(kelurahanDariTitik(-7.2363, 112.629)?.kecamatan_nama).toBe('Pakal');
    expect(dalamKota(-7.155, 112.64)).toBe(false); // Gresik, masih di dalam BBOX
    const m = hasilManual(-7.155, 112.64);
    expect('galat' in m).toBe(true);
  });

  it('koordinat pelapor menjadi titik dengan metode KOORDINAT', () => {
    const h = hasilKoordinat(titik('https://maps.google.com/?q=-7.236300,112.629000'));
    expect('galat' in h).toBe(false);
    if (!('galat' in h)) {
      expect(h.metode).toBe('KOORDINAT');
      expect(h.keyakinan).toBe(1);
      expect(h.kelurahan_nama).toBe('Babat Jerawat');
    }
    expect('galat' in hasilKoordinat(titik('-7.1550, 112.6400'))).toBe(true); // Gresik
  });
});
