import { useEffect, useState } from 'react';

/** Waktu sekarang (ms) yang diperbarui berkala, untuk jam dan hitung mundur. */
export function useSekarang(ms = 1000): number {
  const [t, setT] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setT(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return t;
}

/** Jam WIB (pecahan) dari waktu ms. */
export const jamWIB = (ms: number) => {
  const d = new Date(ms + 7 * 3600_000);
  return d.getUTCHours() + d.getUTCMinutes() / 60;
};

export const pad2 = (n: number) => String(Math.floor(n)).padStart(2, '0');

/** 01:23 dari jumlah detik. */
export const durasi = (detik: number) => `${pad2(detik / 60)}:${pad2(detik % 60)}`;

/** "14.05" WIB dari waktu ms. */
export const jamMenit = (ms: number) => {
  const d = new Date(ms + 7 * 3600_000);
  return `${pad2(d.getUTCHours())}.${pad2(d.getUTCMinutes())}`;
};
