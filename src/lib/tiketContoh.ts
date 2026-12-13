// Tiket contoh yang "masuk" dari dasbor 1 (SIPPHONE / penerima telepon CC112). Bukan data asli.
// Jenis kejadian diundi mengikuti sebaran kejadian CC112 Jan–Nov 2026 (AKTUAL) sehingga antrean
// terasa seperti hari biasa: darurat medis dan kecelakaan paling banyak. Lokasi diambil acak dari
// gazetteer (jalan dan tempat bernama di seluruh Surabaya), alamat ditulis seperti ucapan pelapor.

import type { Skala } from '../config/kebutuhan';
import type { EntriGazetteer, HasilGeocode, JenisKejadian } from '../types';
import { kelurahanDariTitik } from '../data';
import { selH3 } from './geo';
import type { KanalTiket, Tiket } from '../store/useKomando';

/** Sebaran jenis dari paparan CC112 2026 (dipetakan ke jenis JEJAK). Banjir tidak ada di data harian. */
export const SEBARAN_CC112: [JenisKejadian, number][] = [
  ['DARURAT_MEDIS', 13934],
  ['KECELAKAAN', 8582],
  ['KEBAKARAN', 465], // hunian, bangunan, kendaraan, kompor, kabel, elektronik
  ['KEBAKARAN_LAHAN', 438], // lahan kosong + tumpukan sampah
  ['POHON_TUMBANG', 402], // angin kencang + pohon tumbang
  ['GENANGAN', 186],
  ['RUMAH_RUSAK', 115],
];

const DESKRIPSI: Record<JenisKejadian, [string, string, string]> = {
  DARURAT_MEDIS: [
    'Warga lansia sesak napas, keluarga minta ambulans',
    'Dua orang pingsan setelah menghirup asap di gudang',
    'Banyak warga keracunan makanan selepas hajatan',
  ],
  KECELAKAAN: [
    'Kecelakaan tunggal motor, pengendara luka di kepala',
    'Tabrakan motor dan mobil, dua korban luka',
    'Tabrakan beruntun beberapa kendaraan, korban terjepit',
  ],
  KEBAKARAN: [
    'Kompor meledak di dapur rumah, api mulai membesar',
    'Kebakaran rumah, asap tebal terlihat dari jalan',
    'Kebakaran permukiman padat, beberapa rumah terbakar',
  ],
  KEBAKARAN_LAHAN: [
    'Tumpukan sampah terbakar di lahan kosong',
    'Lahan ilalang terbakar, api merambat dekat rumah warga',
    'Kebakaran lahan luas, asap mengganggu jalan',
  ],
  POHON_TUMBANG: [
    'Dahan pohon patah menutup separuh jalan',
    'Pohon tumbang menutup jalan setelah angin kencang',
    'Beberapa pohon tumbang menimpa rumah dan kabel listrik',
  ],
  RUMAH_RUSAK: [
    'Atap rumah lapuk ambruk sebagian',
    'Dinding rumah retak dan miring setelah hujan deras',
    'Beberapa rumah rusak diterjang angin kencang',
  ],
  GENANGAN: [
    'Genangan setinggi mata kaki di depan gang',
    'Genangan 30 cm, motor mogok di jalan',
    'Genangan meluas sampai masuk rumah warga',
  ],
  BANJIR: [
    'Air mulai masuk rumah setinggi 20 cm',
    'Banjir setinggi lutut, warga lansia minta dievakuasi',
    'Banjir setinggi pinggang di beberapa RW, warga terjebak',
  ],
};

const AWALAN = ['Depan', 'Dekat', 'Samping', 'Seberang', 'Belakang', 'Pertigaan', 'Gang dekat'];
const KANAL: [KanalTiket, number][] = [['112', 70], ['TELEPON', 15], ['RIG/HT', 8], ['WHATSAPP', 7]];

export type Acak = () => number;
/** Pembangkit acak berbenih (mulberry32) agar uji bisa diulang. */
export function acakBerbenih(benih: number): Acak {
  let a = benih >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function undi<T>(daftar: [T, number][], r: number): T {
  const total = daftar.reduce((a, [, w]) => a + w, 0);
  let x = r * total;
  for (const [v, w] of daftar) {
    if ((x -= w) < 0) return v;
  }
  return daftar[daftar.length - 1][0];
}

const pad = (n: number, w: number) => String(n).padStart(w, '0');
export function nomorTiket(waktu: number, ada: Iterable<string>): string {
  const d = new Date(waktu + 7 * 3600_000);
  const awal = `SIP-${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1, 2)}${pad(d.getUTCDate(), 2)}-`;
  let maks = 0;
  for (const id of ada) if (id.startsWith(awal)) maks = Math.max(maks, Number(id.slice(awal.length)) || 0);
  return awal + pad(maks + 1, 4);
}

/** Lokasi tiket: koordinat diketik operator SIPPHONE (alur CC112), jadi metode = KOORDINAT. */
export function lokasiTiket(lat: number, lng: number, cocok: string): HasilGeocode | null {
  const kel = kelurahanDariTitik(lat, lng);
  if (!kel) return null;
  return {
    lat,
    lng,
    h3_cell: selH3(lat, lng),
    kelurahan_code: kel.kelurahan_code,
    kelurahan_nama: kel.kelurahan_nama,
    kecamatan_nama: kel.kecamatan_nama,
    cocok_dengan: cocok,
    jenis_cocok: 'MANUAL',
    keyakinan: 1,
    pita: 'TINGGI',
    kandidat: [],
    metode: 'KOORDINAT',
  };
}

export interface OpsiTiket {
  jenis?: JenisKejadian;
  skala?: Skala;
}

export function buatTiketContoh(
  tempat: EntriGazetteer[],
  waktu: number,
  idAda: Iterable<string>,
  acak: Acak = Math.random,
  opsi: OpsiTiket = {},
): Tiket | null {
  const kandidat = tempat.filter((e) => e.jenis === 'JALAN' || e.jenis === 'LANDMARK');
  for (let coba = 0; coba < 12; coba++) {
    const e = kandidat[Math.floor(acak() * kandidat.length)];
    if (!e) return null;
    // geser ±60 m agar tidak selalu tepat di titik gazetteer
    const lat = e.lat + (acak() - 0.5) * 0.0011;
    const lng = e.lng + (acak() - 0.5) * 0.0011;
    const lokasi = lokasiTiket(lat, lng, e.nama);
    if (!lokasi) continue;
    const jenis = opsi.jenis ?? undi(SEBARAN_CC112, acak());
    const skala: Skala = opsi.skala ?? undi<Skala>([['RINGAN', 66], ['SEDANG', 27], ['BESAR', 7]], acak());
    const iSkala = skala === 'RINGAN' ? 0 : skala === 'SEDANG' ? 1 : 2;
    const teks = e.jenis === 'JALAN' ? `${e.nama}, ${lokasi.kelurahan_nama}` : `${AWALAN[Math.floor(acak() * AWALAN.length)]} ${e.nama}, ${lokasi.kelurahan_nama}`;
    return {
      id: nomorTiket(waktu, idAda),
      waktu,
      kanal: undi(KANAL, acak()),
      jenis,
      skala,
      teks_alamat: teks,
      deskripsi: DESKRIPSI[jenis][iSkala],
      lokasi,
      status: 'BARU',
      label_data: 'CONTOH',
    };
  }
  return null;
}
