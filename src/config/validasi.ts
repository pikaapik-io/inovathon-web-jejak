// Bahan validasi BPBD-01 (Bimtek Innovathon 2026): masalah, alur inti, bagian yang ditunda,
// lima pertanyaan untuk problem owner, daftar asumsi, kebutuhan data, dan sistem tiap dinas.
//
// Status informasi mengikuti Bimtek:
//   FAKTA       = sudah dikonfirmasi problem owner (catat PIC dan tanggal) atau dicek langsung dari data resmi
//   ASUMSI      = belum terjawab; termasuk info dari berita publik yang belum dipastikan BPBD
//   DATA CONTOH = data dummy, diberi label jelas

export type StatusAwal = 'ASUMSI' | 'FAKTA' | 'DATA_CONTOH';
export type NoPertanyaan = 1 | 2 | 3 | 4 | 5;

export interface Sumber {
  judul: string;
  url?: string;
}

export interface Pertanyaan {
  no: NoPertanyaan;
  topik: string;
  tanya: string;
  turunan: string[];
}

export interface Asumsi {
  id: string;
  pertanyaan: NoPertanyaan;
  pernyataan: string;
  /** Mengapa tim menganggap begitu. */
  dasar: string;
  /** Apa yang berubah di aplikasi bila ternyata salah. */
  jikaSalah: string;
  awal: StatusAwal;
  sumber?: Sumber;
}

export interface KebutuhanData {
  data: string;
  pemilik: string;
  untuk: string;
  sekarang: string;
  label: 'FAKTA' | 'DATA_CONTOH' | 'ASUMSI' | 'BELUM_ADA';
  sensitif?: string;
}

export interface SistemPD {
  kode: string;
  nama: string;
  peran: string;
  diketahui: { teks: string; sumber?: Sumber }[];
  belumTahu: string[];
  hariIni: string;
  nanti: string;
}

export const IDENTITAS = {
  kode: 'BPBD-01',
  pemilik: 'BPBD Kota Surabaya',
  pengguna: 'Operator Command Center 112 / Pusdalops BPBD',
  pemeriksa: 'Pimpinan BPBD yang membaca kronologi dan rekap',
  validasi: 'Jumat, 11 Desember 2026 · sesi BPBD-01 mulai 08.30 · 25 menit per tim',
};

export const JADWAL: { tgl: string; isi: string; tanggalISO: string }[] = [
  { tgl: '8 Des', isi: 'Catat asumsi, kebutuhan data, dan 5 pertanyaan', tanggalISO: '2026-12-08' },
  { tgl: '9 Des', isi: 'Bimtek: bawa hasil kerja mandiri', tanggalISO: '2026-12-09' },
  { tgl: '11 Des', isi: 'Validasi bersama BPBD (25 menit)', tanggalISO: '2026-12-11' },
  { tgl: '12–14 Des', isi: 'Perbaiki, uji 2 jenis kasus, latihan pitching', tanggalISO: '2026-12-12' },
  { tgl: '15 Des', isi: 'Pitching: 8 menit paparan + demo', tanggalISO: '2026-12-15' },
];

/** Bimtek slide 6: pengguna, proses, akibat. */
export const MASALAH = {
  pengguna:
    'Operator 112 yang menerima laporan dan menggerakkan dinas. Petugas lapangan dari BPBD, Damkar, DSDABM, dan Dinsos yang menangani. Pimpinan BPBD yang memeriksa hasilnya.',
  proses:
    'Laporan masuk lewat telepon 112 atau WhatsApp. Operator meneruskan ke dinas lewat telepon, radio, atau grup. Tiap dinas mencatat di sistem atau kertasnya sendiri dengan nomor berbeda. Untuk tahu siapa sudah bergerak, operator harus bertanya satu per satu.',
  titikLambat: 'Menanyakan status ke tiap dinas, dan menyamakan catatan antardinas saat menyusun rekap.',
  akibat:
    'Keterlambatan baru diketahui setelah warga mengeluh. Rekap terlambat dan angkanya bisa berbeda antardinas. Data terbuka hanya berupa jumlah per bulan, tanpa lokasi, sehingga sulit dipakai untuk menempatkan pos dan pompa.',
  ukuran: 'Waktu dari laporan sampai dinas berangkat · jumlah telepon untuk menanyakan status · waktu menyusun rekap bulanan.',
};

