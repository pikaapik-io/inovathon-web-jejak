// Menerjemahkan status teknis (SLA, langkah, kanal) menjadi kalimat yang langsung dipahami orang awam.

import type { NamaIkon } from '../components/Ikon';
import { infoJenis, infoLangkah, langkahUtama } from '../config/jenis';
import { NAMA_PD } from '../config/params';
import type { RingkasKejadian } from '../hooks/useData';
import type { JenisKejadian, Langkah } from '../types';
import { langkahDitunggu } from './sla';
import { formatMenit } from './waktu';

export type Nada = 'MERAH' | 'KUNING' | 'NORMAL' | 'SELESAI';

/** Warna lampu lalu lintas: merah = terlambat, kuning = hampir lewat batas, hijau = sesuai jadwal. */
export const WARNA_NADA: Record<Nada, string> = {
  MERAH: '#C8102E',
  KUNING: '#D99A00',
  NORMAL: '#1F8A4C',
  SELESAI: '#8A8A8A',
};

export const KATA_NADA: Record<Nada, string> = {
  MERAH: 'Terlambat',
  KUNING: 'Hampir lewat batas',
  NORMAL: 'Sesuai jadwal',
  SELESAI: 'Selesai',
};

/** Label, kata kerja, dan ikon satu langkah untuk jenis kejadian tertentu. */
export function tahap(l: Langkah, jenis?: JenisKejadian): { label: string; aksi: string; ikon: NamaIkon } {
  const i = infoLangkah(jenis, l);
  return { label: i.label, aksi: i.aksi, ikon: i.ikon };
}

export function nadaKejadian(r: RingkasKejadian): Nada {
  if (r.k.status === 'SELESAI') return 'SELESAI';
  return r.ringkas.status === 'MERAH' ? 'MERAH' : r.ringkas.status === 'KUNING' ? 'KUNING' : 'NORMAL';
}

export const daftarPD = (pd: string[]) => pd.map((p) => NAMA_PD[p as keyof typeof NAMA_PD] ?? p).join(' / ');

/** "Menunggu api padam" + "DPKP · sisa 12 mnt dari batas 90 mnt". */
export function kalimatStatus(r: RingkasKejadian): { judul: string; sub: string; nada: Nada } {
  const nada = nadaKejadian(r);
  if (r.k.status === 'SELESAI') return { judul: 'Selesai ditangani', sub: 'Semua langkah tercatat', nada };
  const tunggu = langkahDitunggu(r.langkah, r.k.jenis);
  if (!tunggu) return { judul: 'Menunggu penutupan', sub: 'BPBD', nada };
  const sla = r.sla.find((s) => s.ke === tunggu.langkah && !s.selesai && s.durasi_menit !== null);
  let sub = daftarPD(tunggu.pd);
  if (sla && sla.durasi_menit !== null) {
    const lewat = sla.durasi_menit - sla.target_menit;
    sub +=
      lewat > 0
        ? ` · terlambat ${formatMenit(lewat)} (batas ${formatMenit(sla.target_menit)})`
        : ` · sisa ${formatMenit(-lewat)} dari batas ${formatMenit(sla.target_menit)}`;
  }
  return { judul: `Menunggu ${tahap(tunggu.langkah, r.k.jenis).aksi}`, sub, nada };
}

/** Fase penanganan yang terlihat di peta (tanpa GPS: dari status langkah terakhir). */
export type Fase = 'MENUNGGU_UNIT' | 'PERJALANAN' | 'DI_LOKASI' | 'TERATASI' | 'SELESAI';

export function faseKejadian(r: Pick<RingkasKejadian, 'langkah' | 'k'>): Fase {
  const ada = (l: Langkah) => r.langkah.some((s) => s.langkah === l);
  if (r.k.status === 'SELESAI' || ada('SELESAI')) return 'SELESAI';
  if (ada('SURUT')) return 'TERATASI';
  if (ada('TIBA')) return 'DI_LOKASI';
  if (ada('BERANGKAT')) return 'PERJALANAN';
  return 'MENUNGGU_UNIT';
}

export function kataFase(f: Fase, jenis?: JenisKejadian): { teks: string; ikon: NamaIkon; kedip: boolean } {
  switch (f) {
    case 'MENUNGGU_UNIT':
      return { teks: 'Menunggu unit dikirim', ikon: 'jam', kedip: true };
    case 'PERJALANAN':
      return { teks: 'Unit dalam perjalanan', ikon: 'truk', kedip: true };
    case 'DI_LOKASI':
      return { teks: `${infoLangkah(jenis, 'SEDOT').label ?? 'Penanganan'} di lokasi`, ikon: infoLangkah(jenis, 'SEDOT').ikon, kedip: false };
    case 'TERATASI':
      return { teks: infoLangkah(jenis, 'SURUT').label, ikon: 'selesai', kedip: false };
    default:
      return { teks: 'Selesai', ikon: 'dokumen', kedip: false };
  }
}

/** Indeks tahap utama terjauh yang sudah tercatat (0 = baru lapor). */
export function tahapTercapai(r: Pick<RingkasKejadian, 'langkah' | 'k'>): number {
  let idx = 0;
  langkahUtama(r.k.jenis).forEach((l, i) => {
    if (r.langkah.some((s) => s.langkah === l)) idx = i;
  });
  return idx;
}

/** "baru saja", "3 mnt lalu", "1 j 20 m lalu". */
export function lalu(ms: number): string {
  const menit = ms / 60000;
  if (menit < 1) return 'baru saja';
  return `${formatMenit(menit)} lalu`;
}

export function batasTahap(l: Langkah, jenis?: JenisKejadian): number | undefined {
  const b = infoJenis(jenis).batas;
  return l === 'BERANGKAT' ? b.berangkat : l === 'TIBA' ? b.tiba : l === 'SURUT' ? b.teratasi : undefined;
}
