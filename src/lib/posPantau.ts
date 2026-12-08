// Analisis letak pos pantau: Maximal Covering Location Problem (MCLP) versi sederhana.
//
// Pertanyaan yang dijawab: "Dengan jumlah pos yang sama, berapa banyak kejadian yang bisa dijangkau
// dalam X menit — sekarang, dan bila beberapa pos dipindah?"
//
// Cara hitung:
//   1. Permintaan = titik kejadian (dikelompokkan per sel H3), berbobot jumlah kejadian.
//   2. Sebuah pos "menjangkau" titik bila jarak lurus × faktor jalan ≤ kecepatan × menit.
//   3. Mulai dari posisi pos sekarang, cari satu pemindahan (pos lama → lokasi kandidat) yang paling
//      menambah kejadian terjangkau; ulangi sampai batas jumlah pos yang boleh dipindah.
//   4. Sebagai pembanding, tempatkan semua pos dari nol secara rakus (greedy) = batas atas kasar.
// Semua parameter = ASUMSI, ditampilkan di layar.

import { jarakM } from './geo';

export interface TitikPermintaan {
  id: string;
  lat: number;
  lng: number;
  bobot: number;
}

export interface LokasiPos {
  id: string;
  nama: string;
  lat: number;
  lng: number;
}

export interface Pemindahan {
  dari: LokasiPos;
  ke: LokasiPos;
  /** Tambahan bobot (kejadian) terjangkau dari pemindahan ini. */
  tambah: number;
  /** Persen terjangkau setelah pemindahan ini. */
  persenSesudah: number;
}

export interface HasilPosPantau {
  radiusM: number;
  totalBobot: number;
  sekarang: { tercakup: number; persen: number };
  usulan: { pos: LokasiPos[]; tercakup: number; persen: number };
  pindah: Pemindahan[];
  /** Batas atas kasar: semua pos ditempatkan bebas dari nol. */
  ideal: { pos: LokasiPos[]; persen: number };
  /** Per titik permintaan: terjangkau oleh posisi sekarang / usulan. */
  terjangkauSekarang: Set<string>;
  terjangkauUsulan: Set<string>;
}

export const ASUMSI_POS = {
  /** Kecepatan rata-rata unit di jalan kota (m/menit) ≈ 24 km/jam. */
  KECEPATAN_M_PER_MENIT: 400,
  /** Jarak tempuh di jalan ≈ 1,3 × jarak garis lurus. */
  FAKTOR_JALAN: 1.3,
};

export const radiusDariMenit = (menit: number) => (menit * ASUMSI_POS.KECEPATAN_M_PER_MENIT) / ASUMSI_POS.FAKTOR_JALAN;

const persen = (x: number, total: number) => (total > 0 ? (x / total) * 100 : 0);

export function analisisPosPantau(permintaan: TitikPermintaan[], posAda: LokasiPos[], kandidat: LokasiPos[], menit: number, maksPindah: number): HasilPosPantau {
  const radiusM = radiusDariMenit(menit);
  const semua = [...posAda, ...kandidat];
  const w = permintaan.map((d) => d.bobot);
  const totalBobot = w.reduce((a, b) => a + b, 0);
  const cakup: number[][] = semua.map((l) => {
    const isi: number[] = [];
    permintaan.forEach((d, i) => {
      if (jarakM(l, d) <= radiusM) isi.push(i);
    });
    return isi;
  });

  const hitungTercakup = (pilih: number[]) => {
    const kena = new Uint8Array(permintaan.length);
    for (const f of pilih) for (const d of cakup[f]) kena[d] = 1;
    let t = 0;
    kena.forEach((k, i) => (t += k ? w[i] : 0));
    return { t, kena };
  };

  // ---------------------------------------------------------------- posisi sekarang + pemindahan bertahap
  const dipakai = new Set<number>(posAda.map((_, i) => i));
  const jumlahCakup = new Int32Array(permintaan.length);
  for (const f of dipakai) for (const d of cakup[f]) jumlahCakup[d]++;
  const awal = hitungTercakup([...dipakai]).t;
  let tercakup = awal;
  const pindah: Pemindahan[] = [];
  const sudahPindah = new Set<number>();

  for (let langkah = 0; langkah < maksPindah; langkah++) {
    let terbaik: { r: number; a: number; delta: number } | null = null;
    for (const r of dipakai) {
      if (r >= posAda.length || sudahPindah.has(r)) continue; // hanya pos lama, masing-masing sekali
      let rugi = 0;
      const diR = new Uint8Array(permintaan.length);
      for (const d of cakup[r]) {
        diR[d] = 1;
        if (jumlahCakup[d] === 1) rugi += w[d];
      }
      for (let a = posAda.length; a < semua.length; a++) {
        if (dipakai.has(a)) continue;
        let untung = 0;
        for (const d of cakup[a]) if (jumlahCakup[d] === 0 || (jumlahCakup[d] === 1 && diR[d])) untung += w[d];
        const delta = untung - rugi;
        if (delta > 0 && (!terbaik || delta > terbaik.delta)) terbaik = { r, a, delta };
      }
    }
    if (!terbaik) break;
    dipakai.delete(terbaik.r);
    dipakai.add(terbaik.a);
    sudahPindah.add(terbaik.r);
    for (const d of cakup[terbaik.r]) jumlahCakup[d]--;
    for (const d of cakup[terbaik.a]) jumlahCakup[d]++;
    tercakup += terbaik.delta;
    pindah.push({ dari: semua[terbaik.r], ke: semua[terbaik.a], tambah: terbaik.delta, persenSesudah: persen(tercakup, totalBobot) });
  }

  // ---------------------------------------------------------------- pembanding: semua pos dari nol (greedy)
  const ideal: number[] = [];
  const kenaIdeal = new Uint8Array(permintaan.length);
  for (let n = 0; n < posAda.length; n++) {
    let terbaik = -1;
    let nilai = 0;
    for (let a = 0; a < semua.length; a++) {
      if (ideal.includes(a)) continue;
      let v = 0;
      for (const d of cakup[a]) if (!kenaIdeal[d]) v += w[d];
      if (v > nilai) {
        nilai = v;
        terbaik = a;
      }
    }
    if (terbaik < 0) break;
    ideal.push(terbaik);
    for (const d of cakup[terbaik]) kenaIdeal[d] = 1;
  }
  const idealT = hitungTercakup(ideal).t;

  const kenaSekarang = hitungTercakup(posAda.map((_, i) => i)).kena;
  const kenaUsulan = hitungTercakup([...dipakai]).kena;
  const keSet = (kena: Uint8Array) => new Set(permintaan.filter((_, i) => kena[i]).map((d) => d.id));

  return {
    radiusM,
    totalBobot,
    sekarang: { tercakup: awal, persen: persen(awal, totalBobot) },
    usulan: { pos: [...dipakai].map((i) => semua[i]), tercakup, persen: persen(tercakup, totalBobot) },
    pindah,
    ideal: { pos: ideal.map((i) => semua[i]), persen: persen(Math.max(idealT, tercakup), totalBobot) },
    terjangkauSekarang: keSet(kenaSekarang),
    terjangkauUsulan: keSet(kenaUsulan),
  };
}
