// Data dasar halaman Analitik. Jalankan: npx vite-node scripts/build_analitik_dasar.ts
//   menit      waktu tiba (menit, termasuk persiapan) dari 10 posko dan satu calon letak per kelurahan ke tiap kelurahan:
//              rata-rata ke CONTOH_ALAMAT alamat nyata yang tersebar di kelurahan itu, mesin rute yang sama dengan
//              Layar 112, pada jam paling padat (pukul 07.00)
//   calon      calon letak posko per kelurahan: jalan terdekat dari titik tengah kegiatan
//   aktivitas  jumlah ruas jalan bernama + tempat per kelurahan (OpenStreetMap), pendekatan kepadatan kegiatan
//   ruas       porsi panjang tiap ruas rawan CC112 per kelurahan
import { readFileSync, writeFileSync } from 'node:fs';
import { kelurahanDariTitik } from '../src/data';
import { CC112, POSKO } from '../src/data/bpbd';
import { bangunGraf, pohonRute, ruteDariPohon, simpulTerdekat } from '../src/lib/rute';
import { pusatKelurahan } from '../src/lib/siaga';

const JAM = 7;
const CONTOH_ALAMAT = 8;
const g = bangunGraf(JSON.parse(readFileSync('src/data/jaringan_jalan.json', 'utf8')));
const kel = [...pusatKelurahan.entries()].map(([kode, t]) => ({ kode, ...t }));
const luas = JSON.parse(readFileSync('src/data/gazetteer_luas.json', 'utf8'));
const alamat = new Map<string, [number, number][]>(kel.map((k) => [k.kode, []]));
for (const e of luas.entri) alamat.get(luas.kelurahan[e[2]])!.push([e[3], e[4]]);

const rata = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const calon = kel.map((k) => {
  const t = alamat.get(k.kode)!;
  const [lat, lng] = t.length ? [rata(t.map((x) => x[0])), rata(t.map((x) => x[1]))] : [k.lat, k.lng];
  const { simpul } = simpulTerdekat(g, lat, lng);
  return [Math.round(g.lat[simpul] * 1e5) / 1e5, Math.round(g.lng[simpul] * 1e5) / 1e5] as [number, number];
});
const asal = [...POSKO.map((p) => [p.lat, p.lng] as [number, number]), ...calon];
const menit: number[][] = asal.map(() => []);
for (const [j, k] of kel.entries()) {
  // alamat diurutkan dari utara ke selatan lalu diambil merata, jadi hasilnya sama setiap kali dijalankan
  const t = alamat.get(k.kode)!.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  const n = Math.min(CONTOH_ALAMAT, t.length);
  const contoh = n ? Array.from({ length: n }, (_, i) => t[Math.floor(((i + 0.5) * t.length) / n)]) : [[k.lat, k.lng] as [number, number]];
  const total = asal.map(() => 0);
  for (const [lat, lng] of contoh) {
    const pohon = pohonRute(g, lat, lng, 'TERCEPAT', JAM);
    for (const [i, a] of asal.entries()) {
      const r = ruteDariPohon(g, pohon, a[0], a[1]);
      if (!r) throw new Error(`Tidak ada rute ke ${k.kode} (${lat}, ${lng})`);
      total[i] += r.menit;
    }
  }
  for (let i = 0; i < asal.length; i++) menit[i][j] = Math.round((total[i] / contoh.length) * 10) / 10;
}
const aktivitas: Record<string, number> = Object.fromEntries(kel.map((k) => [k.kode, 0]));
for (const e of luas.entri) aktivitas[luas.kelurahan[e[2]]]++;

const ruas: Record<string, Record<string, number>> = Object.fromEntries(Object.keys(CC112.ruas_rawan).map((n) => [n, {}]));
for (let e = 0; e < g.m; e++) {
  const n = g.rawan[e];
  if (!ruas[n]) continue;
  const kode = kelurahanDariTitik((g.lat[g.ea[e]] + g.lat[g.eb[e]]) / 2, (g.lng[g.ea[e]] + g.lng[g.eb[e]]) / 2)?.kelurahan_code;
  if (kode) ruas[n][kode] = (ruas[n][kode] ?? 0) + g.panjang[e];
}
for (const n of Object.keys(ruas)) {
  const total = Object.values(ruas[n]).reduce((a, b) => a + b, 0);
  for (const k of Object.keys(ruas[n])) ruas[n][k] = Math.round((ruas[n][k] / total) * 1000) / 1000;
}
writeFileSync('src/data/analitik_dasar.json', JSON.stringify({ jam: JAM, label_data: 'ASUMSI', posko: POSKO.map((p) => p.id), kelurahan: kel.map((k) => k.kode), calon, menit, aktivitas, ruas }));
console.log('selesai', kel.length, 'kelurahan; ruas:', Object.fromEntries(Object.entries(ruas).map(([n, r]) => [n, Object.keys(r).length])));