/** Bimtek slide 7: satu alur inti, siapa melakukan apa. */
export const ALUR_INTI: { siapa: string; apa: string; hasil: string; ke: string; halaman: string }[] = [
  { siapa: 'Operator 112', apa: 'Mengetik laporan apa adanya', hasil: 'Alamat diterjemahkan jadi titik, laporan ganda dicek', ke: '/lapor', halaman: 'Catat Laporan' },
  { siapa: 'JEJAK', apa: 'Menerbitkan satu nomor kejadian', hasil: 'Satu nomor yang dipakai semua dinas', ke: '/lapor', halaman: 'Catat Laporan' },
  { siapa: 'Petugas dinas', apa: 'Mengetuk berangkat, tiba, selesai', hasil: 'Atau terkirim otomatis dari sistem dinas', ke: '/pd/trc', halaman: 'Tampilan HP' },
  { siapa: 'Operator 112', apa: 'Melihat semua kejadian di satu peta', hasil: 'Yang lewat batas waktu menyala merah', ke: '/', halaman: 'Peta Dispatch' },
  { siapa: 'Pimpinan', apa: 'Membaca kronologi satu kejadian', hasil: 'Bahan rekap tanpa menyalin ulang', ke: '/jejak', halaman: 'Catatan Kejadian' },
];

/** Bagian yang ditunda (sudah ada sebagai tambahan, atau belum dikerjakan). */
export const DITUNDA: { apa: string; alasan: string; ada: boolean }[] = [
  { apa: 'Sambungan langsung ke sistem 112 dan aplikasi dinas', alasan: 'Menunggu info sistem yang dipakai dan izin; sekarang disimulasikan', ada: false },
  { apa: 'Server bersama dan akun per petugas', alasan: 'Prototipe menyimpan data di browser; perlu hosting Pemkot dan aturan hak akses', ada: false },
  { apa: 'Laporan warga lewat bot WhatsApp', alasan: 'Perlu akun WhatsApp Business resmi', ada: false },
  { apa: 'Lokasi armada dari GPS', alasan: 'Tidak dipakai; status cukup dari ketukan petugas', ada: false },
  { apa: 'Gerbang Mutu data Satu Data', alasan: 'Sudah jalan, tetapi untuk Wali Data, bukan alur inti', ada: true },
  { apa: 'Analisis letak pos pantau', alasan: 'Sudah jalan dengan titik contoh; menunggu data titik kejadian asli', ada: true },
];

/** Bimtek slide 8: lima pertanyaan untuk PIC. */
export const PERTANYAAN: Pertanyaan[] = [
  {
    no: 1,
    topik: 'Kebutuhan nyata',
    tanya: 'Saat laporan masuk ke 112, siapa yang menerimanya, diteruskan ke siapa, dan bagaimana operator tahu dinas sudah bergerak?',
    turunan: ['Siapa yang memakai layar ini setiap hari, dan siapa yang memeriksa hasilnya?', 'Di langkah mana paling sering menunggu?'],
  },
  {
    no: 2,
    topik: 'Data',
    tanya: 'Data apa yang tersedia (log 112, armada Damkar, rumah pompa, bantuan Dinsos), siapa pemiliknya, dan mana yang boleh dipakai untuk uji?',
    turunan: ['Bolehkah kami memakai log 112 satu bulan tanpa nama dan nomor telepon pelapor?', 'Adakah daftar resmi lokasi pos pantau dan armada TRC?'],
  },
  {
    no: 3,
    topik: 'Aturan',
    tanya: 'Bagian mana yang wajib sesuai SOP: urutan langkah, batas waktu per jenis kejadian, siapa yang menutup kasus, dan data apa yang tidak boleh keluar?',
    turunan: ['Apakah batas waktu di tabel kami sesuai?', 'Apakah sambungan ke sistem dinas wajib lewat gateway Diskominfo (SPLP)?'],
  },
  {
    no: 4,
    topik: 'Kasus sulit',
    tanya: 'Situasi apa yang membuat penanganan berhenti atau keputusannya harus diperiksa ulang?',
    turunan: ['Alamat tidak jelas, laporan ganda, dinas tidak bisa dihubungi, sinyal hilang: mana yang paling sering?', 'Bagaimana kejadian di perbatasan kota (misalnya Sidoarjo) ditangani?'],
  },
  {
    no: 5,
    topik: 'Pemeriksaan',
    tanya: 'Siapa yang akan mencoba karya ini, dan ukuran apa yang dipakai untuk menilai berhasil?',
    turunan: ['Bisakah satu operator dan satu regu lapangan mencoba saat validasi?', 'Angka awal apa yang bisa dibandingkan, misalnya rata-rata waktu respons sekarang?'],
  },
];

