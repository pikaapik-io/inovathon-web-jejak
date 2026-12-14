// Menyusun tiket yang dikirim ke unit-unit OPD setelah operator memilih bantuan.

import type { Skala } from '../config/kebutuhan';
import type { Kejadian } from '../store/useCC112';
import type { HasilGeocode } from '../types';
import { alatPerPosko, type HasilRekomendasi, type Opsi } from './rekomendasi';
import type { TiketEWS } from './ews';
import type { HasilTriase } from './triase';
import { tibaPertama, type UnitTugas } from './unit';
import { tanggalKunci } from './waktu';

/** Barang yang dibawa tim (dari stok posko) dalam kalimat pendek. */
export function bawaan(h: HasilRekomendasi, o: Opsi): string[] {
  const dariStok = o.sarana.filter((b) => b.perlu - b.kurang > 0).map((b) => jumlahBarang(b.label, b.perlu - b.kurang));
  return [...dariStok, ...h.diluar_darlog];
}

/** "Tali karmantel (meter)" + 34 → "Tali karmantel 34 m"; lainnya "Chainsaw 4". */
export function jumlahBarang(label: string, n: number): string {
  const m = label.match(/^(.*) \((meter|liter|kg)\)$/);
  return m ? `${m[1]} ${n} ${m[2] === 'meter' ? 'm' : m[2]}` : `${label} ${n}`;
}

/** Kalimat peringatan dari mesin rekomendasi dirapikan untuk orang awam. */
export function rapikanPeringatan(p: string): string {
  return p
    .replace(/ \((meter|liter|kg)\) kurang (\d+)/, ' kurang $2 $1')
    .replace(' (stok posko habis atau sedang dipakai)', ': stok posko habis atau sedang dipakai, minta dari gudang BPBD');
}

/** Keramaian rute dalam kata awam. */
export function kataLalin(porsiRamai: number): { kata: string; warna: string } {
  if (porsiRamai < 0.25) return { kata: 'lancar', warna: '#16A34A' };
  if (porsiRamai < 0.5) return { kata: 'agak ramai', warna: '#D97706' };
  return { kata: 'ramai', warna: '#DC2626' };
}

/** Kunci bersama: SBY-YYYYMMDD-NNNN (tanggal WIB), nomor = nomor tertinggi hari itu + 1. */
export function buatEventId(waktu: number, ada: Iterable<string>): string {
  const awalan = `SBY-${tanggalKunci(waktu)}-`;
  let maks = 0;
  for (const id of ada) if (id.startsWith(awalan)) maks = Math.max(maks, Number.parseInt(id.slice(awalan.length), 10) || 0);
  return awalan + String(maks + 1).padStart(4, '0');
}

export interface InputKejadian {
  id: string;
  event_id: string;
  waktu_masuk: number;
  waktu_kirim: number;
  pelapor: Kejadian['pelapor'];
  call_taker: string;
  uraian: string;
  alamat: string;
  patokan: string;
  lokasi: HasilGeocode;
  triase: HasilTriase;
  jawaban: Record<string, string>;
  skala: Skala;
  alasan_ubah: string;
  hasil: HasilRekomendasi;
  opsi: Opsi;
  alasan_pilih: string;
  /** unit yang dicentang operator */
  unit: UnitTugas[];
  ucapan?: string;
  ews?: TiketEWS;
  sumber: Kejadian['sumber'];
}

export function buatKejadian(x: InputKejadian): Kejadian {
  const alat: Kejadian['alat'] = [];
  for (const [pid, m] of alatPerPosko(x.opsi)) for (const [aid, n] of m) alat.push({ posko_id: pid, alat_id: aid, jumlah: n });
  const unit = x.unit.map((u) => ({ ...u, status: 'DIKIRIM' as const, waktu_status: { DIKIRIM: x.waktu_kirim } }));
  return {
    id: x.id,
    event_id: x.event_id,
    waktu_masuk: x.waktu_masuk,
    waktu_kirim: x.waktu_kirim,
    durasi_detik: Math.round((x.waktu_kirim - x.waktu_masuk) / 1000),
    pelapor: x.pelapor,
    channel: x.ews ? 'Sensor EWS' : 'Telepon',
    ews: x.ews,
    call_taker: x.call_taker,
    uraian: x.uraian,
    alamat: x.alamat,
    patokan: x.patokan,
    lokasi: x.lokasi,
    kelompok: x.triase.kelompok,
    jenis: x.triase.jenis,
    jawaban: x.jawaban,
    jumlah_pertanyaan: x.triase.total,
    ucapan: x.ucapan,
    skala_hitung: x.triase.skala,
    skala: x.skala,
    alasan_skala: x.triase.alasan,
    alasan_ubah: x.alasan_ubah,
    nyawa: x.triase.nyawa,
    opsi: { id: x.opsi.id, judul: x.opsi.judul, sesuai_saran: x.opsi.disarankan, alasan_pilih: x.opsi.disarankan ? '' : x.alasan_pilih },
    unit,
    alat,
    bawa: bawaan(x.hasil, x.opsi),
    perkiraan_menit: tibaPertama(unit)?.menit ?? x.opsi.menit,
    jam_lalin: x.hasil.jam,
    status: 'DIKIRIM',
    waktu_status: { DIKIRIM: x.waktu_kirim },
    sumber: x.sumber,
    label_data: 'CONTOH',
  };
}
