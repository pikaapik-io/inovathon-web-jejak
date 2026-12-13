// Penilaian tingkat bahaya saat menerima telepon CC112 (triase).
// Operator menanyakan beberapa hal sederhana ke penelepon; tiap jawaban memberi poin. Jumlah poin menentukan
// tingkat RINGAN / SEDANG / BESAR, dan jawaban tertentu menandai "nyawa terancam" (prioritas tertinggi).
// Rekomendasi bantuan baru dihitung SETELAH tingkat ini diketahui, karena jumlah orang, kendaraan, dan alat
// bergantung pada tingkatnya (config/kebutuhan.ts).
//
// Pertanyaan, poin, dan ambang = ASUMSI tim, disusun dari kategori kejadian CC112 dan praktik umum
// penerimaan panggilan darurat. Wajib dikalibrasi bersama BPBD sebelum dipakai resmi.

import type { NamaIkon } from '../components/Ikon';
import type { Skala } from '../config/kebutuhan';
import { indeksRisiko, kelasRisiko } from '../data/bpbd';
import type { JenisKejadian } from '../types';

export type KelompokJenis = 'BANJIR' | 'KEBAKARAN' | 'KEBAKARAN_LAHAN' | 'POHON_TUMBANG' | 'RUMAH_RUSAK' | 'KECELAKAAN' | 'DARURAT_MEDIS';

export interface Pilihan {
  id: string;
  label: string;
  poin: number;
  /** alasan yang ditampilkan bila pilihan ini ikut menaikkan tingkat */
  alasan?: string;
  nyawa?: boolean;
  /** tingkat paling rendah bila pilihan ini dipilih */
  minimal?: Skala;
}

export interface Pertanyaan {
  id: string;
  judul: string;
  /** kalimat yang diucapkan operator ke penelepon */
  ucap: string;
  pilihan: Pilihan[];
}

export interface InfoKelompok {
  label: string;
  ket: string;
  ikon: NamaIkon;
  warna: string;
  pertanyaan: Pertanyaan[];
  /** kalimat pembuka operator untuk jenis ini */
  ucapJenis: string;
}

const KORBAN: Pertanyaan = {
  id: 'korban',
  judul: 'Ada yang terluka atau terjebak?',
  ucap: 'Apakah ada orang yang terluka, terjebak, atau pingsan?',
  pilihan: [
    { id: 'tidak', label: 'Tidak ada', poin: 0 },
    { id: 'sedikit', label: 'Ya, 1–2 orang', poin: 4, nyawa: true, alasan: 'ada 1–2 orang terluka atau terjebak' },
    { id: 'banyak', label: 'Ya, 3 orang atau lebih', poin: 7, nyawa: true, minimal: 'BESAR', alasan: 'ada 3 orang atau lebih terluka atau terjebak' },
  ],
};

const RENTAN: Pertanyaan = {
  id: 'rentan',
  judul: 'Ada lansia, balita, ibu hamil, atau orang sakit?',
  ucap: 'Di lokasi ada lansia, balita, ibu hamil, atau orang sakit?',
  pilihan: [
    { id: 'tidak', label: 'Tidak ada', poin: 0 },
    { id: 'tidak_tahu', label: 'Tidak tahu', poin: 0 },
    { id: 'ya', label: 'Ada', poin: 1, alasan: 'ada lansia / balita / orang sakit' },
  ],
};

