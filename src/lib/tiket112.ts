// Bentuk tiket Command Center 112 Surabaya, mengikuti dua teks yang dipakai petugas sehari-hari:
//   1. Open ticket  "LAPORAN DARURAT 112", dikirim operator ke semua OPD yang dituju
//   2. Laporan penanganan  "MOHON IJIN MELAPORKAN PENANGANAN ...", dikirim petugas setelah di lokasi
// Urutan dan nama isian disamakan dengan contoh dari CC112 (Desember 2026). Contoh itu memuat data pribadi,
// jadi tidak disimpan di repo; semua nama di kode dan uji = karangan.

import type { Kejadian } from '../store/useCC112';
import { KELOMPOK, type HasilTriase, type KelompokJenis } from './triase';
import { OPD, type UnitTugas } from './unit';
import { bagianWIB } from './waktu';

export interface Pasien {
  nama: string;
  usia: string;
  jenis_kelamin: '' | 'Laki-laki' | 'Perempuan';
  alamat: string;
  kelurahan: string;
  kecamatan: string;
  kota: string;
  kondisi: string;
  riwayat: string;
}

/** Diisi petugas lapangan setelah tiba; satu laporan per kejadian. */
export interface Penanganan {
  pasien: Pasien[];
  kronologi: string;
  /** satu catatan per baris */
  catatan: string;
  /** petugas yang hadir tetapi tidak menekan tombol di JEJAK (mis. tim ambulans), satu per baris */
  petugas_lain: string;
  oleh: string;
  waktu: number;
}

export const pasienKosong = (): Pasien => ({ nama: '', usia: '', jenis_kelamin: '', alamat: '', kelurahan: '', kecamatan: '', kota: 'Surabaya', kondisi: '', riwayat: '' });

/** Jenis kejadian yang laporannya memuat identitas pasien. */
export const perluPasien = (k: KelompokJenis) => k === 'DARURAT_MEDIS' || k === 'KECELAKAAN';

// ------------------------------------------------------------------ nomor laporan

/**
 * No Laporan CC112: "D" + YYMMDD + 10 digit, contoh D2612130504600000.
 * Arti 10 digit terakhir di sistem CC112 belum diketahui. Di sini dipakai milidetik hari itu (8 digit) + urutan
 * (2 digit), sehingga nomor tidak terulang walau daftar kejadian dikosongkan (nomor = kunci arsip rekap).
 */
export function nomorLaporan(waktu: number, ada: Iterable<string>): string {
  const b = bagianWIB(waktu);
  const awal = `D${String(b.tahun).slice(2)}${b.bulan}${b.tanggal}${String(b.msHari).padStart(8, '0')}`;
  const dipakai = new Set(ada);
  let n = 0;
  while (dipakai.has(awal + String(n).padStart(2, '0'))) n++;
  return awal + String(n).padStart(2, '0');
}

// ------------------------------------------------------------------ isian tiket

export const tipeKejadian = (k: Pick<Kejadian, 'jenis'>) => k.jenis.replace(/_/g, ' ');

/** "Baru" dari contoh CC112; dua status lain adalah padanan status JEJAK (ASUMSI). */
export const statusLaporan = (k: Pick<Kejadian, 'status'>) => (k.status === 'DIKIRIM' ? 'Baru' : k.status === 'SELESAI' ? 'Selesai' : 'Diproses');

/** Daftar "Kepada": nama OPD sekali saja, rumah sakit dan mitra dengan namanya sendiri. */
export function kepada(unit: Pick<UnitTugas, 'opd' | 'nama'>[]): string[] {
  const d = unit.flatMap((u) => (u.opd === 'MITRA' ? [u.nama] : u.opd === 'DINKES' ? ['DINKES', u.nama] : [OPD[u.opd].singkat]));
  return [...new Set(d.map((x) => x.toUpperCase()))];
}

/** Uraian awal dari ucapan penelepon dan jawaban pertanyaan; operator boleh menulis ulang. */
export function uraianOtomatis(t: Pick<HasilTriase, 'kelompok' | 'alasan'>, ucapan?: string): string {
  const rinci = t.alasan.join(', ');
  const kalimat = rinci ? `${rinci[0].toUpperCase()}${rinci.slice(1)}.` : '';
  return [ucapan ?? (kalimat ? '' : `${KELOMPOK[t.kelompok].label}.`), kalimat].filter(Boolean).join(' ');
}