const S = {
  denyut112: { judul: 'ANTARA (12 Sep 2026): Di balik denyut 112 Surabaya', url: 'https://www.antaranews.com/berita/5737495/di-balik-denyut-112-surabaya' },
  siaga112: {
    judul: 'Suara Surabaya (2019): aplikasi Siaga 112 untuk personel',
    url: 'https://www.suarasurabaya.net/kelanakota/2019/Dibekali-Aplikasi-Siaga-112-Personel-BPB-Surabaya-Akan-Bekerja-Seperti-Driver-Online/',
  },
  roti7: {
    judul: 'Suara Surabaya (2024): program "Roti 7 Lapis" Damkar',
    url: 'https://www.suarasurabaya.net/kelanakota/2024/program-roti-7-lapis-alasan-surabaya-jadi-tuan-rumah-hut-pemadam-kebakaran-nasional-ke-105/',
  },
  dataKebakaran: { judul: 'Satu Data Surabaya: kompilasi data kebakaran', url: 'https://opendata.surabaya.go.id/metadata/kegiatan/94' },
  sumurTandon: { judul: 'Satu Data Surabaya: data sumur dan tandon kebakaran', url: 'https://ckan.surabaya.go.id/id/dataset/data-sumur-dan-tandon-kebakaran' },
  pompa2024: {
    judul: 'Suara Surabaya (2024): 76 rumah pompa dan satgas siaga',
    url: 'https://www.suarasurabaya.net/kelanakota/2024/persiapan-musim-hujan-pemkot-surabaya-pastikan-76-rumah-pompa-optimal-dan-1-700-satgas-siaga/',
  },
  pompa2026: {
    judul: 'ANTARA Jatim: tiga rumah pompa baru',
    url: 'https://jatim.antaranews.com/berita/1068447/tiga-rumah-pompa-baru-perkuat-surabaya-menuju-kota-bebas-banjir',
  },
  scadaJakarta: {
    judul: 'SDA DKI Jakarta: SCADA rumah pompa (pembanding)',
    url: 'https://dsda.jakarta.go.id/detail-artikel/mengenal-sistem-scada-yang-mampu-kendalikan-rumah-pompa-dari-jarak-jauh/53',
  },
  cekBansos: { judul: 'Kompas TV: cek penerima bansos Surabaya dengan NIK', url: 'https://www.kompas.tv/article/201897/cara-cek-penerima-bansos-di-kota-surabaya-cukup-masukan-nik' },
  ckanBPBD: {
    judul: 'Satu Data Surabaya: jenis kejadian bencana (BPBD)',
    url: 'https://ckan.surabaya.go.id/dataset/2101-6342-209/resource/d73925b4-5e51-465f-9d55-9ddb884600d5',
  },
  splp: { judul: 'Wiki Diskominfo DIY: Sistem Penghubung Layanan', url: 'https://wiki.jogjaprov.go.id/diskominfo/sistem-penghubung-layanan' },
  perpres95: { judul: 'Perpres 95/2018 tentang SPBE', url: 'https://jdih.kemenkeu.go.id/download/bb1612d0-1b1e-4591-af54-0fde80e986fc/95TAHUN2018PERPRES.pdf' },
  bmkgData: { judul: 'BMKG: data prakiraan cuaca terbuka', url: 'https://github.com/infoBMKG/data-cuaca' },
  bmkgKetentuan: { judul: 'BMKG: ketentuan penggunaan data', url: 'https://www.bmkg.go.id/ketentuan-penggunaan' },
  datasetTim: { judul: 'Dicek tim dari berkas dataset BPBD Jan–Okt 2026' },
} satisfies Record<string, Sumber>;