export const KELOMPOK: Record<KelompokJenis, InfoKelompok> = {
  BANJIR: {
    label: 'Banjir / genangan',
    ket: 'air masuk rumah atau menutup jalan',
    ikon: 'air',
    warna: '#1D6FD8',
    ucapJenis: 'Airnya menggenangi jalan saja atau sudah masuk rumah?',
    pertanyaan: [
      {
        id: 'tinggi',
        judul: 'Seberapa tinggi airnya?',
        ucap: 'Airnya setinggi apa? Semata kaki, selutut, sepinggang, atau lebih?',
        pilihan: [
          { id: 'kaki', label: 'Semata kaki', poin: 0 },
          { id: 'lutut', label: 'Selutut', poin: 2, alasan: 'air selutut' },
          { id: 'pinggang', label: 'Sepinggang', poin: 4, alasan: 'air sepinggang' },
          { id: 'dada', label: 'Sedada atau lebih', poin: 7, minimal: 'BESAR', alasan: 'air sedada atau lebih' },
        ],
      },
      {
        id: 'rumah',
        judul: 'Air masuk rumah?',
        ucap: 'Apakah air sudah masuk ke dalam rumah?',
        pilihan: [
          { id: 'tidak', label: 'Belum', poin: 0 },
          { id: 'beberapa', label: 'Beberapa rumah', poin: 2, alasan: 'air masuk beberapa rumah' },
          { id: 'banyak', label: 'Banyak rumah', poin: 4, alasan: 'air masuk banyak rumah' },
        ],
      },
      {
        id: 'luas',
        judul: 'Seberapa luas?',
        ucap: 'Yang kebanjiran seberapa luas? Satu gang, satu RT, atau lebih?',
        pilihan: [
          { id: 'gang', label: 'Satu jalan / gang', poin: 0 },
          { id: 'rt', label: 'Satu RT', poin: 1, alasan: 'satu RT terdampak' },
          { id: 'beberapa_rt', label: 'Beberapa RT', poin: 3, alasan: 'beberapa RT terdampak' },
          { id: 'rw', label: 'Satu RW atau lebih', poin: 5, alasan: 'satu RW atau lebih terdampak' },
        ],
      },
      {
        id: 'tren',
        judul: 'Airnya naik atau surut?',
        ucap: 'Airnya masih naik, tetap, atau mulai surut?',
        pilihan: [
          { id: 'surut', label: 'Mulai surut', poin: -1 },
          { id: 'tetap', label: 'Tetap', poin: 0 },
          { id: 'naik', label: 'Terus naik', poin: 2, alasan: 'air terus naik' },
        ],
      },
      KORBAN,
      RENTAN,
    ],
  },
  KEBAKARAN: {
    label: 'Kebakaran rumah / gedung',
    ket: 'rumah, toko, gudang, kendaraan',
    ikon: 'api',
    warna: '#D9480F',
    ucapJenis: 'Apa yang terbakar?',
    pertanyaan: [
      {
        id: 'objek',
        judul: 'Apa yang terbakar?',
        ucap: 'Yang terbakar apa? Kendaraan, rumah, atau gedung?',
        pilihan: [
          { id: 'kendaraan', label: 'Kendaraan', poin: 1, alasan: 'kendaraan terbakar' },
          { id: 'rumah', label: 'Rumah / toko', poin: 3, alasan: 'rumah atau toko terbakar' },
          { id: 'gedung', label: 'Gudang / pabrik / gedung tinggi', poin: 5, alasan: 'gudang, pabrik, atau gedung tinggi' },
        ],
      },
      {
        id: 'api',
        judul: 'Apinya sebesar apa?',
        ucap: 'Apinya masih kecil, makin besar, atau sudah merambat ke bangunan lain?',
        pilihan: [
          { id: 'kecil', label: 'Masih kecil', poin: 0 },
          { id: 'besar', label: 'Makin besar', poin: 3, alasan: 'api makin besar' },
          { id: 'merambat', label: 'Merambat ke bangunan lain', poin: 6, minimal: 'BESAR', alasan: 'api merambat ke bangunan lain' },
        ],
      },
      {
        id: 'orang',
        judul: 'Masih ada orang di dalam?',
        ucap: 'Apakah semua orang sudah keluar? Masih ada yang di dalam?',
        pilihan: [
          { id: 'keluar', label: 'Semua sudah keluar', poin: 0 },
          { id: 'tidak_tahu', label: 'Belum pasti', poin: 2, alasan: 'belum pasti semua orang keluar' },
          { id: 'ada', label: 'Masih ada orang di dalam', poin: 5, nyawa: true, alasan: 'masih ada orang di dalam' },
        ],
      },
      {
        id: 'padat',
        judul: 'Permukiman padat / gang sempit?',
        ucap: 'Lokasinya di permukiman padat atau gang sempit?',
        pilihan: [
          { id: 'tidak', label: 'Tidak', poin: 0 },
          { id: 'ya', label: 'Ya, padat / sempit', poin: 2, alasan: 'permukiman padat, api mudah menyebar' },
        ],
      },
      KORBAN,
    ],
  },
  KEBAKARAN_LAHAN: {
    label: 'Kebakaran lahan / sampah',
    ket: 'ilalang, lahan kosong, tumpukan sampah',
    ikon: 'api',
    warna: '#B45309',
    ucapJenis: 'Yang terbakar lahan kosong, ilalang, atau tumpukan sampah?',
    pertanyaan: [
      {
        id: 'luas',
        judul: 'Seberapa luas yang terbakar?',
        ucap: 'Kira-kira seluas apa? Lebih kecil dari lapangan voli, seluas lapangan bola, atau lebih?',
        pilihan: [
          { id: 'kecil', label: 'Lebih kecil dari lapangan voli', poin: 0 },
          { id: 'sedang', label: 'Kira-kira lapangan bola', poin: 3, alasan: 'seluas lapangan bola' },
          { id: 'luas', label: 'Lebih luas', poin: 5, alasan: 'lebih luas dari lapangan bola' },
        ],
      },
      {
        id: 'dekat',
        judul: 'Dekat rumah warga?',
        ucap: 'Apinya dekat rumah warga?',
        pilihan: [
          { id: 'jauh', label: 'Jauh', poin: 0 },
          { id: 'dekat', label: 'Dekat rumah', poin: 3, alasan: 'dekat rumah warga' },
        ],
      },
      {
        id: 'angin',
        judul: 'Anginnya kencang?',
        ucap: 'Anginnya sedang kencang?',
        pilihan: [
          { id: 'tenang', label: 'Tidak', poin: 0 },
          { id: 'kencang', label: 'Kencang', poin: 2, alasan: 'angin kencang, api mudah menyebar' },
        ],
      },
      {
        id: 'asap',
        judul: 'Asap mengganggu jalan / rumah?',
        ucap: 'Asapnya sampai menutup jalan atau masuk rumah warga?',
        pilihan: [
          { id: 'tidak', label: 'Tidak', poin: 0 },
          { id: 'ya', label: 'Ya', poin: 1, alasan: 'asap mengganggu jalan atau rumah' },
        ],
      },
    ],
  },
  POHON_TUMBANG: {
    label: 'Pohon tumbang',
    ket: 'menutup jalan, menimpa rumah/kendaraan',
    ikon: 'pohon',
    warna: '#2F7D32',
    ucapJenis: 'Pohonnya tumbang menutup jalan atau menimpa sesuatu?',
    pertanyaan: [
      {
        id: 'menimpa',
        judul: 'Pohon menimpa apa?',
        ucap: 'Pohonnya menimpa sesuatu? Kendaraan, rumah, atau orang?',
        pilihan: [
          { id: 'tidak', label: 'Tidak menimpa', poin: 0 },
          { id: 'kendaraan', label: 'Kendaraan', poin: 2, alasan: 'menimpa kendaraan' },
          { id: 'rumah', label: 'Rumah', poin: 3, alasan: 'menimpa rumah' },
          { id: 'orang', label: 'Orang', poin: 6, nyawa: true, alasan: 'menimpa orang' },
        ],
      },
      {
        id: 'jalan',
        judul: 'Menutup jalan?',
        ucap: 'Jalannya tertutup semua atau masih bisa dilewati?',
        pilihan: [
          { id: 'tidak', label: 'Tidak', poin: 0 },
          { id: 'sebagian', label: 'Sebagian', poin: 1, alasan: 'menutup sebagian jalan' },
          { id: 'penuh', label: 'Seluruh jalan', poin: 3, alasan: 'menutup seluruh jalan' },
        ],
      },
      {
        id: 'kabel',
        judul: 'Mengenai kabel listrik?',
        ucap: 'Apakah pohonnya mengenai kabel listrik?',
        pilihan: [
          { id: 'tidak', label: 'Tidak', poin: 0 },
          { id: 'ya', label: 'Ya', poin: 3, alasan: 'mengenai kabel listrik' },
        ],
      },
      {
        id: 'ukuran',
        judul: 'Ukuran pohonnya?',
        ucap: 'Pohonnya besar? Lebih besar dari pelukan orang dewasa?',
        pilihan: [
          { id: 'kecil', label: 'Kecil', poin: 0 },
          { id: 'besar', label: 'Besar', poin: 2, alasan: 'pohon besar' },
          { id: 'banyak', label: 'Beberapa pohon', poin: 4, alasan: 'beberapa pohon tumbang' },
        ],
      },
    ],
  },
  RUMAH_RUSAK: {
    label: 'Rumah roboh / rusak',
    ket: 'atap ambrol, dinding retak, roboh',
    ikon: 'rumah',
    warna: '#7C5A3A',
    ucapJenis: 'Bagian rumah mana yang rusak?',
    pertanyaan: [
      {
        id: 'rusak',
        judul: 'Seberapa parah rusaknya?',
        ucap: 'Rusaknya bagaimana? Atap ambrol, dinding retak, atau roboh?',
        pilihan: [
          { id: 'atap', label: 'Atap / plafon ambrol', poin: 1, alasan: 'atap atau plafon ambrol' },
          { id: 'retak', label: 'Dinding retak', poin: 2, alasan: 'dinding retak' },
          { id: 'sebagian', label: 'Roboh sebagian', poin: 4, alasan: 'roboh sebagian' },
          { id: 'total', label: 'Roboh total', poin: 6, alasan: 'roboh total' },
        ],
      },
      {
        id: 'jumlah',
        judul: 'Berapa rumah?',
        ucap: 'Berapa rumah yang rusak?',
        pilihan: [
          { id: 'satu', label: '1 rumah', poin: 0 },
          { id: 'beberapa', label: '2–5 rumah', poin: 2, alasan: '2–5 rumah rusak' },
          { id: 'banyak', label: 'Lebih dari 5', poin: 5, minimal: 'BESAR', alasan: 'lebih dari 5 rumah rusak' },
        ],
      },
      {
        id: 'tertimpa',
        judul: 'Ada yang tertimpa?',
        ucap: 'Apakah ada orang yang tertimpa reruntuhan?',
        pilihan: [
          { id: 'tidak', label: 'Tidak ada', poin: 0 },
          { id: 'tidak_tahu', label: 'Belum tahu', poin: 2, alasan: 'belum pasti ada yang tertimpa' },
          { id: 'ya', label: 'Ada', poin: 6, nyawa: true, alasan: 'ada orang tertimpa' },
        ],
      },
      RENTAN,
    ],
  },
  KECELAKAAN: {
    label: 'Kecelakaan lalu lintas',
    ket: 'tabrakan motor, mobil, truk',
    ikon: 'mobil',
    warna: '#4338CA',
    ucapJenis: 'Kendaraan apa saja yang terlibat?',
    pertanyaan: [
      {
        id: 'korban',
        judul: 'Bagaimana keadaan korban?',
        ucap: 'Korbannya bagaimana? Luka ringan, berdarah banyak, tidak sadar, atau terjepit?',
        pilihan: [
          { id: 'tidak_ada', label: 'Tidak ada korban', poin: 0 },
          { id: 'ringan', label: 'Luka ringan', poin: 1, alasan: 'korban luka ringan' },
          { id: 'berat', label: 'Luka berat / berdarah', poin: 4, nyawa: true, alasan: 'korban luka berat' },
          { id: 'tidak_sadar', label: 'Tidak sadar', poin: 6, nyawa: true, alasan: 'korban tidak sadar' },
          { id: 'terjepit', label: 'Terjepit kendaraan', poin: 7, nyawa: true, minimal: 'BESAR', alasan: 'korban terjepit' },
        ],
      },
      {
        id: 'jumlah',
        judul: 'Berapa korbannya?',
        ucap: 'Ada berapa orang korbannya?',
        pilihan: [
          { id: 'satu', label: '1 orang', poin: 0 },
          { id: 'dua', label: '2–3 orang', poin: 2, alasan: '2–3 korban' },
          { id: 'banyak', label: 'Lebih dari 3', poin: 5, minimal: 'BESAR', alasan: 'lebih dari 3 korban' },
        ],
      },
      {
        id: 'kendaraan',
        judul: 'Kendaraan yang terlibat?',
        ucap: 'Kendaraannya apa saja?',
        pilihan: [
          { id: 'motor', label: 'Motor', poin: 0 },
          { id: 'mobil', label: 'Mobil', poin: 1, alasan: 'melibatkan mobil' },
          { id: 'besar', label: 'Bus / truk', poin: 3, alasan: 'melibatkan bus atau truk' },
          { id: 'beruntun', label: 'Lebih dari 2 kendaraan', poin: 4, alasan: 'tabrakan beruntun' },
        ],
      },
      {
        id: 'jalan',
        judul: 'Kondisi jalan?',
        ucap: 'Jalannya masih bisa dilewati?',
        pilihan: [
          { id: 'lancar', label: 'Masih lancar', poin: 0 },
          { id: 'macet', label: 'Macet', poin: 1, alasan: 'lalu lintas macet' },
          { id: 'tertutup', label: 'Tertutup', poin: 2, alasan: 'jalan tertutup' },
        ],
      },
    ],
  },
  DARURAT_MEDIS: {
    label: 'Orang sakit / pingsan',
    ket: 'sesak, nyeri dada, kejang, tidak sadar',
    ikon: 'medis',
    warna: '#C8102E',
    ucapJenis: 'Pasiennya kenapa?',
    pertanyaan: [
      {
        id: 'kondisi',
        judul: 'Keadaan pasien?',
        ucap: 'Pasiennya sadar? Sesak napas, nyeri dada, kejang, atau berdarah?',
        pilihan: [
          { id: 'sadar', label: 'Sadar, bisa bicara', poin: 0 },
          { id: 'sesak', label: 'Sesak napas', poin: 4, nyawa: true, alasan: 'sesak napas' },
          { id: 'dada', label: 'Nyeri dada', poin: 4, nyawa: true, alasan: 'nyeri dada' },
          { id: 'kejang', label: 'Kejang', poin: 4, nyawa: true, alasan: 'kejang' },
          { id: 'darah', label: 'Pendarahan', poin: 4, nyawa: true, alasan: 'pendarahan' },
          { id: 'tidak_sadar', label: 'Tidak sadar', poin: 7, nyawa: true, alasan: 'tidak sadar' },
        ],
      },
      {
        id: 'napas',
        judul: 'Masih bernapas?',
        ucap: 'Coba lihat dadanya. Masih naik-turun? Masih bernapas?',
        pilihan: [
          { id: 'ya', label: 'Ya, bernapas', poin: 0 },
          { id: 'tidak_tahu', label: 'Tidak tahu', poin: 2, alasan: 'napas belum dipastikan' },
          { id: 'tidak', label: 'Tidak bernapas', poin: 8, nyawa: true, minimal: 'BESAR', alasan: 'tidak bernapas' },
        ],
      },
      {
        id: 'usia',
        judul: 'Usia pasien?',
        ucap: 'Pasiennya anak-anak, dewasa, atau lansia?',
        pilihan: [
          { id: 'anak', label: 'Anak', poin: 1, alasan: 'pasien anak' },
          { id: 'dewasa', label: 'Dewasa', poin: 0 },
          { id: 'lansia', label: 'Lansia', poin: 1, alasan: 'pasien lansia' },
        ],
      },
      {
        id: 'jumlah',
        judul: 'Berapa pasien?',
        ucap: 'Yang sakit satu orang atau lebih?',
        pilihan: [
          { id: 'satu', label: '1 orang', poin: 0 },
          { id: 'lebih', label: 'Lebih dari 1', poin: 4, alasan: 'lebih dari satu pasien' },
        ],
      },
    ],
  },
};

