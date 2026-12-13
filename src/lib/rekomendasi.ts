// Mesin rekomendasi Pusat Keputusan: kejadian masuk → beberapa opsi pengerahan
// (posko mana, berapa orang, sarana apa, lewat jalan mana), lengkap dengan alasan dan skor yang bisa diperiksa.
// Menggantikan keputusan "kata orang yang sedang jaga" dengan perhitungan yang tercatat (akar masalah 2),
// memakai kunci bersama posko/aset/kejadian (akar masalah 1) dan label sumber tiap angka (akar masalah 3).

import { JENIS } from '../config/jenis';
import { KEBUTUHAN, URUTAN_SKALA, type Skala } from '../config/kebutuhan';
import { NAMA_PD } from '../config/params';
import { CC112, DAMKAR, FASKES, POSKO, RUMAH_POMPA, alatPerId, indeksRisiko, type Faskes, type PosDamkar, type Posko, type RumahPompa } from '../data/bpbd';
import type { JenisKejadian, KodePD } from '../types';
import { jarakM } from './geo';
import {
  kepadatanJam, pohonRute, ruteDariPohon, singkatJalan, type Graf, type Profil, type Rute,
} from './rute';
import { ID_GUDANG, stokTersedia, type Terpakai } from './sarana';

export const PARAMS_KEPUTUSAN = {
  /** Standar waktu respons Command Center 112 (AKTUAL, paparan CC112 2026). */
  TARGET_MENIT: CC112.standar_respons_menit,
  SKOR: {
    PER_MENIT_TERLAMBAT: 4,
    RAMAI: 15,
    PER_RUAS_RAWAN: 3,
    PER_PERSONEL_KURANG: 10,
    PER_SARANA_KURANG: 6,
    BUKAN_WILAYAH: 3,
    GABUNGAN: 2,
  },
  /** Posko tambahan hanya diambil dari posko yang tiba ≤ menit ini. */
  BATAS_TAMBAHAN_MENIT: 40,
  RADIUS_POMPA_M: 2500,
  LABEL: 'ASUMSI',
} as const;

export const jamWIBDari = (ms: number) => new Date(ms + 7 * 3600_000).getUTCHours() + new Date(ms + 7 * 3600_000).getUTCMinutes() / 60;

export type StatusWilayah = 'SELURUH' | 'SEBAGIAN' | 'KOLABORASI' | null;
export function wilayahPosko(p: Posko, kelurahan_code: string): StatusWilayah {
  if (p.wilayah.seluruh.includes(kelurahan_code)) return 'SELURUH';
  if (p.wilayah.sebagian.includes(kelurahan_code)) return 'SEBAGIAN';
  if (p.wilayah.kolaborasi.includes(kelurahan_code)) return 'KOLABORASI';
  return null;
}
export const KATA_WILAYAH: Record<Exclude<StatusWilayah, null>, string> = {
  SELURUH: 'wilayah layanan penuh',
  SEBAGIAN: 'wilayah layanan sebagian',
  KOLABORASI: 'wilayah kolaborasi',
};

export interface Sibuk {
  /** personel yang sedang bertugas di kejadian lain, per posko */
  personel: Map<string, number>;
  alat: Terpakai;
}

export interface InputRekomendasi {
  jenis: JenisKejadian;
  skala: Skala;
  lat: number;
  lng: number;
  kelurahan_code: string;
  waktu: number;
  sibuk?: Sibuk;
}

export interface KandidatPosko {
  posko: Posko;
  cepat: Rute | null;
  sepi: Rute | null;
  wilayah: StatusWilayah;
  personel_tersedia: number;
}

export interface AmbilAlat {
  posko_id: string;
  alat_id: string;
  jumlah: number;
}

export interface ButirOpsi {
  label: string;
  perlu: number;
  ambil: AmbilAlat[];
  kurang: number;
}

export interface TimOpsi {
  posko: Posko;
  personel: number;
  rute: Rute;
  peran: 'UTAMA' | 'TAMBAHAN' | 'KIRIM_ALAT';
}

export type TipeOpsi = 'TERCEPAT' | 'SEPI' | 'WILAYAH' | 'CADANGAN' | 'GABUNGAN';

