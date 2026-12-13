// Mesin rute JEJAK: jaringan jalan OSM Surabaya (scripts/build_jaringan_jalan.py) + pola keramaian per jam.
// Dihitung di browser (tanpa server, tanpa API berbayar). Dijkstra satu kali dari titik kejadian ke semua simpul,
// sehingga jarak ke 10 posko, pos damkar, dan faskes didapat sekaligus.
//
// Label:
//   jaringan jalan, nama jalan, arah satu jalur      CONTOH (OpenStreetMap, belum dicek Dishub/DSDABM)
//   pola jam ramai                                    AKTUAL sebagai proksi: jumlah kecelakaan per jam (CC112 2026)
//   ruas rawan                                        AKTUAL: 10 ruas kecelakaan terbanyak (CC112 2026)
//   kecepatan per kelas jalan, pengaruh jam ramai     ASUMSI (PARAMS_RUTE), dikalibrasi dengan waktu tiba nyata

import { CC112 } from '../data/bpbd';

export type Profil = 'TERCEPAT' | 'SEPI' | 'MOTOR' | 'MOTOR_SEPI';
export const profilMotor = (p: Profil) => p === 'MOTOR' || p === 'MOTOR_SEPI';
export const profilSepi = (p: Profil) => p === 'SEPI' || p === 'MOTOR_SEPI';

export const PARAMS_RUTE = {
  /** Kecepatan bebas kendaraan dinas bersirene (km/jam) per kelas jalan OSM. */
  KECEPATAN_MOBIL: { motorway: 70, trunk: 50, primary: 45, secondary: 38, tertiary: 32, unclassified: 26, residential: 22, living_street: 15, service: 12 } as Record<string, number>,
  /** Motor TRC (motor + P3K, alur CC112). Motor dilarang masuk jalan tol. */
  KECEPATAN_MOTOR: { motorway: 0, trunk: 45, primary: 42, secondary: 38, tertiary: 34, unclassified: 30, residential: 26, living_street: 20, service: 16 } as Record<string, number>,
  /** Seberapa besar jam ramai memperlambat tiap kelas jalan (0 = tidak terpengaruh, 1 = berhenti). */
  PENGARUH_RAMAI_MOBIL: { motorway: 0.45, trunk: 0.6, primary: 0.55, secondary: 0.5, tertiary: 0.35, unclassified: 0.25, residential: 0.15, living_street: 0.1, service: 0.1 } as Record<string, number>,
  PENGARUH_RAMAI_MOTOR: { motorway: 0, trunk: 0.3, primary: 0.28, secondary: 0.25, tertiary: 0.18, unclassified: 0.12, residential: 0.08, living_street: 0.05, service: 0.05 } as Record<string, number>,
  /** Bobot dasar "ramai" tiap kelas jalan saat jam paling padat. */
  BOBOT_RAMAI: { motorway: 0.7, trunk: 1, primary: 0.9, secondary: 0.75, tertiary: 0.5, unclassified: 0.35, residential: 0.2, living_street: 0.1, service: 0.1 } as Record<string, number>,
  /** Ruas dianggap ramai bila tingkat keramaian ≥ ambang ini. */
  AMBANG_RAMAI: 0.55,
  /** Profil SEPI: tambahan biaya waktu untuk ruas ramai dan ruas rawan kecelakaan (pengali). */
  DENDA_RAMAI_SEPI: 1.6,
  DENDA_RAWAN_SEPI: 1.0,
  /** Waktu persiapan sebelum unit keluar pos (menit). */
  PERSIAPAN_MENIT: { TERCEPAT: 3, SEPI: 3, MOTOR: 2, MOTOR_SEPI: 2 } as Record<Profil, number>,
  /** Kecepatan dari titik ke simpul jalan terdekat (jalan kaki / dorong, km/jam). */
  KECEPATAN_SAMBUNG: 8,
  /** Batas pencarian (detik): lebih dari ini dianggap tidak terjangkau. */
  BATAS_DETIK: 3 * 3600,
  LABEL: 'ASUMSI',
} as const;

