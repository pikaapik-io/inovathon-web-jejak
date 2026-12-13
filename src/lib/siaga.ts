// Peringatan dini prabencana: prakiraan hujan/angin × indeks risiko KRB per kelurahan → status
// NORMAL / WASPADA / SIAGA / AWAS, perkiraan muka air rumah pompa, dan usulan pra-posisi posko.
// Ambang dan rumus = ASUMSI (PARAMS_SIAGA). Muka air pompa = DATA CONTOH: berkas Data Rumah Pompa 2025
// tidak memuat sensor tinggi muka air maupun kapasitas pompa (temuan Gerbang Mutu).

import { ENTRI_KELURAHAN, WILAYAH } from '../data';
import { POSKO, RUMAH_POMPA, indeksRisiko, type Posko, type RumahPompa } from '../data/bpbd';
import { KODE_PETIR, type PrakiraanKota, type SlotCuaca } from './cuaca';
import { wilayahPosko } from './rekomendasi';
import { ID_GUDANG, stokTersedia } from './sarana';
import { acakBerbenih } from './tiketContoh';

export const PARAMS_SIAGA = {
  /** Hujan 3 jam (mm) yang dianggap penuh (indeks 1): batas bawah "sangat lebat" BMKG per 3 jam. */
  HUJAN_3J_PENUH: 60,
  /** Akumulasi 24 jam (mm) yang dianggap penuh: batas "lebat–sangat lebat" BMKG harian. */
  HUJAN_24J_PENUH: 100,
  BONUS_PETIR: 0.15,
  /** Indeks risiko banjir KRB yang dianggap penuh (nilai tertinggi kelurahan Surabaya ±0,66). */
  RISIKO_PENUH: 0.6,
  /** skor = hujan × (DASAR + (1 − DASAR) × risiko) */
  DASAR: 0.35,
  AMBANG: { WASPADA: 0.15, SIAGA: 0.3, AWAS: 0.5 },
  /** Angin (km/jam) mulai berbahaya dan penuh. */
  ANGIN_MULAI: 22,
  ANGIN_PENUH: 50,
  /** Muka air rumah pompa (% batas siaga saluran): ambang status. */
  POMPA: { WASPADA: 60, SIAGA: 80, MELUAP: 95 },
  LABEL: 'ASUMSI',
} as const;

export type Tingkat = 'NORMAL' | 'WASPADA' | 'SIAGA' | 'AWAS';
export const URUT_TINGKAT: Tingkat[] = ['NORMAL', 'WASPADA', 'SIAGA', 'AWAS'];
export const WARNA_TINGKAT: Record<Tingkat, string> = { NORMAL: '#9ca3af', WASPADA: '#E3B505', SIAGA: '#EA7A0C', AWAS: '#C8102E' };
export const KATA_TINGKAT: Record<Tingkat, string> = { NORMAL: 'Normal', WASPADA: 'Waspada', SIAGA: 'Siaga', AWAS: 'Awas' };

export const pusatKelurahan = new Map(ENTRI_KELURAHAN.map((e) => [e.kelurahan_code, { lat: e.lat, lng: e.lng }]));
const kecDariKel = new Map(WILAYAH.kelurahan.map((k) => [k.kode, k.kecamatan_kode]));
const namaKel = new Map(WILAYAH.kelurahan.map((k) => [k.kode, k.nama]));
const namaKec = new Map(WILAYAH.kecamatan.map((k) => [k.kode, k.nama]));

export interface StatusKelurahan {
  kode: string;
  nama: string;
  kecamatan: string;
  hujan3: number;
  hujan24: number;
  angin: number;
  petir: boolean;
  risikoBanjir: number;
  risikoCuaca: number;
  skorBanjir: number;
  skorAngin: number;
  banjir: Tingkat;
  angin_status: Tingkat;
  tingkat: Tingkat;
}

export interface StatusPompa {
  rp: RumahPompa;
  muka: number; // % batas
  status: 'NORMAL' | 'WASPADA' | 'SIAGA' | 'MELUAP';
  naik: number; // perubahan dari slot sebelumnya (poin %)
}

const tingkatDari = (skor: number): Tingkat =>
  skor >= PARAMS_SIAGA.AMBANG.AWAS ? 'AWAS' : skor >= PARAMS_SIAGA.AMBANG.SIAGA ? 'SIAGA' : skor >= PARAMS_SIAGA.AMBANG.WASPADA ? 'WASPADA' : 'NORMAL';
