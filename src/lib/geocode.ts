// M3 Penerjemah Lokasi — teks alamat → titik, sel H3, kelurahan, keyakinan.
//
// Perbedaan dari brief (sudah disetujui, lihat README "Logika penerjemah lokasi"):
// 1. Fuse.js dirancang untuk kueri pendek terhadap teks panjang. Laporan justru kebalikannya
//    (kalimat panjang vs nama tempat pendek), dan Fuse menganggap "jaya" cocok sempurna dengan
//    "kertajaya". Maka kecocokan dihitung per kata (jarak edit, ambang FUSE_THRESHOLD), lalu
//    fuseScore entri = 1 − porsi kata nama tempat yang ditemukan (kata umum berbobot kecil).
// 2. Rumus keyakinan tetap: (1 − fuseScore) × BOBOT_JENIS, ± kelurahan, lalu aturan ambigu:
//    kandidat berjauhan > GEOCODE_BENAR_M dengan keyakinan mirip dikali FAKTOR_AMBIGU.
// 3. Kata "lemah" dalam nama (angka, angka romawi, huruf tunggal: "Dukuh Kupang XXV", "Putat Jaya V A")
//    hanya dihitung bila muncul dekat kata khas nama yang sama, agar "rt 2" tidak menunjuk "Jalan X Gang II".
// 4. Saringan kosakata: hanya entri yang punya kata khas mirip kata laporan yang diperiksa. Hasilnya sama
//    persis dengan memeriksa semua entri (entri tanpa kata khas yang cocok memang selalu ditolak), tetapi
//    cukup cepat untuk ±21 ribu entri gazetteer seluruh kota.

import { PARAMS } from '../config/params';
import { dalamKota, GAZETTEER, kelurahanDariTitik, namaEntri } from '../data';
import type { EntriGazetteer, HasilGeocode, KandidatLokasi, MetodeLokasi, Pita } from '../types';
import { dalamBBOX, jarakM, selH3 } from './geo';
import { formatKoordinat, NAMA_ASAL, type BacaanKoordinat } from './koordinat';
import { ARAH_MATA_ANGIN, KATA_ARAH, KATA_KEJADIAN, KATA_UMUM, miripKata, tokenisasi } from './teks';

interface Varian {
  teks: string;
  token: string[];
  bobot: number[];
  /** angka / angka romawi / huruf tunggal */
  lemah: boolean[];
  /** varian punya kata khas yang bukan kata lemah */
  adaKuat: boolean;
}

const ROMAWI = new Set(
  'i ii iii iv v vi vii viii ix x xi xii xiii xiv xv xvi xvii xviii xix xx xxi xxii xxiii xxiv xxv xxvi xxvii xxviii xxix xxx'.split(' '),
);
const kataLemah = (t: string) => t.length === 1 || /^\d+$/.test(t) || ROMAWI.has(t);
/** Kata lemah dihitung hanya bila berjarak ≤ ini (dalam token) dari kata nama yang sudah cocok. */
const JARAK_KATA_LEMAH = 2;

/**
 * Kemiripan kata nama tempat t dengan kata laporan r. Kata umum di laporan ("jalan", "masjid") hanya boleh
 * cocok persis dengan kata khas nama, tidak lewat salah ketik ("jalan" ≠ "Jagalan", "perumahan" ≠ "Permata").
 */
const mirip = (t: string, r: string) => (t === r ? 1 : KATA_UMUM.has(r) && !KATA_UMUM.has(t) ? 0 : miripKata(t, r));

export interface EntriTerindeks {
  entri: EntriGazetteer;
  varian: Varian[];
}

/** Semua entri yang pernah diindeks, agar pilihan kandidat dari gazetteer mana pun bisa dicari lagi. */
const entriPerId = new Map<string, EntriGazetteer>();

export function indeksGazetteer(daftar: EntriGazetteer[]): EntriTerindeks[] {
  return daftar.map((entri) => {
    entriPerId.set(entri.id, entri);
    return {
      entri,
      varian: [entri.nama, ...(entri.alias ?? [])]
        .map((teks) => {
          const token = tokenisasi(teks);
          const bobot = token.map((t) => (KATA_UMUM.has(t) ? PARAMS.BOBOT_KATA_UMUM : 1));
          const lemah = token.map(kataLemah);
          return { teks, token, bobot, lemah, adaKuat: token.some((_, i) => bobot[i] === 1 && !lemah[i]) };
        })
        .filter((v) => v.token.length > 0),
    };
  });
}