/** Daftar asumsi. Setelah validasi, tiap butir dikonfirmasi (FAKTA) atau dikoreksi, lengkap dengan PIC dan tanggal. */
export const ASUMSI: Asumsi[] = [
  // 1 · kebutuhan nyata
  {
    id: 'A1',
    pertanyaan: 1,
    pernyataan: 'Pengguna utama JEJAK adalah operator Command Center 112 / Pusdalops BPBD.',
    dasar: 'Perwali 20/2023 menjadikan Command Center 112 pusat kendali terpadu yang menerima laporan dan mengoordinasikan penanganan. Pengelola hariannya belum dipastikan.',
    jikaSalah: 'Layar utama dipindah ke peran yang benar-benar menerima laporan.',
    awal: 'ASUMSI',
    sumber: S.denyut112,
  },
  {
    id: 'A2',
    pertanyaan: 1,
    pernyataan: 'Operator meneruskan laporan lewat telepon, radio, atau grup, lalu menanyakan status dinas satu per satu.',
    dasar: 'Artikel publik hanya menyebut operator menyaring laporan dan memastikan penanganan bergerak; cara menghubungi dinas tidak disebut.',
    jikaSalah: 'Bila sudah ada layar status bersama, JEJAK fokus pada nomor bersama dan rekap.',
    awal: 'ASUMSI',
    sumber: S.denyut112,
  },
  {
    id: 'A3',
    pertanyaan: 1,
    pernyataan: 'Rekap bulanan disusun manual dari beberapa sumber dan selesai berhari-hari kemudian.',
    dasar: 'Data terbuka hanya berupa rekap bulanan per jenis kejadian.',
    jikaSalah: 'Rekap otomatis turun prioritas; fokus ke pemantauan langsung.',
    awal: 'ASUMSI',
  },
  // 2 · data
  {
    id: 'A4',
    pertanyaan: 2,
    pernyataan: 'Tiap dinas memberi nomor kejadian sendiri; belum ada nomor bersama antardinas.',
    dasar: 'Rumusan masalah BPBD-01 dan tidak adanya kolom ID di data terbuka.',
    jikaSalah: 'Registri cukup memakai nomor yang sudah ada sebagai kunci bersama.',
    awal: 'ASUMSI',
  },
  {
    id: 'A5',
    pertanyaan: 2,
    pernyataan: 'Dataset BPBD Jan–Okt 2026 berisi 23.734 kejadian dalam 141 baris rekap bulanan, tanpa koordinat.',
    dasar: 'Dihitung langsung dari berkas dataset.',
    jikaSalah: '-',
    awal: 'FAKTA',
    sumber: S.datasetTim,
  },
  {
    id: 'A6',
    pertanyaan: 2,
    pernyataan: 'Titik atau kelurahan tiap kejadian tercatat di sistem 112, tetapi tidak dipublikasikan.',
    dasar: 'Operator 112 menerima alamat dari penelepon; data terbuka hanya jumlah per jenis.',
    jikaSalah: 'Peta titik rawan dan analisis pos pantau tetap memakai data contoh.',
    awal: 'ASUMSI',
  },
  {
    id: 'A7',
    pertanyaan: 2,
    pernyataan: 'Damkar punya aplikasi atau catatan armada yang bisa mengirim status berangkat dan tiba.',
    dasar: 'Belum ditemukan info publik. Waktu respons Damkar dihitung sejak laporan diterima 112, jadi waktu tiba tercatat di suatu tempat.',
    jikaSalah: 'Damkar memakai tampilan HP dulu.',
    awal: 'ASUMSI',
    sumber: S.roti7,
  },
  {
    id: 'A8',
    pertanyaan: 2,
    pernyataan: 'Rumah pompa DSDABM dijaga petugas bergiliran dan belum mengirim data sensor otomatis.',
    dasar: 'Berita publik menyebut ratusan personel jaga rumah pompa; tidak ditemukan info sensor atau SCADA.',
    jikaSalah: 'Status pompa diambil dari sensor, bukan dari ketukan petugas.',
    awal: 'ASUMSI',
    sumber: S.pompa2024,
  },
  {
    id: 'A9',
    pertanyaan: 2,
    pernyataan: 'Dinsos mencatat bantuan di sistemnya sendiri, tanpa nomor kejadian.',
    dasar: 'Data kesejahteraan diinput lewat SIKS-NG; layanan bansos memakai NIK.',
    jikaSalah: 'Langkah bantuan diambil dari sistem Dinsos, bukan tombol HP.',
    awal: 'ASUMSI',
    sumber: S.cekBansos,
  },
  {
    id: 'A10',
    pertanyaan: 2,
    pernyataan: 'Lokasi pos pantau, armada, dan rumah pompa di prototipe adalah contoh dari OpenStreetMap.',
    dasar: 'Belum ada daftar resmi; titik diambil dari OpenStreetMap dan titik tengah kelurahan.',
    jikaSalah: '-',
    awal: 'DATA_CONTOH',
  },
  // 3 · aturan
  {
    id: 'A11',
    pertanyaan: 3,
    pernyataan: 'Batas waktu genangan: berangkat 15 menit, tiba 30 menit, surut 4 jam, ditutup 1 jam setelah surut.',
    dasar: 'Rancangan tim.',
    jikaSalah: 'Angka diganti di satu tabel parameter; alur tidak berubah.',
    awal: 'ASUMSI',
  },
  {
    id: 'A12',
    pertanyaan: 3,
    pernyataan: 'Kebakaran: berangkat 5 menit, tiba 15 menit.',
    dasar: 'Berita publik: standar respons Damkar Surabaya 7 menit sejak laporan diterima 112.',
    jikaSalah: 'Angka diganti di tabel parameter.',
    awal: 'ASUMSI',
    sumber: S.roti7,
  },
  {
    id: 'A13',
    pertanyaan: 3,
    pernyataan: 'Darurat medis dan kecelakaan: berangkat 5 menit, tiba 15 menit, dirujuk 60 menit.',
    dasar: 'Rancangan tim.',
    jikaSalah: 'Angka diganti di tabel parameter.',
    awal: 'ASUMSI',
  },
  {
    id: 'A14',
    pertanyaan: 3,
    pernyataan: 'Hanya operator BPBD yang boleh menutup kasus.',
    dasar: 'BPBD sebagai koordinator penanganan.',
    jikaSalah: 'Tombol tutup ditambahkan di HP dinas tertentu.',
    awal: 'ASUMSI',
  },
  {
    id: 'A15',
    pertanyaan: 3,
    pernyataan: 'Nama dan NIK warga tidak boleh keluar dari dinas pemiliknya; JEJAK hanya menyimpan jumlah KK.',
    dasar: 'UU 27/2022 tentang Pelindungan Data Pribadi; data kesejahteraan memuat NIK.',
    jikaSalah: 'Perlu perjanjian berbagi data dan pengamanan tambahan.',
    awal: 'ASUMSI',
  },
  // 4 · kasus sulit
  {
    id: 'A16',
    pertanyaan: 4,
    pernyataan: 'Petugas lapangan membawa HP dengan internet saat bertugas.',
    dasar: 'Umum di petugas Pemkot.',
    jikaSalah: 'Perlu mode tanpa sinyal (simpan dulu, kirim nanti) atau lapor lewat radio ke operator.',
    awal: 'ASUMSI',
  },
  {
    id: 'A17',
    pertanyaan: 4,
    pernyataan: 'Yang paling sering menghambat: alamat tidak jelas, laporan ganda, dan dinas sulit dihubungi.',
    dasar: 'Pengalaman umum layanan darurat; belum ada data BPBD.',
    jikaSalah: 'Uji kasus sulit disesuaikan dengan hambatan yang disebut BPBD.',
    awal: 'ASUMSI',
  },
  // 5 · pemeriksaan
  {
    id: 'A18',
    pertanyaan: 5,
    pernyataan: 'Yang mencoba karya: satu operator 112 (alur laporan) dan satu regu lapangan (tombol HP).',
    dasar: 'Sesuai dua kelompok pengguna di alur inti.',
    jikaSalah: 'Skenario demo disesuaikan dengan penguji yang ditunjuk.',
    awal: 'ASUMSI',
  },
  {
    id: 'A19',
    pertanyaan: 5,
    pernyataan: 'Ukuran berhasil: waktu dari laporan sampai dinas berangkat, jumlah telepon tanya-status, dan waktu menyusun rekap.',
    dasar: 'Turunan dari akibat masalah.',
    jikaSalah: 'Dasbor menampilkan ukuran yang dipakai BPBD.',
    awal: 'ASUMSI',
  },
];