const KATA_RAWAN: [string, string][] = [
  ['ahmad yani', 'Ahmad Yani'],
  ['soekarno', 'Ir. Soekarno'],
  ['diponegoro', 'Diponegoro'],
  ['kenjeran', 'Kenjeran'],
  ['raya darmo', 'Raya Darmo'],
  ['kedung cowek', 'Kedung Cowek'],
  ['mastrip', 'Mastrip'],
  ['sungkono', 'Mayjend Sungkono'],
  ['basuki rahmat', 'Basuki Rahmat'],
  ['basuki rachmat', 'Basuki Rahmat'],
  ['margomulyo', 'Margomulyo'],
];

/**
 * Pola jam berangkat-pulang kerja kota besar (ASUMSI): puncak pagi 07.00 dan sore 17.00.
 * Dipadukan dengan profil kecelakaan per jam CC112 (AKTUAL) yang puncaknya pagi saja.
 */
export const POLA_KOMUTER = [0.1, 0.06, 0.05, 0.05, 0.1, 0.3, 0.7, 1, 0.85, 0.6, 0.55, 0.6, 0.65, 0.6, 0.6, 0.75, 0.95, 1, 0.85, 0.65, 0.5, 0.4, 0.3, 0.18];

/** Tingkat kepadatan kota per jam 0..1: 50% profil kecelakaan CC112 + 50% pola komuter. */
export function kepadatanJam(jam: number): number {
  const d = CC112.kecelakaan_per_jam;
  const maks = Math.max(...d);
  const j = ((Math.floor(jam) % 24) + 24) % 24;
  return 0.5 * (d[j] / maks) + 0.5 * POLA_KOMUTER[j];
}

export interface JaringanMentah {
  kelas: string[];
  nama: string[];
  simpul: number[];
  sisi: { a: number[]; b: number[]; panjang_m: number[]; kelas: number[]; nama: number[]; satu_arah: number[]; geom_mulai: number[] };
  geom: number[];
}

export interface Graf {
  n: number;
  lat: Float64Array;
  lng: Float64Array;
  m: number;
  ea: Int32Array;
  eb: Int32Array;
  panjang: Float32Array;
  kelas: Uint8Array;
  nama: Int32Array;
  geomMulai: Int32Array;
  geom: Int32Array;
  namaList: string[];
  kelasList: string[];
  /** Ruas rawan: nama baku dari daftar CC112, '' bila bukan. */
  rawan: string[];
  outStart: Int32Array;
  outTo: Int32Array;
  outEdge: Int32Array;
  inStart: Int32Array;
  inFrom: Int32Array;
  inEdge: Int32Array;
  grid: Map<number, number[]>;
}

const SEL_GRID = 0.004;
const kunciGrid = (lat: number, lng: number) => Math.floor((lat + 90) / SEL_GRID) * 100000 + Math.floor((lng + 180) / SEL_GRID);