const INDEKS_BAWAAN = indeksGazetteer(GAZETTEER);

// ------------------------------------------------------------------ saringan kosakata
interface Saringan {
  perKata: Map<string, number[]>; // kata khas → nomor entri
  perHuruf: Map<string, string[]>; // huruf pertama → kata khas ≥ 5 huruf (untuk salah ketik)
  selalu: number[]; // entri yang punya varian tanpa kata khas: selalu diperiksa
}
const cacheSaringan = new WeakMap<EntriTerindeks[], Saringan>();

function saringanUntuk(indeks: EntriTerindeks[]): Saringan {
  const ada = cacheSaringan.get(indeks);
  if (ada) return ada;
  const perKata = new Map<string, number[]>();
  const selalu: number[] = [];
  indeks.forEach(({ varian }, n) => {
    if (varian.some((v) => !v.adaKuat)) {
      selalu.push(n);
      return;
    }
    const kata = new Set(varian.flatMap((v) => v.token.filter((_, i) => v.bobot[i] === 1 && !v.lemah[i])));
    for (const t of kata) {
      const d = perKata.get(t);
      if (d) d.push(n);
      else perKata.set(t, [n]);
    }
  });
  const perHuruf = new Map<string, string[]>();
  for (const t of perKata.keys()) {
    if (t.length < 5) continue;
    const d = perHuruf.get(t[0]);
    if (d) d.push(t);
    else perHuruf.set(t[0], [t]);
  }
  const s = { perKata, perHuruf, selalu };
  cacheSaringan.set(indeks, s);
  return s;
}

function entriCalon(indeks: EntriTerindeks[], tokenBukti: string[]): number[] {
  const s = saringanUntuk(indeks);
  const calon = new Set<number>(s.selalu);
  const tambah = (t: string) => s.perKata.get(t)?.forEach((n) => calon.add(n));
  for (const r of new Set(tokenBukti)) {
    if (!r) continue;
    tambah(r);
    if (r.length < 5 || KATA_UMUM.has(r)) continue;
    for (const t of s.perHuruf.get(r[0]) ?? []) {
      if (t === r || Math.abs(t.length - r.length) > PARAMS.FUSE_THRESHOLD * Math.max(t.length, r.length)) continue;
      if (miripKata(t, r) > 0) tambah(t);
    }
  }
  return [...calon].sort((a, b) => a - b);
}

interface KataCocok {
  idx: number; // indeks token laporan
  sim: number; // kemiripan 0..1
}

interface Cocok {
  skor: number; // 0..1, porsi berbobot kata nama tempat yang ditemukan di laporan
  spesifik: KataCocok[]; // token laporan yang cocok dengan kata spesifik (bukan kata umum)
  /** kata khas nama muncul di laporan dengan urutan sama dan berdekatan (jarak ≤ 2 token) */
  urut: boolean;
}

