// M2 Registri Kunci — pembuat ID bersama.
// Perbedaan dari brief: nomor urut = nomor TERTINGGI hari itu + 1 (bukan jumlah + 1),
// agar tidak bentrok dengan seed 0039–0048 dan tidak berulang bila ada data yang dihapus.

import { tanggalKunci } from './waktu';

function nomorBerikut(awalan: string, idAda: Iterable<string>): number {
  let maks = 0;
  for (const id of idAda) {
    if (!id.startsWith(awalan)) continue;
    const n = Number.parseInt(id.slice(awalan.length), 10);
    if (Number.isFinite(n) && n > maks) maks = n;
  }
  return maks + 1;
}

/** SBY-YYYYMMDD-NNNN, tanggal menurut WIB. */
export function buatEventId(waktu: number | string, idAda: Iterable<string>): string {
  const awalan = `SBY-${tanggalKunci(waktu)}-`;
  return awalan + String(nomorBerikut(awalan, idAda)).padStart(4, '0');
}

/** LAP-YYYYMMDD-NNNN */
export function buatLaporanId(waktu: number | string, idAda: Iterable<string>): string {
  const awalan = `LAP-${tanggalKunci(waktu)}-`;
  return awalan + String(nomorBerikut(awalan, idAda)).padStart(4, '0');
}

/** ID internal JEJAK untuk langkah, padanan, temuan. */
export function buatIdAcak(awalan: string): string {
  return `${awalan}-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

/** location_id = sel H3 (brief). */
export const locationId = (h3: string) => h3;
