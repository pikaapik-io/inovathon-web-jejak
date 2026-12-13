// Unit tugas lintas OPD untuk satu kejadian. Satu kejadian bisa melibatkan beberapa OPD sekaligus
// (mis. kebakaran: Damkar + posko BPBD + RS rujukan + PLN). Tiap unit punya tugas, rute, dan status
// sendiri; kejadian dianggap selesai bila semua unit yang dikerahkan selesai.
//   LAPANGAN  unit yang berangkat ke lokasi (posko BPBD, pos damkar): Terima → Berangkat → Tiba → Selesai
//   DUKUNG    unit yang bekerja dari tempatnya (rumah pompa, IGD, Dinsos, mitra): Terima → Dikerjakan → Selesai

import type { Skala } from '../config/kebutuhan';
import type { HasilRekomendasi, Opsi } from './rekomendasi';
import type { HasilTriase } from './triase';

export type KodeOPD = 'BPBD' | 'DPKP' | 'DINKES' | 'DSDABM' | 'DINSOS' | 'MITRA';
export type JenisUnit = 'LAPANGAN' | 'DUKUNG';
export type StatusUnit = 'DIKIRIM' | 'DITERIMA' | 'BERANGKAT' | 'TIBA' | 'SELESAI';
export const URUT_STATUS_UNIT: StatusUnit[] = ['DIKIRIM', 'DITERIMA', 'BERANGKAT', 'TIBA', 'SELESAI'];

export const OPD: Record<KodeOPD, { nama: string; singkat: string; warna: string; ikon: 'perisai' | 'api' | 'medis' | 'pompa' | 'warga' | 'tautan' }> = {
  BPBD: { nama: 'BPBD (posko terpadu)', singkat: 'BPBD', warna: '#4338CA', ikon: 'perisai' },
  DPKP: { nama: 'Pemadam Kebakaran (DPKP)', singkat: 'Damkar', warna: '#EA580C', ikon: 'api' },
  DINKES: { nama: 'Dinkes / RS rujukan', singkat: 'Dinkes', warna: '#0D9488', ikon: 'medis' },
  DSDABM: { nama: 'DSDABM (saluran & rumah pompa)', singkat: 'DSDABM', warna: '#2563EB', ikon: 'pompa' },
  DINSOS: { nama: 'Dinas Sosial', singkat: 'Dinsos', warna: '#9333EA', ikon: 'warga' },
  MITRA: { nama: 'Mitra', singkat: 'Mitra', warna: '#64748B', ikon: 'tautan' },
};

export interface UnitTugas {
  /** unik dalam satu kejadian, sekaligus id HP penerima: PT-03, DPKP, DINKES, DSDABM, DINSOS, MITRA:PLN */
  id: string;
  opd: KodeOPD;
  nama: string;
  tugas: string;
  jenis: JenisUnit;
  /** unit yang memimpin penanganan di lapangan */
  pimpin: boolean;
  /** wajib dikirim (tidak bisa dicentang lepas oleh operator) */
  wajib: boolean;
  /** dicentang otomatis saat operator mengirim */
  bawaan: boolean;
  /** khusus posko BPBD */
  posko_id?: string;
  peran?: 'UTAMA' | 'TAMBAHAN' | 'KIRIM_ALAT';
  personel?: number;
  kendaraan?: string;
  /** rute dari unit ke lokasi (LAPANGAN) */
  menit?: number;
  panjang_m?: number;
  lewat?: string[];
  porsi_ramai?: number;
  /** [lat, lng], dijarangkan */
  garis?: [number, number][];
  asal?: { nama: string; lat: number; lng: number };
  status: StatusUnit;
  waktu_status: Partial<Record<StatusUnit, number>>;
  /** nomor tiket di sistem OPD itu sendiri (padanan kunci bersama), terisi saat unit menerima */
  nomor_lokal?: string;
  dibaca?: number;
}

const jarang = (k: [number, number][]) => k.filter((_, i, a) => i % Math.max(1, Math.ceil(a.length / 250)) === 0 || i === a.length - 1);
const pendekPosko = (n: string) => n.replace('Posko Terpadu ', 'Posko ');
const baru = (): Pick<UnitTugas, 'status' | 'waktu_status'> => ({ status: 'DIKIRIM', waktu_status: {} });