export const URUT_KELOMPOK: KelompokJenis[] = ['BANJIR', 'KEBAKARAN', 'POHON_TUMBANG', 'KECELAKAAN', 'DARURAT_MEDIS', 'RUMAH_RUSAK', 'KEBAKARAN_LAHAN'];

/** Ambang poin: < SEDANG = ringan, < BESAR = sedang, sisanya besar. */
export const AMBANG_TRIASE = { SEDANG: 4, BESAR: 8 } as const;

export interface HasilTriase {
  kelompok: KelompokJenis;
  jenis: JenisKejadian;
  skala: Skala;
  poin: number;
  alasan: string[];
  nyawa: boolean;
  terjawab: number;
  total: number;
  /** pertanyaan pertama yang belum dijawab */
  berikutnya: Pertanyaan | null;
  /** cukup untuk lanjut: dua pertanyaan pertama sudah dijawab */
  cukup: boolean;
}

const URUT: Skala[] = ['RINGAN', 'SEDANG', 'BESAR'];
const maks = (a: Skala, b: Skala) => (URUT.indexOf(a) >= URUT.indexOf(b) ? a : b);

/** Hitung tingkat dari jawaban. `kelurahan_code` menambah konteks peta risiko KRB untuk banjir. */
export function nilaiTriase(kelompok: KelompokJenis, jawaban: Record<string, string>, kelurahan_code?: string): HasilTriase {
  const info = KELOMPOK[kelompok];
  let poin = 0;
  let nyawa = false;
  let minimal: Skala = 'RINGAN';
  const alasan: { teks: string; poin: number }[] = [];
  let terjawab = 0;
  for (const q of info.pertanyaan) {
    const p = q.pilihan.find((x) => x.id === jawaban[q.id]);
    if (!p) continue;
    terjawab++;
    poin += p.poin;
    if (p.nyawa) nyawa = true;
    if (p.minimal) minimal = maks(minimal, p.minimal);
    if (p.alasan && p.poin > 0) alasan.push({ teks: p.alasan, poin: p.poin });
  }
  // konteks peta risiko: banjir di kelurahan rawan yang airnya naik/sudah tinggi
  if (kelompok === 'BANJIR' && kelurahan_code) {
    const r = indeksRisiko(kelurahan_code, 'BANJIR');
    const naikAtauTinggi = jawaban.tren === 'naik' || ['pinggang', 'dada'].includes(jawaban.tinggi);
    if (kelasRisiko(r) === 'TINGGI' && naikAtauTinggi) {
      poin += 1;
      alasan.push({ teks: 'daerah rawan banjir (peta risiko BPBD)', poin: 1 });
    }
  }
  let skala: Skala = poin >= AMBANG_TRIASE.BESAR ? 'BESAR' : poin >= AMBANG_TRIASE.SEDANG ? 'SEDANG' : 'RINGAN';
  skala = maks(skala, minimal);
  if (nyawa) skala = maks(skala, 'SEDANG');

  let jenis: JenisKejadian = kelompok;
  if (kelompok === 'BANJIR') jenis = jawaban.tinggi === 'kaki' && (jawaban.rumah ?? 'tidak') === 'tidak' ? 'GENANGAN' : 'BANJIR';

  const berikutnya = info.pertanyaan.find((q) => !jawaban[q.id]) ?? null;
  return {
    kelompok,
    jenis,
    skala,
    poin,
    alasan: alasan.sort((a, b) => b.poin - a.poin).map((a) => a.teks),
    nyawa,
    terjawab,
    total: info.pertanyaan.length,
    berikutnya,
    cukup: info.pertanyaan.slice(0, 2).every((q) => !!jawaban[q.id]),
  };
}

