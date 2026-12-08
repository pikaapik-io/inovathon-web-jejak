// Store tunggal JEJAK: kejadian, laporan, langkah, padanan, dataset, temuan.
// P0: disimpan di localStorage (tahan muat ulang, jalan tanpa internet) dan disinkronkan antar-tab
// di browser yang sama. P1: ganti lapisan ini dengan Supabase Realtime.

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { PARAMS } from '../config/params';
import { ASET } from '../data';
import { buatSeed } from '../data/seed';
import { hitungSkor } from '../lib/dqs';
import { asetTerdekat } from '../lib/geo';
import { buatEventId, buatIdAcak, buatLaporanId } from '../lib/keys';
import { statusDariLangkah } from '../lib/sla';
import { isoWIB } from '../lib/waktu';
import type {
  Dataset, HasilGeocode, Kejadian, KodePD, LangkahJejak, Laporan, PadananID, Peran, SumberLaporan, Temuan,
} from '../types';

export const KUNCI_PENYIMPANAN = 'jejak-demo-v1';

export const NAMA_PERAN: Record<Peran, string> = {
  OPERATOR: 'Operator Pusdalops',
  PIMPINAN: 'Pimpinan BPBD',
  TRC: 'Tim Reaksi Cepat BPBD',
  DSDABM: 'Petugas DSDABM',
  DPKP: 'Petugas DPKP',
  DINSOS: 'Petugas Dinsos',
  WALI_DATA: 'Wali Data (Diskominfo)',
};

export const PD_DARI_PERAN: Record<Peran, KodePD> = {
  OPERATOR: 'BPBD',
  PIMPINAN: 'BPBD',
  TRC: 'BPBD',
  DSDABM: 'DSDABM',
  DPKP: 'DPKP',
  DINSOS: 'DINSOS',
  WALI_DATA: 'BPBD',
};

export interface InputLaporan {
  sumber: SumberLaporan;
  teks_alamat: string;
  deskripsi: string;
  tinggi_genangan_cm?: number;
  waktu_lapor: number;
  jenis: Kejadian['jenis'];
}

interface DataJejak {
  dibuat: string;
  peran: Peran;
  laporan: Laporan[];
  kejadian: Kejadian[];
  langkah: LangkahJejak[];
  padanan: PadananID[];
  datasets: Dataset[];
  temuan: Temuan[];
}

interface AksiJejak {
  setPeran: (p: Peran) => void;
  terbitkanKejadian: (input: InputLaporan, hasil: HasilGeocode) => string;
  gabungkanLaporan: (input: InputLaporan, hasil: HasilGeocode, event_id: string) => string;
  catatLangkah: (l: Omit<LangkahJejak, 'id' | 'label_data'>) => LangkahJejak;
  tambahPadanan: (p: Omit<PadananID, 'id' | 'waktu'>) => PadananID | { galat: string };
  simpanDataset: (d: Dataset, t: Temuan[]) => void;
  hapusDataset: (id: string) => void;
  putuskanTemuan: (id: string, keputusan: 'DIKONFIRMASI' | 'DIBANTAH', alasan: string, oleh: string) => void;
  resetDemo: () => void;
}

export type StateJejak = DataJejak & AksiJejak;

function dataAwal(peran: Peran = 'OPERATOR'): DataJejak {
  const sekarang = Date.now();
  return { dibuat: isoWIB(sekarang), peran, ...buatSeed(sekarang), datasets: [], temuan: [] };
}

function laporanBaru(input: InputLaporan, hasil: HasilGeocode, id: string, event_id: string): Laporan {
  return {
    id,
    sumber: input.sumber,
    teks_alamat: input.teks_alamat,
    deskripsi: input.deskripsi,
    tinggi_genangan_cm: input.tinggi_genangan_cm,
    waktu_lapor: isoWIB(input.waktu_lapor),
    hasil_geocode: hasil,
    event_id,
    label_data: 'CONTOH',
  };
}

