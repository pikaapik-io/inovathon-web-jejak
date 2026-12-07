// M1 Gerbang Mutu — skor mutu 5 dimensi + aturan temuan MT-01 s.d. MT-12.
//
// Disesuaikan dengan proposal (Gambar 10: 73 = 71/89/95/91/20), sudah disetujui tim:
// - Data panel (periode × kategori, mis. bulan × jenis kejadian): kelengkapan dihitung dari grid
//   kombinasi periode × kategori, seperti audit manual "57 dari 198 sel".
// - Ketepatan waktu = porsi periode berisi data valid × faktor kesegaran (tabel brief).
// - Poin keterlacakan memakai PARAMS.KETERLACAKAN_POIN (disesuaikan).
// - Aturan tambahan MT-12 "taksonomi bergeser" (ada di proposal, tidak ada di tabel brief).
// Angka akhir WAJIB dikalibrasi dengan CSV asli BPBD dan skrip audit lama tim.

import { PARAMS } from '../config/params';
import { WILAYAH } from '../data';
import type { Dimensi, MetaSkor, RingkasanAudit, SkorDQS, Temuan, Tingkat } from '../types';

export interface TabelData {
  kolom: string[];
  baris: string[][];
}

export interface DrafTemuan {
  aturan: string;
  dimensi: Dimensi;
  tingkat: Tingkat;
  pesan: string;
  baris_terkait: number[];
  sel_terkait: string[];
  periode_terkait?: string[];
  kolom?: string;
  nilai?: string;
  baris?: number;
}

export interface HasilPenilaian {
  skor: SkorDQS;
  status: 'LAYAK' | 'KARANTINA';
  alasan: string;
  temuan: DrafTemuan[];
  ringkasan: RingkasanAudit;
  meta: MetaSkor;
  jenis_kolom: Record<string, string[]>;
  sel_bermasalah: string[];
}

// ------------------------------------------------------------------ util
const tokenKolom = (nama: string) =>
  nama
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

const punya = (token: string[], kata: string[]) => token.some((t) => kata.includes(t));

const KATA_LOKASI = ['kelurahan', 'kecamatan', 'alamat', 'lat', 'latitude', 'lon', 'lng', 'long', 'longitude', 'koordinat', 'desa', 'kel', 'kec', 'rt', 'rw'];
const KATA_WAKTU = ['tanggal', 'tgl', 'bulan', 'tahun', 'periode', 'waktu', 'date', 'month', 'year'];
const KATA_ID = ['id', 'kode', 'no', 'nomor', 'kd'];
const KATA_SUMBER = ['sumber', 'pd', 'opd', 'instansi', 'pencatat', 'dinas', 'produsen', 'pelapor', 'satker', 'unit'];
const KATA_NILAI = ['jumlah', 'nilai', 'total', 'realisasi', 'capaian', 'angka', 'banyak', 'frekuensi', 'persentase'];
const KATA_KATEGORI = ['jenis', 'kategori', 'indikator', 'uraian', 'tipe', 'klasifikasi'];
const KATA_KETERANGAN = ['keterangan', 'catatan', 'ket', 'note'];

export function kosong(v: string | undefined): boolean {
  if (v == null) return true;
  const t = v.trim().toLowerCase();
  return t === '' || t === '-' || t === 'null' || t === 'nan' || t === 'na' || t === 'n/a';
}

/** Baca angka gaya Indonesia/Inggris. null = sel kosong, NaN = bukan angka. */
export function bacaAngka(v: string | undefined): number | null {
  if (kosong(v)) return null;
  const t = (v as string).trim().replace(/\s/g, '');
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) return Number(t.replace(/\./g, '').replace(',', '.'));
  if (/^-?\d+,\d+$/.test(t)) return Number(t.replace(',', '.'));
  if (/^-?(\d+\.?\d*|\.\d+)(e-?\d+)?$/i.test(t)) return Number(t);
  return Number.NaN;
}

const BULAN = ['januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september', 'oktober', 'november', 'desember'];
const BULAN_SINGKAT: Record<string, number> = {
  jan: 1, feb: 2, peb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, agt: 8, agus: 8, aug: 8,
  sep: 9, sept: 9, okt: 10, oct: 10, nov: 11, nop: 11, des: 12, dec: 12,
};
const NAMA_BULAN_PENDEK = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function bacaBulan(v: string): number | null {
  const t = v.trim().toLowerCase();
  if (/^\d{1,2}$/.test(t)) {
    const n = Number(t);
    return n >= 1 && n <= 12 ? n : null;
  }
  const kata = t.split(/[^a-z]+/).filter(Boolean);
  for (const k of kata) {
    const i = BULAN.indexOf(k);
    if (i >= 0) return i + 1;
    if (BULAN_SINGKAT[k]) return BULAN_SINGKAT[k];
  }
  const m = t.match(/^(\d{4})[-/](\d{1,2})/);
  if (m) return Number(m[2]);
  return null;
}

function bacaTahun(v: string): number | null {
  const m = v.match(/\b(19|20)\d{2}\b/);
  return m ? Number(m[0]) : null;
}