export interface Opsi {
  id: string; // A, B, C
  tipe: TipeOpsi;
  judul: string;
  ringkas: string;
  profil: Profil;
  tim: TimOpsi[];
  personel: number;
  personel_kurang: number;
  kendaraan: string;
  sarana: ButirOpsi[];
  sarana_kurang: number;
  menit: number;
  skor: number;
  rincian_skor: { label: string; nilai: number }[];
  alasan: string[];
  peringatan: string[];
  disarankan: boolean;
}

export interface PeranOPD {
  pd: KodePD | string;
  nama: string;
  tugas: string;
  utama: boolean;
}

export interface HasilRekomendasi {
  input: InputRekomendasi;
  jam: number;
  kepadatan: number;
  malam: boolean;
  personel_perlu: number;
  kendaraan: string;
  sarana_perlu: { label: string; jumlah: number; alat: string[] }[];
  diluar_darlog: string[];
  kandidat: KandidatPosko[];
  opsi: Opsi[];
  damkar: { pos: PosDamkar; rute: Rute }[];
  faskes: { faskes: Faskes; rute: Rute }[];
  pompa: { rp: RumahPompa; jarak_m: number }[];
  opd: PeranOPD[];
  risiko: { banjir: number; cuaca: number };
  waktu_hitung_ms: number;
}

function butirSarana(input: InputRekomendasi, malam: boolean) {
  const k = KEBUTUHAN[input.jenis];
  const i = URUTAN_SKALA.indexOf(input.skala);
  return k.sarana
    .filter((b) => (!b.malam || malam) && b.jumlah[i] > 0)
    .map((b) => ({ label: b.label, jumlah: b.jumlah[i], alat: b.alat }));
}

/** Ambil sarana dari daftar posko berurutan (posko utama dulu, lalu tambahan, lalu gudang induk). */
function ambilSarana(
  perlu: ReturnType<typeof butirSarana>,
  urutPosko: string[],
  terpakai: Terpakai | undefined,
): ButirOpsi[] {
  const sementara: Terpakai = new Map();
  const pakai = (pid: string, aid: string) => (terpakai?.get(pid)?.get(aid) ?? 0) + (sementara.get(pid)?.get(aid) ?? 0);
  return perlu.map((b) => {
    let sisa = b.jumlah;
    const ambil: AmbilAlat[] = [];
    for (const pid of urutPosko) {
      for (const aid of b.alat) {
        if (sisa <= 0) break;
        const ada = Math.max(0, stokTersedia(pid, aid) - pakai(pid, aid));
        const n = Math.min(ada, sisa);
        if (n > 0) {
          ambil.push({ posko_id: pid, alat_id: aid, jumlah: n });
          sisa -= n;
          const m = sementara.get(pid) ?? new Map<string, number>();
          m.set(aid, (m.get(aid) ?? 0) + n);
          sementara.set(pid, m);
        }
      }
    }
    return { label: b.label, perlu: b.jumlah, ambil, kurang: sisa };
  });
}

const fmtMenit = (m: number) => `${Math.round(m)} menit`;

