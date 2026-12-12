// Status unit dan penugasan (dispatch). Disimpan di localStorage seperti store JEJAK, sinkron antar-tab.
// Setiap pengerahan juga dicatat sebagai langkah BERANGKAT/TIBA di Buku Jejak kejadian yang sama.

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { useJejak } from '../store/useJejak';
import { isoWIB } from '../lib/waktu';
import { jarakM } from '../lib/geo';
import type { Langkah } from '../types';
import { UNIT, unitPerId, INFO_UNIT, type Unit } from './data';
import { perkiraanCepat, titikPadaGaris, type HasilRute, type SumberRute } from './rute';

export type StatusUnit = 'SIAP' | 'MENUJU' | 'DI_LOKASI' | 'KEMBALI' | 'SIAGA' | 'PERAWATAN';

export const LABEL_STATUS: Record<StatusUnit, { teks: string; warna: string }> = {
  SIAP: { teks: 'Siap', warna: '#4ade80' },
  MENUJU: { teks: 'Menuju lokasi', warna: '#facc15' },
  DI_LOKASI: { teks: 'Di lokasi', warna: '#f97316' },
  KEMBALI: { teks: 'Kembali ke markas', warna: '#94a3b8' },
  SIAGA: { teks: 'Siaga di titik rawan', warna: '#38bdf8' },
  PERAWATAN: { teks: 'Perawatan', warna: '#64748b' },
};

export interface Tugas {
  id: string;
  unit_id: string;
  jenis: 'KEJADIAN' | 'SIAGA';
  event_id?: string;
  peran?: string;
  tujuan: { lat: number; lng: number; nama: string };
  asal: { lat: number; lng: number };
  mulai: number;
  eta_detik: number;
  meter: number;
  tunda_macet: number;
  sumber: SumberRute;
  garis: [number, number][];
  status: 'MENUJU' | 'DI_LOKASI' | 'KEMBALI' | 'SELESAI';
  tiba?: number;
  pulang?: number;
}

interface DataKomando {
  tugas: Tugas[];
  perawatan: string[];
  /** Pengali kecepatan simulasi pergerakan unit (1 = waktu nyata). */
  percepat: number;
  alarmDiakui: string[];
}

interface AksiKomando {
  kerahkan: (unit: Unit, tujuan: Tugas['tujuan'], rute: HasilRute, opsi: { event_id?: string; peran?: string; jenis?: Tugas['jenis'] }) => Tugas;
  tandaiTiba: (id: string) => void;
  selesaikan: (id: string) => void;
  batalkan: (id: string) => void;
  setPercepat: (x: number) => void;
  akuiAlarm: (kunci: string) => void;
  jalankan: (sekarang: number) => void;
  resetKomando: () => void;
}

