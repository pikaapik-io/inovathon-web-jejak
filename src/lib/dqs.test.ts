import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import Papa from 'papaparse';
import { describe, expect, it } from 'vitest';
import type { Temuan } from '../types';
import { buatContohSintetis } from './contohDataset';
import { bacaAngka, hitungSkor, nilaiDataset } from './dqs';

const UNGGAH = Date.parse('2026-12-08T10:00:00+07:00');

function tabel(csv: string) {
  const p = Papa.parse<string[]>(csv, { skipEmptyLines: 'greedy' });
  const [kolom, ...baris] = p.data;
  return { kolom, baris };
}

describe('baca angka', () => {
  it('format Indonesia dan Inggris', () => {
    expect(bacaAngka('1.234')).toBe(1234);
    expect(bacaAngka('0,99847')).toBeCloseTo(0.99847);
    expect(bacaAngka('12')).toBe(12);
    expect(bacaAngka('')).toBeNull();
    expect(bacaAngka('-')).toBeNull();
    expect(Number.isNaN(bacaAngka('dua'))).toBe(true);
  });
});

describe('Gerbang Mutu pada dataset sintetis (CONTOH)', () => {
  const contoh = buatContohSintetis(UNGGAH);
  const h = nilaiDataset(tabel(contoh.csv), UNGGAH);
  const aturan = (kode: string) => h.temuan.filter((t) => t.aturan === kode);

  it('mendeteksi data panel bulan × jenis dan menghitung grid', () => {
    expect(h.ringkasan.sel_grid).toBe(true);
    expect(h.ringkasan.total_sel).toBe(contoh.sisipan.total_sel_grid);
    expect(h.ringkasan.sel_kosong).toBe(contoh.sisipan.sel_kosong_grid);
  });

  it('MT-02: bulan terakhir bernilai 0 semua', () => {
    const t = aturan('MT-02')[0];
    expect(t.baris_terkait).toHaveLength(contoh.sisipan.baris_nol);
    expect(t.periode_terkait).toHaveLength(1);
  });

  it('MT-03, MT-04, MT-05, MT-06, MT-12 terdeteksi sesuai sisipan', () => {
    expect(aturan('MT-03').flatMap((t) => t.baris_terkait)).toHaveLength(contoh.sisipan.baris_negatif);
    expect(aturan('MT-04').flatMap((t) => t.baris_terkait)).toHaveLength(contoh.sisipan.baris_kode_salah);
    expect(aturan('MT-04')[0].pesan).toContain('"28"');
    expect(aturan('MT-05').flatMap((t) => t.baris_terkait)).toHaveLength(contoh.sisipan.baris_spasi);
    expect(aturan('MT-06').flatMap((t) => t.baris_terkait)).toHaveLength(contoh.sisipan.baris_duplikat);
    expect(aturan('MT-12').flatMap((t) => t.baris_terkait)).toHaveLength(contoh.sisipan.baris_taksonomi_baru);
    expect(aturan('MT-12')[0].pesan).toContain('Angin Puting Beliung');
  });

  it('MT-09 dan MT-10: tanpa lokasi di bawah kota, tanpa ID unik', () => {
    expect(aturan('MT-09')).toHaveLength(1);
    expect(aturan('MT-10')).toHaveLength(1);
    expect(h.ringkasan.ada_lokasi_bawah_kota).toBe(false);
  });

  it('skor: keterlacakan 20 (hanya waktu), status KARANTINA, keterlacakan terendah', () => {
    expect(h.skor.keterlacakan).toBe(20);
    expect(h.status).toBe('KARANTINA');
    expect(h.alasan).toContain('keterlacakan terendah, 20');
    expect(h.skor.ketepatan_waktu).toBe(Math.round((8 / 9) * 100));
  });

  it('temuan yang dibantah tidak dihitung dan skor dihitung ulang', () => {
    const temuan: Temuan[] = h.temuan.map((d, i) => ({ ...d, id: String(i), dataset_id: 'x', status: 'BARU', riwayat: [] }));
    const awal = hitungSkor(h.meta, temuan);
    const bantah = temuan.map((t) => (t.aturan === 'MT-02' ? { ...t, status: 'DIBANTAH' as const } : t));
    const ulang = hitungSkor(h.meta, bantah);
    expect(ulang.skor.akurasi).toBeGreaterThan(awal.skor.akurasi);
    expect(ulang.skor.ketepatan_waktu).toBe(100);
  });
});

// Kalibrasi dengan data AKTUAL: aktif otomatis setelah file asli ditaruh di src/data.
const jalurBPBD = fileURLToPath(new URL('../data/bpbd_kejadian_2026.csv', import.meta.url));
describe.skipIf(!existsSync(jalurBPBD))('dataset BPBD 2026 (AKTUAL) — target audit manual', () => {
  it('18/141 baris cacat, 57/198 sel kosong, KARANTINA, keterlacakan terendah', () => {
    const h = nilaiDataset(tabel(readFileSync(jalurBPBD, 'utf8')), UNGGAH);
    expect(h.ringkasan.total_baris).toBe(141);
    expect(h.ringkasan.baris_cacat).toBe(18);
    expect(h.ringkasan.total_sel).toBe(198);
    expect(h.ringkasan.sel_kosong).toBe(57);
    expect(h.status).toBe('KARANTINA');
    expect(h.alasan).toContain('keterlacakan terendah');
  });
});
