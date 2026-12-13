// Telepon simulasi untuk latihan dan demo: siapa yang menelepon, dari mana, kejadian apa, dan jawaban
// penelepon atas tiap pertanyaan operator. BUKAN data asli: nama dan nomor dibuat acak, lokasi diambil
// dari daftar tempat Surabaya (gazetteer). Jenis kejadian diundi mengikuti sebaran kejadian CC112
// Jan–Nov 2026 (AKTUAL) sehingga terasa seperti hari biasa: darurat medis dan kecelakaan paling banyak.

import type { Skala } from '../config/kebutuhan';
import { kelurahanDariTitik } from '../data';
import type { EntriGazetteer, HasilGeocode } from '../types';
import { selH3 } from './geo';
import { KELOMPOK, nilaiTriase, type KelompokJenis, type Pilihan } from './triase';
import { tanggalKunci } from './waktu';

/** Sebaran jenis dari paparan CC112 2026 (dipetakan ke kelompok pertanyaan). */
export const SEBARAN_CC112: [KelompokJenis, number][] = [
  ['DARURAT_MEDIS', 13934],
  ['KECELAKAAN', 8582],
  ['KEBAKARAN', 465], // hunian, bangunan, kendaraan, kompor, kabel, elektronik
  ['KEBAKARAN_LAHAN', 438], // lahan kosong + tumpukan sampah
  ['POHON_TUMBANG', 402], // angin kencang + pohon tumbang
  ['BANJIR', 186], // genangan
  ['RUMAH_RUSAK', 115],
];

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

export function undi<T>(daftar: [T, number][], r: number): T {
  const total = daftar.reduce((a, [, w]) => a + w, 0);
  let x = r * total;
  for (const [v, w] of daftar) {
    if ((x -= w) < 0) return v;
  }
  return daftar[daftar.length - 1][0];
}

const pad = (n: number, w: number) => String(n).padStart(w, '0');

/** Nomor tiket CC112 (CONTOH): 112-YYYYMMDD-NNNN, urut per hari. */
export function nomorTiket(waktu: number, ada: Iterable<string>): string {
  const awal = `112-${tanggalKunci(waktu)}-`;
  let maks = 0;
  for (const id of ada) if (id.startsWith(awal)) maks = Math.max(maks, Number(id.slice(awal.length)) || 0);
  return awal + pad(maks + 1, 4);
}

/** Lokasi dari titik (koordinat) beserta kelurahan dan kecamatannya. Null bila di luar Surabaya. */
export function lokasiDariTitik(lat: number, lng: number, cocok: string): HasilGeocode | null {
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
    metode: 'KLIK_PETA',
  };
}

/** Samarkan nomor telepon: 0812-****-4821. */
export const samarkanNomor = (n: string) => n.replace(/^(\d{4})-?(\d{4})-?(\d{3,4})$/, '$1-****-$3');

const NAMA_DEPAN = ['Budi', 'Siti', 'Agus', 'Rina', 'Hadi', 'Wati', 'Joko', 'Lina', 'Eko', 'Dewi', 'Arif', 'Yuni', 'Rudi', 'Tutik', 'Bayu', 'Ani'];
const SAPAAN: Record<string, 'Pak' | 'Bu'> = {
  Budi: 'Pak', Siti: 'Bu', Agus: 'Pak', Rina: 'Bu', Hadi: 'Pak', Wati: 'Bu', Joko: 'Pak', Lina: 'Bu',
  Eko: 'Pak', Dewi: 'Bu', Arif: 'Pak', Yuni: 'Bu', Rudi: 'Pak', Tutik: 'Bu', Bayu: 'Pak', Ani: 'Bu',
};
const AWALAN = ['depan', 'dekat', 'samping', 'seberang', 'belakang'];

/**
 * Kalimat pembuka penelepon. Sengaja umum: rincian (sadar/tidak, apa yang terbakar, kendaraan apa)
 * hanya muncul lewat jawaban yang diundi, agar pembuka tidak bertentangan dengan jawaban.
 */
const PEMBUKA: Record<KelompokJenis, string[]> = {
  BANJIR: ['Halo, tolong, di sini banjir', 'Pak, ada banjir di kampung saya', 'Tolong, daerah saya kebanjiran'],
  KEBAKARAN: ['Tolong! Ada kebakaran', 'Halo, ada kebakaran dekat rumah saya', 'Pak, tolong, ada api'],
  KEBAKARAN_LAHAN: ['Halo, ada kebakaran lahan', 'Pak, ada api di lahan dekat kampung', 'Tolong, ada yang terbakar di lahan'],
  POHON_TUMBANG: ['Halo, ada pohon tumbang', 'Pak, ada pohon roboh', 'Tolong, ada pohon tumbang kena angin'],
  RUMAH_RUSAK: ['Halo, ada rumah rusak', 'Pak, ada bangunan roboh', 'Tolong, rumah tetangga saya rusak'],
  KECELAKAAN: ['Halo, ada kecelakaan', 'Tolong, ada tabrakan', 'Pak, ada kecelakaan di jalan'],
  DARURAT_MEDIS: ['Tolong, ada orang sakit', 'Halo, tolong, keluarga saya butuh bantuan', 'Pak, tolong, butuh ambulans'],
};