function cocokkanVarian(v: Varian, tokenLaporan: string[]): Cocok | null {
  let total = 0;
  let cocok = 0;
  const spesifik: KataCocok[] = [];
  const jangkar: number[] = []; // posisi kata nama (bukan kata lemah) yang cocok
  const posisiKhas: number[] = []; // posisi di laporan untuk kata khas, dalam urutan nama
  const periksa = (i: number, boleh: (j: number) => boolean) => {
    let terbaik = 0;
    let idx = -1;
    tokenLaporan.forEach((r, j) => {
      if (!boleh(j)) return;
      const s = mirip(v.token[i], r);
      if (s > terbaik) {
        terbaik = s;
        idx = j;
      }
    });
    if (terbaik > 0) {
      cocok += v.bobot[i] * terbaik;
      if (v.bobot[i] === 1) spesifik.push({ idx, sim: terbaik });
      // Jangkar kata lemah: kata khas; bila nama tidak punya kata khas ("SMP Negeri 12"), kata umumnya.
      if (!v.lemah[i] && (v.bobot[i] === 1 || !v.adaKuat)) jangkar.push(idx);
      if (!v.lemah[i] && v.bobot[i] === 1) posisiKhas.push(idx);
    }
  };
  v.token.forEach((_, i) => {
    total += v.bobot[i];
    if (!v.lemah[i]) periksa(i, () => true);
  });
  // Kata lemah ("ii", "25", "a") hanya sah di dekat kata nama yang sudah cocok: "rt 2" ≠ "Gang II".
  v.token.forEach((_, i) => {
    if (v.lemah[i]) periksa(i, (j) => jangkar.some((p) => Math.abs(p - j) <= JARAK_KATA_LEMAH));
  });
  const adaKataSpesifik = v.bobot.some((b) => b === 1);
  // Kata umum saja ("masjid", "pasar") tidak cukup untuk menunjuk satu tempat.
  if (adaKataSpesifik ? spesifik.length === 0 : cocok < total - 1e-9) return null;
  const urut = posisiKhas.every((p, k) => k === 0 || (p > posisiKhas[k - 1] && p - posisiKhas[k - 1] <= 2));
  return { skor: cocok / total, spesifik, urut };
}

interface KandidatInternal {
  entri: EntriGazetteer;
  fuseScore: number;
  keyakinan: number;
  spesifik: KataCocok[];
  ambigu: boolean;
}

export interface AnalisisGeocode {
  teks: string;
  token: string[];
  kata_arah: string[];
  kandidat: KandidatLokasi[];
  keyakinan: number;
  pita: Pita;
  ambigu: boolean;
  catatan: string[];
  /** Terisi otomatis hanya untuk pita TINGGI; pita lain menunggu keputusan operator. */
  hasil: HasilGeocode | null;
  /** tambahan: dari mana lokasi ditemukan (lihat geocodeBerlapis) */
  lapis?: 'KURASI' | 'SELURUH_KOTA' | 'KOORDINAT';
}

const bulat2 = (x: number) => Math.round(x * 100) / 100;

export function pitaDari(keyakinan: number): Pita {
  if (keyakinan >= PARAMS.PITA.TINGGI) return 'TINGGI';
  if (keyakinan >= PARAMS.PITA.SEDANG) return 'SEDANG';
  return 'RENDAH';
}