export function bangunGraf(j: JaringanMentah): Graf {
  const n = j.simpul.length / 2;
  const lat = new Float64Array(n);
  const lng = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    lat[i] = j.simpul[2 * i] / 1e5;
    lng[i] = j.simpul[2 * i + 1] / 1e5;
  }
  const m = j.sisi.a.length;
  const ea = Int32Array.from(j.sisi.a);
  const eb = Int32Array.from(j.sisi.b);
  const panjang = Float32Array.from(j.sisi.panjang_m);
  const kelas = Uint8Array.from(j.sisi.kelas);
  const nama = Int32Array.from(j.sisi.nama);
  const geomMulai = Int32Array.from(j.sisi.geom_mulai);
  const geom = Int32Array.from(j.geom);
  const rawanNama = j.nama.map((nm) => {
    const s = nm.toLowerCase();
    return KATA_RAWAN.find(([k]) => s.includes(k))?.[1] ?? '';
  });
  const rawan = Array.from(nama, (i) => rawanNama[i]);

  // busur berarah
  const outDeg = new Int32Array(n + 1);
  const inDeg = new Int32Array(n + 1);
  const busur: [number, number, number][] = [];
  for (let e = 0; e < m; e++) {
    const s = j.sisi.satu_arah[e];
    if (s >= 0) busur.push([ea[e], eb[e], e]);
    if (s <= 0) busur.push([eb[e], ea[e], e]);
  }
  for (const [u, v] of busur) {
    outDeg[u + 1]++;
    inDeg[v + 1]++;
  }
  for (let i = 0; i < n; i++) {
    outDeg[i + 1] += outDeg[i];
    inDeg[i + 1] += inDeg[i];
  }
  const outTo = new Int32Array(busur.length);
  const outEdge = new Int32Array(busur.length);
  const inFrom = new Int32Array(busur.length);
  const inEdge = new Int32Array(busur.length);
  const oi = outDeg.slice(0, n);
  const ii = inDeg.slice(0, n);
  for (const [u, v, e] of busur) {
    outTo[oi[u]] = v;
    outEdge[oi[u]++] = e;
    inFrom[ii[v]] = u;
    inEdge[ii[v]++] = e;
  }
  // hanya simpul yang bisa didatangi DAN ditinggalkan dari jaringan utama yang boleh jadi titik tempel,
  // supaya alamat di dekat potongan jalan yang terputus tetap mendapat rute
  const tersambung = jaringanUtama(n, outDeg, outTo, inDeg, inFrom);
  const grid = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    if (!tersambung[i]) continue;
    const k = kunciGrid(lat[i], lng[i]);
    const g = grid.get(k);
    if (g) g.push(i);
    else grid.set(k, [i]);
  }
  return {
    n, lat, lng, m, ea, eb, panjang, kelas, nama, geomMulai, geom, namaList: j.nama, kelasList: j.kelas, rawan,
    outStart: outDeg, outTo, outEdge, inStart: inDeg, inFrom, inEdge, grid,
  };
}

/** Tandai simpul jaringan utama (saling terjangkau). Bila tidak ada jaringan yang memuat separuh simpul, semua dipakai. */
function jaringanUtama(n: number, outStart: Int32Array, outTo: Int32Array, inStart: Int32Array, inFrom: Int32Array): Uint8Array {
  const jelajah = (akar: number, mulai: Int32Array, tetangga: Int32Array) => {
    const lihat = new Uint8Array(n);
    const antre = [akar];
    lihat[akar] = 1;
    while (antre.length) {
      const v = antre.pop()!;
      for (let k = mulai[v]; k < mulai[v + 1]; k++)
        if (!lihat[tetangga[k]]) {
          lihat[tetangga[k]] = 1;
          antre.push(tetangga[k]);
        }
    }
    return lihat;
  };
  for (let coba = 0; coba < Math.min(n, 20); coba++) {
    const akar = Math.floor((coba * n) / 20);
    const maju = jelajah(akar, outStart, outTo);
    const mundur = jelajah(akar, inStart, inFrom);
    const utama = maju.map((x, i) => x & mundur[i]);
    if (utama.reduce((a, x) => a + x, 0) > n / 2) return utama;
  }
  return new Uint8Array(n).fill(1);
}

let janjiGraf: Promise<Graf> | null = null;
/** Muat jaringan jalan (±600 kB terkompresi) sekali, saat pertama dibutuhkan. */
export function muatGraf(): Promise<Graf> {
  if (!janjiGraf) {
    janjiGraf = import('../data/jaringan_jalan.json').then((m) => bangunGraf((m.default ?? m) as unknown as JaringanMentah));
  }
  return janjiGraf;
}

function jarakKasarM(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const kx = 111320 * Math.cos((lat1 * Math.PI) / 180);
  const dx = (lng2 - lng1) * kx;
  const dy = (lat2 - lat1) * 110540;
  return Math.hypot(dx, dy);
}

