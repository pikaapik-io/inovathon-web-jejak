// Stok sarana per posko. Daftar Peralatan Darlog BPBD mencatat JUMLAH dan KONDISI tetapi tidak mencatat
// di posko/gudang mana alat disimpan (temuan Gerbang Mutu). Supaya rekomendasi bisa diperagakan, alat
// berkondisi baik dibagi ke 10 posko secara tetap (deterministik) = CONTOH. Ganti dengan daftar lokasi
// penyimpanan dari Bidang Darlog begitu tersedia: cukup isi PEMBAGIAN_NYATA.

import { ALAT, POSKO, type Alat } from '../data/bpbd';

/** Posko Jemursari = Kantor BPBD; dipakai sebagai gudang induk. */
export const ID_GUDANG = 'PT-04';

/** Bobot penempatan alat air (perahu, selam): posko dekat pesisir / sungai besar. */
const BOBOT_AIR: Record<string, number> = { 'PT-04': 3, 'PT-07': 3, 'PT-06': 2, 'PT-05': 2, 'PT-10': 1 };

/** Isi bila Darlog sudah punya data lokasi: { 'ALT-020': { 'PT-07': 3, ... } }. */
export const PEMBAGIAN_NYATA: Record<string, Record<string, number>> = {};

function bagiSisaTerbesar(n: number, bobot: Record<string, number>): Record<string, number> {
  const total = Object.values(bobot).reduce((a, b) => a + b, 0);
  const hasil: Record<string, number> = {};
  const sisa: [string, number][] = [];
  let terpakai = 0;
  for (const [k, w] of Object.entries(bobot)) {
    const x = (n * w) / total;
    hasil[k] = Math.floor(x);
    terpakai += hasil[k];
    sisa.push([k, x - hasil[k]]);
  }
  sisa.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  for (let i = 0; i < n - terpakai; i++) hasil[sisa[i % sisa.length][0]]++;
  return hasil;
}

function bobotAlat(a: Alat): Record<string, number> {
  const air = a.kategori === 'Kendaraan Air' || a.kategori === 'Peralatan Selam';
  const b: Record<string, number> = {};
  for (const p of POSKO) b[p.id] = air ? (BOBOT_AIR[p.id] ?? 0) : p.id === ID_GUDANG ? 3 : 1;
  return b;
}

/** Stok alat berkondisi baik per posko: Map<posko_id, Map<alat_id, jumlah>>. */
export const STOK_POSKO: Map<string, Map<string, number>> = (() => {
  const stok = new Map<string, Map<string, number>>(POSKO.map((p) => [p.id, new Map()]));
  for (const a of ALAT) {
    if (a.baik <= 0) continue;
    // alat sedikit (< jumlah posko) disimpan di gudang induk, kecuali alat air
    const air = a.kategori === 'Kendaraan Air' || a.kategori === 'Peralatan Selam';
    const bagi = PEMBAGIAN_NYATA[a.id] ?? (a.baik < 6 && !air ? { [ID_GUDANG]: a.baik } : bagiSisaTerbesar(a.baik, bobotAlat(a)));
    for (const [pid, n] of Object.entries(bagi)) if (n > 0) stok.get(pid)?.set(a.id, n);
  }
  return stok;
})();

export const LABEL_STOK = Object.keys(PEMBAGIAN_NYATA).length ? 'AKTUAL' : 'CONTOH';

/** Alat yang sedang dibawa unit lain: Map<posko_id, Map<alat_id, jumlah>>. */
export type Terpakai = Map<string, Map<string, number>>;

export function stokTersedia(posko_id: string, alat_id: string, terpakai?: Terpakai): number {
  const ada = STOK_POSKO.get(posko_id)?.get(alat_id) ?? 0;
  const pakai = terpakai?.get(posko_id)?.get(alat_id) ?? 0;
  return Math.max(0, ada - pakai);
}

export function totalStok(alat_id: string): number {
  let n = 0;
  for (const m of STOK_POSKO.values()) n += m.get(alat_id) ?? 0;
  return n;
}