/** Kalimat tambahan penelepon saat ditanya "apa yang terjadi" (netral, tidak mendahului jawaban triase). */
const KATA_KEJADIAN: Record<KelompokJenis, string> = {
  BANJIR: 'Airnya masuk ke kampung.',
  KEBAKARAN: 'Asapnya kelihatan dari jalan.',
  KEBAKARAN_LAHAN: 'Asapnya kelihatan dari sini.',
  POHON_TUMBANG: 'Tadi anginnya kencang.',
  RUMAH_RUSAK: 'Kejadiannya barusan.',
  KECELAKAAN: 'Kejadiannya di jalan raya.',
  DARURAT_MEDIS: 'Tolong kirim bantuan cepat.',
};

export interface Ucapan {
  /** kalimat pembuka penelepon */
  pembuka: string;
  /** jawaban atas pertanyaan lokasi */
  lokasi: string;
  /** jawaban atas "apa yang terjadi" */
  kejadian: string;
  /** jawaban per pertanyaan triase: id pertanyaan → kalimat */
  jawaban: Record<string, string>;
}

export interface PanggilanContoh {
  telepon: string;
  nama: string;
  sapaan: 'Pak' | 'Bu';
  kelompok: KelompokJenis;
  /** tingkat yang dituju saat mengundi jawaban (hasil hitung bisa berbeda) */
  target: Skala;
  tempat: EntriGazetteer;
  lat: number;
  lng: number;
  /** jawaban penelepon: id pertanyaan → id pilihan */
  jawaban: Record<string, string>;
  ucapan: Ucapan;
  label_data: 'CONTOH';
}

/** Kalimat penelepon untuk satu pilihan jawaban. */
export function ucapanPilihan(p: Pilihan, acak: Acak): string {
  const teks = p.label.replace(/^Ya, /, '').replace(/ \/ /g, ', ');
  const akhir = p.nyawa || p.poin >= 4 ? '!' : '.';
  const ekor = acak() < 0.5 ? (acak() < 0.5 ? ', Pak' : ', Bu') : '';
  const awal = p.id === 'tidak' || p.id === 'tidak_tahu' ? '' : acak() < 0.3 ? 'Iya, ' : '';
  const kalimat = `${awal}${awal ? teks.charAt(0).toLowerCase() + teks.slice(1) : teks}${ekor}${akhir}`;
  return kalimat;
}

const URUT_SKALA: Skala[] = ['RINGAN', 'SEDANG', 'BESAR'];

/** Undi satu telepon simulasi. `tempat` = gazetteer (jalan dan tempat bernama). */
export function buatPanggilanContoh(tempat: EntriGazetteer[], acak: Acak = Math.random, opsi: { kelompok?: KelompokJenis; target?: Skala } = {}): PanggilanContoh | null {
  const calon = tempat.filter((e) => e.jenis === 'JALAN' || e.jenis === 'LANDMARK');
  for (let coba = 0; coba < 12; coba++) {
    const e = calon[Math.floor(acak() * calon.length)];
    if (!e) return null;
    const lat = e.lat + (acak() - 0.5) * 0.0008;
    const lng = e.lng + (acak() - 0.5) * 0.0008;
    if (!kelurahanDariTitik(lat, lng)) continue;

    const kelompok = opsi.kelompok ?? undi(SEBARAN_CC112, acak());
    const target: Skala = opsi.target ?? undi<Skala>([['RINGAN', 55], ['SEDANG', 33], ['BESAR', 12]], acak());
    const t = URUT_SKALA.indexOf(target);
    const info = KELOMPOK[kelompok];

    // Undi jawaban: tingkat ringan condong ke pilihan awal, tingkat besar ke pilihan akhir.
    // Diulang beberapa kali agar hasil hitungnya sama dengan tingkat yang dituju (sebaran tetap 55/33/12).
    let jawaban: Record<string, string> = {};
    let kalimat: Record<string, string> = {};
    for (let ulang = 0; ulang < 10; ulang++) {
      jawaban = {};
      kalimat = {};
      for (const q of info.pertanyaan) {
        const n = q.pilihan.length;
        const tengah = (t / 2) * (n - 1);
        const geser = (acak() - 0.5) * (ulang < 5 ? 1.4 : 0.6);
        const i = Math.max(0, Math.min(n - 1, Math.round(tengah + geser)));
        const p = q.pilihan[i];
        jawaban[q.id] = p.id;
        kalimat[q.id] = ucapanPilihan(p, acak);
      }
      if (nilaiTriase(kelompok, jawaban).skala === target) break;
    }

    const depan = NAMA_DEPAN[Math.floor(acak() * NAMA_DEPAN.length)];
    const nomor = `08${1 + Math.floor(acak() * 8)}${Math.floor(acak() * 10)}-${pad(Math.floor(acak() * 10000), 4)}-${pad(Math.floor(acak() * 10000), 4)}`;
    const alamat = e.jenis === 'JALAN' ? `Di ${e.nama}, Kelurahan ${e.kelurahan_nama}` : `Di ${AWALAN[Math.floor(acak() * AWALAN.length)]} ${e.nama}, ${e.kelurahan_nama}`;
    const pembuka = PEMBUKA[kelompok][Math.floor(acak() * 3)];

    return {
      telepon: nomor,
      nama: depan,
      sapaan: SAPAAN[depan],
      kelompok,
      target,
      tempat: e,
      lat,
      lng,
      jawaban,
      ucapan: {
        pembuka: `${pembuka}!`,
        lokasi: `${alamat}.`,
        kejadian: `${pembuka}. ${KATA_KEJADIAN[kelompok]}`,
        jawaban: kalimat,
      },
      label_data: 'CONTOH',
    };
  }
  return null;
}