/** Simpul jalan terdekat dari sebuah titik (yang bisa dilewati profil). */
export function simpulTerdekat(g: Graf, lat: number, lng: number, profil: Profil = 'TERCEPAT'): { simpul: number; jarak_m: number } {
  const bi = Math.floor((lat + 90) / SEL_GRID);
  const bj = Math.floor((lng + 180) / SEL_GRID);
  let terbaik = -1;
  let jarak = Infinity;
  const bolehMotor = (v: number) => {
    if (!profilMotor(profil)) return true;
    for (let k = g.outStart[v]; k < g.outStart[v + 1]; k++) if (g.kelasList[g.kelas[g.outEdge[k]]] !== 'motorway') return true;
    return false;
  };
  for (let r = 0; r < 25; r++) {
    for (let di = -r; di <= r; di++) {
      for (let dj = -r; dj <= r; dj++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        const sel = g.grid.get((bi + di) * 100000 + (bj + dj));
        if (!sel) continue;
        for (const v of sel) {
          const d = jarakKasarM(lat, lng, g.lat[v], g.lng[v]);
          if (d < jarak && bolehMotor(v) && g.outStart[v + 1] > g.outStart[v]) {
            jarak = d;
            terbaik = v;
          }
        }
      }
    }
    if (terbaik >= 0 && jarak < r * SEL_GRID * 105000) break;
  }
  return { simpul: terbaik, jarak_m: jarak };
}

/** Tingkat keramaian satu ruas pada jam tertentu, 0..1. */
export function tingkatRamai(g: Graf, e: number, jam: number): number {
  const k = g.kelasList[g.kelas[e]];
  const dasar = (PARAMS_RUTE.BOBOT_RAMAI[k] ?? 0.2) * kepadatanJam(jam);
  return Math.min(1, dasar + (g.rawan[e] ? 0.25 : 0));
}

/** Waktu tempuh (detik) dan biaya pencarian tiap ruas untuk satu profil pada satu jam. */
export function biayaRuas(g: Graf, profil: Profil, jam: number): { detik: Float32Array; biaya: Float32Array } {
  const p = kepadatanJam(jam);
  const detik = new Float32Array(g.m);
  const biaya = new Float32Array(g.m);
  const motor = profilMotor(profil);
  const vTab = motor ? PARAMS_RUTE.KECEPATAN_MOTOR : PARAMS_RUTE.KECEPATAN_MOBIL;
  const rTab = motor ? PARAMS_RUTE.PENGARUH_RAMAI_MOTOR : PARAMS_RUTE.PENGARUH_RAMAI_MOBIL;
  for (let e = 0; e < g.m; e++) {
    const k = g.kelasList[g.kelas[e]];
    const v = vTab[k] ?? 15;
    if (v <= 0) {
      detik[e] = Infinity;
      biaya[e] = Infinity;
      continue;
    }
    const faktor = Math.max(0.15, 1 - (rTab[k] ?? 0.2) * p);
    const t = g.panjang[e] / ((v * faktor * 1000) / 3600);
    detik[e] = t;
    if (profilSepi(profil)) {
      const ramai = tingkatRamai(g, e, jam);
      const denda = (ramai >= PARAMS_RUTE.AMBANG_RAMAI ? PARAMS_RUTE.DENDA_RAMAI_SEPI * ramai : 0) + (g.rawan[e] ? PARAMS_RUTE.DENDA_RAWAN_SEPI : 0);
      biaya[e] = t * (1 + denda);
    } else {
      biaya[e] = t;
    }
  }
  return { detik, biaya };
}

// ------------------------------------------------------------------ Dijkstra (heap biner)
class Tumpukan {
  private k: Float64Array;
  private v: Int32Array;
  ukuran = 0;
  constructor(kap: number) {
    this.k = new Float64Array(kap);
    this.v = new Int32Array(kap);
  }
  dorong(kunci: number, nilai: number) {
    if (this.ukuran >= this.k.length) {
      const k2 = new Float64Array(this.k.length * 2);
      k2.set(this.k);
      const v2 = new Int32Array(this.v.length * 2);
      v2.set(this.v);
      this.k = k2;
      this.v = v2;
    }
    let i = this.ukuran++;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.k[p] <= kunci) break;
      this.k[i] = this.k[p];
      this.v[i] = this.v[p];
      i = p;
    }
    this.k[i] = kunci;
    this.v[i] = nilai;
  }
  ambil(): [number, number] {
    const kunci = this.k[0];
    const nilai = this.v[0];
    const kk = this.k[--this.ukuran];
    const vv = this.v[this.ukuran];
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= this.ukuran) break;
      if (c + 1 < this.ukuran && this.k[c + 1] < this.k[c]) c++;
      if (this.k[c] >= kk) break;
      this.k[i] = this.k[c];
      this.v[i] = this.v[c];
      i = c;
    }
    this.k[i] = kk;
    this.v[i] = vv;
    return [kunci, nilai];
  }
}

