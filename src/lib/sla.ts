// M4 Buku Jejak — hitung SLA, urutan langkah, dan peringatan.

import { infoJenis, infoLangkah, langkahJenis } from '../config/jenis';
import { PARAMS } from '../config/params';
import type { JenisKejadian, Kejadian, KodePD, Langkah, LangkahJejak, StatusKejadian } from '../types';

export type KodeSLA = keyof typeof PARAMS.SLA;
export type StatusSLA = 'BELUM_MULAI' | 'NORMAL' | 'KUNING' | 'MERAH';

export interface HasilSLA {
  kode: KodeSLA;
  label: string;
  dari: Langkah;
  ke: Langkah;
  target_menit: number;
  durasi_menit: number | null;
  selesai: boolean;
  status: StatusSLA;
  rasio: number;
}

export const PERINGKAT_STATUS: Record<StatusSLA, number> = { BELUM_MULAI: 0, NORMAL: 1, KUNING: 2, MERAH: 3 };

/** Waktu (ms) langkah pertama berjenis `l`, atau null. */
export function waktuPertama(langkah: LangkahJejak[], l: Langkah): number | null {
  let t: number | null = null;
  for (const s of langkah) {
    if (s.langkah !== l) continue;
    const w = Date.parse(s.waktu);
    if (t === null || w < t) t = w;
  }
  return t;
}

export function statusDariDurasi(durasi: number, target: number): StatusSLA {
  if (durasi > target) return 'MERAH';
  if (durasi >= PARAMS.SLA_PERINGATAN_RASIO * target) return 'KUNING';
  return 'NORMAL';
}

/** Batas per jenis kejadian (tanpa jenis = genangan, sesuai brief). */
function targetSLA(kode: KodeSLA, jenis?: JenisKejadian): { menit: number; label: string } {
  const dasar = PARAMS.SLA[kode];
  if (!jenis) return { menit: dasar.menit, label: dasar.label };
  const b = infoJenis(jenis).batas;
  if (kode === 'RESPONS') return { menit: b.berangkat, label: dasar.label };
  if (kode === 'TIBA') return { menit: b.tiba, label: dasar.label };
  if (kode === 'SURUT') return { menit: b.teratasi, label: infoLangkah(jenis, 'SURUT').label };
  return { menit: dasar.menit, label: dasar.label };
}

export function hitungSLA(langkah: LangkahJejak[], sekarang: number, jenis?: JenisKejadian): HasilSLA[] {
  return (Object.keys(PARAMS.SLA) as KodeSLA[]).map((kode) => {
    const { dari, ke } = PARAMS.SLA[kode];
    const { menit, label } = targetSLA(kode, jenis);
    const tDari = waktuPertama(langkah, dari);
    if (tDari === null) {
      return { kode, label, dari, ke, target_menit: menit, durasi_menit: null, selesai: false, status: 'BELUM_MULAI', rasio: 0 };
    }
    const tKe = waktuPertama(langkah, ke);
    const selesai = tKe !== null;
    const durasi = ((selesai ? tKe : sekarang) - tDari) / 60000;
    return {
      kode,
      label,
      dari,
      ke,
      target_menit: menit,
      durasi_menit: durasi,
      selesai,
      status: statusDariDurasi(durasi, menit),
      rasio: durasi / menit,
    };
  });
}

export interface RingkasSLA {
  status: StatusSLA;
  rasio: number;
  kritis: HasilSLA | null;
}

/** Status kejadian = ukuran SLA yang masih berjalan dengan status terburuk, lalu rasio tertinggi. */
export function ringkasSLA(sla: HasilSLA[]): RingkasSLA {
  const berjalan = sla.filter((s) => !s.selesai && s.status !== 'BELUM_MULAI');
  if (!berjalan.length) return { status: 'NORMAL', rasio: 0, kritis: null };
  const kritis = [...berjalan].sort(
    (a, b) => PERINGKAT_STATUS[b.status] - PERINGKAT_STATUS[a.status] || b.rasio - a.rasio,
  )[0];
  return { status: kritis.status, rasio: kritis.rasio, kritis };
}

export function bandingkanKritis(a: RingkasSLA, b: RingkasSLA): number {
  return PERINGKAT_STATUS[b.status] - PERINGKAT_STATUS[a.status] || b.rasio - a.rasio;
}

/**
 * ID langkah yang "tidak urut": prasyaratnya (PRASYARAT_LANGKAH, PD mana pun) belum tercatat
 * pada atau sebelum waktunya, atau PD yang sama mencatat tahap lebih lanjut lebih awal.
 */
