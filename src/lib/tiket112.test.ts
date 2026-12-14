import { describe, expect, test } from 'vitest';
import type { Kejadian } from '../store/useCC112';
import { alamatLengkap, kepada, nomorLaporan, pasienKosong, responTime, samarkanKontak, samarkanNama, teksOpenTiket, teksPenanganan, uraianOtomatis } from './tiket112';
import type { UnitTugas } from './unit';

// Semua nama, nomor, dan alamat di berkas ini karangan.
const BUKA = Date.UTC(2026, 11, 13, 7, 1, 0); // Minggu 14.01 WIB
const TIBA = BUKA + 6 * 60_000 + 12_000;
const unit = (x: Partial<UnitTugas>): UnitTugas => ({
  id: 'PT-03', opd: 'BPBD', nama: 'Posko Contoh', tugas: '', jenis: 'LAPANGAN', pimpin: true, wajib: true, bawaan: true, status: 'TIBA',
  waktu_status: { DIKIRIM: BUKA, DITERIMA: BUKA + 30_000, TIBA }, ...x,
});
const tiket = (x: Partial<Kejadian> = {}) =>
  ({
    id: 'D2612135046000000', event_id: 'SBY-20261213-0001', waktu_kirim: BUKA, waktu_status: { DIKIRIM: BUKA, TIBA }, status: 'TIBA',
    pelapor: { nama: 'Bu Contoh', telepon: '081200000017', peran: 'RT' }, channel: 'Telepon', call_taker: 'Operator Uji_BPBD',
    uraian: 'Pasien lemas.', alamat: 'Jl. Contoh No. 1, Kelurahan Ngagelrejo', patokan: 'gang kedua', kelompok: 'DARURAT_MEDIS', jenis: 'DARURAT_MEDIS',
    lokasi: { lat: -7.3, lng: 112.75, kelurahan_nama: 'Ngagelrejo', kecamatan_nama: 'Wonokromo' },
    unit: [unit({}), unit({ id: 'DINKES', opd: 'DINKES', nama: 'RS Contoh', jenis: 'DUKUNG', waktu_status: { DIKIRIM: BUKA } })], ...x,
  }) as unknown as Kejadian;

describe('tiket CC112', () => {
  test('nomor laporan: D + YYMMDD (WIB) + 10 digit, unik walau daftar dikosongkan', () => {
    const a = nomorLaporan(BUKA, []);
    expect(a).toMatch(/^D261213\d{10}$/);
    expect(nomorLaporan(BUKA, [a])).not.toBe(a);
    expect(nomorLaporan(BUKA + 1, [])).not.toBe(a);
    // waktu pecahan (perkiraan rute) tidak boleh menghasilkan nomor berdesimal
    expect(nomorLaporan(BUKA + 107.47, [])).toMatch(/^D\d{16}$/);
    // 14 Des 00.30 WIB masih 13 Des UTC
    expect(nomorLaporan(Date.UTC(2026, 11, 13, 17, 30), [])).toMatch(/^D261214/);
  });

  test('open ticket memuat isian CC112 dengan urutan yang sama', () => {
    const t = teksOpenTiket(tiket(), false);
    const urut = ['Terima Laporan pada:\nMinggu, 13 Desember 2026 14:01', 'No Laporan:\nD2612135046000000', 'Tipe Kejadian:\nDARURAT MEDIS', 'Kepada:\nBPBD, DINKES, RS CONTOH', 'Kejadian:\nPasien lemas.', 'Pelapor:\nBu Contoh (RT)', 'No Kontak:\n081200000017', 'Lokasi:\n', 'Catatan Lokasi:\ngang kedua', 'query=-7.3000000,112.7500000', 'Channel: Telepon', 'Call Taker: Operator Uji_BPBD', 'Status Laporan: Diproses', 'Waktu Respon Terakhir: 2026-12-13 14:07:12', 'Lat: -7.3000000', 'Long: 112.7500000'].map((x) => t.indexOf(x));
    expect(urut).not.toContain(-1);
    expect(urut).toEqual([...urut].sort((a, b) => a - b));
  });

  test('penyamaran menutup nama dan nomor di seluruh teks', () => {
    const t = teksOpenTiket(tiket(), true);
    expect(t).toContain('Bu Con*** (RT)');
    expect(t).toContain('081200***');
    expect(t).not.toMatch(/Bu Contoh|081200000017/);
    expect(samarkanNama('Ani')).toBe('An***');
    expect(samarkanNama('')).toBe('-');
    expect(samarkanKontak('0812-****-4821')).toBe('0812***');
    expect(samarkanKontak('-')).toBe('-');
  });

  test('laporan penanganan: respon time menit penuh sejak open ticket, petugas, dan pasien', () => {
    const k = tiket({ penanganan: { pasien: [{ ...pasienKosong(), nama: 'Pasien Karangan', usia: '46', alamat: 'Jl. Karangan 2' }], kronologi: 'Pasien sadar.', catatan: '- Dicek\n\nDirujuk', petugas_lain: 'Tim ambulans', oleh: 'PT-03', waktu: TIBA } });
    expect(responTime(k)).toBe(6);
    const t = teksPenanganan(k, false);
    for (const x of ['KEJADIAN DARURAT MEDIS', 'Waktu Open Ticket: 14:01.00 WIB', 'Tiba di lokasi: 14:07.12 WIB', 'Respon Time: 6 Menit', 'Nama: Pasien Karangan', 'Usia: 46 Tahun', '- Dicek\n- Dirujuk', '- BPBD KOTA SURABAYA (Posko Contoh)\n- Tim ambulans']) expect(t).toContain(x);
    expect(t).not.toContain('RS Contoh');
    expect(teksPenanganan(k, true)).not.toMatch(/Pasien Karangan|Jl\. Karangan/);
    expect(teksPenanganan(tiket({ waktu_status: { DIKIRIM: BUKA }, jenis: 'POHON_TUMBANG', kelompok: 'POHON_TUMBANG' }), false)).toMatch(/Respon Time: -[^]*KRONOLOGI/);
  });

  test('alamat tidak mengulang kelurahan; kepada dan uraian tersusun', () => {
    expect(alamatLengkap(tiket())).toBe('Jl. Contoh No. 1, Ngagelrejo, Kec. Wonokromo, Surabaya, Jawa Timur');
    expect(kepada([unit({}), unit({ id: 'PT-04' }), unit({ opd: 'MITRA', nama: 'PLN' })])).toEqual(['BPBD', 'PLN']);
    expect(uraianOtomatis({ kelompok: 'DARURAT_MEDIS', alasan: ['sesak napas', 'pasien lansia'] }, 'Halo.')).toBe('Halo. Sesak napas, pasien lansia.');
    expect(uraianOtomatis({ kelompok: 'BANJIR', alasan: [] })).not.toBe('');
  });
});