/**
 * Susun unit dari hasil rekomendasi: tim posko BPBD (opsi terpilih), pos damkar, RS rujukan, DSDABM,
 * Dinsos, dan mitra. `bawaan` = dicentang otomatis; operator boleh menambah atau melepas yang tidak wajib.
 */
export function susunUnit(h: HasilRekomendasi, o: Opsi, t: Pick<HasilTriase, 'kelompok' | 'nyawa'>, skala: Skala): UnitTugas[] {
  const kebakaran = t.kelompok === 'KEBAKARAN' || t.kelompok === 'KEBAKARAN_LAHAN';
  const medis = t.kelompok === 'DARURAT_MEDIS' || t.kelompok === 'KECELAKAAN';
  const d: UnitTugas[] = [];

  for (const tim of o.tim) {
    d.push({
      id: tim.posko.id,
      opd: 'BPBD',
      nama: pendekPosko(tim.posko.nama),
      tugas:
        tim.peran === 'KIRIM_ALAT'
          ? 'Kirim peralatan susulan ke lokasi'
          : `${tim.personel} orang berangkat${tim.peran === 'UTAMA' ? ` dengan ${o.kendaraan}` : ' (tim tambahan)'}`,
      jenis: 'LAPANGAN',
      pimpin: tim.peran === 'UTAMA' && !kebakaran,
      wajib: true,
      bawaan: true,
      posko_id: tim.posko.id,
      peran: tim.peran,
      personel: tim.peran === 'KIRIM_ALAT' ? 0 : tim.personel,
      kendaraan: tim.peran === 'UTAMA' ? o.kendaraan : undefined,
      menit: tim.rute.menit,
      panjang_m: tim.rute.panjang_m,
      lewat: tim.rute.lewat,
      porsi_ramai: tim.rute.porsi_ramai,
      garis: jarang(tim.rute.koordinat),
      asal: { nama: tim.posko.nama, lat: tim.posko.lat, lng: tim.posko.lng },
      ...baru(),
    });
  }

  const peran = (pd: string) => h.opd.find((x) => x.pd === pd);
  const dk = h.damkar[0];
  if (dk) {
    const turun = kebakaran || skala !== 'RINGAN' || !!peran('DPKP')?.utama;
    d.push({
      id: 'DPKP',
      opd: 'DPKP',
      nama: dk.pos.nama,
      tugas: kebakaran ? 'Memimpin pemadaman dan pendinginan' : t.kelompok === 'BANJIR' ? 'Bantu penyedotan air dengan pompa' : 'Bantu evakuasi dan buka akses',
      jenis: 'LAPANGAN',
      pimpin: kebakaran,
      wajib: kebakaran,
      bawaan: turun,
      menit: dk.rute.menit,
      panjang_m: dk.rute.panjang_m,
      lewat: dk.rute.lewat,
      porsi_ramai: dk.rute.porsi_ramai,
      garis: jarang(dk.rute.koordinat),
      asal: { nama: dk.pos.nama, lat: dk.pos.lat, lng: dk.pos.lng },
      ...baru(),
    });
  }

  const rs = h.faskes[0];
  if (rs) {
    d.push({
      id: 'DINKES',
      opd: 'DINKES',
      nama: rs.faskes.nama,
      tugas: `IGD bersiap menerima pasien (±${Math.max(2, Math.round(rs.rute.menit))} menit dari lokasi)`,
      jenis: 'DUKUNG',
      pimpin: false,
      wajib: false,
      bawaan: medis || t.nyawa || skala === 'BESAR',
      asal: { nama: rs.faskes.nama, lat: rs.faskes.lat, lng: rs.faskes.lng },
      ...baru(),
    });
  }

  for (const pd of ['DSDABM', 'DINSOS'] as const) {
    const x = peran(pd);
    if (!x) continue;
    const tembusan = x.tugas.startsWith('Tembusan');
    d.push({
      id: pd,
      opd: pd,
      nama: pd === 'DSDABM' ? 'DSDABM' : 'Dinas Sosial',
      tugas: tembusan ? 'Tembusan: siaga, tidak ada tugas langsung' : x.tugas,
      jenis: 'DUKUNG',
      pimpin: false,
      wajib: false,
      bawaan: x.utama,
      asal: pd === 'DSDABM' && h.pompa[0] ? { nama: h.pompa[0].rp.nama, lat: h.pompa[0].rp.lat, lng: h.pompa[0].rp.lng } : undefined,
      ...baru(),
    });
  }

  for (const x of h.opd.filter((y) => y.pd === 'MITRA')) {
    d.push({
      id: `MITRA:${x.nama}`,
      opd: 'MITRA',
      nama: x.nama.replace(/ \(.*\)$/, ''),
      tugas: x.nama.match(/\((.*)\)$/)?.[1] ?? 'Dihubungi lewat jalur koordinasi CC112',
      jenis: 'DUKUNG',
      pimpin: false,
      wajib: false,
      bawaan: t.kelompok === 'POHON_TUMBANG' || (t.kelompok === 'KECELAKAAN' && x.nama.includes('Satlantas')),
      ...baru(),
    });
  }

  // tepat satu pemimpin: damkar untuk kebakaran, selain itu posko utama
  if (!d.some((u) => u.pimpin) && d[0]) d[0].pimpin = true;
  return d;
}