function bacaTanggal(v: string): { th: number; bl: number } | null {
  const t = v.trim();
  let m = t.match(/^(\d{4})-(\d{1,2})(-(\d{1,2}))?/);
  if (m) return { th: Number(m[1]), bl: Number(m[2]) };
  m = t.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (m) return { th: Number(m[3]), bl: Number(m[2]) };
  return null;
}

const kunciPeriode = (th: number, bl: number) => `${th}-${String(bl).padStart(2, '0')}`;
export const labelPeriode = (k: string) => {
  const [th, bl] = k.split('-').map(Number);
  return `${NAMA_BULAN_PENDEK[bl - 1]} ${th}`;
};
const normKategori = (v: string) => v.trim().replace(/\s+/g, ' ').toLowerCase();
const normWilayah = (v: string) => v.toLowerCase().replace(/oe/g, 'u').replace(/[^a-z0-9]/g, '');
const normKode = (v: string) => v.replace(/[^0-9]/g, '');
/** Nilai dalam kutip; spasi berlebih ditampilkan sebagai ␣ agar "Bencana␣␣Alam" terlihat beda. */
const tampil = (v: string) => JSON.stringify(v !== v.trim().replace(/\s+/g, ' ') ? v.replace(/ /g, '␣') : v);

// ------------------------------------------------------- deteksi kolom
interface InfoKolom {
  i: number;
  nama: string;
  token: string[];
  angka: boolean;
  lokasi: boolean;
  waktu: boolean;
  id: boolean;
  id_urut: boolean;
  sumber: boolean;
  keterangan: boolean;
  wilayah?: { tingkat: 'provinsi' | 'kota' | 'kecamatan' | 'kelurahan'; jenis: 'kode' | 'nama' };
  distinct: number;
}

function analisisKolom(t: TabelData): InfoKolom[] {
  return t.kolom.map((nama, i) => {
    const token = tokenKolom(nama);
    const nilai = t.baris.map((b) => b[i] ?? '');
    const isi = nilai.filter((v) => !kosong(v));
    const angka = isi.length > 0 && isi.filter((v) => Number.isFinite(bacaAngka(v))).length / isi.length > PARAMS.RASIO_KOLOM_ANGKA;
    const distinct = new Set(isi.map((v) => v.trim())).size;
    const kandidatId = punya(token, KATA_ID) && isi.length === nilai.length && distinct === nilai.length && nilai.length > 1;
    const angkaUrut =
      kandidatId &&
      isi.every((v) => /^\d+$/.test(v.trim())) &&
      (() => {
        const s = isi.map((v) => Number(v)).sort((a, b) => a - b);
        return s.every((x, k) => k === 0 || x === s[k - 1] + 1);
      })();
    let wilayah: InfoKolom['wilayah'];
    const tingkat = punya(token, ['provinsi', 'propinsi', 'prov'])
      ? 'provinsi'
      : punya(token, ['kelurahan', 'desa', 'kel'])
        ? 'kelurahan'
        : punya(token, ['kecamatan', 'kec'])
          ? 'kecamatan'
          : punya(token, ['kabupaten', 'kota', 'kab'])
            ? 'kota'
            : null;
    if (tingkat) wilayah = { tingkat, jenis: punya(token, ['kode', 'kd']) ? 'kode' : 'nama' };
    return {
      i,
      nama,
      token,
      angka,
      lokasi: punya(token, KATA_LOKASI),
      waktu: punya(token, KATA_WAKTU),
      id: kandidatId,
      id_urut: angkaUrut,
      sumber: punya(token, KATA_SUMBER),
      keterangan: punya(token, KATA_KETERANGAN),
      wilayah,
      distinct,
    };
  });
}

