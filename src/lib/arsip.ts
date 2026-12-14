// Arsip tiket untuk rekap bulanan. Disimpan terpisah dari layar 112 (kunci localStorage sendiri) sehingga
// tidak ikut terhapus saat data contoh harian diisi ulang. Satu baris per tiket, diperbarui setiap kali
// status unitnya berubah. Di sistem sungguhan baris ini masuk ke database bersama.

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Skala } from '../config/kebutuhan';
import { CC112, POSKO } from '../data/bpbd';
import { menitTiba, useCC112, type Kejadian, type StatusKejadian } from '../store/useCC112';
import { nilaiMutuTiket } from './mutuTiket';
import { acakBerbenih } from './panggilan';
import { nomorLaporan } from './tiket112';
import { KELOMPOK, type KelompokJenis } from './triase';
import { OPD, type KodeOPD } from './unit';

export const KUNCI_ARSIP = 'jejak-arsip-v1';
const OFFSET_WIB = 7 * 3600_000;

export interface BarisArsip {
  id: string;
  event_id: string;
  waktu_masuk: number;
  waktu_kirim: number;
  waktu_tiba?: number;
  waktu_selesai?: number;
  kelompok: KelompokJenis;
  skala: Skala;
  kelurahan: string;
  kecamatan: string;
  alamat: string;
  /** OPD yang dikerahkan, singkat: BPBD, Damkar, … */
  opd: string[];
  /** nama unit lapangan/dukung */
  unit: string[];
  personel: number;
  menit_tiba?: number;
  status: StatusKejadian;
  mutu?: number;
  sumber: 'SIMULASI' | 'MANUAL' | 'CONTOH_AWAL' | 'CONTOH_BULAN';
}

/** "2026-12" dalam WIB */
export const bulanKunci = (t: number) => {
  const d = new Date(t + OFFSET_WIB);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};
