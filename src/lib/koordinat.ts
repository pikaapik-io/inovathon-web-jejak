// Membaca titik koordinat yang dikirim pelapor, dalam bentuk apa pun yang biasa ditempel ke chat:
//   - angka desimal          "-7.2575, 112.7521" · "-7,2575 112,7521" · "lat -7.25 lng 112.75"
//   - derajat-menit-detik    7°15'27.0"S 112°45'07.6"E · 7°15'27" LS 112°45'7" BT
//   - tautan peta            maps.google.com/?q=-7.25,112.75 · google.com/maps/@-7.25,112.75,17z
//                            google.com/maps/place/.../data=!3d-7.25!4d112.75 · openstreetmap.org/?mlat=..&mlon=..
//                            openstreetmap.org/#map=17/-7.25/112.75 · geo:-7.25,112.75
//   - plus code Google       "P6V2+4X Surabaya" (pendek, dipulihkan terhadap pusat kota) · "6P4JP6V2+4X"
// Tautan pendek (maps.app.goo.gl, goo.gl/maps) tidak memuat angka koordinat dan tidak dibuka dari sini
// (perlu menghubungi server Google); operator diminta menyalin koordinatnya.

import { PARAMS } from '../config/params';

export type AsalKoordinat = 'ANGKA' | 'DMS' | 'TAUTAN' | 'PLUS_CODE';

export interface BacaanKoordinat {
  lat: number;
  lng: number;
  asal: AsalKoordinat;
  /** potongan teks yang dibaca */
  cuplikan: string;
}

export type HasilBaca = { titik: BacaanKoordinat } | { galat: string; cuplikan?: string } | null;

export const NAMA_ASAL: Record<AsalKoordinat, string> = {
  ANGKA: 'angka koordinat',
  DMS: 'koordinat derajat-menit-detik',
  TAUTAN: 'tautan peta',
  PLUS_CODE: 'plus code',
};

const ANGKA = String.raw`[-+−]?\d{1,3}(?:[.,]\d+)?`;
const sah = (lat: number, lng: number) => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
const angka = (s: string) => Number(s.replace('−', '-').replace(',', '.'));

/** Pola tautan, dicoba berurutan (yang paling pasti lebih dulu). */
const POLA_TAUTAN: RegExp[] = [
  /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/, // titik tempat di tautan /maps/place/
  /[?&](?:q|query|ll|sll|daddr|destination|center)=(?:loc:)?(-?\d+\.\d+)(?:,|%2C)\s*(-?\d+\.\d+)/i,
  /@(-?\d+\.\d+),(-?\d+\.\d+)/,
  /[?&]mlat=(-?\d+\.\d+)&(?:amp;)?mlon=(-?\d+\.\d+)/i,
  /#map=\d+(?:\.\d+)?\/(-?\d+\.\d+)\/(-?\d+\.\d+)/,
  /\bgeo:(-?\d+\.\d+),(-?\d+\.\d+)/i,
];

const TAUTAN_PENDEK = /\b(?:https?:\/\/)?(?:maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/kgs)\/\S+/i;

// ------------------------------------------------------------------ derajat-menit-detik
const POLA_DMS = new RegExp(
  String.raw`(\d{1,3})\s*[°º]\s*(?:(\d{1,2}(?:[.,]\d+)?)\s*['’′]\s*)?(?:(\d{1,2}(?:[.,]\d+)?)\s*(?:["”″]|'')\s*)?(LU|LS|N|S|U)\b` +
    String.raw`[\s,;]*` +
    String.raw`(\d{1,3})\s*[°º]\s*(?:(\d{1,2}(?:[.,]\d+)?)\s*['’′]\s*)?(?:(\d{1,2}(?:[.,]\d+)?)\s*(?:["”″]|'')\s*)?(BT|BB|E|W|T|B)\b`,
  'i',
);

function dariDMS(d: string, m?: string, s?: string) {
  return angka(d) + (m ? angka(m) / 60 : 0) + (s ? angka(s) / 3600 : 0);
}