export const KEBUTUHAN_DATA: KebutuhanData[] = [
  {
    data: 'Log laporan 112 satu bulan: waktu masuk, jenis, teks alamat, waktu diteruskan',
    pemilik: 'BPBD (Command Center 112)',
    untuk: 'Menguji penerjemah alamat dan waktu respons dengan data nyata',
    sekarang: '5 contoh laporan buatan tim',
    label: 'DATA_CONTOH',
    sensitif: 'Nama dan nomor telepon pelapor dihapus',
  },
  {
    data: 'Jumlah kejadian per jenis per bulan 2026',
    pemilik: 'BPBD (Satu Data)',
    untuk: 'Daftar jenis kejadian dan angka di dasbor',
    sekarang: 'Sudah dipakai: Jan–Okt 2026, 23.734 kejadian',
    label: 'FAKTA',
  },
  {
    data: 'Kelurahan atau titik tiap kejadian',
    pemilik: 'BPBD',
    untuk: 'Peta titik rawan dan analisis pos pantau',
    sekarang: 'Titik contoh',
    label: 'BELUM_ADA',
    sensitif: 'Cukup tingkat kelurahan bila titik dianggap sensitif',
  },
  {
    data: 'SOP penanganan dan batas waktu per jenis kejadian',
    pemilik: 'BPBD',
    untuk: 'Urutan langkah dan batas waktu',
    sekarang: 'Rancangan tim',
    label: 'ASUMSI',
  },
  {
    data: 'Lokasi pos pantau dan armada TRC',
    pemilik: 'BPBD',
    untuk: 'Unit terdekat dan analisis pos pantau',
    sekarang: '22 titik di tengah kelurahan',
    label: 'DATA_CONTOH',
  },
  {
    data: 'Pos dan armada Damkar, waktu berangkat dan tiba',
    pemilik: 'DPKP',
    untuk: 'Status Damkar terisi otomatis',
    sekarang: 'Contoh; portal Satu Data punya kompilasi kebakaran berisi durasi respons',
    label: 'DATA_CONTOH',
  },
  {
    data: 'Lokasi rumah pompa dan status operasinya',
    pemilik: 'DSDABM',
    untuk: 'Pompa terdekat dan status saat genangan',
    sekarang: '15 rumah pompa dari OpenStreetMap, belum dicek',
    label: 'DATA_CONTOH',
  },
  {
    data: 'Catatan bantuan per kejadian (jumlah KK, jenis bantuan)',
    pemilik: 'Dinsos',
    untuk: 'Langkah bantuan di kronologi',
    sekarang: 'Contoh',
    label: 'DATA_CONTOH',
    sensitif: 'Tanpa nama dan NIK',
  },
  {
    data: 'Daftar resmi nama jalan, patokan, dan kelurahan',
    pemilik: 'Diskominfo atau Bappeda (perlu dipastikan)',
    untuk: 'Penerjemah alamat',
    sekarang: 'OpenStreetMap',
    label: 'DATA_CONTOH',
  },
  {
    data: 'Kode wilayah kelurahan',
    pemilik: 'Kemendagri',
    untuk: 'Kunci lokasi bersama',
    sekarang: 'Kepmendagri 2025',
    label: 'FAKTA',
  },
  {
    data: 'Cara mengambil data dari sistem 112 dan aplikasi dinas (API atau ekspor)',
    pemilik: 'BPBD, DPKP, Diskominfo',
    untuk: 'Status terkirim otomatis',
    sekarang: 'Simulasi kiriman di halaman Registri',
    label: 'BELUM_ADA',
  },
];