// --------------------------------------------------------- penilaian
export function nilaiDataset(t: TabelData, tanggalUnggah: number): HasilPenilaian {
  const n = t.baris.length;
  const info = analisisKolom(t);
  const temuan: DrafTemuan[] = [];
  const sel = (r: number, c: number) => `${r + 1}:${c}`;
  const nilaiSel = (r: number, c: number) => t.baris[r]?.[c] ?? '';

  const kolKeterangan = info.find((k) => k.keterangan);
  const adaKeterangan = (r: number) => (kolKeterangan ? !kosong(nilaiSel(r, kolKeterangan.i)) : false);

  // --- struktur waktu: periode per baris
  const kolTanggal = info.find((k) => punya(k.token, ['tanggal', 'tgl', 'date', 'waktu']));
  const kolBulan = info.find((k) => punya(k.token, ['bulan', 'month', 'periode']));
  const kolTahun = info.find((k) => punya(k.token, ['tahun', 'year']));
  const periodeBaris: (string | null)[] = t.baris.map((_, r) => {
    if (kolTanggal) {
      const d = bacaTanggal(nilaiSel(r, kolTanggal.i));
      if (d) return kunciPeriode(d.th, d.bl);
    }
    if (kolBulan) {
      const v = nilaiSel(r, kolBulan.i);
      const bl = bacaBulan(v);
      const th = bacaTahun(v) ?? (kolTahun ? bacaTahun(nilaiSel(r, kolTahun.i)) : null);
      if (bl && th) return kunciPeriode(th, bl);
    }
    return null;
  });
  const adaPeriode = periodeBaris.filter(Boolean).length >= Math.max(1, 0.9 * n);
  const adaKolomWaktu = info.some((k) => k.waktu);

  // --- kolom nilai & kategori
  const bukanNilai = (k: InfoKolom) => k.waktu || k.id || k.wilayah || punya(k.token, ['kode', 'kd', 'no', 'nomor', 'id']);
  const kolomAngka = info.filter((k) => k.angka && !bukanNilai(k));
  const kolNilai = kolomAngka.find((k) => punya(k.token, KATA_NILAI)) ?? kolomAngka[0];
  const kandidatKategori = info.filter(
    (k) => !k.angka && !k.waktu && !k.id && !k.keterangan && !k.wilayah && k.distinct >= 2 && k.distinct < Math.max(3, n),
  );
  const kolKategori =
    kandidatKategori.find((k) => punya(k.token, KATA_KATEGORI)) ??
    [...kandidatKategori].sort((a, b) => b.distinct - a.distinct)[0];
  const panel = adaPeriode && !!kolKategori && !!kolNilai;

  // periode kontinu dari yang pertama sampai terakhir
  const periodeAda = [...new Set(periodeBaris.filter((p): p is string => !!p))].sort();
  const periodeSemua: string[] = [];
  if (periodeAda.length) {
    let [th, bl] = periodeAda[0].split('-').map(Number);
    const akhir = periodeAda[periodeAda.length - 1];
    for (let guard = 0; guard < 600; guard++) {
      const k = kunciPeriode(th, bl);
      periodeSemua.push(k);
      if (k === akhir) break;
      bl += 1;
      if (bl > 12) {
        bl = 1;
        th += 1;
      }
    }
  }

  // ================================================ MT-01 kelengkapan
  let totalSel = 0;
  const selKosongGrid: string[] = [];
  const kategoriTampil = new Map<string, string>();
  const isiGrid = new Map<string, number[]>();
  if (panel && kolKategori && kolNilai) {
    const frek = new Map<string, Map<string, number>>();
    t.baris.forEach((b, r) => {
      const raw = b[kolKategori.i] ?? '';
      if (kosong(raw)) return;
      const k = normKategori(raw);
      const f = frek.get(k) ?? new Map<string, number>();
      f.set(raw.trim().replace(/\s+/g, ' '), (f.get(raw.trim().replace(/\s+/g, ' ')) ?? 0) + 1);
      frek.set(k, f);
      const p = periodeBaris[r];
      if (!p) return;
      const kunci = `${p}|${k}`;
      isiGrid.set(kunci, [...(isiGrid.get(kunci) ?? []), r]);
    });
    for (const [k, f] of frek) kategoriTampil.set(k, [...f.entries()].sort((a, b) => b[1] - a[1])[0][0]);
    const kategori = [...frek.keys()].sort();
    totalSel = periodeSemua.length * kategori.length;
    for (const p of periodeSemua) {
      for (const k of kategori) {
        const rows = isiGrid.get(`${p}|${k}`);
        const terisi = rows?.some((r) => !kosong(nilaiSel(r, kolNilai.i)) || adaKeterangan(r));
        if (!terisi) selKosongGrid.push(`${p}|${k}`);
      }
    }
    if (selKosongGrid.length) {
      temuan.push({
        aturan: 'MT-01',
        dimensi: 'kelengkapan',
        tingkat: 'SEDANG',
        pesan: `${selKosongGrid.length} dari ${totalSel} sel bulan × ${kolKategori.nama.replace(/_/g, ' ')} kosong tanpa keterangan`,
        baris_terkait: [],
        sel_terkait: selKosongGrid,
      });
    }
  } else {
    totalSel = n * t.kolom.length;
    for (const k of info) {
      const selK: string[] = [];
      const barisK: number[] = [];
      t.baris.forEach((b, r) => {
        if (kosong(b[k.i]) && !k.keterangan && !adaKeterangan(r)) {
          selK.push(sel(r, k.i));
          barisK.push(r + 1);
        }
      });
      if (selK.length) {
        temuan.push({
          aturan: 'MT-01',
          dimensi: 'kelengkapan',
          tingkat: 'SEDANG',
          pesan: `${selK.length} sel kosong tanpa keterangan di kolom ${k.nama}`,
          baris_terkait: barisK,
          sel_terkait: selK,
          kolom: k.nama,
        });
      }
    }
  }

  // ===================================================== MT-02 nol palsu
  const periodeNol: string[] = [];
  if (panel && kolNilai && kolKategori) {
    const nilaiBaris = (r: number) => bacaAngka(nilaiSel(r, kolNilai.i));
    const totalPerPeriode = new Map<string, number>();
    t.baris.forEach((_, r) => {
      const p = periodeBaris[r];
      const v = nilaiBaris(r);
      if (p && v !== null && Number.isFinite(v)) totalPerPeriode.set(p, (totalPerPeriode.get(p) ?? 0) + v);
    });
    const barisNolPeriode: number[] = [];
    for (const p of periodeAda) {
      const rows = t.baris.map((_, r) => r).filter((r) => periodeBaris[r] === p);
      const vals = rows.map(nilaiBaris).filter((v): v is number => v !== null && Number.isFinite(v));
      const lain = periodeAda.filter((q) => q !== p).map((q) => totalPerPeriode.get(q) ?? 0);
      const rataLain = lain.length ? lain.reduce((a, b) => a + b, 0) / lain.length : 0;
      if (rows.length >= 3 && vals.length === rows.length && vals.every((v) => v === 0) && rataLain >= PARAMS.NOL_PALSU_MIN_RATA) {
        periodeNol.push(p);
        barisNolPeriode.push(...rows.map((r) => r + 1));
        temuan.push({
          aturan: 'MT-02',
          dimensi: 'akurasi',
          tingkat: 'TINGGI',
          pesan: `${labelPeriode(p)} bernilai 0 untuk semua ${kolKategori.nama.replace(/_/g, ' ')} (${rows.length} baris) — nol perlu verifikasi: bisa berarti belum diinput`,
          baris_terkait: rows.map((r) => r + 1),
          sel_terkait: rows.map((r) => sel(r, kolNilai.i)),
          periode_terkait: [p],
          kolom: kolNilai.nama,
          nilai: '0',
        });
      }
    }
    // nol tunggal: rata-rata kategori yang sama di periode lain ≥ ambang
    const nolTunggal: number[] = [];
    t.baris.forEach((b, r) => {
      if (barisNolPeriode.includes(r + 1) || nilaiBaris(r) !== 0) return;
      const k = normKategori(b[kolKategori.i] ?? '');
      const lain = t.baris
        .map((bb, rr) => ({ bb, rr }))
        .filter(({ bb, rr }) => rr !== r && normKategori(bb[kolKategori.i] ?? '') === k && periodeBaris[rr] !== periodeBaris[r])
        .map(({ rr }) => nilaiBaris(rr))
        .filter((v): v is number => v !== null && Number.isFinite(v));
      if (lain.length && lain.reduce((a, x) => a + x, 0) / lain.length >= PARAMS.NOL_PALSU_MIN_RATA) nolTunggal.push(r);
    });
    if (nolTunggal.length) {
      temuan.push({
        aturan: 'MT-02',
        dimensi: 'akurasi',
        tingkat: 'TINGGI',
        pesan: `${nolTunggal.length} baris bernilai 0 padahal rata-rata periode lain ≥ ${PARAMS.NOL_PALSU_MIN_RATA}`,
        baris_terkait: nolTunggal.map((r) => r + 1),
        sel_terkait: nolTunggal.map((r) => sel(r, kolNilai.i)),
        kolom: kolNilai.nama,
        nilai: '0',
      });
    }
  } else {
    for (const k of kolomAngka) {
      const vals = t.baris.map((b) => bacaAngka(b[k.i]));
      const nol: number[] = [];
      vals.forEach((v, r) => {
        if (v !== 0) return;
        const lain = vals.filter((x, rr): x is number => rr !== r && x !== null && Number.isFinite(x));
        if (lain.length && lain.reduce((a, x) => a + x, 0) / lain.length >= PARAMS.NOL_PALSU_MIN_RATA) nol.push(r);
      });
      if (nol.length) {
        temuan.push({
          aturan: 'MT-02',
          dimensi: 'akurasi',
          tingkat: 'TINGGI',
          pesan: `${nol.length} nilai 0 di kolom ${k.nama} padahal rata-rata baris lain ≥ ${PARAMS.NOL_PALSU_MIN_RATA}`,
          baris_terkait: nol.map((r) => r + 1),
          sel_terkait: nol.map((r) => sel(r, k.i)),
          kolom: k.nama,
          nilai: '0',
        });
      }
    }
  }

  // ===================================== MT-03 bukan angka / negatif
  for (const k of info.filter((c) => c.angka)) {
    const salah: number[] = [];
    t.baris.forEach((b, r) => {
      const v = bacaAngka(b[k.i]);
      if (v === null) return;
      if (!Number.isFinite(v) || v < 0) salah.push(r);
    });
    if (salah.length) {
      temuan.push({
        aturan: 'MT-03',
        dimensi: 'akurasi',
        tingkat: 'TINGGI',
        pesan: `${salah.length} nilai bukan angka atau negatif di kolom ${k.nama} (contoh ${tampil(nilaiSel(salah[0], k.i))})`,
        baris_terkait: salah.map((r) => r + 1),
        sel_terkait: salah.map((r) => sel(r, k.i)),
        kolom: k.nama,
        nilai: nilaiSel(salah[0], k.i),
      });
    }
  }

  // ======================================= MT-04 kode wilayah dikenal
  const kodeKec = new Set(WILAYAH.kecamatan.map((k) => normKode(k.kode)));
  const kodeKel = new Set(WILAYAH.kelurahan.map((k) => normKode(k.kode)));
  const namaKec = new Set(WILAYAH.kecamatan.map((k) => normWilayah(k.nama)));
  const namaKel = new Set(WILAYAH.kelurahan.map((k) => normWilayah(k.nama)));
  const kolNamaProv = info.find((k) => k.wilayah?.tingkat === 'provinsi' && k.wilayah.jenis === 'nama');
  for (const k of info.filter((c) => c.wilayah)) {
    const w = k.wilayah!;
    const salah: number[] = [];
    t.baris.forEach((b, r) => {
      const v = b[k.i] ?? '';
      if (kosong(v)) return;
      let ok = true;
      if (w.jenis === 'kode') {
        const c = normKode(v);
        if (w.tingkat === 'provinsi') ok = c === normKode(WILAYAH.provinsi.kode);
        else if (w.tingkat === 'kota') ok = c === normKode(WILAYAH.kota.kode);
        else if (w.tingkat === 'kecamatan') ok = kodeKec.has(c);
        else ok = kodeKel.has(c);
      } else {
        const nm = normWilayah(v);
        if (w.tingkat === 'provinsi') ok = nm === normWilayah(WILAYAH.provinsi.nama);
        else if (w.tingkat === 'kota') ok = nm.endsWith('surabaya');
        else if (w.tingkat === 'kecamatan') ok = namaKec.has(nm);
        else ok = namaKel.has(nm);
      }
      if (!ok) salah.push(r);
    });
    if (salah.length) {
      const contoh = nilaiSel(salah[0], k.i);
      const namaProv = kolNamaProv ? nilaiSel(salah[0], kolNamaProv.i) : '';
      const harap =
        w.tingkat === 'provinsi'
          ? `${WILAYAH.provinsi.kode} ${WILAYAH.provinsi.nama}`
          : w.tingkat === 'kota'
            ? `${WILAYAH.kota.kode} ${WILAYAH.kota.nama}`
            : `daftar ${w.tingkat} Kemendagri`;
      temuan.push({
        aturan: 'MT-04',
        dimensi: 'akurasi',
        tingkat: 'TINGGI',
        pesan:
          `${salah.length} baris dengan ${k.nama} tidak dikenal: ${tampil(contoh)}` +
          (w.tingkat === 'provinsi' && w.jenis === 'kode' && namaProv ? ` padahal nama ${tampil(namaProv)}` : '') +
          ` (seharusnya ${harap})`,
        baris_terkait: salah.map((r) => r + 1),
        sel_terkait: salah.map((r) => sel(r, k.i)),
        kolom: k.nama,
        nilai: contoh,
      });
    }
  }

  // ================================================ MT-05 kategori pecah
  const kolomKategori = info.filter((k) => !k.angka && !k.waktu && !k.id && !k.keterangan && k.distinct >= 1 && k.distinct <= Math.max(50, 0.5 * n));
  for (const k of kolomKategori) {
    const grup = new Map<string, Map<string, number[]>>();
    t.baris.forEach((b, r) => {
      const raw = b[k.i] ?? '';
      if (kosong(raw)) return;
      const g = grup.get(normKategori(raw)) ?? new Map<string, number[]>();
      g.set(raw, [...(g.get(raw) ?? []), r]);
      grup.set(normKategori(raw), g);
    });
    for (const g of grup.values()) {
      if (g.size < 2) continue;
      const varian = [...g.entries()].sort((a, b) => {
        const bersihA = a[0] === a[0].trim().replace(/\s+/g, ' ') ? 1 : 0;
        const bersihB = b[0] === b[0].trim().replace(/\s+/g, ' ') ? 1 : 0;
        return bersihB - bersihA || b[1].length - a[1].length;
      });
      const [baku, ...lain] = varian;
      const rows = lain.flatMap(([, rr]) => rr);
      temuan.push({
        aturan: 'MT-05',
        dimensi: 'konsistensi',
        tingkat: 'SEDANG',
        pesan: `Kategori pecah di ${k.nama}: ${lain.map(([v]) => tampil(v)).join(', ')} seharusnya ${tampil(baku[0])}`,
        baris_terkait: rows.map((r) => r + 1),
        sel_terkait: rows.map((r) => sel(r, k.i)),
        kolom: k.nama,
        nilai: lain[0][0],
      });
    }
  }

  // ================================================= MT-06 baris duplikat
  const lihat = new Map<string, number>();
  const dup: number[] = [];
  t.baris.forEach((b, r) => {
    const kunci = b.map((v) => (v ?? '').trim()).join('\u0001');
    if (lihat.has(kunci)) dup.push(r);
    else lihat.set(kunci, r);
  });
  if (dup.length) {
    temuan.push({
      aturan: 'MT-06',
      dimensi: 'konsistensi',
      tingkat: 'SEDANG',
      pesan: `${dup.length} baris duplikat persis`,
      baris_terkait: dup.map((r) => r + 1),
      sel_terkait: [],
    });
  }
  if (panel && kolKategori) {
    const ganda = [...isiGrid.values()].filter((rows) => rows.length > 1).flatMap((rows) => rows.slice(1)).filter((r) => !dup.includes(r));
    if (ganda.length) {
      temuan.push({
        aturan: 'MT-06',
        dimensi: 'konsistensi',
        tingkat: 'SEDANG',
        pesan: `${ganda.length} baris mengulang kombinasi periode × ${kolKategori.nama.replace(/_/g, ' ')} yang sudah ada`,
        baris_terkait: ganda.map((r) => r + 1),
        sel_terkait: [],
      });
    }
  }

  // ======================================== MT-07 total ≠ jumlah rincian
  if (panel && kolKategori && kolNilai) {
    const salah: number[] = [];
    for (const p of periodeAda) {
      const rows = t.baris.map((_, r) => r).filter((r) => periodeBaris[r] === p);
      const rTotal = rows.filter((r) => /^(total|jumlah|jumlah total|total kejadian)$/.test(normKategori(nilaiSel(r, kolKategori.i))));
      if (!rTotal.length) continue;
      const rinci = rows
        .filter((r) => !rTotal.includes(r))
        .map((r) => bacaAngka(nilaiSel(r, kolNilai.i)))
        .filter((v): v is number => v !== null && Number.isFinite(v))
        .reduce((a, b) => a + b, 0);
      for (const r of rTotal) if (Math.abs((bacaAngka(nilaiSel(r, kolNilai.i)) ?? 0) - rinci) > 1e-6) salah.push(r);
    }
    if (salah.length) {
      temuan.push({
        aturan: 'MT-07',
        dimensi: 'konsistensi',
        tingkat: 'TINGGI',
        pesan: `${salah.length} baris total tidak sama dengan jumlah rinciannya`,
        baris_terkait: salah.map((r) => r + 1),
        sel_terkait: salah.map((r) => sel(r, kolNilai.i)),
        kolom: kolNilai.nama,
      });
    }
  } else {
    const kolTotal = kolomAngka.find((k) => k.token.length === 1 && ['total', 'jumlah'].includes(k.token[0]));
    const rinci = kolomAngka.filter((k) => k !== kolTotal);
    if (kolTotal && rinci.length >= 2) {
      const salah = t.baris
        .map((b, r) => ({ r, tot: bacaAngka(b[kolTotal.i]), sum: rinci.reduce((a, k) => a + (bacaAngka(b[k.i]) ?? 0), 0) }))
        .filter((x) => x.tot !== null && Number.isFinite(x.tot) && Math.abs(x.tot - x.sum) > 1e-6)
        .map((x) => x.r);
      if (salah.length) {
        temuan.push({
          aturan: 'MT-07',
          dimensi: 'konsistensi',
          tingkat: 'TINGGI',
          pesan: `${salah.length} baris kolom ${kolTotal.nama} tidak sama dengan jumlah rinciannya`,
          baris_terkait: salah.map((r) => r + 1),
          sel_terkait: salah.map((r) => sel(r, kolTotal.i)),
          kolom: kolTotal.nama,
        });
      }
    }
  }

  // =============================== MT-08 nilai identik sampai 5 desimal
  for (const k of kolomAngka) {
    const grup = new Map<string, number[]>();
    t.baris.forEach((b, r) => {
      const v = bacaAngka(b[k.i]);
      if (v === null || !Number.isFinite(v) || Number.isInteger(v)) return;
      const kunci = v.toFixed(5);
      grup.set(kunci, [...(grup.get(kunci) ?? []), r]);
    });
    for (const [v, rows] of grup) {
      if (rows.length < 2) continue;
      const label = kolKategori ? new Set(rows.map((r) => normKategori(nilaiSel(r, kolKategori.i)))) : new Set(rows);
      if (label.size < 2) continue;
      temuan.push({
        aturan: 'MT-08',
        dimensi: 'konsistensi',
        tingkat: 'SEDANG',
        pesan: `Nilai ${v} identik sampai 5 desimal pada ${rows.length} baris/indikator berbeda`,
        baris_terkait: rows.map((r) => r + 1),
        sel_terkait: rows.map((r) => sel(r, k.i)),
        kolom: k.nama,
        nilai: v,
      });
    }
  }

  // ===================================== MT-12 taksonomi bergeser (tambahan)
  if (panel && kolKategori && periodeSemua.length >= 4) {
    const idx = new Map(periodeSemua.map((p, i) => [p, i]));
    const hadir = new Map<string, Set<number>>();
    t.baris.forEach((b, r) => {
      const p = periodeBaris[r];
      const raw = b[kolKategori.i] ?? '';
      if (!p || kosong(raw)) return;
      const k = normKategori(raw);
      hadir.set(k, (hadir.get(k) ?? new Set<number>()).add(idx.get(p)!));
    });
    const akhir = periodeSemua.length - 1;
    const info2 = [...hadir.entries()].map(([k, s]) => ({ k, s, awal: Math.min(...s), akhir: Math.max(...s) }));
    const hilang = info2.filter((x) => x.s.size >= 3 && x.akhir <= akhir - 2);
    const baru = info2.filter((x) => x.awal >= 2 && x.s.size >= 2);
    for (const h of hilang) {
      const pengganti = baru.filter((b) => b.awal >= h.akhir && b.awal <= h.akhir + 2);
      const sejak = labelPeriode(periodeSemua[h.akhir + 1]);
      if (pengganti.length) {
        const rows = t.baris
          .map((b, r) => ({ b, r }))
          .filter(({ b }) => pengganti.some((p) => normKategori(b[kolKategori.i] ?? '') === p.k))
          .map(({ r }) => r);
        temuan.push({
          aturan: 'MT-12',
          dimensi: 'konsistensi',
          tingkat: 'SEDANG',
          pesan: `Taksonomi berubah sejak ${sejak}: ${tampil(kategoriTampil.get(h.k) ?? h.k)} hilang, muncul ${pengganti
            .map((p) => tampil(kategoriTampil.get(p.k) ?? p.k))
            .join(', ')}`,
          baris_terkait: rows.map((r) => r + 1),
          sel_terkait: rows.map((r) => sel(r, kolKategori.i)),
          kolom: kolKategori.nama,
        });
      } else {
        temuan.push({
          aturan: 'MT-12',
          dimensi: 'konsistensi',
          tingkat: 'RENDAH',
          pesan: `Taksonomi berubah sejak ${sejak}: ${tampil(kategoriTampil.get(h.k) ?? h.k)} tidak muncul lagi`,
          baris_terkait: [],
          sel_terkait: [],
          kolom: kolKategori.nama,
        });
      }
    }
  }

  // ================================= MT-09 / MT-10 keterlacakan (dataset)
  const adaLokasi = info.some((k) => k.lokasi);
  const kolId = info.find((k) => k.id && !k.id_urut);
  const kolUrut = info.find((k) => k.id && k.id_urut);
  const adaSumber = info.some((k) => k.sumber);
  if (!adaLokasi) {
    temuan.push({
      aturan: 'MT-09',
      dimensi: 'keterlacakan',
      tingkat: 'TINGGI',
      pesan: 'Tidak ada atribut lokasi di bawah level kota (kelurahan, kecamatan, alamat, atau koordinat)',
      baris_terkait: [],
      sel_terkait: [],
    });
  }
  if (!kolId) {
    temuan.push({
      aturan: 'MT-10',
      dimensi: 'keterlacakan',
      tingkat: 'SEDANG',
      pesan: kolUrut
        ? `Kolom ${kolUrut.nama} hanya nomor urut 1..n, bukan ID kejadian yang bisa ditelusuri`
        : 'Tidak ada kolom ID unik per baris',
      baris_terkait: [],
      sel_terkait: [],
    });
  }

  // ======================================= MT-11 data terlambat (dataset)
  let jedaHari: number | null = null;
  if (periodeAda.length) {
    const [th, bl] = periodeAda[periodeAda.length - 1].split('-').map(Number);
    const akhirPeriode = Date.UTC(th, bl, 0, 23, 59, 59) - 7 * 3600_000; // akhir bulan, WIB
    jedaHari = Math.max(0, Math.floor((tanggalUnggah - akhirPeriode) / 86400_000));
    if (jedaHari > PARAMS.DATA_TERLAMBAT_HARI) {
      temuan.push({
        aturan: 'MT-11',
        dimensi: 'ketepatan_waktu',
        tingkat: 'RENDAH',
        pesan: `Data terlambat: ${jedaHari} hari dari akhir periode (${labelPeriode(periodeAda[periodeAda.length - 1])}) sampai unggah`,
        baris_terkait: [],
        sel_terkait: [],
      });
    }
  }

  const meta: MetaSkor = {
    total_baris: n,
    total_sel: totalSel,
    sel_grid: panel,
    periode_total: periodeSemua.length,
    ada_kolom_waktu: adaKolomWaktu && periodeAda.length > 0,
    jeda_hari: jedaHari,
    poin_keterlacakan: {
      lokasi_bawah_kota: adaLokasi,
      id_unik: !!kolId,
      sumber_pencatat: adaSumber,
      waktu_kejadian: adaKolomWaktu,
    },
  };

  const temuanUrut = temuan.sort((a, b) => urutanAturan(a.aturan) - urutanAturan(b.aturan));
  const dummy = temuanUrut.map((d, i) => ({ ...d, id: String(i), dataset_id: '', status: 'BARU', riwayat: [] }) as Temuan);
  const { skor, status, alasan, ringkasan } = hitungSkor(meta, dummy, adaLokasi, panel ? kolKategori?.nama : undefined);

  const selBermasalah = new Set<string>();
  for (const d of temuanUrut) for (const s of d.sel_terkait) if (/^\d+:\d+$/.test(s)) selBermasalah.add(s);

  return {
    skor,
    status,
    alasan,
    temuan: temuanUrut,
    ringkasan,
    meta,
    jenis_kolom: Object.fromEntries(
      info.map((k) => [
        k.nama,
        [
          k.angka && 'angka',
          k.lokasi && 'lokasi',
          k.waktu && 'waktu',
          k.id && (k.id_urut ? 'nomor urut' : 'ID'),
          k.sumber && 'sumber',
          k.wilayah && `${k.wilayah.jenis} ${k.wilayah.tingkat}`,
          k === kolKategori && 'kategori',
          k === kolNilai && 'nilai',
        ].filter((x): x is string => !!x),
      ]),
    ),
    sel_bermasalah: [...selBermasalah],
  };
}