/** Pesan keselamatan yang dibacakan ke penelepon sambil menunggu petugas. */
export const PESAN_KESELAMATAN: Record<KelompokJenis, string[]> = {
  BANJIR: [
    'Matikan listrik dari meteran (MCB) bila air sudah masuk rumah.',
    'Pindahkan lansia, anak, dan barang penting ke tempat yang lebih tinggi.',
    'Jangan berjalan atau berkendara menembus arus air.',
  ],
  KEBAKARAN: [
    'Segera keluar dan jangan kembali masuk untuk mengambil barang.',
    'Tutup hidung dengan kain basah dan merunduk bila ada asap.',
    'Matikan gas dan listrik hanya bila aman dijangkau.',
  ],
  KEBAKARAN_LAHAN: [
    'Jauhi api dan asap, jangan mencoba memadamkan api yang besar sendiri.',
    'Pindahkan barang mudah terbakar (tabung gas, bensin) dari dekat rumah.',
    'Kosongkan jalan agar mobil pemadam bisa lewat.',
  ],
  POHON_TUMBANG: [
    'Jauhi pohon dan jangan menyentuh kabel listrik.',
    'Beri tanda di jalan agar kendaraan lain tidak lewat.',
    'Jangan memotong batang sendiri bila pohonnya besar.',
  ],
  RUMAH_RUSAK: [
    'Keluar dari rumah dan jauhi dinding yang retak.',
    'Matikan listrik dan gas bila aman.',
    'Jangan masuk kembali sampai petugas memeriksa.',
  ],
  KECELAKAAN: [
    'Jangan memindahkan korban kecuali ada bahaya api.',
    'Amankan lokasi, nyalakan lampu hazard, beri tanda untuk kendaraan lain.',
    'Jangan memberi minum korban yang terluka.',
  ],
  DARURAT_MEDIS: [
    'Tetap di samping pasien dan longgarkan pakaiannya.',
    'Jangan memberi makan atau minum.',
    'Siapkan obat atau catatan penyakit pasien bila ada.',
  ],
};

/** Petunjuk tambahan bila nyawa terancam (dibacakan lebih dulu). */
export function pesanNyawa(kelompok: KelompokJenis, jawaban: Record<string, string>): string[] {
  if (kelompok === 'DARURAT_MEDIS' && jawaban.napas === 'tidak') {
    return ['Baringkan pasien telentang. Tekan dada di tengah, keras dan cepat, sekitar 2 kali per detik. Jangan berhenti sampai petugas datang.'];
  }
  if (kelompok === 'KECELAKAAN' && ['berat', 'tidak_sadar', 'terjepit'].includes(jawaban.korban)) {
    return ['Tekan luka yang berdarah dengan kain bersih. Jangan lepaskan helm korban.'];
  }
  return [];
}

/** Nama pendek jenis kejadian untuk peta, saringan, dan grafik. */
export const LABEL_SINGKAT: Record<KelompokJenis, string> = {
  BANJIR: 'Banjir',
  KEBAKARAN: 'Kebakaran',
  POHON_TUMBANG: 'Pohon',
  KECELAKAAN: 'Kecelakaan',
  DARURAT_MEDIS: 'Medis',
  RUMAH_RUSAK: 'Rumah',
  KEBAKARAN_LAHAN: 'Lahan',
};
