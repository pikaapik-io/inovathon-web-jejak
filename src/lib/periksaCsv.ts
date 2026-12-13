// Pemeriksa berkas CSV kejadian. Semua dihitung di browser; isi berkas tidak dikirim atau disimpan.
// Yang dihitung: porsi sel kosong per kolom dan baris cacat (kolom wajib kosong, tanggal tidak sah,
// kode wilayah tidak dikenal, koordinat di luar kota, baris ganda, jumlah kolom tidak cocok).

import { dalamKota, WILAYAH } from '../data';

/** Pengurai CSV kecil: pemisah , ; atau tab, tanda kutip ganda, baris baru di dalam kutip, BOM. */
export function uraiCsv(teks: string): { pemisah: string; baris: string[][] } {
  const t = teks.replace(/^﻿/, '');
  // pemisah = yang paling sering muncul di baris pertama (di luar kutip)
  const kepala = t.split(/\r?\n/, 1)[0].replace(/"[^"]*"/g, '');
  const pemisah = [',', ';', '\t'].map((p) => [p, kepala.split(p).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const baris: string[][] = [];
  let sel = '';
  let kini: string[] = [];
  let kutip = false;
  const tutupBaris = () => {
    kini.push(sel);
    sel = '';
    if (kini.length > 1 || kini[0].trim()) baris.push(kini);
    kini = [];
  };
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (kutip) {
      if (c !== '"') sel += c;
      else if (t[i + 1] === '"') {
        sel += '"';
        i++;
      } else kutip = false;
    } else if (c === '"' && !sel.trim()) {
      sel = '';
      kutip = true;
    } else if (c === pemisah) {
      kini.push(sel);
      sel = '';
    } else if (c === '\n') tutupBaris();
    else if (c !== '\r') sel += c;
  }
  if (sel || kini.length) tutupBaris();
  return { pemisah, baris };
}

const KOSONG = new Set(['', '-', '--', 'n/a', 'na', 'null', 'nan', 'none', '#n/a', 'kosong']);
export const selKosong = (s: string | undefined) => KOSONG.has((s ?? '').trim().toLowerCase());

const BULAN = ['jan', 'feb', 'mar', 'apr', 'mei', 'jun', 'jul', 'agu', 'sep', 'okt', 'nov', 'des'];
const BULAN_LAIN: Record<string, number> = { may: 4, aug: 7, oct: 9, dec: 11, agt: 7, ags: 7, nop: 10 };

/** Baca tanggal yang umum dipakai: 2026-12-13, 13/12/2026, 13-12-26, 13 Desember 2026. null bila tidak sah. */
export function bacaTanggal(s: string): Date | null {
  const t = s.trim().toLowerCase();
  let y = 0, b = 0, h = 0;
  let m = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[t\s].*)?$/);
  if (m) [y, b, h] = [+m[1], +m[2], +m[3]];
  else if ((m = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})(?:[\s,].*)?$/))) [h, b, y] = [+m[1], +m[2], +m[3]];
  else if ((m = t.match(/^(?:[a-z']+,?\s+)?(\d{1,2})[\s-]+([a-z]+)\.?[\s-]+(\d{4})(?:[\s,].*)?$/))) {
    const k = m[2].slice(0, 3);
    const i = BULAN.indexOf(k) >= 0 ? BULAN.indexOf(k) : BULAN_LAIN[k] ?? -1;
    [h, b, y] = [+m[1], i + 1, +m[3]];
  } else return null;
  if (y < 100) y += 2000;
  const d = new Date(Date.UTC(y, b - 1, h));
  return y >= 1900 && d.getUTCMonth() === b - 1 && d.getUTCDate() === h ? d : null;
}

const digit = (s: string) => s.replace(/\D/g, '');
const KODE_KEL = new Set(WILAYAH.kelurahan.map((k) => digit(k.kode)));
const KODE_KEC = new Set(WILAYAH.kecamatan.map((k) => digit(k.kode)));
const angka = (s: string) => Number(s.trim().replace(',', '.'));

export interface KolomPeriksa {
  nama: string;
  peran: 'TANGGAL' | 'KODE_WILAYAH' | 'LAT' | 'LNG' | 'WAJIB' | null;
  kosong: number;
}
export interface HasilPeriksa {
  baris: number;
  sel: number;
  sel_kosong: number;
  baris_cacat: number;
  kolom: KolomPeriksa[];
  temuan: { aturan: string; jumlah: number; contoh: number[] }[];
}

function peranKolom(nama: string): KolomPeriksa['peran'] {
  const n = nama.toLowerCase().trim();
  if (/^(lat|latitude|lintang|y)$|latitude|lintang/.test(n)) return 'LAT';
  if (/^(lng|lon|long|longitude|bujur|x)$|longitude|bujur/.test(n)) return 'LNG';
  if (/kode.*(kel|desa|kec|wil)|^(kel|kec|wil)\w*_?kode|adm4/.test(n)) return 'KODE_WILAYAH';
  if (/tanggal|^tgl|date/.test(n)) return 'TANGGAL';
  if (/jenis|kategori.*(kejadian|bencana)|lokasi|alamat|kelurahan|kecamatan/.test(n)) return 'WAJIB';
  return null;
}

export function periksaCsv(teks: string, sekarang = Date.now()): HasilPeriksa | { galat: string } {
  const { baris: semua } = uraiCsv(teks);
  if (semua.length < 2) return { galat: 'Berkas tidak berisi data. Baris pertama harus judul kolom, baris berikutnya data.' };
  const [kepala, ...data] = semua;
  if (kepala.length < 2) return { galat: 'Hanya ditemukan satu kolom. Pastikan berkas disimpan sebagai CSV dengan pemisah koma atau titik koma.' };
  const kolom: KolomPeriksa[] = kepala.map((n, i) => ({ nama: n.trim() || `Kolom ${i + 1}`, peran: peranKolom(n), kosong: 0 }));
  const iLat = kolom.findIndex((k) => k.peran === 'LAT');
  const iLng = kolom.findIndex((k) => k.peran === 'LNG');
  const temuan = new Map<string, number[]>();
  const cacat = new Set<number>();
  const catat = (aturan: string, i: number) => {
    const d = temuan.get(aturan) ?? [];
    const no = i + 2; // nomor baris seperti di Excel (judul = baris 1)
    if (d[d.length - 1] !== no) d.push(no);
    temuan.set(aturan, d);
    cacat.add(i);
  };
  const dilihat = new Set<string>();
  let kosong = 0;
  data.forEach((b, i) => {
    if (b.length !== kepala.length) catat('Jumlah kolom tidak sama dengan judul', i);
    kolom.forEach((k, j) => {
      const s = b[j];
      if (selKosong(s)) {
        k.kosong++;
        kosong++;
        if (k.peran === 'TANGGAL' || k.peran === 'WAJIB' || k.peran === 'KODE_WILAYAH') catat(`Kolom penting “${k.nama}” kosong`, i);
        return;
      }
      if (k.peran === 'TANGGAL') {
        const d = bacaTanggal(s);
        if (!d) catat(`Tanggal di “${k.nama}” tidak sah`, i);
        else if (d.getTime() > sekarang + 86_400_000) catat(`Tanggal di “${k.nama}” melewati hari ini`, i);
      }
      if (k.peran === 'KODE_WILAYAH') {
        const d = digit(s);
        if (!KODE_KEL.has(d) && !KODE_KEC.has(d)) catat(`Kode wilayah di “${k.nama}” tidak ada di daftar Kemendagri`, i);
      }
    });
    if (iLat >= 0 && iLng >= 0 && !selKosong(b[iLat]) && !selKosong(b[iLng]) && !dalamKota(angka(b[iLat]), angka(b[iLng]))) catat('Titik koordinat di luar Kota Surabaya', i);
    const sidik = JSON.stringify(b.map((x) => x.trim().toLowerCase()));
    if (dilihat.has(sidik)) catat('Baris ganda (isinya sama persis)', i);
    dilihat.add(sidik);
  });
  return {
    baris: data.length,
    sel: data.length * kolom.length,
    sel_kosong: kosong,
    baris_cacat: cacat.size,
    kolom,
    temuan: [...temuan.entries()].map(([aturan, d]) => ({ aturan, jumlah: d.length, contoh: d.slice(0, 5) })).sort((a, b) => b.jumlah - a.jumlah),
  };
}

/** Berkas contoh buatan (bukan data asli) untuk mencoba pemeriksa. */
export const CSV_CONTOH = `tanggal;jenis_kejadian;kelurahan;kode_kelurahan;lat;lng;tinggi_air_cm;petugas
2026-11-02;Genangan;Kertajaya;35.78.08.1004;-7.2834;112.7598;30;Regu A
2026-11-02;Genangan;Kertajaya;35.78.08.1004;-7.2834;112.7598;30;Regu A
31/02/2026;Pohon tumbang;Kedurus;35.78.01.1003;-7.3208;112.7049;;Regu B
2026-11-05;;Wonokromo;35.78.04.1006;-7.3021;112.7376;;
2026-11-07;Banjir;Rungkut Kidul;35.78.99.9999;-7.3265;112.7735;45;Regu C
2026-11-09;Kebakaran;Dukuh Menanggal;35.78.22.1003;-6.2000;106.8166;-;Regu A
2026-11-11;Genangan;Karah;35.78.23.1001;-7.3090;112.7190;20;
2026-11-12;Kecelakaan;Siwalankerto;35.78.02.1005;-7.3403;112.7364;n/a;Regu B
`;