export function geocode(teks: string, indeks: EntriTerindeks[] = INDEKS_BAWAAN): AnalisisGeocode {
  const token = tokenisasi(teks);
  const catatan: string[] = [];
  // Kata arah (brief langkah 2) dan kosakata kejadian tidak dipakai sebagai bukti lokasi; diganti string
  // kosong agar indeks token tetap sejajar. Arah mata angin sesudah nama tempat adalah bagian nama.
  const bagianNama = (i: number) => {
    const sebelum = token[i - 1];
    return ARAH_MATA_ANGIN.has(token[i]) && !!sebelum && !KATA_ARAH.has(sebelum) && !KATA_KEJADIAN.has(sebelum) && !KATA_UMUM.has(sebelum);
  };
  const tokenBukti = token.map((t, i) => (KATA_KEJADIAN.has(t) || (KATA_ARAH.has(t) && !bagianNama(i)) ? '' : t));
  const kata_arah = [...new Set(token.filter((t, i) => KATA_ARAH.has(t) && tokenBukti[i] === ''))];

  // 1. Cari kandidat di semua lapis (landmark, jalan, kelurahan) sekaligus; bobot jenis membedakan lapisnya.
  const kandidat: KandidatInternal[] = [];
  const parsial: { entri: EntriGazetteer; spesifik: KataCocok[] }[] = [];
  for (const n of entriCalon(indeks, tokenBukti)) {
    const { entri, varian } = indeks[n];
    if (!dalamBBOX(entri.lat, entri.lng)) continue; // langkah 6 brief: titik di luar kota ditolak
    let terbaik: Cocok | null = null;
    for (const v of varian) {
      const c = cocokkanVarian(v, tokenBukti);
      if (c && (!terbaik || c.skor > terbaik.skor)) terbaik = c;
    }
    if (!terbaik) continue;
    const fuseScore = 1 - terbaik.skor;
    if (fuseScore > PARAMS.FUSE_THRESHOLD) {
      // Cocok sebagian (mis. "royal" untuk "Royal Plaza"): bukan kandidat, hanya petunjuk urutan.
      if (terbaik.skor >= 0.4) parsial.push({ entri, spesifik: terbaik.spesifik });
      continue;
    }
    kandidat.push({
      entri,
      fuseScore,
      keyakinan: (1 - fuseScore) * PARAMS.BOBOT_JENIS[entri.jenis] * (terbaik.urut ? 1 : PARAMS.FAKTOR_TIDAK_URUT),
      spesifik: terbaik.spesifik,
      ambigu: false,
    });
  }

  // 1b. Cocokan terpanjang menang: kandidat yang kata buktinya hanya bagian dari bukti kandidat lain
  //     dibuang ("dukuh pakis" → Kel. Dukuh Pakis, bukan Kel. Pakis; "kertajaya indah" → bukan Jl. Kertajaya).
  //     Kata yang dicocokkan persis tidak kalah oleh cocokan salah ketik ("tandes" = Kel. Tandes, bukan "Tales").
  const himpunan = kandidat.map((k) => new Map(k.spesifik.map((s) => [s.idx, s.sim])));
  const tertutup = new Set<number>();
  himpunan.forEach((a, i) =>
    himpunan.forEach((b, j) => {
      if (i !== j && a.size < b.size && [...a].every(([x, sim]) => (b.get(x) ?? -1) >= sim - 1e-9)) tertutup.add(i);
    }),
  );
  for (let i = kandidat.length - 1; i >= 0; i--) if (tertutup.has(i)) kandidat.splice(i, 1);

  // 2. Kelurahan yang disebut. Kata yang sama persis cocoknya dengan nama jalan/landmark tidak dihitung
  //    ("RS Darmo" bukan sebutan Kel. Darmo), kecuali didahului kata "kelurahan".
  const simNonKelurahan = new Map<number, number>();
  for (const k of kandidat) {
    if (k.entri.jenis === 'KELURAHAN') continue;
    for (const s of k.spesifik) simNonKelurahan.set(s.idx, Math.max(simNonKelurahan.get(s.idx) ?? 0, s.sim));
  }
  const disebut = kandidat.filter(
    (k) =>
      k.entri.jenis === 'KELURAHAN' &&
      k.spesifik.some((s) => s.sim > (simNonKelurahan.get(s.idx) ?? 0) || token[s.idx - 1] === 'kelurahan'),
  );
  if (disebut.length) {
    const kode = new Set(disebut.map((k) => k.entri.kelurahan_code));
    // Warga sering menyebut kecamatan ("Manukan Lor, Tandes"); nama yang juga nama kecamatan hanya sedikit
    // mengurangi tempat lain di kecamatan itu.
    const kecamatan = new Set(disebut.map((k) => k.entri.nama.toLowerCase()));
    catatan.push(`Kelurahan disebut: ${disebut.map((k) => k.entri.nama).join(', ')}`);
    for (const k of kandidat) {
      if (k.entri.jenis === 'KELURAHAN') continue;
      if (kode.has(k.entri.kelurahan_code)) k.keyakinan += PARAMS.BONUS_KELURAHAN_SAMA;
      else if (kecamatan.has(k.entri.kecamatan_nama.toLowerCase())) k.keyakinan -= PARAMS.PENALTI_KECAMATAN_SAMA;
      else k.keyakinan -= PARAMS.PENALTI_KELURAHAN_BEDA;
    }
  }
  for (const k of kandidat) k.keyakinan = Math.min(1, Math.max(0, k.keyakinan));
  kandidat.sort((a, b) => b.keyakinan - a.keyakinan);

  // 3. Aturan ambigu: kandidat berjauhan dengan keyakinan mirip → keyakinan diturunkan.
  let ambigu = false;
  if (kandidat.length > 1) {
    const puncak = kandidat[0];
    const grup = kandidat.filter(
      (k) =>
        k !== puncak &&
        k.keyakinan >= puncak.keyakinan - PARAMS.MARGIN_AMBIGU &&
        jarakM(k.entri, puncak.entri) > PARAMS.GEOCODE_BENAR_M,
    );
    if (grup.length) {
      ambigu = true;
      for (const k of [puncak, ...grup]) k.ambigu = true;
      // Semua kandidat ikut diturunkan agar urutan tetap (kandidat di luar grup tidak melompati grup).
      for (const k of kandidat) k.keyakinan *= PARAMS.FAKTOR_AMBIGU;
      catatan.push(
        `${grup.length + 1} kandidat berjauhan (> ${PARAMS.GEOCODE_BENAR_M} m) dengan keyakinan mirip; keyakinan dikali ${PARAMS.FAKTOR_AMBIGU}`,
      );
    }
  }

  // 4. Urutkan; kandidat yang setara diurutkan dari yang paling dekat ke petunjuk sebagian.
  const jarakPetunjuk = (k: KandidatInternal) => {
    const milik = new Set(k.spesifik.map((s) => s.idx));
    const lain = parsial.filter((p) => p.spesifik.some((s) => !milik.has(s.idx)));
    return lain.length ? Math.min(...lain.map((p) => jarakM(k.entri, p.entri))) : Infinity;
  };
  kandidat.sort((a, b) => {
    const d = b.keyakinan - a.keyakinan;
    return Math.abs(d) > 1e-9 ? d : jarakPetunjuk(a) - jarakPetunjuk(b);
  });
  if (parsial.length && ambigu) {
    const nama = [...new Set(parsial.map((p) => p.entri.nama))];
    catatan.push(
      `Petunjuk sebagian: ${nama.slice(0, 4).join(', ')}${nama.length > 4 ? ` dan ${nama.length - 4} lainnya` : ''} (dipakai untuk mengurutkan kandidat)`,
    );
  }

  const teratas = kandidat.slice(0, PARAMS.KANDIDAT_MAKS);
  const keyakinan = teratas.length ? bulat2(teratas[0].keyakinan) : 0;
  const pita = pitaDari(keyakinan);
  const kandidatLokasi: KandidatLokasi[] = teratas.map((k) => ({
    nama: namaEntri(k.entri),
    keyakinan: bulat2(k.keyakinan),
    lat: k.entri.lat,
    lng: k.entri.lng,
    entri_id: k.entri.id,
    jenis: k.entri.jenis,
    kelurahan_nama: k.entri.kelurahan_nama,
    kecamatan_nama: k.entri.kecamatan_nama,
    ambigu: k.ambigu,
  }));
  if (!kandidat.length) catatan.push('Tidak ada nama tempat yang dikenali; tunjuk lokasi di peta.');

  return {
    teks,
    token,
    kata_arah,
    kandidat: kandidatLokasi,
    keyakinan,
    pita,
    ambigu,
    catatan,
    hasil: pita === 'TINGGI' ? buatHasil(teratas[0].entri, keyakinan, pita, kandidatLokasi, 'OTOMATIS') : null,
  };
}