export const useJejak = create<StateJejak>()(
  persist(
    (set, get) => ({
      ...dataAwal(),

      setPeran: (peran) => set({ peran }),

      terbitkanKejadian: (input, hasil) => {
        const s = get();
        const event_id = buatEventId(input.waktu_lapor, s.kejadian.map((k) => k.event_id));
        const lap_id = buatLaporanId(input.waktu_lapor, s.laporan.map((l) => l.id));
        const pd: KodePD = input.sumber === 'CC112' ? 'CC112' : 'BPBD';
        const kejadian: Kejadian = {
          event_id,
          jenis: input.jenis,
          status: 'AKTIF',
          h3_cell: hasil.h3_cell,
          lat: hasil.lat,
          lng: hasil.lng,
          kelurahan_code: hasil.kelurahan_code,
          waktu_lapor: isoWIB(input.waktu_lapor),
          laporan_ids: [lap_id],
          aset_terdekat: asetTerdekat(hasil, ASET, ['RUMAH_POMPA'], {
            radius_m: PARAMS.RADIUS_ASET_M,
            maks: PARAMS.ASET_TERDEKAT_MAKS,
          }).map((x) => x.aset.asset_id),
          label_data: 'CONTOH',
        };
        const lapor: LangkahJejak = {
          id: buatIdAcak('LJ'),
          event_id,
          langkah: 'LAPOR',
          pd,
          waktu: isoWIB(input.waktu_lapor),
          petugas: pd === 'CC112' ? 'Operator CC112' : NAMA_PERAN[s.peran],
          catatan: `Laporan ${lap_id} (${input.sumber})`,
          kanal: pd === 'CC112' ? 'WEBHOOK' : 'FORMULIR',
          label_data: 'CONTOH',
        };
        set({
          kejadian: [...s.kejadian, kejadian],
          laporan: [...s.laporan, laporanBaru(input, hasil, lap_id, event_id)],
          langkah: [...s.langkah, lapor],
        });
        return event_id;
      },

      gabungkanLaporan: (input, hasil, event_id) => {
        const s = get();
        const lap_id = buatLaporanId(input.waktu_lapor, s.laporan.map((l) => l.id));
        const pd: KodePD = input.sumber === 'CC112' ? 'CC112' : 'BPBD';
        set({
          laporan: [...s.laporan, laporanBaru(input, hasil, lap_id, event_id)],
          kejadian: s.kejadian.map((k) => (k.event_id === event_id ? { ...k, laporan_ids: [...k.laporan_ids, lap_id] } : k)),
          langkah: [
            ...s.langkah,
            {
              id: buatIdAcak('LJ'),
              event_id,
              langkah: 'LAPOR',
              pd,
              waktu: isoWIB(input.waktu_lapor),
              petugas: pd === 'CC112' ? 'Operator CC112' : NAMA_PERAN[s.peran],
              catatan: `Laporan susulan ${lap_id} digabung (laporan ganda)`,
              kanal: pd === 'CC112' ? 'WEBHOOK' : 'FORMULIR',
              label_data: 'CONTOH',
            },
          ],
        });
        return lap_id;
      },

      catatLangkah: (l) => {
        const s = get();
        const baru: LangkahJejak = { ...l, id: buatIdAcak('LJ'), label_data: 'CONTOH' };
        const langkah = [...s.langkah, baru];
        const milikKejadian = langkah.filter((x) => x.event_id === l.event_id);
        set({
          langkah,
          kejadian: s.kejadian.map((k) => (k.event_id === l.event_id ? { ...k, status: statusDariLangkah(milikKejadian) } : k)),
        });
        return baru;
      },

      tambahPadanan: (p) => {
        const s = get();
        const idInternal = p.id_internal.trim();
        if (!idInternal) return { galat: 'ID internal wajib diisi.' };
        if (s.padanan.some((x) => x.pd === p.pd && x.id_internal === idInternal)) {
          return { galat: `${idInternal} milik ${p.pd} sudah dipetakan.` };
        }
        const baru: PadananID = { ...p, id_internal: idInternal, id: buatIdAcak('PD'), waktu: isoWIB(Date.now()) };
        set({ padanan: [...s.padanan, baru] });
        return baru;
      },

      simpanDataset: (d, t) => {
        const s = get();
        set({
          datasets: [d, ...s.datasets.filter((x) => x.id !== d.id)],
          temuan: [...s.temuan.filter((x) => x.dataset_id !== d.id), ...t],
        });
      },

      hapusDataset: (id) => {
        const s = get();
        set({ datasets: s.datasets.filter((d) => d.id !== id), temuan: s.temuan.filter((t) => t.dataset_id !== id) });
      },

      putuskanTemuan: (id, keputusan, alasan, oleh) => {
        const s = get();
        const target = s.temuan.find((t) => t.id === id);
        if (!target) return;
        const temuan = s.temuan.map((t) =>
          t.id === id
            ? { ...t, status: keputusan, riwayat: [...t.riwayat, { oleh, waktu: isoWIB(Date.now()), keputusan, alasan }] }
            : t,
        );
        const datasets = s.datasets.map((d) => {
          if (d.id !== target.dataset_id) return d;
          const r = hitungSkor(d.meta_skor, temuan.filter((t) => t.dataset_id === d.id), d.ringkasan.ada_lokasi_bawah_kota);
          return {
            ...d,
            skor: r.skor,
            status: r.status,
            alasan_status: r.alasan,
            ringkasan: { ...r.ringkasan, label_grid: d.ringkasan.label_grid },
          };
        });
        set({ temuan, datasets });
      },

      resetDemo: () => set(dataAwal(get().peran)),
    }),
    {
      name: KUNCI_PENYIMPANAN,
      version: 2,
      storage: createJSONStorage(() => localStorage),
      partialize: (s): DataJejak => ({
        dibuat: s.dibuat,
        peran: s.peran,
        laporan: s.laporan,
        kejadian: s.kejadian,
        langkah: s.langkah,
        padanan: s.padanan,
        datasets: s.datasets,
        temuan: s.temuan,
      }),
      migrate: () => dataAwal() as unknown as StateJejak,
    },
  ),
);

/** Sinkron antar-tab di browser yang sama (cadangan demo HP + laptop sebelum Supabase P1). */
export function aktifkanSinkronAntarTab() {
  if (typeof window === 'undefined') return;
  window.addEventListener('storage', (e) => {
    if (e.key === KUNCI_PENYIMPANAN) void useJejak.persist.rehydrate();
  });
}

// --------------------------------------------------------------- toast
interface StateToast {
  pesan: { id: number; teks: string; jenis: 'ok' | 'galat' }[];
  tampilkan: (teks: string, jenis?: 'ok' | 'galat') => void;
}

export const useToast = create<StateToast>()((set) => ({
  pesan: [],
  tampilkan: (teks, jenis = 'ok') => {
    const id = Date.now() + Math.random();
    set((s) => ({ pesan: [...s.pesan, { id, teks, jenis }] }));
    setTimeout(() => set((s) => ({ pesan: s.pesan.filter((p) => p.id !== id) })), 3200);
  },
}));
