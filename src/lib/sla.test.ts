import { describe, expect, it } from 'vitest';
import { buatSeed } from '../data/seed';
import type { Kejadian, LangkahJejak } from '../types';
import { cariDuplikat } from './dedup';
import { kelompokLangkah } from './dasbor';
import { pusatSel, sekitarSel } from './geo';
import { hitungSLA, langkahBerikutnyaPD, langkahTidakUrut, peringatanSLA, ringkasSLA, statusDariDurasi } from './sla';

const SEKARANG = Date.parse('2026-12-08T16:10:00+07:00');

function langkah(event_id: string, l: LangkahJejak['langkah'], menit: number, pd: LangkahJejak['pd'] = 'BPBD'): LangkahJejak {
  return {
    id: `${event_id}-${l}-${pd}-${menit}`,
    event_id,
    langkah: l,
    pd,
    waktu: new Date(SEKARANG - 60 * 60_000 + menit * 60_000).toISOString(),
    petugas: 'uji',
    kanal: 'FORMULIR',
    label_data: 'CONTOH',
  };
}

describe('status SLA', () => {
  it('ambang kuning 0,75 × target dan merah di atas target', () => {
    expect(statusDariDurasi(11, 15)).toBe('NORMAL');
    expect(statusDariDurasi(11.25, 15)).toBe('KUNING');
    expect(statusDariDurasi(15, 15)).toBe('KUNING');
    expect(statusDariDurasi(15.01, 15)).toBe('MERAH');
  });

  it('BELUM_MULAI jika langkah "dari" belum ada', () => {
    const sla = hitungSLA([], SEKARANG);
    expect(sla.every((s) => s.status === 'BELUM_MULAI')).toBe(true);
  });
});

describe('seed lima kejadian aktif (tabel brief)', () => {
  const seed = buatSeed(SEKARANG);
  const per = kelompokLangkah(seed.langkah);
  const cari = (no: string) => seed.kejadian.find((k) => k.event_id === `SBY-20261208-${no}`)!;
  const ringkas = (k: Kejadian) => ringkasSLA(hitungSLA(per.get(k.event_id) ?? [], SEKARANG));

  it('ada 5 genangan berstatus belum selesai dan 30 riwayat genangan di 6–8 sel', () => {
    const genangan = seed.kejadian.filter((k) => k.jenis === 'GENANGAN' || k.jenis === 'BANJIR');
    const aktif = genangan.filter((k) => k.status !== 'SELESAI');
    const riwayat = genangan.filter((k) => k.status === 'SELESAI');
    expect(aktif.map((k) => k.event_id.slice(-4)).sort()).toEqual(['0039', '0042', '0045', '0047', '0048']);
    expect(riwayat).toHaveLength(30);
    const sel = new Set(riwayat.map((k) => k.h3_cell));
    expect(sel.size).toBeGreaterThanOrEqual(6);
    expect(sel.size).toBeLessThanOrEqual(8);
  });

  it('0047 MERAH pada Respons: "25 menit tanpa armada berangkat"', () => {
    const k = cari('0047');
    const r = ringkas(k);
    expect(r.status).toBe('MERAH');
    expect(r.kritis?.kode).toBe('RESPONS');
    const p = peringatanSLA(k, hitungSLA(per.get(k.event_id)!, SEKARANG));
    expect(p[0].pesan).toBe('SBY-20261208-0047: 25 menit tanpa armada berangkat');
  });

  it('0045 KUNING pada Tiba', () => {
    const r = ringkas(cari('0045'));
    expect(r.status).toBe('KUNING');
    expect(r.kritis?.kode).toBe('TIBA');
  });

  it('0039 KUNING pada Rekap (menunggu SELESAI)', () => {
    const r = ringkas(cari('0039'));
    expect(r.status).toBe('KUNING');
    expect(r.kritis?.kode).toBe('REKAP');
    expect(cari('0039').status).toBe('SURUT');
  });

  it('0042 dan 0048 NORMAL', () => {
    expect(ringkas(cari('0042')).status).toBe('NORMAL');
    expect(ringkas(cari('0048')).status).toBe('NORMAL');
  });

  it('padanan awal: DPKP dan DSDABM terpetakan, Dinsos belum', () => {
    const pd = new Set(seed.padanan.map((p) => p.pd));
    expect(pd.has('DPKP') && pd.has('DSDABM')).toBe(true);
    expect(pd.has('DINSOS')).toBe(false);
  });
});