function buatHasil(
  e: EntriGazetteer,
  keyakinan: number,
  pita: Pita,
  kandidat: KandidatLokasi[],
  metode: MetodeLokasi,
): HasilGeocode {
  return {
    lat: e.lat,
    lng: e.lng,
    h3_cell: selH3(e.lat, e.lng),
    kelurahan_code: e.kelurahan_code,
    kelurahan_nama: e.kelurahan_nama,
    kecamatan_nama: e.kecamatan_nama,
    cocok_dengan: namaEntri(e),
    jenis_cocok: e.jenis,
    keyakinan,
    pita,
    kandidat,
    metode,
  };
}

/** Operator memilih salah satu kandidat (pita SEDANG). Keyakinan mesin tetap dicatat apa adanya. */
export function hasilDariKandidat(analisis: AnalisisGeocode, entriId: string): HasilGeocode | null {
  const k = analisis.kandidat.find((c) => c.entri_id === entriId);
  const e = entriPerId.get(entriId);
  if (!k || !e) return null;
  return buatHasil(e, k.keyakinan, pitaDari(k.keyakinan), analisis.kandidat, 'PILIH_KANDIDAT');
}

/**
 * Klik di peta: jenis MANUAL, keyakinan 1,0. Kelurahan dari poligon batas kelurahan (OSM); bila titik
 * jatuh di celah poligon, dari pusat kelurahan terdekat (brief langkah 7). Titik di luar kota ditolak.
 */