const NAMA_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
export const namaBulan = (kunci: string) => {
  const [y, m] = kunci.split('-').map(Number);
  return `${NAMA_BULAN[m - 1]} ${y}`;
};
export const geserBulan = (kunci: string, n: number) => {
  const [y, m] = kunci.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

export function keBaris(k: Kejadian, semua: Kejadian[]): BarisArsip {
  const tiba = menitTiba(k);
  let mutu: number | undefined;
  try {
    mutu = nilaiMutuTiket(k, semua, k.waktu_status.SELESAI ?? Date.now()).skor;
  } catch {
    mutu = undefined;
  }
  return {
    id: k.id,
    event_id: k.event_id,
    waktu_masuk: k.waktu_masuk,
    waktu_kirim: k.waktu_kirim,
    waktu_tiba: k.waktu_status.TIBA,
    waktu_selesai: k.waktu_status.SELESAI,
    kelompok: k.kelompok,
    skala: k.skala,
    kelurahan: k.lokasi.kelurahan_nama,
    kecamatan: k.lokasi.kecamatan_nama,
    alamat: k.alamat,
    opd: [...new Set(k.unit.map((u) => OPD[u.opd].singkat))],
    unit: k.unit.map((u) => u.nama),
    personel: k.unit.reduce((a, u) => a + (u.personel ?? 0), 0),
    menit_tiba: tiba === null ? undefined : Math.round(tiba * 10) / 10,
    status: k.status,
    mutu,
    sumber: k.sumber,
  };
}

interface DataArsip {
  baris: Record<string, BarisArsip>;
  simpan: (b: BarisArsip[]) => void;
  hapusContohBulan: (bulan: string) => void;
}

export const useArsip = create<DataArsip>()(
  persist(
    (set, get) => ({
      baris: {},
      simpan: (b) => {
        if (!b.length) return;
        const baru = { ...get().baris };
        let ubah = false;
        for (const x of b) {
          const lama = baru[x.id];
          if (lama && lama.status === x.status && lama.mutu === x.mutu && lama.waktu_tiba === x.waktu_tiba) continue;
          baru[x.id] = x;
          ubah = true;
        }
        if (ubah) set({ baris: baru });
      },
      hapusContohBulan: (bulan) =>
        set({ baris: Object.fromEntries(Object.entries(get().baris).filter(([, x]) => !(x.sumber === 'CONTOH_BULAN' && bulanKunci(x.waktu_kirim) === bulan))) }),
    }),
    { name: KUNCI_ARSIP, version: 1, storage: createJSONStorage(() => localStorage) },
  ),
);

/** ID bersama yang pernah terbit, termasuk milik tiket yang sudah dihapus dari layar 112, agar tidak terbit dua kali. */
export const eventIdTerpakai = () => [
  ...useCC112.getState().kejadian.map((k) => k.event_id),
  ...Object.values(useArsip.getState().baris).filter((b) => b.sumber !== 'CONTOH_BULAN').map((b) => b.event_id),
];

/** Setiap perubahan di layar 112 ikut dicatat ke arsip. */
export function aktifkanArsip() {
  if (typeof window === 'undefined') return;
  const catat = (kejadian: Kejadian[]) => useArsip.getState().simpan(kejadian.map((k) => keBaris(k, kejadian)));
  catat(useCC112.getState().kejadian);
  useCC112.subscribe((s, lama) => {
    if (s.kejadian !== lama.kejadian) catat(s.kejadian);
  });
  window.addEventListener('storage', (e) => {
    if (e.key === KUNCI_ARSIP) void useArsip.persist.rehydrate();
  });
}

// ------------------------------------------------------------ ringkasan satu bulan

export interface Ringkasan {
  total: number;
  selesai: number;
  berjalan: number;
  perJenis: { kelompok: KelompokJenis; label: string; jumlah: number; rata_tiba: number | null }[];
  perKecamatan: { nama: string; jumlah: number }[];
  perOPD: { nama: string; jumlah: number }[];
  perSkala: Record<Skala, number>;
  rataTiba: number | null;
  sesuaiStandar: number;
  terlambat: number;
  denganTiba: number;
  rataMutu: number | null;
  perHari: number[];
}

const rata = (x: number[]) => (x.length ? x.reduce((a, b) => a + b, 0) / x.length : null);

export function ringkas(baris: BarisArsip[], bulan: string): Ringkasan {
  const [y, m] = bulan.split('-').map(Number);
  const hari = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const perHari = Array.from({ length: hari }, () => 0);
  const jenis = new Map<KelompokJenis, number[]>();
  const hitJenis = new Map<KelompokJenis, number>();
  const kec = new Map<string, number>();
  const opd = new Map<string, number>();
  const skala: Record<Skala, number> = { RINGAN: 0, SEDANG: 0, BESAR: 0 };
  for (const b of baris) {
    perHari[new Date(b.waktu_kirim + OFFSET_WIB).getUTCDate() - 1]++;
    hitJenis.set(b.kelompok, (hitJenis.get(b.kelompok) ?? 0) + 1);
    if (b.menit_tiba !== undefined) jenis.set(b.kelompok, [...(jenis.get(b.kelompok) ?? []), b.menit_tiba]);
    kec.set(b.kecamatan, (kec.get(b.kecamatan) ?? 0) + 1);
    for (const o of b.opd) opd.set(o, (opd.get(o) ?? 0) + 1);
    skala[b.skala]++;
  }
  const tiba = baris.map((b) => b.menit_tiba).filter((x): x is number => x !== undefined);
  const std = CC112.standar_respons_menit;
  return {
    total: baris.length,
    selesai: baris.filter((b) => b.status === 'SELESAI').length,
    berjalan: baris.filter((b) => b.status !== 'SELESAI').length,
    perJenis: [...hitJenis.entries()]
      .map(([k, n]) => ({ kelompok: k, label: KELOMPOK[k].label, jumlah: n, rata_tiba: rata(jenis.get(k) ?? []) }))
      .sort((a, b) => b.jumlah - a.jumlah),
    perKecamatan: [...kec.entries()].map(([nama, jumlah]) => ({ nama, jumlah })).sort((a, b) => b.jumlah - a.jumlah),
    perOPD: [...opd.entries()].map(([nama, jumlah]) => ({ nama, jumlah })).sort((a, b) => b.jumlah - a.jumlah),
    perSkala: skala,
    rataTiba: rata(tiba),
    sesuaiStandar: tiba.filter((t) => t <= std).length,
    terlambat: tiba.filter((t) => t > std).length,
    denganTiba: tiba.length,
    rataMutu: rata(baris.map((b) => b.mutu).filter((x): x is number => x !== undefined)),
    perHari,
  };
}

export const KATA_SUMBER: Record<BarisArsip['sumber'], string> = {
  SIMULASI: 'Telepon simulasi',
  MANUAL: 'Telepon dicatat manual',
  CONTOH_AWAL: 'Contoh layar',
  CONTOH_BULAN: 'Contoh rekap',
};

// ------------------------------------------------------------ data contoh satu bulan (untuk peragaan)

const KOMPOSISI: [KelompokJenis, number, KodeOPD[]][] = [
  ['KECELAKAAN', 30, ['BPBD', 'DINKES']],
  ['DARURAT_MEDIS', 22, ['BPBD', 'DINKES']],
  ['BANJIR', 16, ['BPBD', 'DSDABM']],
  ['POHON_TUMBANG', 14, ['BPBD']],
  ['KEBAKARAN', 10, ['DPKP', 'BPBD', 'DINKES']],
  ['RUMAH_RUSAK', 5, ['BPBD', 'DINSOS']],
  ['KEBAKARAN_LAHAN', 3, ['DPKP', 'BPBD']],
];

/** Tiket contoh berbenih untuk satu bulan; hasilnya sama setiap kali dibuat. */
export function buatContohBulan(bulan: string, tempat: { kelurahan_nama: string; kecamatan_nama: string; nama: string }[], sampai = Date.now()): BarisArsip[] {
  const [y, m] = bulan.split('-').map(Number);
  const acak = acakBerbenih(y * 100 + m);
  const awal = Date.UTC(y, m - 1, 1) - OFFSET_WIB;
  const akhir = Math.min(Date.UTC(y, m, 1) - OFFSET_WIB, sampai);
  if (akhir <= awal || !tempat.length) return [];
  const bobot = KOMPOSISI.reduce((a, k) => a + k[1], 0);
  const n = Math.round(((akhir - awal) / 86_400_000) * (3.2 + acak() * 1.2));
  const hasil: BarisArsip[] = [];
  for (let i = 0; i < n; i++) {
    let r = acak() * bobot;
    const pilih = KOMPOSISI.find((k) => (r -= k[1]) < 0) ?? KOMPOSISI[0];
    const t = tempat[Math.floor(acak() * tempat.length)];
    const kirim = awal + Math.floor(acak() * (akhir - awal));
    const skala: Skala = acak() < 0.55 ? 'RINGAN' : acak() < 0.8 ? 'SEDANG' : 'BESAR';
    const tiba = Math.round((3.5 + acak() * acak() * 11 + (skala === 'BESAR' ? 1.5 : 0)) * 10) / 10;
    const posko = POSKO[Math.floor(acak() * POSKO.length)];
    const tgl = new Date(kirim + OFFSET_WIB);
    const kode = `${tgl.getUTCFullYear()}${String(tgl.getUTCMonth() + 1).padStart(2, '0')}${String(tgl.getUTCDate()).padStart(2, '0')}`;
    const urut = String(900 + i).padStart(4, '0');
    hasil.push({
      id: nomorLaporan(kirim, []),
      event_id: `SBY-${kode}-${urut}`,
      waktu_masuk: kirim - 90_000,
      waktu_kirim: kirim,
      waktu_tiba: kirim + tiba * 60_000,
      waktu_selesai: kirim + (tiba + 20 + acak() * 70) * 60_000,
      kelompok: pilih[0],
      skala,
      kelurahan: t.kelurahan_nama,
      kecamatan: t.kecamatan_nama,
      alamat: t.nama,
      opd: pilih[2].map((o) => OPD[o].singkat),
      unit: pilih[2].map((o) => (o === 'BPBD' ? posko.nama.replace('Posko Terpadu ', 'Posko ') : OPD[o].nama)),
      personel: 2 + Math.floor(acak() * 5),
      menit_tiba: tiba,
      status: 'SELESAI',
      mutu: Math.round(78 + acak() * 22),
      sumber: 'CONTOH_BULAN',
    });
  }
  return hasil.sort((a, b) => a.waktu_kirim - b.waktu_kirim);
}
