// Waktu: tampilan selalu WIB. WIB tidak punya musim panas, jadi selisih tetap +7 jam aman dipakai.

const OFFSET_MS = 7 * 3600_000;
const pad = (n: number, w = 2) => String(n).padStart(w, '0');

/** Tanggal WIB untuk kunci ID dan pengelompokan per hari: "20261208". */
export function tanggalKunci(t: number | string): string {
  const d = new Date((typeof t === 'number' ? t : Date.parse(t)) + OFFSET_MS);
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
}
