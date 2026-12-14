import { describe, expect, test } from 'vitest';
import type { Kejadian } from '../store/useCC112';
import { nilaiMutuTiket } from './mutuTiket';
import { teksOpenTiket } from './tiket112';
import { airBerikut, airBiasa, ALAT_EWS, alatMati, bacaPesan, bacaanAkhir, diLuarAman, kalimatEWS, PARAMS_EWS, putarAlat, statusEWS, terimaPesan, type PesanEWS } from './ews';

const a = ALAT_EWS[0];
const T = Date.UTC(2026, 11, 15, 7, 5);
const topik = PARAMS_EWS.TOPIK + a.id;
const pesan = (x: Partial<PesanEWS> = {}): PesanEWS => ({ id: a.id, waktu: new Date(T).toISOString(), tinggi_cm: 50, alarm: false, ...x });

describe('alat EWS mengikuti diagram alir', () => {
  test('menyiapkan, mencoba menyambung sampai berhasil, baru membaca dan mengirim', () => {
    let r = putarAlat(a, alatMati(), 50, false, T);
    expect([r.alat.langkah, r.isi]).toEqual(['SAMBUNG', null]);
    r = putarAlat(a, r.alat, 50, false, T);
    r = putarAlat(a, r.alat, 50, false, T);
    expect([r.alat.langkah, r.alat.percobaan, r.isi]).toEqual(['SAMBUNG', 2, null]);
    r = putarAlat(a, r.alat, 50, true, T);
    expect(r.alat).toMatchObject({ langkah: 'JALAN', percobaan: 0, alarm: false });
    expect(JSON.parse(r.isi!)).toEqual(pesan());
  });

  test('alarm nyala di luar batas aman dan mati lagi di dalamnya; tepat di batas masih aman', () => {
    const jalan = { ...alatMati(), langkah: 'JALAN' as const };
    const alarm = (cm: number) => putarAlat(a, jalan, cm, true, T).alat.alarm;
    expect([a.aman.maks + 1, a.aman.maks, a.aman.min, a.aman.min - 1].map(alarm)).toEqual([true, false, false, true]);
  });

  test('internet putus saat berjalan: alarm di tempat tetap bekerja, pesan tidak terkirim', () => {
    const r = putarAlat(a, { ...alatMati(), langkah: 'JALAN' }, a.aman.maks + 20, false, T);
    expect(r.alat).toMatchObject({ langkah: 'JALAN', alarm: true });
    expect(r.isi).toBeNull();
  });

  test('tulisan LCD muat di 16 karakter', () => {
    for (const internet of [true, false])
      for (const cm of [3, 50, 138]) for (const b of putarAlat(a, { ...alatMati(), langkah: 'JALAN' }, cm, internet, T).alat.lcd) expect(b.length).toBeLessThanOrEqual(16);
  });
});

describe('penerima pesan EWS', () => {
  test('pesan rusak ditolak', () => {
    const tolak = (t: string, isi: unknown) => expect(bacaPesan(t, typeof isi === 'string' ? isi : JSON.stringify(isi))).toHaveProperty('galat');
    tolak(topik, 'bukan json');
    tolak(topik, 'null');
    tolak(topik, pesan({ id: 'EWS-99' }));
    tolak(PARAMS_EWS.TOPIK + 'EWS-02', pesan());
    tolak(topik, { ...pesan(), tinggi_cm: '50' });
    tolak(topik, { ...pesan(), waktu: 'kemarin' });
    tolak(topik, { ...pesan(), alarm: undefined });
    expect(bacaPesan(topik, JSON.stringify(pesan()))).toEqual(pesan());
  });

  test('awal alarm dicatat sekali; pesan terlambat tidak menimpa; riwayat dibatasi', () => {
    const pada = (d: number, cm: number) => pesan({ waktu: new Date(T + d * 1000).toISOString(), tinggi_cm: cm, alarm: diLuarAman(cm, a.aman) });
    let c = terimaPesan(undefined, pada(0, 50), '', T);
    c = terimaPesan(c, pada(3, 120), '', T);
    c = terimaPesan(c, pada(6, 125), '', T);
    expect(c.alarm_sejak).toBe(T + 3000);
    expect(terimaPesan(c, pada(4, 50), '', T)).toBe(c);
    expect(terimaPesan(c, pada(9, 60), '', T)).toMatchObject({ alarm: false, alarm_sejak: null });
    for (let i = 0; i < 100; i++) c = terimaPesan(c, pada(20 + i, 50), '', T);
    expect(c.riwayat).toHaveLength(PARAMS_EWS.RIWAYAT);
  });

  test('server menyalakan alarm walau alat menyatakan aman', () => {
    expect(terimaPesan(undefined, pesan({ tinggi_cm: a.aman.maks + 5 }), '', T).alarm).toBe(true);
  });

  test('status: menyambung, aman, alarm, cek sensor, putus', () => {
    const c = (cm: number) => terimaPesan(undefined, pesan({ tinggi_cm: cm, alarm: diLuarAman(cm, a.aman) }), '', T);
    expect(statusEWS(a, undefined, T)).toBe('MENYAMBUNG');
    expect(statusEWS(a, c(50), T)).toBe('AMAN');
    expect(statusEWS(a, c(130), T)).toBe('ALARM');
    expect(statusEWS(a, c(1), T)).toBe('CEK_SENSOR');
    expect(statusEWS(a, c(130), T + PARAMS_EWS.DIAM_MS + 1)).toBe('PUTUS');
  });
});