/** Unit lapangan yang paling cepat tiba (dipakai untuk perkiraan tiba kejadian). */
export function tibaPertama(unit: UnitTugas[]): UnitTugas | null {
  return unit.filter((u) => u.jenis === 'LAPANGAN' && u.menit !== undefined && u.peran !== 'KIRIM_ALAT').sort((a, b) => a.menit! - b.menit!)[0] ?? null;
}

// ------------------------------------------------------------------ status

/** Langkah status yang dilalui satu unit (unit DUKUNG tidak "tiba"). */
export const langkahUnit = (u: Pick<UnitTugas, 'jenis'>): StatusUnit[] =>
  u.jenis === 'LAPANGAN' ? URUT_STATUS_UNIT : ['DIKIRIM', 'DITERIMA', 'BERANGKAT', 'SELESAI'];

export function kataStatusUnit(u: Pick<UnitTugas, 'jenis' | 'status'>): string {
  if (u.jenis === 'DUKUNG') return { DIKIRIM: 'Belum dibaca', DITERIMA: 'Sudah terima', BERANGKAT: 'Sedang dikerjakan', TIBA: 'Sedang dikerjakan', SELESAI: 'Selesai' }[u.status];
  return { DIKIRIM: 'Menunggu terima', DITERIMA: 'Bersiap', BERANGKAT: 'Menuju lokasi', TIBA: 'Di lokasi', SELESAI: 'Selesai' }[u.status];
}

/** Lencana unit di peta: kalimat singkat, warna, dan langkah yang sudah dilalui. `sisa` = perkiraan menit sampai tiba. */
export function lencanaUnit(u: UnitTugas, sisa: number | null): { teks: string; warna: string; maju: number; total: number; berkedip: boolean } {
  const langkah = langkahUnit(u);
  const maju = langkah.indexOf(u.status);
  const total = langkah.length - 1;
  const pukul = (s: StatusUnit) => {
    const w = u.waktu_status[s];
    return w ? ` ${new Date(w).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })}` : '';
  };
  switch (u.status) {
    case 'DIKIRIM':
      return { teks: u.jenis === 'DUKUNG' ? 'Belum dibaca' : 'Menunggu', warna: '#B45309', maju, total, berkedip: true };
    case 'DITERIMA':
      return { teks: u.jenis === 'DUKUNG' ? 'Sudah terima' : 'Bersiap', warna: '#B45309', maju, total, berkedip: true };
    case 'BERANGKAT':
      if (u.jenis === 'DUKUNG') return { teks: 'Dikerjakan', warna: '#1D4ED8', maju, total, berkedip: true };
      if (sisa !== null && sisa < 0) return { teks: `Lewat ${Math.ceil(-sisa)} mnt`, warna: '#DC2626', maju, total, berkedip: true };
      return { teks: `Menuju, ±${Math.max(1, Math.ceil(sisa ?? 1))} mnt`, warna: '#1D4ED8', maju, total, berkedip: true };
    case 'TIBA':
      return { teks: `Tiba${pukul('TIBA')}`, warna: '#15803D', maju, total, berkedip: false };
    case 'SELESAI':
      return { teks: `Selesai${pukul('SELESAI')}`, warna: '#475569', maju, total, berkedip: false };
  }
}

