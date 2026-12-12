// SEMUA ambang dan konstanta JEJAK ada di sini. Komponen dan fungsi di src/lib
// wajib membaca dari PARAMS, tidak menulis angka langsung.
// Semua nilai berlabel ASUMSI (rancangan tim) sampai dikonfirmasi BPBD.

import type { KodePD, Langkah } from '../types';

export const PARAMS = {
  // ------------------------------------------------------------ spasial
  H3_RES: 9,
  MAP_CENTER: [-7.2575, 112.7521] as [number, number],
  MAP_ZOOM_KOTA: 12,
  MAP_ZOOM_KEJADIAN: 16,
  /**
   * Peta dasar. Brief memilih CARTO Positron, tetapi per 2026-12-08 tile CARTO tanpa API key hanya
   * berisi tulisan "API KEY REQUIRED". Diganti tile OSM standar yang dibuat abu-abu lewat CSS
   * (label jalan tetap terbaca). Untuk produksi: server tile sendiri atau penyedia ber-API key.
   */
  BASEMAP: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    atribusi: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  },
  BBOX: { latMin: -7.35, latMax: -7.15, lngMin: 112.59, lngMax: 112.85 },
  RADIUS_ASET_M: 1000,
  ASET_TERDEKAT_MAKS: 3,

  // ---------------------------------------------- penerjemah lokasi (M3)
  /** Jarak edit ternormalisasi maksimum agar dua kata dianggap sama (0,35 = boleh beda 35%). */
  FUSE_THRESHOLD: 0.35,
  BOBOT_JENIS: { LANDMARK: 1.0, JALAN: 0.85, KELURAHAN: 0.6 },
  PITA: { TINGGI: 0.8, SEDANG: 0.5 },
  GEOCODE_BENAR_M: 300,
  // tambahan tim (tidak ada di brief): lihat "Logika penerjemah lokasi" di README
  /** Bobot kata umum (jalan, pasar, masjid, sd, rumah sakit, ...) saat menghitung kecocokan nama. */
  BOBOT_KATA_UMUM: 0.3,
  BONUS_KELURAHAN_SAMA: 0.1,
  PENALTI_KELURAHAN_BEDA: 0.2,
  /** Nama yang disebut juga nama kecamatan ("Tandes", "Gayungan"): tempat lain di kecamatan itu hanya dikurangi sedikit. */
  PENALTI_KECAMATAN_SAMA: 0.05,
  /** Kata khas nama ditemukan tidak berurutan / terpencar di laporan ("Tandes ... Lor" untuk "Raya Tandes Lor"). */
  FAKTOR_TIDAK_URUT: 0.85,
  /** Gazetteer seluruh kota dipakai bila keyakinannya melebihi hasil gazetteer kurasi sebanyak ini. */
  SELISIH_LAPIS_KOTA: 0.05,
  /** Kandidat berjauhan (> GEOCODE_BENAR_M) dengan selisih keyakinan ≤ margin dianggap ambigu. */
  MARGIN_AMBIGU: 0.1,
  /** Keyakinan kandidat ambigu dikali faktor ini (contoh: 5 segmen Jl. Ahmad Yani). */
  FAKTOR_AMBIGU: 0.8,
  KANDIDAT_MAKS: 3,

  // ------------------------------------- registri kunci dan laporan ganda
  DEDUP_RING: 1,
  DEDUP_MENIT: 60,

  // ------------------------------------------------------ SLA Buku Jejak
  SLA: {
    RESPONS: { dari: 'LAPOR', ke: 'BERANGKAT', menit: 15, label: 'Respons' },
    TIBA: { dari: 'LAPOR', ke: 'TIBA', menit: 30, label: 'Tiba' },
    SURUT: { dari: 'LAPOR', ke: 'SURUT', menit: 240, label: 'Surut' },
    REKAP: { dari: 'SURUT', ke: 'SELESAI', menit: 60, label: 'Rekap' },
  } as const satisfies Record<string, { dari: Langkah; ke: Langkah; menit: number; label: string }>,
  SLA_PERINGATAN_RASIO: 0.75,
  /** Urutan baku langkah di linimasa. */
  URUTAN_LANGKAH: ['LAPOR', 'BERANGKAT', 'TIBA', 'SEDOT', 'SURUT', 'BANTUAN', 'SELESAI'] as Langkah[],
  /** Langkah yang harus sudah ada sebelum langkah ini; jika tidak, ditandai "tidak urut" (tambahan). */
  PRASYARAT_LANGKAH: {
    LAPOR: [],
    BERANGKAT: ['LAPOR'],
    TIBA: ['BERANGKAT'],
    SEDOT: ['TIBA'],
    SURUT: ['TIBA'],
    BANTUAN: ['LAPOR'],
    SELESAI: ['SURUT'],
  } as Record<Langkah, Langkah[]>,
  /** PD yang ditunggu untuk tiap langkah (teks "menunggu PD x" di linimasa). */
  PD_LANGKAH: {
    LAPOR: ['CC112', 'BPBD'],
    BERANGKAT: ['BPBD', 'DPKP'],
    TIBA: ['BPBD', 'DPKP'],
    SEDOT: ['DPKP'],
    SURUT: ['DSDABM'],
    BANTUAN: ['DINSOS'],
    SELESAI: ['BPBD'],
  } as Record<Langkah, KodePD[]>,
  /** Langkah opsional: tidak dianggap "ditunggu" bila belum ada. */
  LANGKAH_OPSIONAL: ['SEDOT', 'BANTUAN'] as Langkah[],
  /** Tombol Mode PD per PD, sesuai brief. */
  MODE_PD_LANGKAH: {
    DPKP: ['BERANGKAT', 'TIBA', 'SEDOT'],
    DSDABM: ['TIBA', 'SURUT'],
    DINSOS: ['BANTUAN'],
  } as Partial<Record<KodePD, Langkah[]>>,

  // ---------------------------------------------- Gerbang Mutu (DQS, M1)
  BOBOT_DQS: { kelengkapan: 0.2, akurasi: 0.2, konsistensi: 0.2, ketepatan_waktu: 0.2, keterlacakan: 0.2 },
  AMBANG_KARANTINA: 80,
  /**
   * Faktor kesegaran dari jeda akhir periode data sampai tanggal unggah (tabel brief).
   * Disesuaikan dengan proposal: skor = porsi periode berisi data valid × faktor ini.
   * Contoh BPBD 2026: 10 dari 11 bulan valid (November nol semua), jeda < 30 hari → 91.
   */
  KETEPATAN_WAKTU: { batas: [[30, 100], [90, 70], [180, 40]] as [number, number][], lewat: 10, tanpa_kolom_waktu: 50 },
  /**
   * Poin keterlacakan (maks 100). Disesuaikan dari brief (40/30/15/15) agar dataset yang hanya
   * punya kolom waktu bernilai 20, seperti Gambar 10 proposal. Wajib dikalibrasi dengan CSV asli.
   */
  KETERLACAKAN_POIN: { lokasi_bawah_kota: 40, id_unik: 20, sumber_pencatat: 20, waktu_kejadian: 20 },
  NOL_PALSU_MIN_RATA: 2,
  DATA_TERLAMBAT_HARI: 90,
  /** Kolom dianggap angka jika lebih dari rasio ini nilainya bisa dibaca sebagai angka. */
  RASIO_KOLOM_ANGKA: 0.8,

  // --------------------------------------------------- rekap dan dasbor
  MEDIAN_JENDELA_HARI: 30,
  RIWAYAT_PETA_HARI: 90,
  REKAP_KOLOM_SATUDATA: [
    'bulan', 'jenis_kejadian', 'kecamatan', 'kelurahan', 'jumlah_kejadian',
    'median_lapor_tiba_menit', 'median_lapor_surut_menit',
  ],

  LABEL_PARAMETER: 'ASUMSI',
} as const;