export function alamatLengkap(k: Pick<Kejadian, 'alamat' | 'lokasi'>): string {
  const { kelurahan_nama: kel, kecamatan_nama: kec } = k.lokasi;
  const ekor = new RegExp(`,\\s*(kelurahan |kel\\.? ?)?${kel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
  return `${k.alamat.trim().replace(ekor, '')}, ${kel}, Kec. ${kec}, Surabaya, Jawa Timur`;
}

export const tautanTitik = (l: { lat: number; lng: number }) => `https://www.google.com/maps/search/?api=1&query=${l.lat.toFixed(7)},${l.lng.toFixed(7)}`;

/** Enam huruf pertama lalu ***, seperti di tiket CC112. Selalu ada bagian yang tertutup. */
export const samarkanNama = (s: string) => (s.trim() ? `${s.trim().slice(0, Math.min(6, s.trim().length - 1))}***` : '-');
export const samarkanKontak = (s: string) => {
  const angka = s.split('*')[0].replace(/\D/g, '').slice(0, 6);
  return angka ? `${angka}***` : '-';
};

/** Menit penuh dari open ticket (tiket dikirim) sampai unit lapangan pertama tiba. */
export const responTime = (k: Pick<Kejadian, 'waktu_kirim' | 'waktu_status'>) =>
  k.waktu_status.TIBA === undefined ? null : Math.max(0, Math.floor((k.waktu_status.TIBA - k.waktu_kirim) / 60_000));

const isi = (s: string | undefined) => s?.trim() || '-';
const baris = (s: string) => s.split('\n').map((x) => x.replace(/^\s*[-•]\s*/, '').trim()).filter(Boolean);

// ------------------------------------------------------------------ teks siap kirim

/** Teks open ticket. `samar` menutup nama dan nomor pelapor; kode alat EWS bukan data pribadi. */
export function teksOpenTiket(k: Kejadian, samar: boolean): string {
  const b = bagianWIB(k.waktu_kirim);
  const terakhir = bagianWIB(Math.max(k.waktu_kirim, ...k.unit.flatMap((u) => Object.values(u.waktu_status))));
  const peran = k.pelapor.peran?.trim();
  const nama = (samar && !k.ews ? samarkanNama(k.pelapor.nama) : isi(k.pelapor.nama)) + (peran ? ` (${peran})` : '');
  return `LAPORAN DARURAT 112
========================
Terima Laporan pada:
${b.hari}, ${Number(b.tanggal)} ${b.namaBulan} ${b.tahun} ${b.jam}:${b.menit}

No Laporan:
${k.id}

Tipe Kejadian:
${tipeKejadian(k)}

Kepada:
${kepada(k.unit).join(', ') || '-'}

Kejadian:
${isi(k.uraian)}

Pelapor:
${nama}
No Kontak:
${samar ? samarkanKontak(k.pelapor.telepon) : isi(k.pelapor.telepon)}

Lokasi:
${alamatLengkap(k)}

Catatan Lokasi:
${isi(k.patokan)}

Link Titik Kejadian: ${tautanTitik(k.lokasi)}
========================

ID Bersama: ${k.event_id}
Channel: ${k.channel}
Call Taker: ${isi(k.call_taker)}
Status Laporan: ${statusLaporan(k)}
Waktu Respon Terakhir: ${terakhir.tahun}-${terakhir.bulan}-${terakhir.tanggal} ${terakhir.jam}:${terakhir.menit}:${terakhir.detik}
Lat: ${k.lokasi.lat.toFixed(7)}
Long: ${k.lokasi.lng.toFixed(7)}
#LaporanDarurat112 #CommandCenter112Surabaya`;
}

/** Teks laporan penanganan. `samar` menutup nama dan alamat pasien. */
export function teksPenanganan(k: Kejadian, samar: boolean): string {
  const p = k.penanganan;
  const jam = (t?: number) => {
    if (t === undefined) return '-';
    const x = bagianWIB(t);
    return `${x.jam}:${x.menit}.${x.detik} WIB`;
  };
  const b = bagianWIB(k.waktu_kirim);
  const respon = responTime(k);
  const pasien = perluPasien(k.kelompok) ? (p?.pasien ?? []) : [];
  const petugas = [
    ...k.unit.filter((u) => u.jenis === 'LAPANGAN' && u.waktu_status.TIBA).map((u) => (u.opd === 'BPBD' ? `BPBD KOTA SURABAYA (${u.nama})` : u.nama)),
    ...baris(p?.petugas_lain ?? ''),
  ];
  const bagian = [
    `MOHON IJIN MELAPORKAN PENANGANAN KEJADIAN ${tipeKejadian(k)}`,
    `Hari: ${b.hari}
Tanggal: ${Number(b.tanggal)} ${b.namaBulan} ${b.tahun}
No Laporan: ${k.id}
Waktu Open Ticket: ${jam(k.waktu_kirim)}
Tiba di lokasi: ${jam(k.waktu_status.TIBA)}
Respon Time: ${respon === null ? '-' : `${respon} Menit`}
Lokasi: ${alamatLengkap(k)}`,
    ...pasien.map(
      (x, i) => `*IDENTITAS PASIEN${pasien.length > 1 ? ` ${i + 1}` : ''}:*
Nama: ${samar ? samarkanNama(x.nama) : isi(x.nama)}
Usia: ${x.usia.trim() ? `${x.usia.trim()} Tahun` : '-'}
Jenis kelamin: ${isi(x.jenis_kelamin)}
Alamat: ${samar && x.alamat.trim() ? '***' : isi(x.alamat)}
Kelurahan: ${isi(x.kelurahan)}
Kecamatan: ${isi(x.kecamatan)}
Kota/Kab.: ${isi(x.kota)}
Kondisi: ${isi(x.kondisi)}
Riwayat sakit: ${isi(x.riwayat)}`,
    ),
    `*KRONOLOGI:*\n${isi(p?.kronologi)}`,
    `*CATATAN:*\n${baris(p?.catatan ?? '').map((x) => `- ${x}`).join('\n') || '-'}`,
    `*PETUGAS DI LOKASI:*\n${petugas.map((x) => `- ${x}`).join('\n') || '-'}`,
    'Demikian.',
  ];
  return bagian.join('\n\n');
}
