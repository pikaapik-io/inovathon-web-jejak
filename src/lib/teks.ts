// Normalisasi teks alamat (langkah 1–2 penerjemah lokasi di brief).

import { PARAMS } from '../config/params';

/** Singkatan dan ejaan tidak baku → bentuk baku. Berlaku untuk teks laporan DAN nama di gazetteer. */
const SINGKATAN: Record<string, string> = {
  jl: 'jalan',
  jln: 'jalan',
  gg: 'gang',
  kel: 'kelurahan',
  kec: 'kecamatan',
  rs: 'rumah sakit',
  psr: 'pasar',
  mesjid: 'masjid',
  sdn: 'sd negeri',
  smpn: 'smp negeri',
  sman: 'sma negeri',
  smkn: 'smk negeri',
  deket: 'dekat',
  dkt: 'dekat',
  dpn: 'depan',
  blkg: 'belakang',
  sblh: 'sebelah',
  sbrg: 'seberang',
  smpg: 'samping',
  achmad: 'ahmad',
  mayjend: 'mayjen',
  jend: 'jenderal',
  perum: 'perumahan',
  tmn: 'taman',
};

/** Kata penunjuk arah (brief). Dicatat, dan tidak dipakai sebagai bukti lokasi. */
export const KATA_ARAH = new Set([
  'depan', 'belakang', 'dekat', 'sebelah', 'samping', 'seberang',
  'utara', 'selatan', 'timur', 'barat', 'pojok', 'ujung', 'sekitar',
]);

/**
 * Kata umum dalam nama tempat. Bobotnya kecil (PARAMS.BOBOT_KATA_UMUM) dan kata umum saja
 * tidak cukup untuk mencocokkan: "masjid" atau "pasar" tanpa nama tidak menunjuk satu tempat.
 */
export const KATA_UMUM = new Set([
  'jalan', 'gang', 'raya', 'masjid', 'musholla', 'mushola', 'langgar', 'gereja', 'pura', 'vihara', 'klenteng',
  'pasar', 'sd', 'smp', 'sma', 'smk', 'mi', 'mts', 'ma', 'negeri', 'swasta', 'sekolah',
  'rumah', 'sakit', 'rsud', 'rsia', 'puskesmas', 'klinik', 'kantor', 'kelurahan', 'kecamatan', 'balai',
  'perumahan', 'taman', 'jembatan', 'pintu', 'air', 'kali', 'sungai', 'saluran', 'terminal', 'stasiun',
  'kampus', 'universitas', 'institut', 'gedung', 'pos', 'blok', 'no', 'nomor', 'rt', 'rw', 'kota', 'surabaya',
  'jenderal', 'mayjen', 'mayor', 'letjen', 'dr', 'dokter', 'kh', 'haji', 'hj', 'ir', 'prof',
  'mall', 'hotel', 'toko', 'depo', 'gudang', 'apartemen', 'lapangan', 'makam', 'kampung', 'desa',
  'nasional', 'agung', 'baru', 'lama',
]);

/** Arah mata angin: kata arah, KECUALI bila langsung mengikuti nama tempat ("Krembangan Utara", "Perak Barat"). */
export const ARAH_MATA_ANGIN = new Set(['utara', 'selatan', 'timur', 'barat']);

/**
 * Kosakata laporan kejadian (bukan nama tempat). Tidak dipakai sebagai bukti lokasi, karena
 * "genangan" mirip ejaan dengan "Menanggal"/"Kandangan" dan bisa menghasilkan lokasi salah yang yakin.
 */
export const KATA_KEJADIAN = new Set([
  'banjir', 'kebanjiran', 'genangan', 'tergenang', 'menggenang', 'genang', 'air', 'naik', 'meluap', 'luapan',
  'hujan', 'deras', 'lebat', 'setinggi', 'tinggi', 'lutut', 'betis', 'pinggang', 'dada', 'paha', 'mata', 'kaki',
  'cm', 'meter', 'mobil', 'motor', 'mogok', 'macet', 'terendam', 'rendam', 'warga', 'mohon', 'tolong', 'segera',
  'parah', 'sudah', 'belum', 'sejak', 'jam', 'pagi', 'siang', 'sore', 'malam', 'tadi', 'sekarang', 'masih',
  'sangat', 'banyak', 'sekali', 'lapor', 'laporan', 'info', 'ada', 'yang', 'di', 'ke', 'dari', 'dan', 'atau',
  'itu', 'ini', 'nya', 'juga', 'tidak', 'bisa', 'dilewati', 'lewat', 'lajur', 'kiri', 'kanan', 'masuk', 'sampai',
  // jenis kejadian lain (data BPBD 2026): tanpa ini "kebakaran" ≈ "Kemayoran", "tumbang" ≈ "Tambang"
  'kebakaran', 'terbakar', 'kebakar', 'api', 'asap', 'pohon', 'tumbang', 'roboh', 'ambruk', 'rusak', 'longsor',
  'angin', 'kencang', 'puting', 'beliung', 'kecelakaan', 'tabrakan', 'laka', 'korban', 'luka', 'darurat', 'medis',
  'pingsan', 'evakuasi', 'terjebak', 'tenggelam', 'hanyut', 'ular', 'karhutla', 'lahan', 'ilalang',
]);

/** Ejaan lama di nama tempat Surabaya ("Kendjeran", "Soetomo", "Tjandra") disamakan dengan ejaan baru. */
const ejaanBaru = (w: string) => (/tj|dj|oe/.test(w) ? w.replace(/tj/g, 'c').replace(/dj/g, 'j').replace(/oe/g, 'u') : w);

/** Pecah teks menjadi token baku: huruf kecil, tanpa tanda baca, singkatan diperluas. */
export function tokenisasi(teks: string): string[] {
  const bersih = teks
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/(\d)([a-z])/g, '$1 $2')
    .replace(/([a-z])(\d)/g, '$1 $2')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  if (!bersih) return [];
  return bersih.split(/\s+/).flatMap((w) => (SINGKATAN[w] ?? ejaanBaru(w)).split(' '));
}

/** Jarak edit Levenshtein. */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

/**
 * Kemiripan dua kata 0..1. Mengembalikan 0 bila beda ejaan melebihi FUSE_THRESHOLD.
 * Salah ketik hanya ditoleransi untuk kata ≥ 5 huruf ("gang" ≠ "gading", "sd"/"its" harus persis),
 * dan dianggap tidak mengubah huruf pertama (mencegah "genangan" ≈ "menanggal").
 */
export function miripKata(a: string, b: string, ambang: number = PARAMS.FUSE_THRESHOLD): number {
  if (a === b) return 1;
  if (a.length < 5 || b.length < 5 || a[0] !== b[0]) return 0;
  const s = 1 - levenshtein(a, b) / Math.max(a.length, b.length);
  return s >= 1 - ambang ? s : 0;
}

/** Ambil tinggi genangan "30cm" / "30 cm" dari teks, bila disebut eksplisit. */
export function ambilTinggiCm(teks: string): number | undefined {
  const m = teks.toLowerCase().match(/(\d{1,3})\s*cm\b/);
  return m ? Number(m[1]) : undefined;
}