/** Keterangan untuk tabel parameter di halaman Registri. */
export const KETERANGAN_PARAMETER: Record<string, { ket: string; asal: 'BRIEF' | 'DISESUAIKAN' | 'TAMBAHAN' }> = {
  H3_RES: { ket: 'Resolusi sel H3 (±0,105 km², sisi ±174 m)', asal: 'BRIEF' },
  MAP_CENTER: { ket: 'Titik tengah peta kota', asal: 'BRIEF' },
  MAP_ZOOM_KOTA: { ket: 'Zoom peta kota', asal: 'BRIEF' },
  MAP_ZOOM_KEJADIAN: { ket: 'Zoom peta satu kejadian', asal: 'BRIEF' },
  BASEMAP: { ket: 'Peta dasar; CARTO Positron kini butuh API key, diganti OSM + filter abu-abu', asal: 'DISESUAIKAN' },
  BBOX: { ket: 'Kotak batas Surabaya; titik di luar ditolak', asal: 'BRIEF' },
  RADIUS_ASET_M: { ket: 'Radius pencarian rumah pompa terdekat (meter)', asal: 'BRIEF' },
  ASET_TERDEKAT_MAKS: { ket: 'Jumlah aset terdekat yang disimpan', asal: 'BRIEF' },
  FUSE_THRESHOLD: { ket: 'Ambang beda ejaan per kata (makin kecil makin ketat)', asal: 'BRIEF' },
  BOBOT_JENIS: { ket: 'Bobot keyakinan per jenis entri gazetteer', asal: 'BRIEF' },
  PITA: { ket: 'Batas pita keyakinan TINGGI dan SEDANG', asal: 'BRIEF' },
  GEOCODE_BENAR_M: { ket: 'Batas jarak hasil benar saat uji; juga batas "berjauhan" untuk aturan ambigu', asal: 'BRIEF' },
  BOBOT_KATA_UMUM: { ket: 'Bobot kata umum (jalan, pasar, masjid, sd) dalam nama tempat', asal: 'TAMBAHAN' },
  BONUS_KELURAHAN_SAMA: { ket: 'Tambahan keyakinan jika teks menyebut kelurahan yang sama', asal: 'BRIEF' },
  PENALTI_KELURAHAN_BEDA: { ket: 'Pengurangan keyakinan jika teks menyebut kelurahan lain', asal: 'BRIEF' },
  PENALTI_KECAMATAN_SAMA: { ket: 'Pengurangan kecil bila nama yang disebut juga nama kecamatan tempat itu', asal: 'TAMBAHAN' },
  FAKTOR_TIDAK_URUT: { ket: 'Pengali keyakinan bila kata nama tempat ditemukan tidak berurutan di laporan', asal: 'TAMBAHAN' },
  SELISIH_LAPIS_KOTA: { ket: 'Gazetteer seluruh kota (OSM) dipakai bila lebih yakin dari gazetteer kurasi sebesar ini', asal: 'TAMBAHAN' },
  MARGIN_AMBIGU: { ket: 'Selisih keyakinan maksimum agar dua kandidat berjauhan dianggap ambigu', asal: 'TAMBAHAN' },
  FAKTOR_AMBIGU: { ket: 'Pengali keyakinan bila kandidat ambigu', asal: 'TAMBAHAN' },
  KANDIDAT_MAKS: { ket: 'Jumlah kandidat yang ditampilkan', asal: 'BRIEF' },
  DEDUP_RING: { ket: 'Cincin sel tetangga untuk deteksi laporan ganda (k-ring)', asal: 'BRIEF' },
  DEDUP_MENIT: { ket: 'Rentang waktu deteksi laporan ganda (menit)', asal: 'BRIEF' },
  SLA: { ket: 'Target SLA per ukuran (menit)', asal: 'BRIEF' },
  SLA_PERINGATAN_RASIO: { ket: 'Kuning muncul pada rasio ini terhadap target', asal: 'BRIEF' },
  URUTAN_LANGKAH: { ket: 'Urutan baku langkah di linimasa', asal: 'BRIEF' },
  PRASYARAT_LANGKAH: { ket: 'Langkah prasyarat; jika belum ada, langkah ditandai "tidak urut"', asal: 'TAMBAHAN' },
  PD_LANGKAH: { ket: 'PD yang ditunggu untuk tiap langkah', asal: 'TAMBAHAN' },
  LANGKAH_OPSIONAL: { ket: 'Langkah yang tidak selalu terjadi', asal: 'TAMBAHAN' },
  MODE_PD_LANGKAH: { ket: 'Tombol langkah per PD di Mode PD', asal: 'BRIEF' },
  BOBOT_DQS: { ket: 'Bobot lima dimensi skor mutu', asal: 'BRIEF' },
  AMBANG_KARANTINA: { ket: 'Total di bawah ambang = KARANTINA', asal: 'BRIEF' },
  KETEPATAN_WAKTU: { ket: 'Faktor kesegaran per jeda hari; dikali porsi periode berisi data valid', asal: 'DISESUAIKAN' },
  KETERLACAKAN_POIN: { ket: 'Poin keterlacakan (lokasi, ID, sumber, waktu)', asal: 'DISESUAIKAN' },
  NOL_PALSU_MIN_RATA: { ket: 'Nol ditandai jika rata-rata periode lain ≥ nilai ini', asal: 'BRIEF' },
  DATA_TERLAMBAT_HARI: { ket: 'Jeda (hari) yang memicu temuan data terlambat', asal: 'BRIEF' },
  RASIO_KOLOM_ANGKA: { ket: 'Kolom dianggap angka jika rasio nilai angka melebihi ini', asal: 'BRIEF' },
  MEDIAN_JENDELA_HARI: { ket: 'Jendela hari untuk kartu median di dasbor', asal: 'BRIEF' },
  RIWAYAT_PETA_HARI: { ket: 'Jendela hari untuk gradasi sel riwayat di peta', asal: 'BRIEF' },
  REKAP_KOLOM_SATUDATA: { ket: 'Kolom rekap bulanan format Satu Data (P1)', asal: 'BRIEF' },
  LABEL_PARAMETER: { ket: 'Label semua parameter', asal: 'BRIEF' },
};

export const NAMA_PD: Record<KodePD, string> = {
  BPBD: 'BPBD',
  DSDABM: 'DSDABM',
  DPKP: 'DPKP',
  DINSOS: 'Dinsos',
  CC112: 'CC112',
  DINKES: 'Dinkes',
  DISHUB: 'Dishub',
};

export const SEMUA_PD: KodePD[] = ['BPBD', 'DSDABM', 'DPKP', 'DINSOS', 'CC112'];
