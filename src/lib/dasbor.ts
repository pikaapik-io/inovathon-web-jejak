// Agregasi untuk Dasbor Komando: median, frekuensi sel, langkah terakhir.

import type { Kejadian, Langkah, LangkahJejak } from '../types';
import { waktuPertama } from './sla';

export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function kelompokLangkah(langkah: LangkahJejak[]): Map<string, LangkahJejak[]> {
  const peta = new Map<string, LangkahJejak[]>();
  for (const s of langkah) {
    const arr = peta.get(s.event_id);
    if (arr) arr.push(s);
    else peta.set(s.event_id, [s]);
  }
  for (const arr of peta.values()) arr.sort((a, b) => Date.parse(a.waktu) - Date.parse(b.waktu));
  return peta;
}

/** Median durasi dari langkah `dari` ke `ke` untuk kejadian yang dilaporkan dalam `hari` terakhir. */
export function medianDurasi(
  kejadian: Kejadian[],
  perKejadian: Map<string, LangkahJejak[]>,
  dari: Langkah,
  ke: Langkah,
  sekarang: number,
  hari: number,
): { median: number | null; n: number } {
  const batas = sekarang - hari * 86400_000;
  const durasi: number[] = [];
  for (const k of kejadian) {
    if (Date.parse(k.waktu_lapor) < batas) continue;
    const l = perKejadian.get(k.event_id) ?? [];
    const a = waktuPertama(l, dari);
    const b = waktuPertama(l, ke);
    if (a !== null && b !== null && b >= a) durasi.push((b - a) / 60000);
  }
  return { median: median(durasi), n: durasi.length };
}

/** Jumlah kejadian per sel H3 dalam `hari` terakhir. */
export function frekuensiSel(kejadian: Kejadian[], sekarang: number, hari: number): Map<string, number> {
  const batas = sekarang - hari * 86400_000;
  const peta = new Map<string, number>();
  for (const k of kejadian) {
    if (Date.parse(k.waktu_lapor) < batas) continue;
    peta.set(k.h3_cell, (peta.get(k.h3_cell) ?? 0) + 1);
  }
  return peta;
}

/** Tingkat abu-abu 1..5 dari frekuensi relatif terhadap frekuensi tertinggi. */
export function tingkatFrekuensi(n: number, maks: number): number {
  if (n <= 0 || maks <= 0) return 0;
  return Math.max(1, Math.min(5, Math.ceil((n / maks) * 5)));
}

export function langkahTerakhir(langkah: LangkahJejak[]): LangkahJejak | undefined {
  return langkah.reduce<LangkahJejak | undefined>(
    (akhir, s) => (!akhir || Date.parse(s.waktu) >= Date.parse(akhir.waktu) ? s : akhir),
    undefined,
  );
}
