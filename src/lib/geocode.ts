// M3 Penerjemah Lokasi — teks alamat → titik, sel H3, kelurahan, keyakinan.
//
// Perbedaan dari brief (sudah disetujui, lihat README "Logika penerjemah lokasi"):
// 1. Fuse.js dirancang untuk kueri pendek terhadap teks panjang. Laporan justru kebalikannya
//    (kalimat panjang vs nama tempat pendek), dan Fuse menganggap "jaya" cocok sempurna dengan
//    "kertajaya". Maka kecocokan dihitung per kata (jarak edit, ambang FUSE_THRESHOLD), lalu
//    fuseScore entri = 1 − porsi kata nama tempat yang ditemukan (kata umum berbobot kecil).
// 2. Rumus keyakinan tetap: (1 − fuseScore) × BOBOT_JENIS, ± kelurahan, lalu aturan ambigu:
//    kandidat berjauhan > GEOCODE_BENAR_M dengan keyakinan mirip dikali FAKTOR_AMBIGU.

import { PARAMS } from '../config/params';
import { GAZETTEER, kelurahanTerdekat, namaEntri } from '../data';
import type { EntriGazetteer, HasilGeocode, KandidatLokasi, MetodeLokasi, Pita } from '../types';
import { dalamBBOX, jarakM, selH3 } from './geo';
import { ARAH_MATA_ANGIN, KATA_ARAH, KATA_KEJADIAN, KATA_UMUM, miripKata, tokenisasi } from './teks';

interface Varian {
  teks: string;
  token: string[];
  bobot: number[];
}

export interface EntriTerindeks {
  entri: EntriGazetteer;
  varian: Varian[];
}

export function indeksGazetteer(daftar: EntriGazetteer[]): EntriTerindeks[] {
  return daftar.map((entri) => ({
    entri,
    varian: [entri.nama, ...(entri.alias ?? [])]
      .map((teks) => {
        const token = tokenisasi(teks);
        return { teks, token, bobot: token.map((t) => (KATA_UMUM.has(t) ? PARAMS.BOBOT_KATA_UMUM : 1)) };
      })
      .filter((v) => v.token.length > 0),
  }));
}

const INDEKS_BAWAAN = indeksGazetteer(GAZETTEER);

interface KataCocok {
  idx: number; // indeks token laporan
  sim: number; // kemiripan 0..1
}

interface Cocok {
  skor: number; // 0..1, porsi berbobot kata nama tempat yang ditemukan di laporan
  spesifik: KataCocok[]; // token laporan yang cocok dengan kata spesifik (bukan kata umum)
}

function cocokkanVarian(v: Varian, tokenLaporan: string[]): Cocok | null {
  let total = 0;
  let cocok = 0;
  const spesifik: KataCocok[] = [];
  v.token.forEach((t, i) => {
    total += v.bobot[i];
    let terbaik = 0;
    let idx = -1;
    tokenLaporan.forEach((r, j) => {
      const s = miripKata(t, r);
      if (s > terbaik) {
        terbaik = s;
        idx = j;
      }
    });
    if (terbaik > 0) {
      cocok += v.bobot[i] * terbaik;
      if (v.bobot[i] === 1) spesifik.push({ idx, sim: terbaik });
    }
  });
  const adaKataSpesifik = v.bobot.some((b) => b === 1);
  // Kata umum saja ("masjid", "pasar") tidak cukup untuk menunjuk satu tempat.
  if (adaKataSpesifik ? spesifik.length === 0 : cocok < total - 1e-9) return null;
  return { skor: cocok / total, spesifik };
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
  for (const { entri, varian } of indeks) {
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
      keyakinan: (1 - fuseScore) * PARAMS.BOBOT_JENIS[entri.jenis],
      spesifik: terbaik.spesifik,
      ambigu: false,
    });
  }

  // 1b. Cocokan terpanjang menang: kandidat yang kata buktinya hanya bagian dari bukti kandidat lain
  //     dibuang ("dukuh pakis" → Kel. Dukuh Pakis, bukan Kel. Pakis; "kertajaya indah" → bukan Jl. Kertajaya).
  const himpunan = kandidat.map((k) => new Set(k.spesifik.map((s) => s.idx)));
  const tertutup = new Set<number>();
  himpunan.forEach((a, i) =>
    himpunan.forEach((b, j) => {
      if (i !== j && a.size < b.size && [...a].every((x) => b.has(x))) tertutup.add(i);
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
    catatan.push(`Kelurahan disebut: ${disebut.map((k) => k.entri.nama).join(', ')}`);
    for (const k of kandidat) {
      if (k.entri.jenis === 'KELURAHAN') continue;
      k.keyakinan += kode.has(k.entri.kelurahan_code) ? PARAMS.BONUS_KELURAHAN_SAMA : -PARAMS.PENALTI_KELURAHAN_BEDA;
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
      for (const k of [puncak, ...grup]) {
        k.keyakinan *= PARAMS.FAKTOR_AMBIGU;
        k.ambigu = true;
      }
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
    catatan.push(`Petunjuk sebagian: ${parsial.map((p) => p.entri.nama).join(', ')} (dipakai untuk mengurutkan kandidat)`);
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

const entriPerId = new Map(GAZETTEER.map((e) => [e.id, e]));

/** Operator memilih salah satu kandidat (pita SEDANG). Keyakinan mesin tetap dicatat apa adanya. */
export function hasilDariKandidat(analisis: AnalisisGeocode, entriId: string): HasilGeocode | null {
  const k = analisis.kandidat.find((c) => c.entri_id === entriId);
  const e = entriPerId.get(entriId);
  if (!k || !e) return null;
  return buatHasil(e, k.keyakinan, pitaDari(k.keyakinan), analisis.kandidat, 'PILIH_KANDIDAT');
}

/** Klik di peta: jenis MANUAL, keyakinan 1,0, kelurahan dari pusat kelurahan terdekat (brief langkah 7). */
export function hasilManual(lat: number, lng: number, kandidat: KandidatLokasi[] = []): HasilGeocode | { galat: string } {
  if (!dalamBBOX(lat, lng)) return { galat: 'Titik di luar batas Kota Surabaya (BBOX). Pilih titik lain.' };
  const kel = kelurahanTerdekat(lat, lng);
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
