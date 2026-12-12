// Model data JEJAK — mengikuti bagian "Model data" di brief.
// Field tambahan (di luar brief) ditandai komentar "tambahan".

export type LabelData = 'AKTUAL' | 'ASUMSI' | 'CONTOH';
/** Label tampilan; ILUSTRASI hanya untuk halaman P2 (bukan label record). */
export type LabelTampil = LabelData | 'ILUSTRASI';

export type KodePD = 'BPBD' | 'DSDABM' | 'DPKP' | 'DINSOS' | 'CC112' | 'DINKES' | 'DISHUB';
export type Langkah = 'LAPOR' | 'BERANGKAT' | 'TIBA' | 'SEDOT' | 'SURUT' | 'BANTUAN' | 'SELESAI';
export type SumberLaporan = 'CC112' | 'WARGA_WA' | 'PETUGAS' | 'MEDSOS';
export type JenisCocok = 'LANDMARK' | 'JALAN' | 'KELURAHAN' | 'MANUAL';
export type Pita = 'TINGGI' | 'SEDANG' | 'RENDAH';
export type Peran = 'OPERATOR' | 'PIMPINAN' | 'TRC' | 'DSDABM' | 'DPKP' | 'DINSOS' | 'WALI_DATA';

export interface KandidatLokasi {
  nama: string;
  keyakinan: number;
  lat: number;
  lng: number;
  // tambahan: konteks untuk operator saat memilih
  entri_id?: string;
  jenis?: Exclude<JenisCocok, 'MANUAL'>;
  kelurahan_nama?: string;
  kecamatan_nama?: string;
  ambigu?: boolean;
}

/** Cara lokasi akhirnya ditetapkan (tambahan, untuk jejak audit). */
export type MetodeLokasi = 'OTOMATIS' | 'PILIH_KANDIDAT' | 'KLIK_PETA' | 'CARI_GAZETTEER' | 'KOORDINAT' | 'SEED';

export interface HasilGeocode {
  lat: number;
  lng: number;
  h3_cell: string; // resolusi 9
  kelurahan_code: string; // kode Kemendagri, contoh 35.78.08.1004
  kelurahan_nama: string;
  kecamatan_nama: string;
  cocok_dengan: string; // nama entri gazetteer yang dipakai
  jenis_cocok: JenisCocok;
  keyakinan: number; // 0 sampai 1
  pita: Pita;
  kandidat: KandidatLokasi[]; // maks 3
  metode?: MetodeLokasi; // tambahan
}

export interface Laporan {
  id: string; // LAP-20261208-0001
  sumber: SumberLaporan;
  teks_alamat: string;
  deskripsi: string;
  tinggi_genangan_cm?: number;
  waktu_lapor: string;
  hasil_geocode: HasilGeocode;
  event_id?: string;
  label_data: LabelData;
}

export type StatusKejadian = 'AKTIF' | 'SURUT' | 'SELESAI';

/** Jenis kejadian (dari kategori dataset BPBD 2026); rincian langkah di config/jenis.ts. */
export type JenisKejadian =
  | 'GENANGAN' | 'BANJIR' | 'KEBAKARAN' | 'KEBAKARAN_LAHAN' | 'POHON_TUMBANG' | 'RUMAH_RUSAK' | 'KECELAKAAN' | 'DARURAT_MEDIS';

export interface Kejadian {
  event_id: string; // SBY-20261208-0047
  jenis: JenisKejadian;
  status: StatusKejadian;
  h3_cell: string;
  lat: number;
  lng: number;
  kelurahan_code: string;
  waktu_lapor: string;
  laporan_ids: string[];
  aset_terdekat: string[];
  label_data: LabelData;
}

export type Kanal = 'FORMULIR' | 'WEBHOOK' | 'BOT';

export interface LangkahJejak {
  id: string;
  event_id: string;
  langkah: Langkah;
  pd: KodePD;
  waktu: string;
  petugas: string;
  catatan?: string;
  asset_id?: string;
  kanal: Kanal;
  label_data: LabelData;
}

export type JenisAset = 'RUMAH_POMPA' | 'POMPA' | 'POS_PANTAU' | 'ARMADA';
export type StatusAset = 'SIAP' | 'DIPAKAI' | 'RUSAK';

