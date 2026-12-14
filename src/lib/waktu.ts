// Waktu: tampilan selalu WIB. WIB tidak punya musim panas, jadi selisih tetap +7 jam aman dipakai.

const OFFSET_MS = 7 * 3600_000;
const pad = (n: number, w = 2) => String(n).padStart(w, '0');

/** Tanggal WIB untuk kunci ID dan pengelompokan per hari: "20261208". */
export function tanggalKunci(t: number | string): string {
  const d = new Date((typeof t === 'number' ? t : Date.parse(t)) + OFFSET_MS);
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
}

const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

/** Bagian-bagian waktu WIB siap tulis (bulan sampai detik selalu dua digit). */
export function bagianWIB(t: number) {
  const d = new Date(t + OFFSET_MS);
  return {
    hari: HARI[d.getUTCDay()],
    tahun: d.getUTCFullYear(),
    bulan: pad(d.getUTCMonth() + 1),
    namaBulan: BULAN[d.getUTCMonth()],
    tanggal: pad(d.getUTCDate()),
    jam: pad(d.getUTCHours()),
    menit: pad(d.getUTCMinutes()),
    detik: pad(d.getUTCSeconds()),
    /** milidetik sejak pukul 00.00 WIB */
    msHari: Math.floor(t + OFFSET_MS) % 86_400_000,
  };
}