export function langkahTidakUrut(langkah: LangkahJejak[]): Set<string> {
  const hasil = new Set<string>();
  const urutan = PARAMS.URUTAN_LANGKAH;
  for (const s of langkah) {
    const t = Date.parse(s.waktu);
    const prasyaratHilang = PARAMS.PRASYARAT_LANGKAH[s.langkah].some(
      (p) => !langkah.some((o) => o.langkah === p && Date.parse(o.waktu) <= t),
    );
    const pdMundur = langkah.some(
      (o) =>
        o.pd === s.pd &&
        o.id !== s.id &&
        urutan.indexOf(o.langkah) > urutan.indexOf(s.langkah) &&
        !PARAMS.LANGKAH_OPSIONAL.includes(o.langkah) &&
        Date.parse(o.waktu) < t,
    );
    if (prasyaratHilang || pdMundur) hasil.add(s.id);
  }
  return hasil;
}

/** Status kejadian diturunkan dari langkah: SELESAI > SURUT > AKTIF. */
export function statusDariLangkah(langkah: LangkahJejak[]): StatusKejadian {
  if (langkah.some((s) => s.langkah === 'SELESAI')) return 'SELESAI';
  if (langkah.some((s) => s.langkah === 'SURUT')) return 'SURUT';
  return 'AKTIF';
}

/** Langkah baku berikutnya yang ditunggu (langkah opsional dilewati). */
export function langkahDitunggu(langkah: LangkahJejak[], jenis?: JenisKejadian): { langkah: Langkah; pd: KodePD[] } | null {
  if (jenis) {
    const info = infoJenis(jenis);
    for (const l of langkahJenis(jenis)) {
      if (info.opsional.includes(l)) continue;
      if (!langkah.some((s) => s.langkah === l)) return { langkah: l, pd: info.langkah[l]!.pd };
    }
    return null;
  }
  for (const l of PARAMS.URUTAN_LANGKAH) {
    if (PARAMS.LANGKAH_OPSIONAL.includes(l)) continue;
    if (!langkah.some((s) => s.langkah === l)) return { langkah: l, pd: PARAMS.PD_LANGKAH[l] };
  }
  return null;
}

/** Langkah berikutnya untuk satu PD di Mode PD: setelah langkah terakhir yang dicatat PD itu. */
export function langkahBerikutnyaPD(langkah: LangkahJejak[], pd: KodePD, jenis?: JenisKejadian): Langkah | null {
  const urutanPD = (jenis ? infoJenis(jenis).modePD[pd] : PARAMS.MODE_PD_LANGKAH[pd]) ?? [];
  let terakhir = -1;
  urutanPD.forEach((l, i) => {
    if (langkah.some((s) => s.pd === pd && s.langkah === l)) terakhir = i;
  });
  return urutanPD[terakhir + 1] ?? null;
}

export interface PeringatanSLA {
  event_id: string;
  kode: KodeSLA;
  status: 'KUNING' | 'MERAH';
  menit: number;
  pesan: string;
}

const KALIMAT: Record<KodeSLA, (m: number) => string> = {
  RESPONS: (m) => `${m} menit tanpa armada berangkat`,
  TIBA: (m) => `${m} menit, petugas belum tiba`,
  SURUT: (m) => `${m} menit, genangan belum surut`,
  REKAP: (m) => `${m} menit sejak surut, belum ditutup SELESAI`,
};

export function peringatanSLA(kejadian: Kejadian, sla: HasilSLA[]): PeringatanSLA[] {
  if (kejadian.status === 'SELESAI') return [];
  return sla
    .filter((s) => !s.selesai && (s.status === 'MERAH' || s.status === 'KUNING'))
    .map((s) => {
      const menit = Math.floor(s.durasi_menit ?? 0);
      return {
        event_id: kejadian.event_id,
        kode: s.kode,
        status: s.status as 'KUNING' | 'MERAH',
        menit,
        pesan: `${kejadian.event_id}: ${
          s.kode === 'SURUT' && kejadian.jenis !== 'GENANGAN' && kejadian.jenis !== 'BANJIR'
            ? `${menit} menit, ${s.label.toLowerCase()} belum tercatat`
            : KALIMAT[s.kode](menit)
        }`,
      };
    })
    .sort((a, b) => PERINGKAT_STATUS[b.status] - PERINGKAT_STATUS[a.status] || b.menit - a.menit);
}
