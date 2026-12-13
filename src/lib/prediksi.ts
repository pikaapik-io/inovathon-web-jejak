// Prediksi untuk layar CC112: siaga cuaca 24 jam (BMKG × peta risiko BPBD), kesiapan di sepanjang patahan aktif,
// dan perkiraan jumlah panggilan per jam.
// Gempa TIDAK bisa diramal waktunya. Bagian patahan hanya menunjukkan wilayah dan sarana yang perlu disiapkan.

import { WILAYAH } from '../data';
import { CC112, indeksRisiko, PATAHAN, type Patahan } from '../data/bpbd';
import type { PrakiraanKota } from './cuaca';
import { FASILITAS, type Fasilitas } from './fasilitas';
import { pusatKelurahan, statusKelurahan, URUT_TINGKAT, type StatusKelurahan, type Tingkat } from './siaga';

const JAM = 3600_000;

/** Slot 3 jam yang mencakup waktu t (slot terakhir yang sudah mulai, atau slot pertama). */
export function slotMulai(waktu: number[], t: number): number {
  let i = 0;
  for (let k = 0; k < waktu.length; k++) if (waktu[k] <= t) i = k;
  return i;
}

export interface Puncak24 {
  /** status terburuk tiap kelurahan dalam 24 jam sejak `dari` */
  kelurahan: StatusKelurahan[];
  jumlah: Record<Tingkat, number>;
  teratas: StatusKelurahan[];
  /** slot saat kelurahan siaga terbanyak */
  waktu_puncak: number | null;
  hujan_maks: number;
  angin_maks: number;
}

const skor = (s: StatusKelurahan) => Math.max(s.skorBanjir, s.skorAngin);

export function puncak24Jam(p: PrakiraanKota, dari: number): Puncak24 {
  const slot = p.waktu.filter((w) => w > dari - 3 * JAM && w <= dari + 24 * JAM);
  const terburuk = new Map<string, StatusKelurahan>();
  let waktu_puncak: number | null = null;
  let skorPuncak = 0;
  let hujan_maks = 0;
  let angin_maks = 0;
  for (const w of slot) {
    let total = 0;
    for (const s of statusKelurahan(p, w)) {
      const lama = terburuk.get(s.kode);
      if (!lama || skor(s) > skor(lama)) terburuk.set(s.kode, s);
      total += s.tingkat === 'NORMAL' ? 0 : skor(s);
      hujan_maks = Math.max(hujan_maks, s.hujan3);
      angin_maks = Math.max(angin_maks, s.angin);
    }
    if (total > skorPuncak) {
      skorPuncak = total;
      waktu_puncak = w;
    }
  }
  const kelurahan = [...terburuk.values()];
  const jumlah = Object.fromEntries(URUT_TINGKAT.map((t) => [t, 0])) as Record<Tingkat, number>;
  for (const k of kelurahan) jumlah[k.tingkat]++;
  const teratas = kelurahan.filter((k) => k.tingkat !== 'NORMAL').sort((a, b) => URUT_TINGKAT.indexOf(b.tingkat) - URUT_TINGKAT.indexOf(a.tingkat) || skor(b) - skor(a));
  return { kelurahan, jumlah, teratas, waktu_puncak, hujan_maks, angin_maks };
}

// ------------------------------------------------------------------ patahan aktif
export const PARAMS_PATAHAN = {
  /** kelurahan dan sarana dalam jarak ini dari garis patahan masuk daftar kesiapan */
  ZONA_M: 2000,
  BOBOT: { GEMPA: 0.5, LIKUEFAKSI: 0.3, DEKAT: 0.2 },
  LABEL: 'ASUMSI',
} as const;

/** Jarak titik ke garis patahan [lat, lng][] dalam meter (bidang datar lokal, cukup untuk skala kota). */
export function jarakKeGaris(t: { lat: number; lng: number }, garis: [number, number][]): number {
  const kx = 111_320 * Math.cos((t.lat * Math.PI) / 180);
  const ky = 110_574;
  let min = Infinity;
  for (let i = 1; i < garis.length; i++) {
    const ax = (garis[i - 1][1] - t.lng) * kx;
    const ay = (garis[i - 1][0] - t.lat) * ky;
    const dx = (garis[i][1] - t.lng) * kx - ax;
    const dy = (garis[i][0] - t.lat) * ky - ay;
    const l2 = dx * dx + dy * dy;
    const f = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
    min = Math.min(min, Math.hypot(ax + f * dx, ay + f * dy));
  }
  return min;
}

export interface KelurahanPatahan {
  kode: string;
  nama: string;
  jarak_m: number;
  gempa: number;
  likuefaksi: number;
  skor: number;
}
export interface ZonaPatahan {
  patahan: Patahan;
  kelurahan: KelurahanPatahan[];
  sarana: (Fasilitas & { jarak_m: number })[];
}

/** Kelurahan (titik tengah) dan sarana dalam ±2 km dari satu patahan, urut prioritas kesiapan. */
export function zonaPatahan(f: Patahan): ZonaPatahan {
  const { ZONA_M, BOBOT } = PARAMS_PATAHAN;
  const kelurahan: KelurahanPatahan[] = [];
  for (const k of WILAYAH.kelurahan) {
    const t = pusatKelurahan.get(k.kode);
    if (!t) continue;
    const jarak_m = jarakKeGaris(t, f.garis);
    if (jarak_m > ZONA_M) continue;
    const gempa = indeksRisiko(k.kode, 'GEMPA');
    const likuefaksi = indeksRisiko(k.kode, 'LIKUEFAKSI');
    kelurahan.push({ kode: k.kode, nama: k.nama, jarak_m, gempa, likuefaksi, skor: BOBOT.GEMPA * gempa + BOBOT.LIKUEFAKSI * likuefaksi + BOBOT.DEKAT * (1 - jarak_m / ZONA_M) });
  }
  const sarana = FASILITAS.filter((s) => s.jenis === 'posko' || s.jenis === 'pompa' || s.jenis === 'damkar' || (s.jenis === 'faskes' && s.buka24))
    .map((s) => ({ ...s, jarak_m: jarakKeGaris(s, f.garis) }))
    .filter((s) => s.jarak_m <= ZONA_M)
    .sort((a, b) => a.jarak_m - b.jarak_m);
  return { patahan: f, kelurahan: kelurahan.sort((a, b) => b.skor - a.skor), sarana };
}

let simpanan: ZonaPatahan[] | null = null;
export const semuaZonaPatahan = () => (simpanan ??= PATAHAN.map(zonaPatahan));

// ------------------------------------------------------------------ beban panggilan
/**
 * Perkiraan panggilan tiap jam: rata-rata 554 panggilan/hari (data CC112) dibagi menurut pola kecelakaan per jam
 * 2026 sebagai pendekatan, karena pola panggilan per jam belum tersedia. Label: ASUMSI.
 */
export function bebanPanggilan(): number[] {
  const total = CC112.kecelakaan_per_jam.reduce((a: number, b) => a + b, 0);
  return CC112.kecelakaan_per_jam.map((x) => (CC112.panggilan_per_hari * x) / total);
}