describe('multi-bencana (jenis dari dataset BPBD 2026)', () => {
  const seed = buatSeed(SEKARANG);
  const per = kelompokLangkah(seed.langkah);

  it('seed memuat kejadian aktif dan riwayat untuk tiap jenis selain genangan', () => {
    for (const j of ['KEBAKARAN', 'KEBAKARAN_LAHAN', 'POHON_TUMBANG', 'RUMAH_RUSAK', 'KECELAKAAN', 'DARURAT_MEDIS'] as const) {
      expect(seed.kejadian.some((k) => k.jenis === j && k.status !== 'SELESAI')).toBe(true);
      expect(seed.kejadian.some((k) => k.jenis === j && k.status === 'SELESAI')).toBe(true);
    }
  });

  it('batas waktu mengikuti jenis: darurat medis 5 menit tanpa ambulans berangkat sudah MERAH', () => {
    const k = seed.kejadian.find((x) => x.jenis === 'DARURAT_MEDIS' && x.status !== 'SELESAI')!;
    const lapor = per.get(k.event_id)!.filter((l) => l.langkah === 'LAPOR');
    const nanti = Date.parse(lapor[0].waktu) + 6 * 60_000;
    expect(ringkasSLA(hitungSLA(lapor, nanti, 'DARURAT_MEDIS')).status).toBe('MERAH');
    // Untuk genangan, 6 menit tanpa berangkat masih NORMAL (batas 15 menit).
    expect(ringkasSLA(hitungSLA(lapor, nanti, 'GENANGAN')).status).toBe('NORMAL');
  });

  it('tombol HP per jenis: DPKP pada kebakaran berakhir di "api padam", TRC BPBD pada kecelakaan mulai dari berangkat', () => {
    const e = 'SBY-X';
    const kebakaran = [langkah(e, 'LAPOR', 0), langkah(e, 'BERANGKAT', 2, 'DPKP'), langkah(e, 'TIBA', 9, 'DPKP'), langkah(e, 'SEDOT', 10, 'DPKP')];
    expect(langkahBerikutnyaPD(kebakaran, 'DPKP', 'KEBAKARAN')).toBe('SURUT');
    expect(langkahBerikutnyaPD(kebakaran, 'DSDABM', 'KEBAKARAN')).toBeNull();
    expect(langkahBerikutnyaPD([langkah(e, 'LAPOR', 0)], 'BPBD', 'KECELAKAAN')).toBe('BERANGKAT');
  });
});

describe('urutan langkah dan Mode PD', () => {
  it('SURUT tanpa TIBA ditandai tidak urut', () => {
    const l = [langkah('E', 'LAPOR', 0), langkah('E', 'SURUT', 30, 'DSDABM')];
    expect(langkahTidakUrut(l).has(l[1].id)).toBe(true);
  });

  it('DPKP BERANGKAT setelah BPBD TIBA tetap urut (PD berbeda)', () => {
    const l = [langkah('E', 'LAPOR', 0), langkah('E', 'BERANGKAT', 5), langkah('E', 'TIBA', 15), langkah('E', 'BERANGKAT', 20, 'DPKP')];
    expect(langkahTidakUrut(l).size).toBe(0);
  });

  it('tombol berikutnya per PD mengikuti urutan PD itu', () => {
    const l = [langkah('E', 'LAPOR', 0), langkah('E', 'BERANGKAT', 5, 'DPKP')];
    expect(langkahBerikutnyaPD(l, 'DPKP')).toBe('TIBA');
    expect(langkahBerikutnyaPD(l, 'DSDABM')).toBe('TIBA');
    expect(langkahBerikutnyaPD(l, 'DINSOS')).toBe('BANTUAN');
    expect(langkahBerikutnyaPD([...l, langkah('E', 'TIBA', 9, 'DPKP'), langkah('E', 'SEDOT', 12, 'DPKP')], 'DPKP')).toBeNull();
  });
});

describe('deteksi laporan ganda', () => {
  const seed = buatSeed(SEKARANG);
  const k = seed.kejadian.find((x) => x.event_id.endsWith('-0047'))!;

  it('menemukan kejadian AKTIF di sel tetangga dalam 60 menit', () => {
    const tetangga = sekitarSel(k.h3_cell, 1).find((h) => h !== k.h3_cell)!;
    const p = pusatSel(tetangga);
    const d = cariDuplikat({ ...p, h3_cell: tetangga }, SEKARANG, seed.kejadian);
    expect(d[0]?.kejadian.event_id).toBe(k.event_id);
    expect(d[0].selisih_menit).toBeCloseTo(25, 5);
  });

  it('tidak menyarankan gabung bila lewat 60 menit atau status bukan AKTIF', () => {
    const p = { lat: k.lat, lng: k.lng, h3_cell: k.h3_cell };
    expect(cariDuplikat(p, SEKARANG + 40 * 60_000, seed.kejadian)).toHaveLength(0);
    const k39 = seed.kejadian.find((x) => x.event_id.endsWith('-0039'))!;
    expect(cariDuplikat({ lat: k39.lat, lng: k39.lng, h3_cell: k39.h3_cell }, SEKARANG, seed.kejadian).map((d) => d.kejadian.event_id)).not.toContain(
      k39.event_id,
    );
  });
});
