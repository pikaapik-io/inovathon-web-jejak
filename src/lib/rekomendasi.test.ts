// Mesin rute dan rekomendasi pengerahan, diuji pada jaringan jalan OSM yang sama dengan aplikasi.
import { beforeAll, describe, expect, test } from 'vitest';
import { POSKO } from '../data/bpbd';
import { hitungRekomendasi, type InputRekomendasi } from './rekomendasi';
import { biayaRuas, kepadatanJam, muatGraf, pohonRute, ruteDariPohon, type Graf } from './rute';

let g: Graf;
beforeAll(async () => {
  g = await muatGraf();
}, 60_000);

// Kertajaya, Gubeng (kode Kemendagri 35.78.08.1004), pukul 07.10 WIB = jam sibuk pagi
const KERTAJAYA = { lat: -7.28227, lng: 112.75642, kelurahan_code: '35.78.08.1004' };
const PAGI = Date.UTC(2026, 11, 14, 0, 10);
const masukan = (x: Partial<InputRekomendasi>): InputRekomendasi => ({ jenis: 'BANJIR', skala: 'SEDANG', waktu: PAGI, ...KERTAJAYA, ...x });

describe('mesin rute', () => {
  test('kepadatan jam sibuk pagi lebih tinggi dari dini hari (pola CC112)', () => {
    expect(kepadatanJam(7)).toBeGreaterThan(kepadatanJam(3));
  });

  test('motor tidak boleh masuk jalan tol', () => {
    const tol = g.kelasList.indexOf('motorway');
    expect(tol).toBeGreaterThanOrEqual(0);
    const { biaya } = biayaRuas(g, 'MOTOR', 7);
    let ada = 0;
    for (let e = 0; e < g.m; e++) if (g.kelas[e] === tol) (ada++, expect(Number.isFinite(biaya[e])).toBe(false));
    expect(ada).toBeGreaterThan(0);
  });

  test('rute posko → kejadian tersambung dari ujung ke ujung', () => {
    const p = POSKO[0];
    const pohon = pohonRute(g, KERTAJAYA.lat, KERTAJAYA.lng, 'TERCEPAT', 7);
    const r = ruteDariPohon(g, pohon, p.lat, p.lng)!;
    expect(r).not.toBeNull();
    expect(r.panjang_m).toBeGreaterThan(200);
    expect(r.menit).toBeGreaterThan(0);
    const [awal, akhir] = [r.koordinat[0], r.koordinat[r.koordinat.length - 1]];
    expect(Math.hypot(awal[0] - p.lat, awal[1] - p.lng)).toBeLessThan(0.01);
    expect(Math.hypot(akhir[0] - KERTAJAYA.lat, akhir[1] - KERTAJAYA.lng)).toBeLessThan(0.01);
  });

  test('profil sepi tidak lebih ramai daripada profil tercepat', () => {
    const cepat = pohonRute(g, KERTAJAYA.lat, KERTAJAYA.lng, 'TERCEPAT', 7);
    const sepi = pohonRute(g, KERTAJAYA.lat, KERTAJAYA.lng, 'SEPI', 7);
    for (const p of POSKO) {
      const a = ruteDariPohon(g, cepat, p.lat, p.lng);
      const b = ruteDariPohon(g, sepi, p.lat, p.lng);
      if (a && b) expect(b.porsi_ramai, p.id).toBeLessThanOrEqual(a.porsi_ramai + 1e-9);
    }
  });
});

describe('rekomendasi pengerahan', () => {
  test('1–3 opsi, satu disarankan, yaitu skor tertinggi', () => {
    const h = hitungRekomendasi(g, masukan({ skala: 'BESAR' }));
    expect(h.opsi.length).toBeGreaterThanOrEqual(1);
    expect(h.opsi.length).toBeLessThanOrEqual(3);
    const saran = h.opsi.filter((o) => o.disarankan);
    expect(saran).toHaveLength(1);
    expect(saran[0].skor).toBe(Math.max(...h.opsi.map((o) => o.skor)));
    expect(new Set(h.opsi.map((o) => o.id)).size).toBe(h.opsi.length);
  });

  test('opsi A memakai posko yang paling cepat tiba', () => {
    const h = hitungRekomendasi(g, masukan({}));
    const a = h.opsi.find((o) => o.tipe === 'TERCEPAT')!;
    const utama = a.tim.find((t) => t.peran === 'UTAMA')!;
    for (const o of h.opsi) {
      const u = o.tim.find((t) => t.peran === 'UTAMA');
      if (u) expect(utama.rute.menit).toBeLessThanOrEqual(u.rute.menit + 1e-9);
    }
  });

  test('personel opsi tidak melebihi personel posko, kekurangan dilaporkan', () => {
    const h = hitungRekomendasi(g, masukan({ skala: 'BESAR' }));
    for (const o of h.opsi) {
      for (const t of o.tim) expect(t.personel).toBeLessThanOrEqual(t.posko.personel);
      expect(o.personel + o.personel_kurang).toBeGreaterThanOrEqual(Math.min(h.personel_perlu, o.personel));
    }
  });

  test('posko yang personelnya sedang bertugas semua tidak dipilih sebagai tim utama', () => {
    const awal = hitungRekomendasi(g, masukan({}));
    const pid = awal.opsi[0].tim[0].posko.id;
    const sibuk = { personel: new Map([[pid, 99]]), alat: new Map() };
    const h = hitungRekomendasi(g, masukan({ sibuk }));
    for (const o of h.opsi) expect(o.tim.filter((t) => t.peran !== 'KIRIM_ALAT').map((t) => t.posko.id)).not.toContain(pid);
  });

  test('banjir melibatkan DSDABM dan rumah pompa terdekat; darurat medis menyertakan faskes 24 jam', () => {
    const banjir = hitungRekomendasi(g, masukan({}));
    expect(banjir.opd.find((o) => o.pd === 'DSDABM')?.utama).toBe(true);
    for (const p of banjir.pompa) expect(p.jarak_m).toBeLessThanOrEqual(2500);
    const medis = hitungRekomendasi(g, masukan({ jenis: 'DARURAT_MEDIS', skala: 'RINGAN' }));
    expect(medis.faskes.length).toBeGreaterThan(0);
    for (const f of medis.faskes) expect(f.faskes.buka_24jam).toBe(true);
  });

  test('hasil sama untuk masukan sama (dapat diaudit)', () => {
    const a = hitungRekomendasi(g, masukan({}));
    const b = hitungRekomendasi(g, masukan({}));
    expect(b.opsi.map((o) => [o.id, o.tim.map((t) => t.posko.id), o.skor])).toEqual(a.opsi.map((o) => [o.id, o.tim.map((t) => t.posko.id), o.skor]));
  });
});
