// EWS banjir: alat pengukur muka air di lapangan dan penerima datanya di JEJAK.
//
// Alat mengikuti diagram alir EWS dari tim (Desember 2026):
//   mulai → siapkan komponen → sambungkan internet dan MQTT (ulangi sampai tersambung)
//   → baca sensor → tampilkan di LCD → di luar batas aman? ya: alarm nyala, tidak: alarm mati
//   → kirim data ke server → baca sensor lagi
//
// Alat sungguhan belum tersedia, jadi `putarAlat` menirukan alatnya dan `airBerikut` menirukan airnya (CONTOH).
// Keduanya hanya menghasilkan pesan teks. `terimaPesan` membaca pesan itu tanpa tahu asalnya, sehingga saat
// broker MQTT siap cukup meneruskan (topik, isi) ke sana. Titik alat, batas aman, dan bentuk pesan = ASUMSI.

import { indeksRisiko, RUMAH_POMPA, type RumahPompa } from '../data/bpbd';

export const PARAMS_EWS = {
  JUMLAH_ALAT: 8,
  /** jeda satu putaran baca dan kirim (ms) */
  JEDA_MS: 3000,
  /** tanpa pesan selama ini alat dianggap putus (ms) */
  DIAM_MS: 12_000,
  /** muka air aman (cm). Di bawah MIN biasanya sensor lepas atau terhalang, bukan banjir. */
  AMAN: { MIN: 5, MAKS: 100 },
  /** bacaan terakhir yang disimpan untuk grafik */
  RIWAYAT: 40,
  TOPIK: 'jejak/ews/',
  LABEL: 'ASUMSI',
} as const;

export interface AlatEWS {
  id: string;
  rp: RumahPompa;
  aman: { min: number; maks: number };
}

/** Titik contoh: rumah pompa di kelurahan paling rawan banjir, satu per kecamatan. */
export const ALAT_EWS: AlatEWS[] = (() => {
  const kec = new Set<string>();
  return [...RUMAH_POMPA]
    .sort((a, b) => indeksRisiko(b.kelurahan_code, 'BANJIR') - indeksRisiko(a.kelurahan_code, 'BANJIR') || a.asset_id.localeCompare(b.asset_id))
    .filter((r) => {
      const k = r.kelurahan_code.slice(0, 8);
      if (kec.has(k)) return false;
      kec.add(k);
      return true;
    })
    .slice(0, PARAMS_EWS.JUMLAH_ALAT)
    .map((rp, i) => ({ id: `EWS-${String(i + 1).padStart(2, '0')}`, rp, aman: { min: PARAMS_EWS.AMAN.MIN, maks: PARAMS_EWS.AMAN.MAKS } }));
})();
export const alatPerIdEWS = new Map(ALAT_EWS.map((a) => [a.id, a]));

export const diLuarAman = (cm: number, aman: AlatEWS['aman']) => cm < aman.min || cm > aman.maks;

// ------------------------------------------------------------------ alat di lapangan

export type LangkahAlat = 'SIAPKAN' | 'SAMBUNG' | 'JALAN';

export interface KeadaanAlat {
  langkah: LangkahAlat;
  /** berapa kali mencoba menyambung sejak terakhir putus */
  percobaan: number;
  alarm: boolean;
  /** dua baris LCD 16 karakter */
  lcd: [string, string];
}

export const alatMati = (): KeadaanAlat => ({ langkah: 'SIAPKAN', percobaan: 0, alarm: false, lcd: ['EWS BANJIR', 'MENYIAPKAN...'] });

export interface PesanEWS {
  id: string;
  /** ISO 8601 */
  waktu: string;
  tinggi_cm: number;
  alarm: boolean;
}

/**
 * Satu putaran diagram alir. Mengembalikan keadaan baru dan isi pesan MQTT bila ada yang terkirim.
 * Tambahan dari diagram: bila internet putus setelah alat berjalan, alat tetap membaca dan membunyikan
 * alarm di tempat; hanya pengirimannya yang berhenti sampai tersambung lagi.
 */
export function putarAlat(a: AlatEWS, s: KeadaanAlat, cm: number, internet: boolean, t: number): { alat: KeadaanAlat; isi: string | null } {
  if (s.langkah === 'SIAPKAN') return { alat: { ...s, langkah: 'SAMBUNG', lcd: ['EWS BANJIR', 'MENYAMBUNG...'] }, isi: null };
  if (s.langkah === 'SAMBUNG' && !internet) {
    const n = s.percobaan + 1;
    return { alat: { ...s, percobaan: n, lcd: ['GAGAL SAMBUNG', `COBA LAGI (${n})`] }, isi: null };
  }
  const alarm = diLuarAman(cm, a.aman);
  const alat: KeadaanAlat = {
    langkah: 'JALAN',
    percobaan: internet ? 0 : s.percobaan + 1,
    alarm,
    lcd: [`AIR ${cm} CM`, `${alarm ? 'ALARM NYALA' : 'AMAN'}${internet ? '' : ' !NET'}`],
  };
  const pesan: PesanEWS = { id: a.id, waktu: new Date(t).toISOString(), tinggi_cm: cm, alarm };
  return { alat, isi: internet ? JSON.stringify(pesan) : null };
}

// ------------------------------------------------------------------ penerima di JEJAK

export interface Bacaan {
  waktu: number;
  cm: number;
}