const URUTAN_ATURAN = ['MT-02', 'MT-04', 'MT-03', 'MT-05', 'MT-12', 'MT-06', 'MT-07', 'MT-08', 'MT-01', 'MT-09', 'MT-10', 'MT-11'];
const urutanAturan = (a: string) => {
  const i = URUTAN_ATURAN.indexOf(a);
  return i < 0 ? 99 : i;
};

function faktorKesegaran(jeda: number | null): number {
  if (jeda === null) return 100;
  for (const [batas, nilai] of PARAMS.KETEPATAN_WAKTU.batas) if (jeda <= batas) return nilai;
  return PARAMS.KETEPATAN_WAKTU.lewat;
}

export const NAMA_DIMENSI: Record<Dimensi, string> = {
  kelengkapan: 'Kelengkapan',
  akurasi: 'Akurasi',
  konsistensi: 'Konsistensi',
  ketepatan_waktu: 'Ketepatan waktu',
  keterlacakan: 'Keterlacakan',
};

/**
 * Hitung skor dari meta + temuan. Temuan berstatus DIBANTAH tidak dihitung (brief),
 * jadi fungsi ini dipanggil ulang setiap kali wali data memutuskan.
 */
export function hitungSkor(
  meta: MetaSkor,
  temuan: Temuan[],
  adaLokasi = meta.poin_keterlacakan.lokasi_bawah_kota,
  namaKategori?: string,
): { skor: SkorDQS; status: 'LAYAK' | 'KARANTINA'; alasan: string; ringkasan: RingkasanAudit } {
  const aktif = temuan.filter((t) => t.status !== 'DIBANTAH');
  const dibantah = (aturan: string) => temuan.some((t) => t.aturan === aturan && t.status === 'DIBANTAH');
  const n = Math.max(1, meta.total_baris);

  const selKosong = aktif.filter((t) => t.aturan === 'MT-01').reduce((a, t) => a + t.sel_terkait.length, 0);
  const barisDimensi = (d: Dimensi) => new Set(aktif.filter((t) => t.dimensi === d).flatMap((t) => t.baris_terkait)).size;

  const kelengkapan = meta.total_sel ? 100 * (1 - selKosong / meta.total_sel) : 100;
  const akurasi = 100 * (1 - barisDimensi('akurasi') / n);
  const konsistensi = 100 * (1 - barisDimensi('konsistensi') / n);

  let ketepatan_waktu: number = PARAMS.KETEPATAN_WAKTU.tanpa_kolom_waktu;
  if (meta.ada_kolom_waktu && meta.periode_total > 0) {
    const periodeTidakValid = new Set(aktif.flatMap((t) => t.periode_terkait ?? [])).size;
    const faktor = dibantah('MT-11') ? 100 : faktorKesegaran(meta.jeda_hari);
    ketepatan_waktu = ((meta.periode_total - periodeTidakValid) / meta.periode_total) * faktor;
  }

  const P = PARAMS.KETERLACAKAN_POIN;
  const pk = meta.poin_keterlacakan;
  const keterlacakan =
    (pk.lokasi_bawah_kota || dibantah('MT-09') ? P.lokasi_bawah_kota : 0) +
    (pk.id_unik || dibantah('MT-10') ? P.id_unik : 0) +
    (pk.sumber_pencatat ? P.sumber_pencatat : 0) +
    (pk.waktu_kejadian ? P.waktu_kejadian : 0);

  const mentah: Record<Dimensi, number> = { kelengkapan, akurasi, konsistensi, ketepatan_waktu, keterlacakan };
  const total = Math.round(
    (Object.keys(PARAMS.BOBOT_DQS) as Dimensi[]).reduce((a, d) => a + PARAMS.BOBOT_DQS[d] * mentah[d], 0),
  );
  const skor: SkorDQS = {
    kelengkapan: Math.round(kelengkapan),
    akurasi: Math.round(akurasi),
    konsistensi: Math.round(konsistensi),
    ketepatan_waktu: Math.round(ketepatan_waktu),
    keterlacakan: Math.round(keterlacakan),
    total,
  };
  const status = total < PARAMS.AMBANG_KARANTINA ? 'KARANTINA' : 'LAYAK';
  const terendah = (Object.keys(NAMA_DIMENSI) as Dimensi[]).sort((a, b) => skor[a] - skor[b])[0];
  const alasan =
    status === 'KARANTINA'
      ? `Di bawah ambang ${PARAMS.AMBANG_KARANTINA}; ${NAMA_DIMENSI[terendah].toLowerCase()} terendah, ${skor[terendah]}`
      : `Memenuhi ambang ${PARAMS.AMBANG_KARANTINA}; dimensi terendah ${NAMA_DIMENSI[terendah].toLowerCase()}, ${skor[terendah]}`;

  const barisCacat = new Set(aktif.flatMap((t) => t.baris_terkait)).size;
  return {
    skor,
    status,
    alasan,
    ringkasan: {
      total_baris: meta.total_baris,
      baris_cacat: barisCacat,
      total_sel: meta.total_sel,
      sel_kosong: selKosong,
      sel_grid: meta.sel_grid,
      label_grid: meta.sel_grid ? `bulan × ${(namaKategori ?? 'kategori').replace(/_/g, ' ')}` : undefined,
      ada_lokasi_bawah_kota: adaLokasi,
    },
  };
}
