// Nada penanganan (merah / kuning / hijau), kalimat status, dan aktivitas terbaru dari semua dinas.
// Dihitung dari status yang dilaporkan petugas lewat HP atau HT; tidak memakai GPS.

import { CC112 } from '../data/bpbd';
import { menitTiba, sisaMenitTiba, type Kejadian } from '../store/useCC112';
import { tibaPertama, URUT_STATUS_UNIT, type StatusUnit, type UnitTugas } from './unit';

export type Nada = 'MERAH' | 'KUNING' | 'HIJAU';
export const WARNA_NADA: Record<Nada, string> = { MERAH: '#DC2626', KUNING: '#B45309', HIJAU: '#15803D' };
export const KATA_NADA: Record<Nada, string> = { MERAH: 'Terlambat', KUNING: 'Hampir lewat batas', HIJAU: 'Sesuai waktu' };

export const PARAMS_NADA = {
  /** target tiba = maks(standar 7 menit, perkiraan unit tercepat + kelonggaran) */
  LONGGAR_MENIT: 2,
  /** lewat target + sekian menit = terlambat */
  LEWAT_MENIT: 5,
  PORSI_KUNING: 0.8,
  /** belum ada yang menerima tiket */
  TERIMA_KUNING: 1.5,
  TERIMA_MERAH: 3,
  LABEL: 'ASUMSI',
} as const;

export const targetTiba = (k: Kejadian) => Math.max(CC112.standar_respons_menit, (tibaPertama(k.unit)?.menit ?? k.perkiraan_menit) + PARAMS_NADA.LONGGAR_MENIT);

export function nadaKejadian(k: Kejadian, sekarang: number): Nada {
  if (k.status === 'SELESAI' || k.status === 'TIBA') return 'HIJAU';
  const lama = (sekarang - k.waktu_kirim) / 60000;
  const target = targetTiba(k);
  if (lama > target + PARAMS_NADA.LEWAT_MENIT || (k.status === 'DIKIRIM' && lama > PARAMS_NADA.TERIMA_MERAH)) return 'MERAH';
  if (lama > target * PARAMS_NADA.PORSI_KUNING || (k.status === 'DIKIRIM' && lama > PARAMS_NADA.TERIMA_KUNING)) return 'KUNING';
  return 'HIJAU';
}

const URUT: Nada[] = ['MERAH', 'KUNING', 'HIJAU'];
const BOBOT_SKALA = { BESAR: 0, SEDANG: 1, RINGAN: 2 } as const;
/** Paling mendesak dulu: nada, nyawa terancam, tingkat bahaya, lalu yang paling lama menunggu. */
export function urutMendesak(daftar: Kejadian[], sekarang: number): Kejadian[] {
  return [...daftar].sort(
    (a, b) =>
      URUT.indexOf(nadaKejadian(a, sekarang)) - URUT.indexOf(nadaKejadian(b, sekarang)) ||
      Number(b.nyawa) - Number(a.nyawa) ||
      BOBOT_SKALA[a.skala] - BOBOT_SKALA[b.skala] ||
      a.waktu_kirim - b.waktu_kirim,
  );
}

export function lalu(ms: number): string {
  const m = Math.floor(ms / 60000);
  if (m < 1) return 'baru saja';
  if (m < 60) return `${m} mnt lalu`;
  const j = Math.floor(m / 60);
  return j < 24 ? `${j} jam lalu` : `${Math.floor(j / 24)} hari lalu`;
}

export function kalimatStatus(k: Kejadian, sekarang: number): string {
  const lama = Math.max(0, Math.floor((sekarang - k.waktu_kirim) / 60000));
  const sisa = sisaMenitTiba(k, sekarang);
  const di = k.unit.filter((u) => u.status === 'TIBA');
  const jalan = k.unit.filter((u) => u.jenis === 'LAPANGAN' && u.status === 'BERANGKAT');
  switch (k.status) {
    case 'DIKIRIM':
      return lama < 1 ? 'Tiket baru dikirim, menunggu diterima' : `Belum ada yang menerima tiket, ${lama} menit`;
    case 'DITERIMA':
      return 'Tiket diterima, tim bersiap berangkat';
    case 'BERANGKAT': {
      const siapa = jalan[0]?.nama ?? 'Tim';
      if (sisa === null) return `${siapa} menuju lokasi`;
      return sisa >= 0 ? `${siapa} menuju lokasi, ±${Math.max(1, Math.ceil(sisa))} menit lagi` : `${siapa} belum lapor tiba, lewat ${Math.ceil(-sisa)} menit`;
    }
    case 'TIBA': {
      const siapa = di[0]?.nama ?? 'Tim';
      return `${siapa} di lokasi${jalan.length ? `, ${jalan.length} unit lain menyusul` : ''}`;
    }
    default: {
      const t = menitTiba(k);
      return `Selesai ditangani${t !== null ? `, tiba dalam ${Math.max(1, Math.round(t))} menit` : ''}`;
    }
  }
}

export interface Aktivitas {
  kunci: string;
  kejadian_id: string;
  waktu: number;
  unit: UnitTugas;
  status: StatusUnit;
  teks: string;
  kelurahan: string;
}

export const kataAksi = (u: Pick<UnitTugas, 'jenis'>, s: StatusUnit): string =>
  u.jenis === 'DUKUNG'
    ? { DIKIRIM: 'dikirimi tiket', DITERIMA: 'menerima tugas', BERANGKAT: 'mulai mengerjakan', TIBA: 'mengerjakan', SELESAI: 'selesai' }[s]
    : { DIKIRIM: 'dikirimi tiket', DITERIMA: 'menerima tugas', BERANGKAT: 'berangkat', TIBA: 'tiba di lokasi', SELESAI: 'selesai, kembali' }[s];

/** Semua catatan status unit dari satu atau banyak kejadian, terbaru dulu. */
export function daftarAktivitas(kejadian: Kejadian[], termasukKirim = false): Aktivitas[] {
  const d: Aktivitas[] = [];
  for (const k of kejadian)
    for (const u of k.unit)
      for (const s of URUT_STATUS_UNIT) {
        const t = u.waktu_status[s];
        if (t === undefined || (s === 'DIKIRIM' && !termasukKirim)) continue;
        d.push({ kunci: `${k.id}:${u.id}:${s}`, kejadian_id: k.id, waktu: t, unit: u, status: s, teks: kataAksi(u, s), kelurahan: k.lokasi.kelurahan_nama });
      }
  return d.sort((a, b) => b.waktu - a.waktu || URUT_STATUS_UNIT.indexOf(b.status) - URUT_STATUS_UNIT.indexOf(a.status));
}