export interface PohonRute {
  profil: Profil;
  jam: number;
  arah: 'KE_TITIK' | 'DARI_TITIK';
  akar: number;
  /** titik asal pencarian (kejadian) */
  akarLat: number;
  akarLng: number;
  sambungAkar_m: number;
  biaya: Float64Array;
  detik: Float64Array;
  /** simpul berikutnya menuju akar (KE_TITIK) atau simpul sebelumnya dari akar (DARI_TITIK) */
  lanjut: Int32Array;
  sisiLanjut: Int32Array;
}

/**
 * Pohon jalur terpendek. KE_TITIK: biaya dari setiap simpul menuju titik (untuk posko → kejadian).
 * DARI_TITIK: dari titik ke setiap simpul (untuk kejadian → rumah sakit).
 */
export function pohonRute(g: Graf, lat: number, lng: number, profil: Profil, jam: number, arah: PohonRute['arah'] = 'KE_TITIK'): PohonRute {
  const { detik: dt, biaya: bt } = biayaRuas(g, profil, jam);
  const { simpul: akar, jarak_m } = simpulTerdekat(g, lat, lng, profil);
  const biaya = new Float64Array(g.n).fill(Infinity);
  const detik = new Float64Array(g.n).fill(Infinity);
  const lanjut = new Int32Array(g.n).fill(-1);
  const sisiLanjut = new Int32Array(g.n).fill(-1);
  const selesai = new Uint8Array(g.n);
  const h = new Tumpukan(1 << 14);
  biaya[akar] = 0;
  detik[akar] = 0;
  h.dorong(0, akar);
  const mulai = arah === 'KE_TITIK' ? g.inStart : g.outStart;
  const tetangga = arah === 'KE_TITIK' ? g.inFrom : g.outTo;
  const sisi = arah === 'KE_TITIK' ? g.inEdge : g.outEdge;
  while (h.ukuran) {
    const [b, v] = h.ambil();
    if (selesai[v]) continue;
    selesai[v] = 1;
    if (b > PARAMS_RUTE.BATAS_DETIK * 3) break;
    for (let k = mulai[v]; k < mulai[v + 1]; k++) {
      const e = sisi[k];
      const c = bt[e];
      if (!Number.isFinite(c)) continue;
      const u = tetangga[k];
      const nb = b + c;
      if (nb < biaya[u]) {
        biaya[u] = nb;
        detik[u] = detik[v] + dt[e];
        lanjut[u] = v;
        sisiLanjut[u] = e;
        h.dorong(nb, u);
      }
    }
  }
  return { profil, jam, arah, akar, akarLat: lat, akarLng: lng, sambungAkar_m: jarak_m, biaya, detik, lanjut, sisiLanjut };
}

export interface RuasRute {
  nama: string;
  panjang_m: number;
  ramai: boolean;
  rawan: string;
}

export interface Rute {
  profil: Profil;
  koordinat: [number, number][];
  panjang_m: number;
  /** waktu tempuh di jalan (detik), tanpa persiapan */
  detik_jalan: number;
  /** perkiraan tiba (menit) = persiapan + sambungan + perjalanan */
  menit: number;
  ruas: RuasRute[];
  porsi_ramai: number;
  ruas_ramai: string[];
  ruas_rawan: string[];
  /** 2–3 nama jalan utama yang dilewati, untuk teks "lewat Jl. A → Jl. B" */
  lewat: string[];
}

export function titikSisi(g: Graf, e: number, dariA: boolean): [number, number][] {
  const pts: [number, number][] = [];
  let la = g.lat[g.ea[e]];
  let ln = g.lng[g.ea[e]];
  pts.push([la, ln]);
  for (let k = g.geomMulai[e]; k < g.geomMulai[e + 1]; k++) {
    la += g.geom[2 * k] / 1e5;
    ln += g.geom[2 * k + 1] / 1e5;
    pts.push([la, ln]);
  }
  pts.push([g.lat[g.eb[e]], g.lng[g.eb[e]]]);
  return dariA ? pts : pts.reverse();
}