describe('data contoh EWS', () => {
  test('delapan alat di kecamatan berbeda, air biasa selalu aman', () => {
    expect(ALAT_EWS).toHaveLength(8);
    expect(new Set(ALAT_EWS.map((x) => x.rp.kelurahan_code.slice(0, 8))).size).toBe(8);
    for (const x of ALAT_EWS) for (let t = 0; t < 600; t += 3) expect(diLuarAman(airBiasa(x, T + t * 1000), x.aman)).toBe(false);
  });

  test('air yang dinaikkan melewati batas, lalu surut kembali', () => {
    let cm = airBiasa(a, T);
    for (let i = 1; i <= 20; i++) cm = airBerikut(a, cm, 'NAIK', T + i * 3000);
    expect(cm).toBeGreaterThan(a.aman.maks);
    for (let i = 21; i <= 40; i++) cm = airBerikut(a, cm, 'BIASA', T + i * 3000);
    expect(cm).toBeLessThan(a.aman.maks);
  });

  test('kalimat tiket memuat alat, tinggi, jam WIB, dan batas', () => {
    const c = terimaPesan(undefined, pesan({ tinggi_cm: 121, alarm: true }), '', T);
    const b = bacaanAkhir(c)!;
    expect(kalimatEWS({ id: a.id, cm: b.cm, batas: a.aman.maks, waktu: b.waktu })).toBe(`Alat ${a.id} membaca muka air 121 cm pada pukul 14.05 WIB, di atas batas aman 100 cm.`);
  });
});

describe('tiket yang berawal dari alarm EWS', () => {
  const k = {
    id: 'D2612151405000000', event_id: 'SBY-20261215-0001', waktu_masuk: T, waktu_kirim: T + 60_000, durasi_detik: 60, waktu_status: {}, status: 'DIKIRIM',
    pelapor: { nama: 'Alat EWS-02', telepon: '-', peran: 'sensor muka air' }, channel: 'Sensor EWS', call_taker: 'Operator Uji_BPBD', uraian: 'Uji.', alamat: 'Jl. Contoh', patokan: 'Rumah pompa',
    ews: { id: 'EWS-02', cm: 121, batas: 100, waktu: T }, kelompok: 'BANJIR', jenis: 'BANJIR', jawaban: {}, jumlah_pertanyaan: 0, skala: 'SEDANG', skala_hitung: 'SEDANG', alasan_ubah: '', opsi: { sesuai_saran: true, alasan_pilih: '' },
    lokasi: { lat: a.rp.lat, lng: a.rp.lng, kelurahan_code: a.rp.kelurahan_code, kelurahan_nama: 'Contoh', kecamatan_nama: 'Contoh', jenis_cocok: 'MANUAL', keyakinan: 1 }, unit: [],
  } as unknown as Kejadian;

  test('nama alat tidak disamarkan dan channel tertulis', () => {
    const t = teksOpenTiket(k, true);
    expect(t).toContain('Pelapor:\nAlat EWS-02 (sensor muka air)');
    expect(t).toContain('Channel: Sensor EWS');
  });

  test('mutu tiket tidak dikurangi karena tanpa nomor telepon; tiket telepon tetap dikurangi', () => {
    expect(nilaiMutuTiket(k, [k], T + 60_000).skor).toBe(100);
    expect(nilaiMutuTiket({ ...k, ews: undefined }, [k], T + 60_000).temuan.map((x) => x.pesan).join()).toContain('Nomor telepon');
  });
});
