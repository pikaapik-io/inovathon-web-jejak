import { describe, expect, test } from 'vitest';
import type { Kejadian } from '../store/useCC112';
import { DIMENSI, nilaiMutuTiket, URUT_DIMENSI } from './mutuTiket';
import type { UnitTugas } from './unit';

const T0 = Date.UTC(2026, 11, 13, 3);
const unit = (x: Partial<UnitTugas> = {}): UnitTugas => ({
  id: 'PT-03', opd: 'BPBD', nama: 'Posko', tugas: '', jenis: 'LAPANGAN', pimpin: true, wajib: true, bawaan: true, menit: 10,
  status: 'DITERIMA', waktu_status: { DIKIRIM: T0, DITERIMA: T0 + 30_000 }, ...x,
});
const tiket = (x: Partial<Kejadian> = {}) =>
  ({
    id: '112-20261213-0001', event_id: 'SBY-20261213-0001', waktu_masuk: T0 - 60_000, waktu_kirim: T0, durasi_detik: 60,
    pelapor: { nama: 'Bu Contoh', telepon: '0812-****-0000' }, alamat: 'Jl. Kertajaya', patokan: 'dekat pasar',
    lokasi: { lat: -7.2834, lng: 112.7598, kelurahan_code: '35.78.08.1004', kelurahan_nama: 'Kertajaya', keyakinan: 1, jenis_cocok: 'JALAN' },
    kelompok: 'BANJIR', jawaban: { a: '1', b: '2' }, jumlah_pertanyaan: 2, skala: 'SEDANG', skala_hitung: 'SEDANG', alasan_ubah: '',
    opsi: { id: 'a', judul: '', sesuai_saran: true, alasan_pilih: '' }, unit: [unit()], waktu_status: { DIKIRIM: T0 }, ...x,
  }) as unknown as Kejadian;
const nilai = (k: Kejadian, semua = [k], t = T0 + 60_000) => nilaiMutuTiket(k, semua, t);
const dimensi = (k: Kejadian, semua?: Kejadian[], t?: number) => nilai(k, semua, t).temuan.map((x) => x.dimensi);

describe('nilai mutu tiket', () => {
  test('bobot berjumlah 100 dan tiket lengkap bernilai penuh', () => {
    expect(URUT_DIMENSI.reduce((a, d) => a + DIMENSI[d].bobot, 0)).toBe(100);
    expect(nilai(tiket())).toMatchObject({ skor: 100, temuan: [] });
  });

  test('tiap kekurangan masuk ke dimensinya', () => {
    expect(dimensi(tiket({ pelapor: { nama: '', telepon: '-' } }))).toEqual(['LENGKAP', 'LENGKAP']);
    expect(dimensi(tiket({ lokasi: { ...tiket().lokasi, kelurahan_code: '35.78.99.9999' } }))).toEqual(['LOKASI']);
    expect(dimensi(tiket({ skala: 'BESAR' }))).toEqual(['KONSISTEN']);
    expect(dimensi(tiket({ skala: 'BESAR', alasan_ubah: 'api membesar' }))).toEqual([]);
  });

  test('unit yang lama belum menerima menurunkan ketepatan waktu', () => {
    const k = tiket({ unit: [unit({ status: 'DIKIRIM', waktu_status: {} })] });
    expect(dimensi(k, [k], T0 + 4 * 60_000)).toEqual([]);
    expect(dimensi(k, [k], T0 + 6 * 60_000)).toEqual(['WAKTU']);
  });

  test('laporan ganda: jenis sama, dekat, dan berdekatan waktunya', () => {
    const a = tiket();
    const dekat = tiket({ id: 'B', waktu_kirim: T0 + 600_000 });
    expect(nilai(a, [a, dekat]).ganda).toEqual(['B']);
    expect(nilai(a, [a, tiket({ id: 'B', kelompok: 'KEBAKARAN' })]).ganda).toEqual([]);
    expect(nilai(a, [a, tiket({ id: 'B', waktu_kirim: T0 + 3 * 3600_000 })]).ganda).toEqual([]);
    expect(nilai(a, [a, tiket({ id: 'B', lokasi: { ...a.lokasi, lat: -7.29 } })]).ganda).toEqual([]);
  });
});