export interface CatatanAlat {
  riwayat: Bacaan[];
  alarm: boolean;
  /** waktu bacaan pertama di luar batas aman pada alarm yang sedang berlangsung */
  alarm_sejak: number | null;
  /** waktu pesan terakhir tiba di server */
  diterima: number;
  isi_terakhir: string;
}

/** Periksa isi pesan. Pesan rusak ditolak dengan alasan, tidak pernah ditebak. */
export function bacaPesan(topik: string, isi: string): PesanEWS | { galat: string } {
  let d: Partial<PesanEWS> | null;
  try {
    d = JSON.parse(isi) as Partial<PesanEWS> | null;
  } catch {
    return { galat: 'Isi pesan bukan JSON' };
  }
  if (!d || typeof d !== 'object') return { galat: 'Isi pesan bukan objek' };
  if (typeof d.id !== 'string' || !alatPerIdEWS.has(d.id)) return { galat: 'Kode alat tidak terdaftar' };
  if (topik !== PARAMS_EWS.TOPIK + d.id) return { galat: 'Topik tidak sesuai dengan kode alat' };
  if (typeof d.tinggi_cm !== 'number' || !Number.isFinite(d.tinggi_cm)) return { galat: 'Tinggi muka air bukan angka' };
  if (typeof d.waktu !== 'string' || Number.isNaN(Date.parse(d.waktu))) return { galat: 'Waktu tidak terbaca' };
  if (typeof d.alarm !== 'boolean') return { galat: 'Status alarm tidak ada' };
  return { id: d.id, waktu: d.waktu, tinggi_cm: d.tinggi_cm, alarm: d.alarm };
}

/** Gabungkan satu pesan ke catatan server. Pesan lama yang datang terlambat tidak menimpa bacaan baru. */
export function terimaPesan(lama: CatatanAlat | undefined, p: PesanEWS, isi: string, t: number): CatatanAlat {
  const waktu = Date.parse(p.waktu);
  const akhir = lama?.riwayat[lama.riwayat.length - 1];
  if (lama && akhir && waktu <= akhir.waktu) return lama;
  // dinilai ulang di server: alat dengan batas aman lama tidak boleh menyembunyikan bahaya
  const alarm = p.alarm || diLuarAman(p.tinggi_cm, alatPerIdEWS.get(p.id)!.aman);
  return {
    riwayat: [...(lama?.riwayat ?? []), { waktu, cm: p.tinggi_cm }].slice(-PARAMS_EWS.RIWAYAT),
    alarm,
    alarm_sejak: alarm ? (lama?.alarm_sejak ?? waktu) : null,
    diterima: t,
    isi_terakhir: isi,
  };
}

export type StatusEWS = 'MENYAMBUNG' | 'AMAN' | 'ALARM' | 'CEK_SENSOR' | 'PUTUS';
export const KATA_EWS: Record<StatusEWS, string> = { MENYAMBUNG: 'Menyambung', AMAN: 'Aman', ALARM: 'Alarm', CEK_SENSOR: 'Cek sensor', PUTUS: 'Putus' };
export const WARNA_EWS: Record<StatusEWS, string> = { MENYAMBUNG: '#64748B', AMAN: '#15803D', ALARM: '#C8102E', CEK_SENSOR: '#B45309', PUTUS: '#64748B' };

export const bacaanAkhir = (c: CatatanAlat | undefined): Bacaan | null => c?.riwayat[c.riwayat.length - 1] ?? null;

export function statusEWS(a: AlatEWS, c: CatatanAlat | undefined, t: number): StatusEWS {
  const b = bacaanAkhir(c);
  if (!c || !b) return 'MENYAMBUNG';
  if (t - c.diterima > PARAMS_EWS.DIAM_MS) return 'PUTUS';
  if (!c.alarm) return 'AMAN';
  return b.cm < a.aman.min ? 'CEK_SENSOR' : 'ALARM';
}

// ------------------------------------------------------------------ air simulasi (CONTOH)

export type AirSimulasi = 'BIASA' | 'NAIK';

/** Muka air pada hari biasa, berbeda tiap alat dan selalu di dalam batas aman. */
export const airBiasa = (a: AlatEWS, t: number) => {
  const n = ALAT_EWS.indexOf(a);
  return 34 + ((n * 17) % 30) + 4 * Math.sin(t / 45_000 + n * 1.7);
};

/** Air bergerak bertahap ke tujuannya: naik ±7 cm, surut ±9 cm tiap bacaan. */
export function airBerikut(a: AlatEWS, sebelum: number, keadaan: AirSimulasi, t: number): number {
  const tuju = keadaan === 'NAIK' ? a.aman.maks + 38 + 3 * Math.sin(t / 9000) : airBiasa(a, t);
  return sebelum + Math.max(-9, Math.min(7, tuju - sebelum));
}

// ------------------------------------------------------------------ jadi open ticket

/** Data alarm yang ikut tersimpan di tiket. */
export interface TiketEWS {
  id: string;
  cm: number;
  batas: number;
  waktu: number;
}

const jam = (t: number) => {
  const d = new Date(t + 7 * 3600_000);
  return `${String(d.getUTCHours()).padStart(2, '0')}.${String(d.getUTCMinutes()).padStart(2, '0')}`;
};

/** Kalimat untuk isian "Kejadian" di open ticket. */
export const kalimatEWS = (e: TiketEWS) =>
  `Alat ${e.id} membaca muka air ${e.cm} cm pada pukul ${jam(e.waktu)} WIB, di atas batas aman ${e.batas} cm.`;
