// Waktu: semua record disimpan ISO 8601 dengan zona +07:00, tampilan selalu WIB.
// WIB tidak punya musim panas, jadi selisih tetap +7 jam aman dipakai.

import { formatDistanceStrict } from 'date-fns';
import { id as localeId } from 'date-fns/locale';

const OFFSET_MS = 7 * 3600_000;
const pad = (n: number, w = 2) => String(n).padStart(w, '0');

function bagianWIB(t: number) {
  const d = new Date(t + OFFSET_MS);
  return {
    th: d.getUTCFullYear(),
    bl: d.getUTCMonth() + 1,
    tg: d.getUTCDate(),
    j: d.getUTCHours(),
    m: d.getUTCMinutes(),
    s: d.getUTCSeconds(),
  };
}

const keMs = (t: number | string) => (typeof t === 'number' ? t : Date.parse(t));

/** ms → "2026-12-08T16:42:00+07:00" */
export function isoWIB(t: number): string {
  const b = bagianWIB(t);
  return `${b.th}-${pad(b.bl)}-${pad(b.tg)}T${pad(b.j)}:${pad(b.m)}:${pad(b.s)}+07:00`;
}

/** Tanggal WIB untuk kunci ID: "20261208". */
export function tanggalKunci(t: number | string): string {
  const b = bagianWIB(keMs(t));
  return `${b.th}${pad(b.bl)}${pad(b.tg)}`;
}

export function jamWIB(t: number | string): string {
  const b = bagianWIB(keMs(t));
  return `${pad(b.j)}:${pad(b.m)}`;
}

export function jamDetikWIB(t: number | string): string {
  const b = bagianWIB(keMs(t));
  return `${pad(b.j)}:${pad(b.m)}:${pad(b.s)}`;
}

const fmtTanggal = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const fmtTanggalPendek = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

/** "Sen, 8 Des 2026" */
export function tanggalWIB(t: number | string): string {
  return fmtTanggal.format(keMs(t));
}

/** "8 Des 2026 16:42" */
export function tanggalJamWIB(t: number | string): string {
  return `${fmtTanggalPendek.format(keMs(t))} ${jamWIB(t)}`;
}

/** 25 → "25 mnt"; 123 → "2 j 03 m" */
export function formatMenit(menit: number | null | undefined): string {
  if (menit == null || !Number.isFinite(menit)) return '—';
  const total = Math.max(0, Math.round(menit));
  if (total < 60) return `${total} mnt`;
  return `${Math.floor(total / 60)} j ${pad(total % 60)} m`;
}

/** Umur berjalan per detik: "24 mnt 05 dtk" atau "1 j 35 m". */
export function formatUmur(ms: number): string {
  const detik = Math.max(0, Math.floor(ms / 1000));
  if (detik < 3600) return `${Math.floor(detik / 60)} mnt ${pad(detik % 60)} dtk`;
  return `${Math.floor(detik / 3600)} j ${pad(Math.floor((detik % 3600) / 60))} m`;
}

/** "12 menit", "3 jam" (bahasa Indonesia). */
export function selisihKata(a: number | string, b: number | string): string {
  return formatDistanceStrict(keMs(a), keMs(b), { locale: localeId });
}

/** ms → nilai <input type="datetime-local"> dalam WIB. */
export function keInputWIB(t: number): string {
  const b = bagianWIB(t);
  return `${b.th}-${pad(b.bl)}-${pad(b.tg)}T${pad(b.j)}:${pad(b.m)}`;
}

/** Nilai <input type="datetime-local"> (dibaca sebagai WIB) → ms. */
export function dariInputWIB(v: string): number {
  return Date.parse(`${v.length === 16 ? `${v}:00` : v}+07:00`);
}

export const menitAntara = (dari: number | string, ke: number | string) => (keMs(ke) - keMs(dari)) / 60000;