// ------------------------------------------------------------------ plus code (Open Location Code)
const ABJAD_OLC = '23456789CFGHJMPQRVWX';
// Kode pendek wajib ≥ 4 digit sebelum "+" dan ≥ 2 sesudahnya, serta memuat huruf (mencegah "no 22+" atau "2345+67").
const POLA_OLC = /(?:^|[^0-9A-Z])((?=[0-9A-Z]*[CFGHJMPQRVWX])[23456789CFGHJMPQRVWX0]{4,8}\+[23456789CFGHJMPQRVWX]{2,7})(?![0-9A-Z+])/i;

/** Pusat area plus code lengkap (≥ 8 digit sebelum "+"). */
export function dekodePlusCode(kode: string): { lat: number; lng: number } | null {
  const k = kode.toUpperCase().replace('+', '').replace(/0+$/, '');
  if (k.length < 2 || k.length % 2 === 1 && k.length < 11) return null;
  let lat = -90;
  let lng = -180;
  let resLat = 20;
  let resLng = 20;
  const pasang = Math.min(k.length, 10);
  for (let i = 0; i < pasang; i += 2) {
    const a = ABJAD_OLC.indexOf(k[i]);
    const b = ABJAD_OLC.indexOf(k[i + 1]);
    if (a < 0 || b < 0) return null;
    lat += a * resLat;
    lng += b * resLng;
    if (i + 2 < pasang) {
      resLat /= 20;
      resLng /= 20;
    }
  }
  for (let i = 10; i < k.length; i++) {
    const c = ABJAD_OLC.indexOf(k[i]);
    if (c < 0) return null;
    resLat /= 5;
    resLng /= 4;
    lat += Math.floor(c / 4) * resLat;
    lng += (c % 4) * resLng;
  }
  return { lat: lat + resLat / 2, lng: lng + resLng / 2 };
}

/** Plus code lengkap untuk titik (dipakai untuk memulihkan kode pendek dan untuk uji). */
export function enkodePlusCode(lat: number, lng: number, panjang = 10): string {
  let la = Math.min(Math.max(lat, -90), 90 - 1e-10) + 90;
  let lo = (((lng + 180) % 360) + 360) % 360;
  let kode = '';
  let res = 20;
  for (let i = 0; i < Math.min(panjang, 10); i += 2) {
    const a = Math.floor(la / res);
    const b = Math.floor(lo / res);
    kode += ABJAD_OLC[a] + ABJAD_OLC[b];
    la -= a * res;
    lo -= b * res;
    res /= 20;
    if (kode.length === 8) kode += '+';
  }
  let rl = res * 20;
  let rg = res * 20;
  for (let i = 10; i < panjang; i++) {
    rl /= 5;
    rg /= 4;
    const r = Math.min(4, Math.floor(la / rl));
    const c = Math.min(3, Math.floor(lo / rg));
    kode += ABJAD_OLC[r * 4 + c];
    la -= r * rl;
    lo -= c * rg;
  }
  return kode;
}

/** Plus code pendek ("P6V2+4X") dipulihkan terhadap titik acuan (pusat Surabaya). */
export function pulihkanPlusCode(kode: string, acuan: { lat: number; lng: number }): { lat: number; lng: number } | null {
  const k = kode.toUpperCase();
  const posisi = k.indexOf('+');
  if (posisi >= 8) return dekodePlusCode(k);
  if (posisi < 4 || posisi % 2 === 1) return null;
  const isi = 8 - posisi;
  const res = 20 ** (2 - isi / 2);
  const awalan = enkodePlusCode(acuan.lat, acuan.lng).slice(0, isi);
  const p = dekodePlusCode(awalan + k);
  if (!p) return null;
  const setengah = res / 2;
  if (acuan.lat + setengah < p.lat && p.lat - res >= -90) p.lat -= res;
  else if (acuan.lat - setengah > p.lat && p.lat + res <= 90) p.lat += res;
  if (acuan.lng + setengah < p.lng) p.lng -= res;
  else if (acuan.lng - setengah > p.lng) p.lng += res;
  return p;
}

// ------------------------------------------------------------------ pembaca utama
/**
 * Cari koordinat di teks bebas. null = tidak ada koordinat sama sekali (lanjut ke penerjemah nama tempat).
 * { galat } = ada sesuatu yang mirip koordinat/tautan tetapi tidak bisa dipakai (pesan untuk operator).
 */