/** Tombol berikutnya untuk unit di HP (atau laporan HT di layar operator). */
export function aksiUnit(u: Pick<UnitTugas, 'jenis' | 'status'>): { ke: StatusUnit; label: string; warna: string } | null {
  if (u.jenis === 'DUKUNG') {
    return (
      {
        DIKIRIM: { ke: 'DITERIMA' as const, label: 'Terima tugas', warna: 'bg-red-600' },
        DITERIMA: { ke: 'BERANGKAT' as const, label: 'Mulai kerjakan', warna: 'bg-blue-600' },
        BERANGKAT: { ke: 'SELESAI' as const, label: 'Tugas selesai', warna: 'bg-slate-800' },
        TIBA: { ke: 'SELESAI' as const, label: 'Tugas selesai', warna: 'bg-slate-800' },
      }[u.status as Exclude<StatusUnit, 'SELESAI'>] ?? null
    );
  }
  return (
    {
      DIKIRIM: { ke: 'DITERIMA' as const, label: 'Terima tugas', warna: 'bg-red-600' },
      DITERIMA: { ke: 'BERANGKAT' as const, label: 'Berangkat sekarang', warna: 'bg-blue-600' },
      BERANGKAT: { ke: 'TIBA' as const, label: 'Sudah tiba di lokasi', warna: 'bg-emerald-600' },
      TIBA: { ke: 'SELESAI' as const, label: 'Selesai, kembali ke markas', warna: 'bg-slate-800' },
    }[u.status as Exclude<StatusUnit, 'SELESAI'>] ?? null
  );
}

/** Ubah status satu unit maju (tidak bisa mundur); langkah yang terlewati diberi waktu yang sama. */
export function majukanUnit(u: UnitTugas, ke: StatusUnit, waktu: number, nomorLokal: () => string): UnitTugas {
  const i = URUT_STATUS_UNIT.indexOf(ke);
  if (i <= URUT_STATUS_UNIT.indexOf(u.status)) return u;
  const ws = { ...u.waktu_status };
  for (const s of URUT_STATUS_UNIT.slice(0, i + 1)) {
    if (s === 'TIBA' && u.jenis === 'DUKUNG') continue;
    ws[s] ??= waktu;
  }
  return { ...u, status: ke, waktu_status: ws, nomor_lokal: u.nomor_lokal ?? (i >= 1 && u.opd !== 'MITRA' ? nomorLokal() : undefined), dibaca: u.dibaca ?? waktu };
}

/**
 * Status gabungan kejadian dari semua unitnya:
 * SELESAI bila semua unit selesai; TIBA bila ada unit lapangan di lokasi; BERANGKAT bila ada yang menuju;
 * DITERIMA bila ada unit yang sudah menerima.
 */
export function statusGabungan(unit: UnitTugas[]): StatusUnit {
  if (unit.length && unit.every((u) => u.status === 'SELESAI')) return 'SELESAI';
  const lap = unit.filter((u) => u.jenis === 'LAPANGAN');
  const n = (s: StatusUnit) => URUT_STATUS_UNIT.indexOf(s);
  if (lap.some((u) => n(u.status) >= n('TIBA'))) return 'TIBA';
  if (lap.some((u) => u.status === 'BERANGKAT')) return 'BERANGKAT';
  if (unit.some((u) => n(u.status) >= n('DITERIMA'))) return 'DITERIMA';
  return 'DIKIRIM';
}

/** Awalan nomor tiket di sistem tiap OPD (CONTOH format, dipakai untuk peragaan kunci bersama). */
export function awalanLokal(u: Pick<UnitTugas, 'opd' | 'posko_id'>): string {
  switch (u.opd) {
    case 'BPBD':
      return `BPBD/${(u.posko_id ?? 'PT').replace('-', '')}`;
    case 'DPKP':
      return 'DPKP/LKB';
    case 'DINKES':
      return 'PSC119';
    case 'DSDABM':
      return 'SDA/ADU';
    case 'DINSOS':
      return 'DINSOS/BNS';
    default:
      return 'MITRA';
  }
}