export interface Aset {
  asset_id: string;
  jenis: JenisAset;
  induk_id?: string;
  nama: string;
  pd_pemilik: KodePD;
  lat: number;
  lng: number;
  h3_cell: string;
  status: StatusAset;
  label_data: LabelData;
  // tambahan: asal-usul data
  sumber?: string;
  terverifikasi?: boolean;
  osm_ref?: string;
}

export interface PadananID {
  id: string;
  pd: KodePD;
  id_internal: string;
  jenis_kunci: 'EVENT' | 'ASET' | 'LOKASI';
  kunci_bersama: string;
  dipetakan_oleh: string;
  waktu: string;
  metode: 'MANUAL' | 'OTOMATIS';
}

export type Dimensi = 'kelengkapan' | 'akurasi' | 'konsistensi' | 'ketepatan_waktu' | 'keterlacakan';
export type SkorDimensi = Record<Dimensi, number>;

export interface SkorDQS extends SkorDimensi {
  total: number;
}

export interface RingkasanAudit {
  total_baris: number;
  baris_cacat: number;
  total_sel: number;
  sel_kosong: number;
  /** true jika sel dihitung sebagai grid periode × kategori (seperti audit manual tim) */
  sel_grid: boolean;
  label_grid?: string; // contoh "bulan × jenis kejadian"
  ada_lokasi_bawah_kota: boolean;
}

/** Hal yang perlu disimpan agar skor bisa dihitung ulang setelah temuan dibantah (tambahan). */
export interface MetaSkor {
  total_baris: number;
  total_sel: number;
  sel_grid: boolean;
  periode_total: number;
  ada_kolom_waktu: boolean;
  jeda_hari: number | null;
  poin_keterlacakan: { lokasi_bawah_kota: boolean; id_unik: boolean; sumber_pencatat: boolean; waktu_kejadian: boolean };
}

export interface Dataset {
  id: string;
  nama: string;
  sumber: string;
  diunggah: string;
  jumlah_baris: number;
  jumlah_kolom: number;
  skor: SkorDQS;
  status: 'LAYAK' | 'KARANTINA';
  label_data: LabelData;
  // tambahan
  alasan_status: string;
  ringkasan: RingkasanAudit;
  meta_skor: MetaSkor;
  kolom: string[];
  jenis_kolom: Record<string, string[]>;
  pratinjau: string[][]; // maks 20 baris
  sel_bermasalah: string[]; // kunci "baris:kolom" (baris 1-based data) untuk pratinjau
}

export type Tingkat = 'TINGGI' | 'SEDANG' | 'RENDAH';
export type StatusTemuan = 'BARU' | 'DIKONFIRMASI' | 'DIBANTAH';

export interface RiwayatKeputusan {
  oleh: string;
  waktu: string;
  keputusan: string;
  alasan: string;
}

export interface Temuan {
  id: string;
  dataset_id: string;
  aturan: string; // MT-01 ... MT-12
  dimensi: Dimensi;
  tingkat: Tingkat;
  baris?: number;
  kolom?: string;
  nilai?: string;
  pesan: string;
  status: StatusTemuan;
  riwayat: RiwayatKeputusan[];
  // tambahan: satu temuan bisa mewakili sekelompok baris/sel (seperti tampilan Gambar 10 proposal)
  baris_terkait: number[]; // nomor baris data (1-based)
  sel_terkait: string[]; // untuk grid: "periode|kategori"; untuk sel CSV: "baris:kolom"
  periode_terkait?: string[]; // periode yang dinyatakan tidak valid (MT-02 bulan bernilai nol semua)
}

export type JenisEntri = 'LANDMARK' | 'JALAN' | 'KELURAHAN';

export interface EntriGazetteer {
  id: string;
  nama: string;
  segmen?: string; // tambahan: nama kelurahan untuk ruas jalan yang dipecah
  alias: string[];
  jenis: JenisEntri;
  kelurahan_code: string;
  kelurahan_nama: string;
  kecamatan_nama: string;
  lat: number;
  lng: number;
  label_data: LabelData;
  terverifikasi?: boolean;
  sumber?: string;
  osm_ref?: string;
  panjang_ruas_m?: number;
  /** tambahan: jenis tempat untuk entri dari gazetteer seluruh kota (sekolah, pasar, kampung, …) */
  kategori?: string;
}

export interface Wilayah {
  sumber: string;
  label_data: LabelData;
  provinsi: { kode: string; nama: string };
  kota: { kode: string; nama: string };
  kecamatan: { kode: string; nama: string }[];
  kelurahan: { kode: string; nama: string; kecamatan_kode: string }[];
}