const idAcak = () => `TG-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

/** Unit yang sedang menangani kejadian contoh saat demo dimulai, supaya status armada terlihat hidup. */
function awal(): DataKomando {
  const sekarang = Date.now();
  const aktif = useJejak.getState().kejadian.filter((k) => k.status !== 'SELESAI');
  const tugas: Tugas[] = [];
  const dipakai = new Set<string>();
  const pasang = (jenis: Unit['jenis'], k: (typeof aktif)[number], menitLalu: number, sampai: boolean) => {
    const u = UNIT.filter((x) => x.jenis === jenis && !dipakai.has(x.id)).sort((a, b) => jarakM(a, k) - jarakM(b, k))[0];
    if (!u) return;
    dipakai.add(u.id);
    const r = perkiraanCepat(u, k, INFO_UNIT[u.jenis].moda);
    const mulai = sekarang - menitLalu * 60_000;
    tugas.push({
      id: idAcak() + tugas.length,
      unit_id: u.id,
      jenis: 'KEJADIAN',
      event_id: k.event_id,
      peran: 'seed',
      tujuan: { lat: k.lat, lng: k.lng, nama: k.event_id },
      asal: { lat: u.lat, lng: u.lng },
      mulai: sampai ? mulai : sekarang - 60_000,
      eta_detik: sampai ? Math.min(r.detik, menitLalu * 60 - 60) : r.detik + 120,
      meter: r.meter,
      tunda_macet: r.tundaMacet,
      sumber: r.sumber,
      garis: r.garis,
      status: sampai ? 'DI_LOKASI' : 'MENUJU',
      tiba: sampai ? mulai + Math.min(r.detik, menitLalu * 60 - 60) * 1000 : undefined,
    });
  };
  aktif.slice(0, 4).forEach((k, i) => {
    const genangan = k.jenis === 'GENANGAN' || k.jenis === 'BANJIR';
    pasang(genangan ? 'POMPA_MOBILE' : 'DAMKAR', k, 40 + i * 10, true);
    if (i < 2) pasang('MOTOR_TRC', k, 45, true);
  });
  return { tugas, perawatan: [UNIT.find((u) => u.jenis === 'RESCUE' && u.markas.includes('Mastrip'))?.id, UNIT.filter((u) => u.jenis === 'DAMKAR')[3]?.id].filter((x): x is string => !!x), percepat: 8, alarmDiakui: [] };
}

function catat(event_id: string | undefined, langkah: Langkah, unit: Unit, waktu: number, catatan: string) {
  if (!event_id) return;
  useJejak.getState().catatLangkah({ event_id, langkah, pd: unit.pd, waktu: isoWIB(waktu), petugas: unit.nama, catatan, asset_id: unit.id, kanal: 'FORMULIR' });
}

export const useKomando = create<DataKomando & AksiKomando>()(
  persist(
    (set, get) => ({
      ...awal(),

      kerahkan: (unit, tujuan, rute, opsi) => {
        const t: Tugas = {
          id: idAcak(),
          unit_id: unit.id,
          jenis: opsi.jenis ?? 'KEJADIAN',
          event_id: opsi.event_id,
          peran: opsi.peran,
          tujuan,
          asal: posisiSekarang(unit, get().tugas, Date.now(), get().percepat),
          mulai: Date.now(),
          eta_detik: rute.detik,
          meter: rute.meter,
          tunda_macet: rute.tundaMacet,
          sumber: rute.sumber,
          garis: rute.garis,
          status: 'MENUJU',
        };
        set({ tugas: [...get().tugas, t] });
        catat(opsi.event_id, 'BERANGKAT', unit, t.mulai, `${unit.nama} dikerahkan dari Pusat Komando · ETA ${Math.round(rute.detik / 60)} mnt (${rute.sumber.toLowerCase()})`);
        return t;
      },

      tandaiTiba: (id) => {
        const t = get().tugas.find((x) => x.id === id);
        if (!t || t.status !== 'MENUJU') return;
        const sekarang = Date.now();
        set({ tugas: get().tugas.map((x) => (x.id === id ? { ...x, status: 'DI_LOKASI', tiba: sekarang } : x)) });
        const u = unitPerId.get(t.unit_id);
        if (u) catat(t.event_id, 'TIBA', u, sekarang, `${u.nama} tiba di lokasi`);
      },

      selesaikan: (id) =>
        set({ tugas: get().tugas.map((x) => (x.id === id && x.status !== 'SELESAI' ? { ...x, status: 'KEMBALI', pulang: Date.now() } : x)) }),

      batalkan: (id) => set({ tugas: get().tugas.map((x) => (x.id === id ? { ...x, status: 'SELESAI', pulang: Date.now() } : x)) }),

      setPercepat: (percepat) => set({ percepat }),

      akuiAlarm: (kunci) => set({ alarmDiakui: [...get().alarmDiakui, kunci] }),

      jalankan: (sekarang) => {
        const { tugas, percepat } = get();
        let berubah = false;
        const baru = tugas.map((t) => {
          if (t.status === 'MENUJU' && (sekarang - t.mulai) * percepat >= t.eta_detik * 1000) {
            berubah = true;
            const u = unitPerId.get(t.unit_id);
            if (u) catat(t.event_id, 'TIBA', u, sekarang, `${u.nama} tiba di lokasi (otomatis dari posisi unit)`);
            return { ...t, status: 'DI_LOKASI' as const, tiba: sekarang };
          }
          if (t.status === 'KEMBALI' && t.pulang && (sekarang - t.pulang) * percepat >= t.eta_detik * 1000) {
            berubah = true;
            return { ...t, status: 'SELESAI' as const };
          }
          return t;
        });
        if (berubah) set({ tugas: baru });
      },

      resetKomando: () => set(awal()),
    }),
    {
      name: 'jejak-komando-v1',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s): DataKomando => ({ tugas: s.tugas, perawatan: s.perawatan, percepat: s.percepat, alarmDiakui: s.alarmDiakui }),
    },
  ),
);

if (typeof window !== 'undefined')
  window.addEventListener('storage', (e) => {
    if (e.key === 'jejak-komando-v1') void useKomando.persist.rehydrate();
  });

/** Tugas yang sedang berjalan untuk unit ini (bukan SELESAI). */
export function tugasAktif(unitId: string, tugas: Tugas[]): Tugas | undefined {
  for (let i = tugas.length - 1; i >= 0; i--) if (tugas[i].unit_id === unitId && tugas[i].status !== 'SELESAI') return tugas[i];
  return undefined;
}

export function statusUnit(u: Unit, tugas: Tugas[], perawatan: string[]): StatusUnit {
  if (perawatan.includes(u.id)) return 'PERAWATAN';
  const t = tugasAktif(u.id, tugas);
  if (!t) return 'SIAP';
  if (t.jenis === 'SIAGA' && t.status === 'DI_LOKASI') return 'SIAGA';
  return t.status as StatusUnit;
}

/** Posisi unit saat ini: di markas, di sepanjang rute, di lokasi, atau dalam perjalanan pulang. */
export function posisiSekarang(u: Unit, tugas: Tugas[], sekarang: number, percepat: number): { lat: number; lng: number } {
  const t = tugasAktif(u.id, tugas);
  if (!t) return { lat: u.lat, lng: u.lng };
  const durasi = Math.max(1, t.eta_detik * 1000);
  if (t.status === 'MENUJU') {
    const [lng, lat] = titikPadaGaris(t.garis, ((sekarang - t.mulai) * percepat) / durasi);
    return { lat, lng };
  }
  if (t.status === 'DI_LOKASI') return { lat: t.tujuan.lat, lng: t.tujuan.lng };
  if (t.status === 'KEMBALI' && t.pulang) {
    const [lng, lat] = titikPadaGaris([...t.garis].reverse(), ((sekarang - t.pulang) * percepat) / durasi);
    return { lat, lng };
  }
  return { lat: u.lat, lng: u.lng };
}

/** Sisa waktu (detik) sampai unit tiba. */
export function sisaETA(t: Tugas, sekarang: number, percepat: number): number {
  return Math.max(0, t.eta_detik - ((sekarang - t.mulai) * percepat) / 1000);
}