/** Yang diketahui dari sumber publik tentang sistem tiap dinas, dan cara menyambungkannya. Semua perlu dipastikan saat validasi. */
export const SISTEM_PD: SistemPD[] = [
  {
    kode: 'BPBD',
    nama: 'BPBD · Command Center 112',
    peran: 'Menerima laporan warga dan menggerakkan dinas',
    diketahui: [
      { teks: 'Perwali 20/2023: Command Center 112 adalah pusat kendali terpadu yang menerima laporan dan mengoordinasikan penanganan 24 jam.', sumber: S.denyut112 },
      { teks: 'Operator menyaring laporan, menentukan tingkat darurat, dan mencari sumber daya terdekat. Target respons maksimal 7 menit.', sumber: S.denyut112 },
      { teks: '222 titik CCTV dipantau langsung dari Command Center 112.', sumber: S.denyut112 },
      { teks: 'Aplikasi "Siaga 112" untuk personel pernah direncanakan (2019); penerapannya belum jelas.', sumber: S.siaga112 },
      { teks: 'Jumlah kejadian per jenis diterbitkan di Satu Data Surabaya.', sumber: S.ckanBPBD },
    ],
    belumTahu: ['Siapa pengelola harian Command Center 112', 'Aplikasi apa yang dipakai operator, dan apakah bisa ekspor atau kirim data', 'Apakah ada nomor tiket 112 per laporan', 'Bagaimana dinas dihubungi: telepon, radio, atau aplikasi'],
    hariIni: 'Operator mencatat di halaman Catat Laporan, dibuka di samping layar 112.',
    nanti: 'Nomor tiket 112 dipadankan ke nomor JEJAK; laporan baru masuk otomatis bila sistem 112 punya API atau ekspor.',
  },
  {
    kode: 'DPKP',
    nama: 'DPKP · Pemadam Kebakaran',
    peran: 'Memadamkan api, menyedot genangan, penyelamatan',
    diketahui: [
      { teks: 'Standar respons 7 menit ("Roti 7 Lapis"), dihitung sejak laporan diterima 112 sampai tiba di lokasi.', sumber: S.roti7 },
      { teks: 'Satu Data memuat kompilasi data kebakaran, termasuk durasi respons.', sumber: S.dataKebakaran },
      { teks: 'Satu Data memuat lokasi sumur dan tandon kebakaran.', sumber: S.sumurTandon },
    ],
    belumTahu: ['Apakah waktu berangkat dan tiba dicatat di aplikasi, dan bisa dikirim keluar'],
    hariIni: 'Regu menekan tombol di HP (cadangan).',
    nanti: 'Aplikasi armada mengirim status otomatis dengan nomor JEJAK. Sumur dan tandon menjadi lapisan aset di peta.',
  },
  {
    kode: 'DSDABM',
    nama: 'DSDABM · Sumber Daya Air dan Bina Marga',
    peran: 'Menyalakan pompa, memastikan air surut, membuka jalan',
    diketahui: [
      { teks: 'Jumlah rumah pompa sekitar 76 (2024) hingga 90 (2026); angka berbeda antarsumber.', sumber: S.pompa2026 },
      { teks: 'Rumah pompa dijaga petugas bergiliran saat musim hujan.', sumber: S.pompa2024 },
      { teks: 'Belum ditemukan info sensor atau SCADA rumah pompa Surabaya. Jakarta sudah memakainya.', sumber: S.scadaJakarta },
    ],
    belumTahu: ['Apakah status pompa dan ketinggian air sudah tercatat digital'],
    hariIni: 'Petugas rumah pompa menekan "tiba" dan "air surut" di HP.',
    nanti: 'Sensor ketinggian air atau SCADA mengirim status pompa otomatis.',
  },
  {
    kode: 'DINSOS',
    nama: 'Dinas Sosial',
    peran: 'Menyalurkan bantuan ke warga terdampak',
    diketahui: [
      { teks: 'Data kesejahteraan (DTKS/DTSEN) diinput kelurahan lewat SIKS-NG.' },
      { teks: 'Layanan cek bansos memakai NIK, jadi datanya termasuk data pribadi.', sumber: S.cekBansos },
    ],
    belumTahu: ['Bagaimana bantuan bencana dicatat dan dihubungkan ke kejadian'],
    hariIni: 'Petugas mengetuk "bantuan tersalur" dan jumlah KK. Nama dan NIK tidak dikirim.',
    nanti: 'Sistem Dinsos mengirim status bantuan per nomor kejadian; pencocokan penerima tetap di Dinsos.',
  },
  {
    kode: 'DISKOMINFO',
    nama: 'Diskominfo · Satu Data dan SPBE',
    peran: 'Menerbitkan data terbuka dan menyediakan jalur pertukaran data',
    diketahui: [
      { teks: 'Satu Data Surabaya memakai CKAN dan sudah memuat dataset BPBD dan Damkar.', sumber: S.ckanBPBD },
      { teks: 'SPLP adalah jalur resmi pertukaran data antarinstansi lewat API.', sumber: S.splp },
      { teks: 'Dasar hukumnya Perpres 95/2018 tentang SPBE.', sumber: S.perpres95 },
    ],
    belumTahu: ['Apakah Pemkot Surabaya memakai SPLP atau gateway sendiri', 'Siapa yang mengelola server bila JEJAK diterapkan'],
    hariIni: 'Gerbang Mutu memeriksa dataset sebelum terbit di Satu Data.',
    nanti: 'Semua sambungan dinas lewat gateway Pemkot, bukan sambungan langsung satu per satu.',
  },
  {
    kode: 'BMKG',
    nama: 'BMKG (di luar Pemkot)',
    peran: 'Prakiraan cuaca dan peringatan dini',
    diketahui: [
      { teks: 'Prakiraan cuaca terbuka per kelurahan dalam format JSON.', sumber: S.bmkgData },
      { teks: 'Pemakai wajib mencantumkan BMKG sebagai sumber dan tidak membebani server.', sumber: S.bmkgKetentuan },
    ],
    belumTahu: ['Apakah BPBD sudah menerima peringatan dini BMKG secara otomatis'],
    hariIni: 'Belum dipakai.',
    nanti: 'Peringatan hujan lebat tampil di peta agar pompa dan regu disiagakan lebih awal.',
  },
];