const maksTingkat = (a: Tingkat, b: Tingkat) => (URUT_TINGKAT.indexOf(a) >= URUT_TINGKAT.indexOf(b) ? a : b);

function slotPada(s: SlotCuaca[], t: number): number {
  let i = 0;
  for (let k = 0; k < s.length; k++) if (s[k].waktu <= t) i = k;
  return i;
}

function hujanPada(slot: SlotCuaca[], t: number) {
  const i = slotPada(slot, t);
  const s = slot[i];
  const h24 = slot.slice(Math.max(0, i - 7), i + 1).reduce((a, b) => a + b.tp, 0);
  return { h3: s?.tp ?? 0, h24, angin: s?.ws ?? 0, petir: KODE_PETIR.has(s?.kode ?? 0) };
}

export function indeksHujan(h3: number, h24: number, petir: boolean): number {
  const P = PARAMS_SIAGA;
  return Math.min(1, Math.max(h3 / P.HUJAN_3J_PENUH, h24 / P.HUJAN_24J_PENUH) + (petir && h3 > 0 ? P.BONUS_PETIR : 0));
}

/** Status semua kelurahan pada waktu t. */
export function statusKelurahan(p: PrakiraanKota, t: number): StatusKelurahan[] {
  const P = PARAMS_SIAGA;
  return WILAYAH.kelurahan.map((k) => {
    const slot = p.perKecamatan.get(k.kecamatan_kode) ?? [];
    const { h3, h24, angin, petir } = hujanPada(slot, t);
    const rb = indeksRisiko(k.kode, 'BANJIR');
    const rc = indeksRisiko(k.kode, 'CUACA_EKSTREM');
    const h = indeksHujan(h3, h24, petir);
    const skorBanjir = h * (P.DASAR + (1 - P.DASAR) * Math.min(1, rb / P.RISIKO_PENUH));
    const a = Math.min(1, Math.max(0, (angin - P.ANGIN_MULAI) / (P.ANGIN_PENUH - P.ANGIN_MULAI)));
    const skorAngin = a * (0.4 + 0.6 * Math.min(1, rc / 0.7));
    const banjir = tingkatDari(skorBanjir);
    const angin_status = tingkatDari(skorAngin);
    return {
      kode: k.kode,
      nama: k.nama,
      kecamatan: namaKec.get(k.kecamatan_kode) ?? '',
      hujan3: h3,
      hujan24: h24,
      angin,
      petir,
      risikoBanjir: rb,
      risikoCuaca: rc,
      skorBanjir,
      skorAngin,
      banjir,
      angin_status,
      tingkat: maksTingkat(banjir, angin_status),
    };
  });
}

/** Muka air rumah pompa (DATA CONTOH) pada waktu t, dari hujan kelurahan dan risiko banjirnya. */
export function statusPompa(p: PrakiraanKota, t: number, tSebelum?: number): StatusPompa[] {
  const P = PARAMS_SIAGA.POMPA;
  const hitung = (rp: RumahPompa, w: number) => {
    const r = acakBerbenih(Number(rp.asset_id.slice(3)) * 7919);
    const dasar = 22 + r() * 22;
    const kepekaan = 0.75 + r() * 0.6;
    const kec = kecDariKel.get(rp.kelurahan_code) ?? '';
    const slot = p.perKecamatan.get(kec) ?? [];
    const { h3, h24, petir } = hujanPada(slot, w);
    const h = indeksHujan(h3, h24, petir);
    const rb = Math.min(1, indeksRisiko(rp.kelurahan_code, 'BANJIR') / PARAMS_SIAGA.RISIKO_PENUH);
    return Math.min(120, dasar + 85 * h * kepekaan * (0.55 + 0.45 * rb));
  };
  return RUMAH_POMPA.map((rp) => {
    const muka = hitung(rp, t);
    const lalu = tSebelum !== undefined ? hitung(rp, tSebelum) : muka;
    const status = muka >= P.MELUAP ? 'MELUAP' : muka >= P.SIAGA ? 'SIAGA' : muka >= P.WASPADA ? 'WASPADA' : 'NORMAL';
    return { rp, muka: Math.round(muka), status, naik: Math.round(muka - lalu) };
  });
}

