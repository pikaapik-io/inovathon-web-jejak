// Store Pusat Keputusan (dasbor 2 BPBD): antrean tiket dari dasbor 1 (SIPPHONE / telepon),
// penugasan yang diputuskan, dan peringatan dini prabencana yang dikirim.
// Disimpan di localStorage terpisah dari store JEJAK agar keduanya bisa direset sendiri-sendiri.

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Skala } from '../config/kebutuhan';
import type { TipeOpsi } from '../lib/rekomendasi';
import type { HasilGeocode, JenisKejadian, LabelData } from '../types';

export const KUNCI_KOMANDO = 'jejak-komando-v1';

export type KanalTiket = '112' | 'TELEPON' | 'RIG/HT' | 'WHATSAPP';

export interface Tiket {
  id: string; // nomor tiket SIPPHONE (CONTOH): SIP-20261213-0001
  waktu: number;
  kanal: KanalTiket;
  jenis: JenisKejadian;
  skala: Skala;
  teks_alamat: string;
  deskripsi: string;
  lokasi: HasilGeocode;
  status: 'BARU' | 'DIPUTUSKAN' | 'DIBATALKAN';
  event_id?: string;
  penugasan_id?: string;
  label_data: LabelData;
}

export interface TimTugas {
  posko_id: string;
  personel: number;
  peran: 'UTAMA' | 'TAMBAHAN' | 'KIRIM_ALAT';
  menit: number;
  panjang_m: number;
  lewat: string[];
  porsi_ramai: number;
  garis: [number, number][];
}

export interface Penugasan {
  id: string;
  tiket_id: string;
  event_id: string;
  jenis: JenisKejadian;
  skala: Skala;
  kelurahan_code: string;
  lat: number;
  lng: number;
  waktu_putus: number;
  oleh: string;
  opsi_id: string;
  opsi_tipe: TipeOpsi;
  opsi_judul: string;
  /** opsi yang dipilih sama dengan yang disarankan sistem */
  sesuai_saran: boolean;
  skor: number;
  skor_saran: number;
  alasan_operator: string;
  tim: TimTugas[];
  alat: { posko_id: string; alat_id: string; jumlah: number }[];
  perkiraan_menit: number;
  kepadatan: number;
  penerima: string[];
  pesan: string;
  status: 'BERANGKAT' | 'TIBA' | 'SELESAI';
  waktu_tiba?: number;
  waktu_selesai?: number;
  label_data: LabelData;
}

export interface PeringatanTerkirim {
  id: string;
  waktu: number;
  sumber_cuaca: 'BMKG' | 'SKENARIO';
  judul: string;
  tingkat: 'WASPADA' | 'SIAGA' | 'AWAS';
  kelurahan: string[];
  pompa: string[];
  posko: string[];
  penerima: string[];
  pesan: string;
  oleh: string;
}

interface DataKomando {
  tiket: Tiket[];
  penugasan: Penugasan[];
  peringatan: PeringatanTerkirim[];
  /** Posko yang disiagakan (pra-bencana): posko_id → keterangan */
  siaga: Record<string, { waktu: number; ket: string }>;
}

interface AksiKomando {
  tambahTiket: (t: Tiket) => void;
  batalkanTiket: (id: string) => void;
  putuskan: (tiket_id: string, p: Penugasan) => void;
  tandaiTiba: (id: string, waktu?: number) => void;
  tandaiSelesai: (id: string, waktu?: number) => void;
  kirimPeringatan: (p: PeringatanTerkirim) => void;
  siagakanPosko: (posko_id: string, ket: string) => void;
  resetKomando: () => void;
}

const awal = (): DataKomando => ({ tiket: [], penugasan: [], peringatan: [], siaga: {} });

export const useKomando = create<DataKomando & AksiKomando>()(
  persist(
    (set, get) => ({
      ...awal(),
      tambahTiket: (t) => set({ tiket: [t, ...get().tiket].slice(0, 200) }),
      batalkanTiket: (id) => set({ tiket: get().tiket.map((t) => (t.id === id ? { ...t, status: 'DIBATALKAN' } : t)) }),
      putuskan: (tiket_id, p) =>
        set({
          penugasan: [p, ...get().penugasan],
          tiket: get().tiket.map((t) => (t.id === tiket_id ? { ...t, status: 'DIPUTUSKAN', event_id: p.event_id, penugasan_id: p.id } : t)),
        }),
      tandaiTiba: (id, waktu = Date.now()) =>
        set({ penugasan: get().penugasan.map((p) => (p.id === id && p.status === 'BERANGKAT' ? { ...p, status: 'TIBA', waktu_tiba: waktu } : p)) }),
      tandaiSelesai: (id, waktu = Date.now()) =>
        set({
          penugasan: get().penugasan.map((p) =>
            p.id === id && p.status !== 'SELESAI' ? { ...p, status: 'SELESAI', waktu_selesai: waktu, waktu_tiba: p.waktu_tiba ?? waktu } : p,
          ),
        }),
      kirimPeringatan: (p) => set({ peringatan: [p, ...get().peringatan].slice(0, 100) }),
      siagakanPosko: (posko_id, ket) => set({ siaga: { ...get().siaga, [posko_id]: { waktu: Date.now(), ket } } }),
      resetKomando: () => set(awal()),
    }),
    { name: KUNCI_KOMANDO, version: 1, storage: createJSONStorage(() => localStorage) },
  ),
);

export function aktifkanSinkronKomando() {
  if (typeof window === 'undefined') return;
  window.addEventListener('storage', (e) => {
    if (e.key === KUNCI_KOMANDO) void useKomando.persist.rehydrate();
  });
}

/** Personel dan alat yang sedang dipakai penugasan yang belum selesai. */
export function hitungSibuk(penugasan: Penugasan[]) {
  const personel = new Map<string, number>();
  const alat = new Map<string, Map<string, number>>();
  for (const p of penugasan) {
    if (p.status === 'SELESAI') continue;
    for (const t of p.tim) personel.set(t.posko_id, (personel.get(t.posko_id) ?? 0) + t.personel);
    for (const a of p.alat) {
      const m = alat.get(a.posko_id) ?? new Map<string, number>();
      m.set(a.alat_id, (m.get(a.alat_id) ?? 0) + a.jumlah);
      alat.set(a.posko_id, m);
    }
  }
  return { personel, alat };
}