/** Bimtek slide 24: rubrik penilaian final. */
export const RUBRIK: { kriteria: string; bobot: number; sudah: string; kurang: string }[] = [
  {
    kriteria: 'Ketepatan masalah dan hasil validasi',
    bobot: 20,
    sudah: 'Pengguna, proses, dan akibat sudah dirumuskan; asumsi dan pertanyaan siap.',
    kurang: 'Belum ada konfirmasi PIC BPBD.',
  },
  {
    kriteria: 'Mutu karya dan demonstrasi',
    bobot: 30,
    sudah: 'Alur inti bisa dicoba dari laporan sampai kronologi, dengan simulasi di peta.',
    kurang: 'Demo 4 menit harus fokus pada alur inti; menu tambahan cukup disebut.',
  },
  {
    kriteria: 'Bukti uji dan kejujuran klaim',
    bobot: 20,
    sudah: 'Uji kasus biasa dan sulit berjalan di aplikasi; semua data berlabel FAKTA, ASUMSI, atau DATA CONTOH.',
    kurang: 'Belum diuji oleh operator atau petugas sungguhan.',
  },
  {
    kriteria: 'Potensi penerapan',
    bobot: 20,
    sudah: 'Tidak mengganti sistem dinas; dinas tanpa sistem tetap bisa ikut lewat HP.',
    kurang: 'Syarat penerapan: server Pemkot, akun petugas, izin data, jalur SPLP.',
  },
  {
    kriteria: 'Nilai tambah',
    bobot: 10,
    sudah: 'Gerbang Mutu Satu Data, analisis pos pantau, tujuh jenis kejadian.',
    kurang: 'Analisis menunggu data titik kejadian asli.',
  },
];