export function bacaKoordinat(teks: string): HasilBaca {
  const t = teks.trim();
  if (!t) return null;

  for (const pola of POLA_TAUTAN) {
    const m = t.match(pola);
    if (m && sah(angka(m[1]), angka(m[2]))) return { titik: { lat: angka(m[1]), lng: angka(m[2]), asal: 'TAUTAN', cuplikan: m[0] } };
  }
  const pendek = t.match(TAUTAN_PENDEK);
  if (pendek) {
    return {
      galat: 'Tautan pendek Google Maps tidak memuat angka koordinat. Buka tautannya, lalu salin angka koordinat (mis. -7.2575, 112.7521) atau plus code-nya ke sini.',
      cuplikan: pendek[0],
    };
  }

  const dms = t.match(POLA_DMS);
  if (dms) {
    const [, d1, m1, s1, h1, d2, m2, s2, h2] = dms;
    const lat = dariDMS(d1, m1, s1) * (/^(LS|S)$/i.test(h1) ? -1 : 1);
    const lng = dariDMS(d2, m2, s2) * (/^(BB|W|B)$/i.test(h2) ? -1 : 1);
    if (sah(lat, lng)) return { titik: { lat, lng, asal: 'DMS', cuplikan: dms[0] } };
  }

  // Desimal: dua angka berdesimal berdampingan. Pemisah desimal titik ("-7.25, 112.75") atau
  // koma bila kedua angka dipisah spasi/titik koma ("-7,25 112,75").
  const desimal =
    t.match(new RegExp(String.raw`(?:^|[^\d.,])([-+−]?\d{1,3}\.\d{3,})\s*[,;\s]\s*(?:lng|lon|bujur)?\s*[:=]?\s*([-+−]?\d{1,3}\.\d{3,})(?![\d.])`, 'i')) ??
    t.match(new RegExp(String.raw`(?:^|[^\d.,])([-+−]?\d{1,3},\d{3,})\s*[;\s]\s*([-+−]?\d{1,3},\d{3,})(?![\d,])`, 'i'));
  if (desimal) {
    let a = angka(desimal[1]);
    let b = angka(desimal[2]);
    // Lintang Surabaya ±7, bujur ±112. Urutan terbalik ("112.75, -7.25") ditukar; lintang tanpa tanda minus
    // ("7.25 LS" ditulis "7.25") dianggap selatan bila bujurnya Indonesia.
    if (Math.abs(a) > 90 && Math.abs(b) <= 90) [a, b] = [b, a];
    const ditulisLU = new RegExp(String.raw`${desimal[1].replace(/[.+]/g, '\\$&')}\s*(?:°\s*)?(LU|N)\b`, 'i').test(t);
    if (a > 0 && a < 12 && b > 94 && b < 142 && !ditulisLU) a = -a;
    if (sah(a, b)) return { titik: { lat: a, lng: b, asal: 'ANGKA', cuplikan: desimal[0].trim() } };
  }

  const olc = t.match(POLA_OLC);
  if (olc) {
    const p = pulihkanPlusCode(olc[1], { lat: PARAMS.MAP_CENTER[0], lng: PARAMS.MAP_CENTER[1] });
    if (p && sah(p.lat, p.lng)) return { titik: { lat: p.lat, lng: p.lng, asal: 'PLUS_CODE', cuplikan: olc[1].toUpperCase() } };
  }

  // Ada angka berpola koordinat tetapi tidak lengkap / tidak sah.
  if (new RegExp(String.raw`${ANGKA}\s*[,;]\s*${ANGKA}`).test(t) && /\d[.,]\d{3,}/.test(t) && /(lat|lng|lon|koordinat|°)/i.test(t)) {
    return { galat: 'Ada angka koordinat tetapi tidak terbaca utuh. Tulis sebagai "lintang, bujur", mis. -7.2575, 112.7521.' };
  }
  return null;
}

/** Cetak koordinat rapi untuk tampilan dan salinan. */
export function formatKoordinat(lat: number, lng: number): string {
  return `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
}