export interface UsulanPosko {
  posko: Posko;
  kelurahan: StatusKelurahan[];
  pompa: StatusPompa[];
  /** personel posko yang disiagakan (tidak melebihi personel posko) */
  personel: number;
  /** kebutuhan personel menurut rumus; selisih dengan `personel` = perlu bantuan posko lain/relawan */
  personel_perlu: number;
  /** alat yang disiagakan: jumlah usulan, stok posko, dan kekurangan yang diambil dari gudang (CONTOH) */
  alat: { label: string; jumlah: number; stok: number; dari_gudang: number }[];
  tingkat: Tingkat;
}

/** `per` = jumlah alat untuk tiap kelompok 3 kelurahan AWAS (ASUMSI). */
const ALAT_BANJIR: { label: string; alat: string[]; per: number }[] = [
  { label: 'Perahu karet', alat: ['ALT-020', 'ALT-018', 'ALT-019'], per: 1 },
  { label: 'Mesin alkon', alat: ['ALT-044', 'ALT-045', 'ALT-049', 'ALT-047'], per: 1 },
  { label: 'Pelampung', alat: ['ALT-021'], per: 10 },
];
const ALAT_ANGIN: { label: string; alat: string[]; per: number }[] = [{ label: 'Chainsaw', alat: ['ALT-078', 'ALT-077', 'ALT-079'], per: 2 }];

/** Usulan pra-posisi: kelurahan SIAGA/AWAS dikelompokkan ke posko penanggung jawab wilayahnya. */
export function usulanPraPosisi(kel: StatusKelurahan[], pompa: StatusPompa[]): UsulanPosko[] {
  const kritis = kel.filter((k) => k.tingkat === 'SIAGA' || k.tingkat === 'AWAS');
  const per = new Map<string, UsulanPosko>();
  for (const k of kritis) {
    const urut: ('SELURUH' | 'SEBAGIAN' | 'KOLABORASI')[] = ['SELURUH', 'SEBAGIAN', 'KOLABORASI'];
    const posko = [...POSKO].filter((p) => wilayahPosko(p, k.kode)).sort((a, b) => urut.indexOf(wilayahPosko(a, k.kode)!) - urut.indexOf(wilayahPosko(b, k.kode)!))[0];
    if (!posko) continue;
    const u = per.get(posko.id) ?? { posko, kelurahan: [], pompa: [], personel: 0, personel_perlu: 0, alat: [], tingkat: 'NORMAL' as Tingkat };
    u.kelurahan.push(k);
    u.tingkat = maksTingkat(u.tingkat, k.tingkat);
    per.set(posko.id, u);
  }
  for (const u of per.values()) {
    const kode = new Set(u.kelurahan.map((k) => k.kode));
    u.pompa = pompa.filter((p) => kode.has(p.rp.kelurahan_code) && p.status !== 'NORMAL').sort((a, b) => b.muka - a.muka);
    const awas = u.kelurahan.filter((k) => k.tingkat === 'AWAS').length;
    u.personel_perlu = 2 + awas + Math.ceil((u.kelurahan.length - awas) / 3);
    u.personel = Math.min(u.posko.personel, u.personel_perlu);
    const banjir = u.kelurahan.some((k) => k.banjir !== 'NORMAL' && k.banjir !== 'WASPADA');
    const angin = u.kelurahan.some((k) => k.angin_status === 'SIAGA' || k.angin_status === 'AWAS');
    const daftar = [...(banjir ? ALAT_BANJIR : []), ...(angin ? ALAT_ANGIN : [])];
    u.alat = daftar
      .map((a) => {
        const stok = a.alat.reduce((s, id) => s + stokTersedia(u.posko.id, id), 0);
        const jumlah = a.per * Math.max(1, Math.ceil(awas / 3));
        const gudang = u.posko.id === ID_GUDANG ? 0 : a.alat.reduce((s, id) => s + stokTersedia(ID_GUDANG, id), 0);
        return { label: a.label, jumlah, stok, dari_gudang: Math.min(Math.max(0, jumlah - stok), gudang) };
      });
  }
  return [...per.values()].sort((a, b) => URUT_TINGKAT.indexOf(b.tingkat) - URUT_TINGKAT.indexOf(a.tingkat) || b.kelurahan.length - a.kelurahan.length);
}

export const namaKelurahan = (kode: string) => namaKel.get(kode) ?? kode;