export function hasilManual(lat: number, lng: number, kandidat: KandidatLokasi[] = []): HasilGeocode | { galat: string } {
  if (!dalamBBOX(lat, lng)) return { galat: 'Titik di luar batas Kota Surabaya (BBOX). Pilih titik lain.' };
  const kel = kelurahanDariTitik(lat, lng);
  if (!kel) return { galat: 'Titik di luar wilayah administratif Kota Surabaya. Pilih titik lain.' };
  return {
    lat,
    lng,
    h3_cell: selH3(lat, lng),
    kelurahan_code: kel.kelurahan_code,
    kelurahan_nama: kel.kelurahan_nama,
    kecamatan_nama: kel.kecamatan_nama,
    cocok_dengan: 'Titik dipilih operator di peta',
    jenis_cocok: 'MANUAL',
    keyakinan: 1,
    pita: 'TINGGI',
    kandidat,
    metode: 'KLIK_PETA',
  };
}

/** Operator memilih tempat lewat pencarian gazetteer: diperlakukan seperti keputusan manual. */
export function hasilDariEntri(e: EntriGazetteer, kandidat: KandidatLokasi[] = []): HasilGeocode {
  return {
    ...buatHasil(e, 1, 'TINGGI', kandidat, 'CARI_GAZETTEER'),
    jenis_cocok: 'MANUAL',
    cocok_dengan: `${namaEntri(e)} (dipilih operator)`,
  };
}

/** Koordinat dari pelapor (angka, tautan peta, plus code): titik dipakai apa adanya, tanpa tebakan nama. */
export function hasilKoordinat(b: BacaanKoordinat, kandidat: KandidatLokasi[] = []): HasilGeocode | { galat: string } {
  if (!dalamBBOX(b.lat, b.lng) || !dalamKota(b.lat, b.lng)) {
    return { galat: `Koordinat ${formatKoordinat(b.lat, b.lng)} berada di luar Kota Surabaya. Periksa lagi angka atau tautannya.` };
  }
  const m = hasilManual(b.lat, b.lng, kandidat);
  if ('galat' in m) return m;
  return { ...m, cocok_dengan: `Koordinat dari pelapor (${NAMA_ASAL[b.asal]})`, metode: 'KOORDINAT' };
}

/** Analisis untuk laporan yang memuat koordinat: keyakinan 1,0, tidak perlu mencocokkan nama tempat. */
export function analisisKoordinat(teks: string, b: BacaanKoordinat): AnalisisGeocode | { galat: string } {
  const h = hasilKoordinat(b);
  if ('galat' in h) return h;
  const cuplikan = b.cuplikan.length > 60 ? `${b.cuplikan.slice(0, 57)}…` : b.cuplikan;
  return {
    teks,
    token: tokenisasi(teks),
    kata_arah: [],
    kandidat: [],
    keyakinan: 1,
    pita: 'TINGGI',
    ambigu: false,
    catatan: [`Koordinat terbaca dari ${NAMA_ASAL[b.asal]}: ${formatKoordinat(b.lat, b.lng)} ("${cuplikan}")`],
    hasil: h,
    lapis: 'KOORDINAT',
  };
}

// ------------------------------------------------------------------ berlapis: kurasi → seluruh kota
const cacheGabungan = new WeakMap<EntriGazetteer[], EntriTerindeks[]>();

/** Indeks gabungan gazetteer kurasi + gazetteer seluruh kota (dibuat sekali per daftar). */
export function indeksSeluruhKota(luas: EntriGazetteer[]): EntriTerindeks[] {
  let i = cacheGabungan.get(luas);
  if (!i) {
    i = [...INDEKS_BAWAAN, ...indeksGazetteer(luas)];
    cacheGabungan.set(luas, i);
  }
  return i;
}

