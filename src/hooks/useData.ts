import { useEffect, useMemo, useState } from 'react';
import { infoKelurahan } from '../data';
import { kelompokLangkah, langkahTerakhir } from '../lib/dasbor';
import {
  bandingkanKritis, hitungSLA, peringatanSLA, ringkasSLA, type HasilSLA, type PeringatanSLA, type RingkasSLA,
} from '../lib/sla';
import { useJejak } from '../store/useJejak';
import type { Kejadian, LangkahJejak } from '../types';

/** Waktu sekarang yang diperbarui tiap `ms` (umur kejadian dan SLA berjalan per detik). */
export function useSekarang(ms = 1000): number {
  const [t, setT] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setT(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return t;
}

export interface RingkasKejadian {
  k: Kejadian;
  langkah: LangkahJejak[];
  sla: HasilSLA[];
  ringkas: RingkasSLA;
  terakhir?: LangkahJejak;
  peringatan: PeringatanSLA[];
  kelurahan: string;
  kecamatan: string;
}

export function useLangkahPerKejadian() {
  const langkah = useJejak((s) => s.langkah);
  return useMemo(() => kelompokLangkah(langkah), [langkah]);
}

/** Semua kejadian beserta SLA, status kritis, dan peringatan — dihitung ulang setiap `sekarang` berubah. */
export function useRingkasanKejadian(sekarang: number): RingkasKejadian[] {
  const kejadian = useJejak((s) => s.kejadian);
  const per = useLangkahPerKejadian();
  return useMemo(
    () =>
      kejadian.map((k) => {
        const langkah = per.get(k.event_id) ?? [];
        const sla = hitungSLA(langkah, sekarang, k.jenis);
        const info = infoKelurahan(k.kelurahan_code);
        return {
          k,
          langkah,
          sla,
          ringkas: k.status === 'SELESAI' ? { status: 'NORMAL' as const, rasio: 0, kritis: null } : ringkasSLA(sla),
          terakhir: langkahTerakhir(langkah),
          peringatan: peringatanSLA(k, sla),
          kelurahan: info.kelurahan,
          kecamatan: info.kecamatan,
        };
      }),
    [kejadian, per, sekarang],
  );
}

/** Kejadian yang belum SELESAI, diurutkan dari SLA paling kritis (brief). */
export function urutAktif(r: RingkasKejadian[]): RingkasKejadian[] {
  return r.filter((x) => x.k.status !== 'SELESAI').sort((a, b) => bandingkanKritis(a.ringkas, b.ringkas));
}