export function hitungRekomendasi(g: Graf, input: InputRekomendasi): HasilRekomendasi {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const P = PARAMS_KEPUTUSAN;
  const keb = KEBUTUHAN[input.jenis];
  const iSkala = URUTAN_SKALA.indexOf(input.skala);
  const jam = jamWIBDari(input.waktu);
  const malam = jam >= 18 || jam < 6;
  const personelPerlu = keb.personel[iSkala];
  const perlu = butirSarana(input, malam);
  const motor = keb.moda === 'MOTOR';
  const profilCepat: Profil = motor ? 'MOTOR' : 'TERCEPAT';
  const profilSepi: Profil = motor ? 'MOTOR_SEPI' : 'SEPI';

  const pohonCepat = pohonRute(g, input.lat, input.lng, profilCepat, jam);
  const pohonSepi = pohonRute(g, input.lat, input.lng, profilSepi, jam);
  const pohonMobil = motor ? pohonRute(g, input.lat, input.lng, 'TERCEPAT', jam) : pohonCepat;

  const sibukPersonel = input.sibuk?.personel ?? new Map<string, number>();
  const kandidat: KandidatPosko[] = POSKO.map((p) => ({
    posko: p,
    cepat: ruteDariPohon(g, pohonCepat, p.lat, p.lng),
    sepi: ruteDariPohon(g, pohonSepi, p.lat, p.lng),
    wilayah: wilayahPosko(p, input.kelurahan_code),
    personel_tersedia: Math.max(0, p.personel - (sibukPersonel.get(p.id) ?? 0)),
  })).sort((a, b) => (a.cepat?.menit ?? Infinity) - (b.cepat?.menit ?? Infinity));

  const adaOrang = kandidat.filter((k) => k.personel_tersedia > 0 && k.cepat && k.sepi);
  const perId = new Map(kandidat.map((k) => [k.posko.id, k]));

  /** Susun satu opsi dari posko utama + rute, menambah posko lain bila personel kurang. */
  function susun(tipe: TipeOpsi, utama: KandidatPosko, pakaiSepi: boolean, paksaGabung = false): Opsi {
    const ruteUtama = (pakaiSepi ? utama.sepi : utama.cepat)!;
    const tim: TimOpsi[] = [];
    const dariUtama = Math.min(personelPerlu, utama.personel_tersedia, paksaGabung ? Math.ceil(personelPerlu / 2) : Infinity);
    tim.push({ posko: utama.posko, personel: dariUtama, rute: ruteUtama, peran: 'UTAMA' });
    let kurang = personelPerlu - dariUtama;
    for (const k of adaOrang) {
      if (kurang <= 0) break;
      if (k.posko.id === utama.posko.id) continue;
      const r = (pakaiSepi ? k.sepi : k.cepat)!;
      if (r.menit > P.BATAS_TAMBAHAN_MENIT) continue;
      const n = Math.min(kurang, k.personel_tersedia);
      tim.push({ posko: k.posko, personel: n, rute: r, peran: 'TAMBAHAN' });
      kurang -= n;
    }
    const urut = [...tim.map((t) => t.posko.id)];
    if (!urut.includes(ID_GUDANG)) urut.push(ID_GUDANG);
    const sarana = ambilSarana(perlu, urut, input.sibuk?.alat);
    // posko yang hanya mengirim alat (gudang induk)
    const poskoAlat = new Set(sarana.flatMap((b) => b.ambil.map((a) => a.posko_id)));
    for (const pid of poskoAlat) {
      if (tim.some((t) => t.posko.id === pid)) continue;
      const k = perId.get(pid);
      const r = k?.cepat;
      if (k && r) tim.push({ posko: k.posko, personel: 0, rute: r, peran: 'KIRIM_ALAT' });
    }
    const saranaKurang = sarana.filter((b) => b.kurang > 0).length;
    const personel = personelPerlu - kurang;

    // skor
    const rincian: { label: string; nilai: number }[] = [];
    const telat = Math.max(0, ruteUtama.menit - P.TARGET_MENIT);
    if (telat > 0) rincian.push({ label: `Tiba ${fmtMenit(ruteUtama.menit)}, lewat target ${P.TARGET_MENIT} menit`, nilai: -P.SKOR.PER_MENIT_TERLAMBAT * telat });
    if (ruteUtama.porsi_ramai > 0.02) rincian.push({ label: `${Math.round(ruteUtama.porsi_ramai * 100)}% rute di jalan ramai`, nilai: -P.SKOR.RAMAI * ruteUtama.porsi_ramai });
    if (ruteUtama.ruas_rawan.length) rincian.push({ label: `Melewati ${ruteUtama.ruas_rawan.length} ruas rawan kecelakaan`, nilai: -P.SKOR.PER_RUAS_RAWAN * ruteUtama.ruas_rawan.length });
    if (kurang > 0) rincian.push({ label: `Personel kurang ${kurang} orang`, nilai: -P.SKOR.PER_PERSONEL_KURANG * kurang });
    if (saranaKurang > 0) rincian.push({ label: `${saranaKurang} jenis sarana kurang`, nilai: -P.SKOR.PER_SARANA_KURANG * saranaKurang });
    if (!utama.wilayah) rincian.push({ label: 'Posko di luar wilayah layanannya', nilai: -P.SKOR.BUKAN_WILAYAH });
    if (tim.filter((t) => t.personel > 0).length > 1) rincian.push({ label: 'Koordinasi lebih dari satu posko', nilai: -P.SKOR.GABUNGAN });
    const skor = Math.max(0, Math.min(100, 100 + rincian.reduce((a, b) => a + b.nilai, 0)));

    // alasan & peringatan
    const alasan: string[] = [];
    const peringatan: string[] = [];
    const lewat = ruteUtama.lewat.map(singkatJalan).join(' → ');
    alasan.push(`Tiba ±${fmtMenit(ruteUtama.menit)} (${(ruteUtama.panjang_m / 1000).toFixed(1)} km${lewat ? ` lewat ${lewat}` : ''}).`);
    if (utama.wilayah) alasan.push(`${utama.posko.nama.replace('Posko Terpadu ', 'Posko ')} memegang ${KATA_WILAYAH[utama.wilayah]} kelurahan ini.`);
    if (pakaiSepi && ruteUtama.porsi_ramai < 0.35) alasan.push(`Hanya ${Math.round(ruteUtama.porsi_ramai * 100)}% rute di jalan ramai pada jam ini.`);
    if (ruteUtama.ruas_rawan.length === 0) alasan.push('Tidak melewati 10 ruas paling rawan kecelakaan (data CC112 2026).');
    if (ruteUtama.menit > P.TARGET_MENIT) peringatan.push(`Lebih lambat dari standar respons ${P.TARGET_MENIT} menit CC112.`);
    for (const r of ruteUtama.ruas_rawan) peringatan.push(`Melewati Jl. ${r}: ${CC112.ruas_rawan[r]} kecelakaan tercatat tahun 2026.`);
    if (ruteUtama.ruas_ramai.length && ruteUtama.porsi_ramai >= 0.35) peringatan.push(`Jalan ramai jam ini: ${ruteUtama.ruas_ramai.slice(0, 3).map(singkatJalan).join(', ')}.`);
    for (const t of tim.filter((x) => x.peran === 'TAMBAHAN')) {
      peringatan.push(`${t.personel} personel tambahan dari ${t.posko.nama.replace('Posko Terpadu ', 'Posko ')} (tiba ±${fmtMenit(t.rute.menit)}).`);
    }
    if (kurang > 0) peringatan.push(`Masih kurang ${kurang} personel: minta bantuan TRC atau Satgas OPD.`);
    for (const b of sarana.filter((x) => x.kurang > 0)) peringatan.push(`${b.label} kurang ${b.kurang} (stok posko habis atau sedang dipakai).`);
    for (const t of tim.filter((x) => x.peran === 'KIRIM_ALAT')) {
      const barang = sarana.flatMap((b) => b.ambil.filter((a) => a.posko_id === t.posko.id).map((a) => `${b.label.toLowerCase()} ${a.jumlah}`));
      peringatan.push(`Susulan dari ${t.posko.nama.replace('Posko Terpadu ', 'Posko ')} (±${fmtMenit(t.rute.menit)}): ${barang.join(', ')}.`);
    }

    const nama = utama.posko.nama.replace('Posko Terpadu ', 'Posko ');
    const judul = {
      TERCEPAT: 'Tercepat',
      SEPI: 'Lewat jalan sepi',
      WILAYAH: 'Posko penanggung jawab wilayah',
      CADANGAN: 'Posko cadangan',
      GABUNGAN: 'Gabungan dua posko',
    }[tipe];
    return {
      id: '',
      tipe,
      judul,
      ringkas: `${nama} · ${personel} orang · ±${fmtMenit(ruteUtama.menit)}`,
      profil: pakaiSepi ? profilSepi : profilCepat,
      tim,
      personel,
      personel_kurang: kurang,
      kendaraan: keb.kendaraan[iSkala],
      sarana,
      sarana_kurang: saranaKurang,
      menit: ruteUtama.menit,
      skor: Math.round(skor),
      rincian_skor: rincian.map((r) => ({ ...r, nilai: Math.round(r.nilai * 10) / 10 })),
      alasan,
      peringatan,
      disarankan: false,
    };
  }

  const opsi: Opsi[] = [];
  const sama = (a: Rute, b: Rute) => Math.abs(a.panjang_m - b.panjang_m) / Math.max(1, a.panjang_m) < 0.03 && Math.abs(a.porsi_ramai - b.porsi_ramai) < 0.05;
  if (adaOrang.length) {
    // A: posko yang paling cepat tiba (kekurangan personel ditutup posko lain)
    const a = adaOrang[0];
    opsi.push(susun('TERCEPAT', a, false));

    // B: jalan sepi — posko dengan waktu × keramaian terkecil
    const b = [...adaOrang].sort((x, y) => x.sepi!.menit * (1 + x.sepi!.porsi_ramai) - y.sepi!.menit * (1 + y.sepi!.porsi_ramai))[0];
    const ruteB = b.sepi!;
    if (!(b.posko.id === a.posko.id && sama(ruteB, a.cepat!)) && ruteB.porsi_ramai < a.cepat!.porsi_ramai - 0.05) {
      opsi.push(susun('SEPI', b, true));
    }

    // C: posko penanggung jawab wilayah
    const urutWil: StatusWilayah[] = ['SELURUH', 'SEBAGIAN', 'KOLABORASI'];
    const wil = adaOrang
      .filter((k) => k.wilayah && k.cepat!.menit <= P.BATAS_TAMBAHAN_MENIT && !opsi.some((o) => o.tim[0].posko.id === k.posko.id))
      .sort((x, y) => urutWil.indexOf(x.wilayah) - urutWil.indexOf(y.wilayah) || x.cepat!.menit - y.cepat!.menit)[0];
    if (wil) opsi.push(susun('WILAYAH', wil, false));

    // Lengkapi sampai 3 opsi: gabungan (skala besar) atau posko cadangan
    if (opsi.length < 3 && input.skala === 'BESAR' && adaOrang.length > 1) opsi.push(susun('GABUNGAN', a, false, true));
    if (opsi.length < 3) {
      const dipakai = new Set(opsi.map((o) => o.tim[0].posko.id));
      const c = adaOrang.find((k) => !dipakai.has(k.posko.id));
      if (c) opsi.push(susun('CADANGAN', c, false));
    }
    if (opsi.length < 3 && !opsi.some((o) => o.tipe === 'SEPI')) {
      const s = susun('SEPI', a, true);
      if (!sama(s.tim[0].rute, opsi[0].tim[0].rute)) opsi.push(s);
    }
  }
  opsi.forEach((o, i) => (o.id = String.fromCharCode(65 + i)));
  const terbaik = [...opsi].sort((x, y) => y.skor - x.skor || x.menit - y.menit)[0];
  if (terbaik) terbaik.disarankan = true;

  // Mitra lapangan
  const damkar = keb.damkar
    ? DAMKAR.map((d) => ({ pos: d, rute: ruteDariPohon(g, pohonMobil, d.lat, d.lng) }))
        .filter((x): x is { pos: PosDamkar; rute: Rute } => !!x.rute)
        .sort((a, b) => a.rute.menit - b.rute.menit)
        .slice(0, 2)
    : [];
  let faskes: { faskes: Faskes; rute: Rute }[] = [];
  if (keb.faskes) {
    const pohonRS = pohonRute(g, input.lat, input.lng, 'TERCEPAT', jam, 'DARI_TITIK');
    faskes = FASKES.filter((f) => f.buka_24jam)
      .map((f) => ({ faskes: f, rute: ruteDariPohon(g, pohonRS, f.lat, f.lng) }))
      .filter((x): x is { faskes: Faskes; rute: Rute } => !!x.rute)
      .map((x) => ({ ...x, rute: { ...x.rute, menit: x.rute.menit - 3 } }))
      .sort((a, b) => a.rute.menit - b.rute.menit)
      .slice(0, 3);
  }
  const pompa = keb.pompa
    ? RUMAH_POMPA.map((rp) => ({ rp, jarak_m: jarakM(input, rp) }))
        .filter((x) => x.jarak_m <= P.RADIUS_POMPA_M)
        .sort((a, b) => a.jarak_m - b.jarak_m)
        .slice(0, 3)
    : [];

  // Peran OPD (tiket dibuka ke semua OPD; yang punya tugas ditandai utama)
  const pdLangkah = new Set<KodePD>();
  for (const l of Object.values(JENIS[input.jenis].langkah)) for (const pd of l?.pd ?? []) pdLangkah.add(pd);
  const utamaOpsi = terbaik?.tim[0];
  const opd: PeranOPD[] = [
    {
      pd: 'BPBD',
      nama: NAMA_PD.BPBD,
      tugas: utamaOpsi ? `${utamaOpsi.posko.nama.replace('Posko Terpadu ', 'Posko ')} memberangkatkan ${terbaik!.personel} personel (${keb.kendaraan[iSkala]}).` : 'Tentukan posko yang berangkat.',
      utama: true,
    },
    { pd: 'CC112', nama: NAMA_PD.CC112, tugas: 'Tautkan tiket SIPPHONE, hubungi balik pelapor, pantau sampai tiket ditutup.', utama: true },
  ];
  if (keb.damkar || pdLangkah.has('DPKP')) {
    const d = damkar[0];
    opd.push({
      pd: 'DPKP',
      nama: NAMA_PD.DPKP,
      tugas: d ? `${d.pos.nama} (±${fmtMenit(d.rute.menit)})${input.jenis.startsWith('KEBAKARAN') ? ' memimpin pemadaman.' : ' membantu penyedotan.'}` : 'Kerahkan pos damkar terdekat.',
      utama: input.jenis.startsWith('KEBAKARAN'),
    });
  }
  if (keb.pompa || pdLangkah.has('DSDABM')) {
    opd.push({
      pd: 'DSDABM',
      nama: NAMA_PD.DSDABM,
      tugas: pompa.length
        ? `Pastikan ${pompa.map((p) => p.rp.nama).join(', ')} menyala; pantau saluran sampai surut.`
        : input.jenis === 'POHON_TUMBANG' ? 'Buka akses jalan setelah pohon dipotong.' : 'Pantau saluran di sekitar lokasi.',
      utama: keb.pompa || input.jenis === 'POHON_TUMBANG',
    });
  }
  if (keb.dinsos[iSkala] || pdLangkah.has('DINSOS')) {
    opd.push({ pd: 'DINSOS', nama: NAMA_PD.DINSOS, tugas: keb.dinsos[iSkala] ? 'Siapkan bantuan dan data warga terdampak.' : 'Siaga bila ada warga terdampak.', utama: keb.dinsos[iSkala] });
  }
  if (faskes.length) opd.push({ pd: 'FASKES', nama: 'Faskes rujukan', tugas: `${faskes[0].faskes.nama} (±${fmtMenit(faskes[0].rute.menit)} dari lokasi).`, utama: true });
  for (const m of keb.mitra) if (!m.includes('PSC')) opd.push({ pd: 'MITRA', nama: m, tugas: 'Dihubungi lewat jalur koordinasi CC112.', utama: false });
  for (const pd of ['DPKP', 'DSDABM', 'DINSOS'] as KodePD[]) {
    if (!opd.some((o) => o.pd === pd)) opd.push({ pd, nama: NAMA_PD[pd], tugas: 'Tembusan: siaga, tidak ada tugas langsung.', utama: false });
  }

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    input,
    jam,
    kepadatan: kepadatanJam(jam),
    malam,
    personel_perlu: personelPerlu,
    kendaraan: keb.kendaraan[iSkala],
    sarana_perlu: perlu,
    diluar_darlog: keb.diluarDarlog,
    kandidat,
    opsi,
    damkar,
    faskes,
    pompa,
    opd,
    risiko: { banjir: indeksRisiko(input.kelurahan_code, 'BANJIR'), cuaca: indeksRisiko(input.kelurahan_code, 'CUACA_EKSTREM') },
    waktu_hitung_ms: Math.round(t1 - t0),
  };
}

/** Nama alat untuk tampilan: "Perahu Karet Hypalon (ALT-020)". */
export const namaAlat = (id: string) => alatPerId.get(id)?.nama ?? id;

/** Ringkas pengambilan sarana per posko: Map<posko_id, Map<alat_id, jumlah>>. */
export function alatPerPosko(o: Opsi): Map<string, Map<string, number>> {
  const m = new Map<string, Map<string, number>>();
  for (const b of o.sarana) {
    for (const a of b.ambil) {
      const x = m.get(a.posko_id) ?? new Map<string, number>();
      x.set(a.alat_id, (x.get(a.alat_id) ?? 0) + a.jumlah);
      m.set(a.posko_id, x);
    }
  }
  return m;
}
