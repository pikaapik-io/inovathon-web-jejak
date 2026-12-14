// Menjalankan alat EWS simulasi dan menampung pesannya. Pengganti broker MQTT: tiap putaran, pesan dari
// alat langsung diserahkan ke `terima`, fungsi yang sama yang nanti dipanggil saat pesan MQTT datang.

import { useCallback, useEffect, useRef, useState } from 'react';
import { airBerikut, airBiasa, ALAT_EWS, alatMati, bacaanAkhir, bacaPesan, PARAMS_EWS, putarAlat, statusEWS, terimaPesan, type AirSimulasi, type AlatEWS, type CatatanAlat, type KeadaanAlat, type StatusEWS } from '../lib/ews';

export interface BarisEWS {
  alat: AlatEWS;
  keadaan: KeadaanAlat;
  catatan: CatatanAlat | undefined;
  status: StatusEWS;
  /** muka air melewati batas atas, termasuk bila alat putus setelah alarm */
  bahaya: boolean;
  cm: number | null;
  air: AirSimulasi;
  internet: boolean;
}

interface Simulasi {
  keadaan: KeadaanAlat;
  cm: number;
  air: AirSimulasi;
  internet: boolean;
}

const URUT: StatusEWS[] = ['ALARM', 'CEK_SENSOR', 'PUTUS', 'MENYAMBUNG', 'AMAN'];

export function useEWS(onAlarm: (b: BarisEWS) => void) {
  const simulasi = useRef(new Map<string, Simulasi>(ALAT_EWS.map((a) => [a.id, { keadaan: alatMati(), cm: airBiasa(a, Date.now()), air: 'BIASA', internet: true }])));
  const catatan = useRef(new Map<string, CatatanAlat>());
  const onAlarmRef = useRef(onAlarm);
  onAlarmRef.current = onAlarm;

  const susun = useCallback((t: number): BarisEWS[] => {
    const semua = ALAT_EWS.map((alat) => {
      const s = simulasi.current.get(alat.id)!;
      const c = catatan.current.get(alat.id);
      const cm = bacaanAkhir(c)?.cm ?? null;
      return { alat, keadaan: s.keadaan, catatan: c, status: statusEWS(alat, c, t), bahaya: !!c?.alarm && cm !== null && cm > alat.aman.maks, cm, air: s.air, internet: s.internet };
    });
    return semua.sort((a, b) => Number(b.bahaya) - Number(a.bahaya) || URUT.indexOf(a.status) - URUT.indexOf(b.status) || a.alat.id.localeCompare(b.alat.id));
  }, []);
  const [baris, setBaris] = useState<BarisEWS[]>(() => susun(Date.now()));

  /** Pintu masuk data EWS. Sambungan MQTT sungguhan cukup memanggil ini dengan topik dan isi pesannya. */
  const terima = useCallback((topik: string, isi: string, t: number) => {
    const p = bacaPesan(topik, isi);
    if ('galat' in p) return console.warn(`Pesan EWS ditolak (${topik}): ${p.galat}`);
    catatan.current.set(p.id, terimaPesan(catatan.current.get(p.id), p, isi, t));
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      const t = Date.now();
      const sebelum = new Set([...catatan.current].filter(([, c]) => c.alarm).map(([k]) => k));
      for (const a of ALAT_EWS) {
        const s = simulasi.current.get(a.id)!;
        const cm = airBerikut(a, s.cm, s.air, t);
        const { alat, isi } = putarAlat(a, s.keadaan, Math.round(cm), s.internet, t);
        simulasi.current.set(a.id, { ...s, cm, keadaan: alat });
        if (isi) terima(PARAMS_EWS.TOPIK + a.id, isi, t);
      }
      const b = susun(t);
      setBaris(b);
      for (const x of b) if (x.status === 'ALARM' && !sebelum.has(x.alat.id)) onAlarmRef.current(x);
    }, PARAMS_EWS.JEDA_MS);
    return () => clearInterval(id);
  }, [susun, terima]);

  /** Kendali peragaan: naikkan/surutkan air, putuskan/sambungkan internet satu alat. */
  const atur = useCallback(
    (id: string, ubah: Partial<Pick<Simulasi, 'air' | 'internet'>>) => {
      const s = simulasi.current.get(id);
      if (!s) return;
      simulasi.current.set(id, { ...s, ...ubah });
      setBaris(susun(Date.now()));
    },
    [susun],
  );

  return { baris, atur };
}
export type EWS = ReturnType<typeof useEWS>;