/**
 * Penerjemah berlapis untuk halaman Catat Laporan:
 *   1. gazetteer kurasi (landmark, jalan rawan, kelurahan): perilaku brief, hasil TINGGI diterima otomatis;
 *   2. bila hasil kurasi belum TINGGI, cari juga di gazetteer seluruh kota (OSM, belum diverifikasi) dan
 *      pakai bila kandidatnya lebih spesifik dari kelurahan dan lebih yakin (SELISIH_LAPIS_KOTA).
 *      Hasil lapis ini tidak pernah diterima otomatis: operator memilih kandidat.
 */
export function geocodeBerlapis(teks: string, luas?: EntriTerindeks[]): AnalisisGeocode {
  const a: AnalisisGeocode = { ...geocode(teks), lapis: 'KURASI' };
  if (a.pita === 'TINGGI' || !luas) return a;
  const b = geocode(teks, luas);
  if (!b.kandidat.length || b.kandidat[0].jenis === 'KELURAHAN') return a;
  const kurasiSpesifik = a.kandidat.length > 0 && a.kandidat[0].jenis !== 'KELURAHAN';
  if (kurasiSpesifik && b.keyakinan < a.keyakinan + PARAMS.SELISIH_LAPIS_KOTA) return a;
  return {
    ...b,
    lapis: 'SELURUH_KOTA',
    hasil: null,
    catatan: [...b.catatan, 'Ditemukan di daftar tempat seluruh kota (OpenStreetMap, data contoh belum diverifikasi): pilih kandidat yang benar.'],
  };
}

/** Entri gazetteer (kurasi atau seluruh kota) berdasarkan id, bila sudah pernah diindeks. */
export const entriDariId = (id: string) => entriPerId.get(id);

/**
 * Pencarian ketik-langsung untuk operator ("cari tempat"): setiap kata yang diketik harus ada di nama tempat
 * (kata terakhir boleh belum selesai diketik). Diurutkan dari nama yang paling penuh tercakup.
 */
export function cariTempat(q: string, indeks: EntriTerindeks[] = INDEKS_BAWAAN, maks = 8): EntriGazetteer[] {
  const tq = tokenisasi(q);
  if (!tq.length) return [];
  const s = saringanUntuk(indeks);
  const terakhir = tq.length - 1;
  // 1 = persis / awalan kata yang sedang diketik, 0,5 = salah ketik, 0 = tidak cocok
  const mutu = (t: string, r: string, i: number) =>
    t === r || (i === terakhir && !kataLemah(r) && t.startsWith(r)) ? 1 : !kataLemah(r) && mirip(t, r) > 0 ? 0.5 : 0;
  const cocokKata = (t: string, r: string, i: number) => mutu(t, r, i) > 0;

  // Calon dari kata khas yang diketik (irisan); bila tidak ada kata khas, entri tanpa kata khas ("SMP Negeri 12").
  let calon: Set<number> | null = null;
  tq.forEach((r, i) => {
    if (KATA_UMUM.has(r) || kataLemah(r)) return;
    const set = new Set<number>();
    for (const [t, daftar] of s.perKata) if (cocokKata(t, r, i)) daftar.forEach((n) => set.add(n));
    calon = calon ? new Set([...(calon as Set<number>)].filter((n) => set.has(n))) : set;
  });
  const daftarCalon: number[] = calon ? [...(calon as Set<number>)] : s.selalu;

  const hasil: { e: EntriGazetteer; skor: number; n: number }[] = [];
  for (const n of daftarCalon) {
    const { entri, varian } = indeks[n];
    // Kata khas wajib ada; kata umum ("kel", "jalan", "masjid") boleh tidak ada tetapi menaikkan urutan.
    let terbaik = -1;
    for (const v of varian) {
      const ada = tq.map((r, i) => Math.max(0, ...v.token.map((t) => mutu(t, r, i))));
      if (!tq.every((r, i) => ada[i] > 0 || KATA_UMUM.has(r)) || !ada.some((x) => x > 0)) continue;
      terbaik = Math.max(terbaik, ada.reduce((x, y) => x + y, 0) / Math.max(v.token.length, tq.length));
    }
    if (terbaik >= 0) hasil.push({ e: entri, skor: terbaik, n });
  }
  hasil.sort((a, b) => b.skor - a.skor || a.e.nama.length - b.e.nama.length || a.n - b.n);
  return hasil.slice(0, maks).map((h) => h.e);
}