/** Rute dari sebuah titik (lat,lng) ke akar pohon KE_TITIK, atau dari akar pohon DARI_TITIK ke titik. */
export function ruteDariPohon(g: Graf, pohon: PohonRute, lat: number, lng: number): Rute | null {
  const { simpul: s, jarak_m } = simpulTerdekat(g, lat, lng, pohon.profil);
  if (s < 0 || !Number.isFinite(pohon.biaya[s])) return null;
  const urutSisi: [number, number, number][] = []; // [sisi, dari, ke] dalam urutan perjalanan
  let v = s;
  while (v !== pohon.akar && pohon.lanjut[v] >= 0) {
    const u = pohon.lanjut[v];
    urutSisi.push([pohon.sisiLanjut[v], v, u]);
    v = u;
  }
  if (pohon.arah === 'DARI_TITIK') {
    urutSisi.reverse();
    for (const x of urutSisi) [x[1], x[2]] = [x[2], x[1]];
  }
  const koordinat: [number, number][] = [];
  koordinat.push(pohon.arah === 'KE_TITIK' ? [lat, lng] : [pohon.akarLat, pohon.akarLng]);
  const ruas: RuasRute[] = [];
  let panjang = 0;
  let panjangRamai = 0;
  for (const [e, dari] of urutSisi) {
    const pts = titikSisi(g, e, g.ea[e] === dari);
    koordinat.push(...pts);
    const nama = g.namaList[g.nama[e]] || '(jalan tanpa nama)';
    const ramai = tingkatRamai(g, e, pohon.jam) >= PARAMS_RUTE.AMBANG_RAMAI;
    const pj = g.panjang[e];
    panjang += pj;
    if (ramai) panjangRamai += pj;
    const akhir = ruas[ruas.length - 1];
    if (akhir && akhir.nama === nama && akhir.ramai === ramai) akhir.panjang_m += pj;
    else ruas.push({ nama, panjang_m: pj, ramai, rawan: g.rawan[e] });
  }
  koordinat.push(pohon.arah === 'DARI_TITIK' ? [lat, lng] : [pohon.akarLat, pohon.akarLng]);

  const sambung = jarak_m + pohon.sambungAkar_m;
  const detikJalan = pohon.detik[s];
  const menit = PARAMS_RUTE.PERSIAPAN_MENIT[pohon.profil] + (sambung / ((PARAMS_RUTE.KECEPATAN_SAMBUNG * 1000) / 60)) + detikJalan / 60;

  // ringkasan nama jalan utama (urut sesuai perjalanan, panjang ≥ 300 m atau 3 terpanjang)
  const perNama = new Map<string, number>();
  for (const r of ruas) if (r.nama !== '(jalan tanpa nama)') perNama.set(r.nama, (perNama.get(r.nama) ?? 0) + r.panjang_m);
  const utama = [...perNama.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n]) => n);
  const lewat = ruas.map((r) => r.nama).filter((n, i, arr) => utama.includes(n) && arr.indexOf(n) === i);
  const ruasRamai = [...new Set(ruas.filter((r) => r.ramai && r.panjang_m > 80 && r.nama !== '(jalan tanpa nama)').map((r) => r.nama))];
  const ruasRawan = [...new Set(ruas.filter((r) => r.rawan).map((r) => r.rawan))];

  return {
    profil: pohon.profil,
    koordinat,
    panjang_m: panjang + sambung,
    detik_jalan: detikJalan,
    menit,
    ruas,
    porsi_ramai: panjang > 0 ? panjangRamai / panjang : 0,
    ruas_ramai: ruasRamai,
    ruas_rawan: ruasRawan,
    lewat,
  };
}

/** Singkat nama jalan untuk teks: "Jalan Raya Darmo" → "Jl. Raya Darmo". */
export const singkatJalan = (n: string) => n.replace(/^Jalan\s+/i, 'Jl. ').replace(/^Gang\s+/i, 'Gg. ');
