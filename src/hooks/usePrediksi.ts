// Prakiraan cuaca (BMKG langsung atau skenario latihan) dan status siaga yang dihitung darinya.
// Dipakai bersama oleh panel Prediksi dan warna kelurahan di peta.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buatSkenario, muatBMKG, type JenisSkenario, type PrakiraanKota } from '../lib/cuaca';
import { puncak24Jam } from '../lib/prediksi';
import { pusatKelurahan, statusKelurahan, statusPompa, usulanPraPosisi } from '../lib/siaga';

export type SumberPilih = 'BMKG' | JenisSkenario;

export function usePrediksi() {
  const [sumber, setSumber] = useState<SumberPilih>('BMKG');
  const [bmkg, setBmkg] = useState<PrakiraanKota | null>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const [kemajuan, setKemajuan] = useState<[number, number]>([0, 31]);
  /** null = keadaan terburuk dalam 24 jam; angka = slot waktu yang dipilih */
  const [waktu, setWaktu] = useState<number | null>(null);
  const batal = useRef<AbortController | null>(null);

  const muat = useCallback(() => {
    batal.current?.abort();
    const ac = new AbortController();
    batal.current = ac;
    setGalat(null);
    muatBMKG((a, b) => !ac.signal.aborted && setKemajuan([a, b]), ac.signal)
      .then((p) => !ac.signal.aborted && setBmkg(p))
      .catch(() => !ac.signal.aborted && setGalat('Prakiraan BMKG belum bisa diambil. Periksa internet lalu coba lagi, atau pakai mode latihan.'));
  }, []);
  useEffect(() => {
    muat();
    return () => batal.current?.abort();
  }, [muat]);

  const prakiraan = useMemo(() => (sumber === 'BMKG' ? bmkg : buatSkenario(sumber, Date.now(), pusatKelurahan)), [sumber, bmkg]);
  const hitung = useMemo(() => {
    if (!prakiraan) return null;
    const puncak = puncak24Jam(prakiraan, Date.now());
    const kelurahan = waktu === null ? puncak.kelurahan : statusKelurahan(prakiraan, waktu);
    const w = waktu ?? puncak.waktu_puncak ?? prakiraan.waktu[0] ?? Date.now();
    const pompa = statusPompa(prakiraan, w, w - 3 * 3600_000).sort((a, b) => b.muka - a.muka);
    return { puncak, kelurahan, pompa, usulan: usulanPraPosisi(kelurahan, pompa), waktu_pompa: w };
  }, [prakiraan, waktu]);

  return {
    sumber,
    setSumber: (s: SumberPilih) => {
      setSumber(s);
      setWaktu(null);
    },
    prakiraan,
    galat: sumber === 'BMKG' ? galat : null,
    kemajuan,
    muat,
    waktu,
    setWaktu,
    hitung,
  };
}
export type Prediksi = ReturnType<typeof usePrediksi>;
