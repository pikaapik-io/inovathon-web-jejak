// Catatan hasil validasi bersama problem owner (Bimtek: FAKTA = dikonfirmasi, catat PIC dan tanggal).
// Disimpan terpisah dari data demo, jadi tombol "Reset data demo" tidak menghapus jawaban PIC.

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/** Bimtek slide 15: masukan problem owner dikategorikan. */
export type KategoriMasukan = 'WAJIB' | 'BELUM_PASTI' | 'BOLEH_SIMULASI' | 'PRIORITAS';

export const NAMA_KATEGORI: Record<KategoriMasukan, string> = {
  WAJIB: 'Wajib',
  BELUM_PASTI: 'Belum pasti',
  BOLEH_SIMULASI: 'Boleh simulasi',
  PRIORITAS: 'Prioritas',
};

export interface Konfirmasi {
  /** SESUAI → asumsi menjadi FAKTA; BERBEDA → asumsi dikoreksi (jawaban PIC menjadi FAKTA baru). */
  hasil: 'SESUAI' | 'BERBEDA';
  jawaban: string;
  pic: string;
  tanggal: string; // YYYY-MM-DD
  kategori?: KategoriMasukan;
}

/** Bimtek slide 22: tindak lanjut, maksimal 3 perbaikan dengan PIC dan tenggat. */
export interface TindakLanjut {
  apa: string;
  pic: string;
  tenggat: string;
}

interface StateValidasi {
  namaTim: string;
  tindakLanjut: TindakLanjut[];
  setTindakLanjut: (i: number, t: TindakLanjut) => void;
  /** Kunci: id asumsi (A1…) atau pertanyaan (P1…P5). */
  konfirmasi: Record<string, Konfirmasi>;
  setNamaTim: (n: string) => void;
  simpan: (id: string, k: Konfirmasi) => void;
  hapus: (id: string) => void;
}

export const useValidasi = create<StateValidasi>()(
  persist(
    (set) => ({
      namaTim: '',
      konfirmasi: {},
      tindakLanjut: [0, 1, 2].map(() => ({ apa: '', pic: '', tenggat: '' })),
      setTindakLanjut: (i, t) => set((s) => ({ tindakLanjut: s.tindakLanjut.map((x, j) => (j === i ? t : x)) })),
      setNamaTim: (namaTim) => set({ namaTim }),
      simpan: (id, k) => set((s) => ({ konfirmasi: { ...s.konfirmasi, [id]: k } })),
      hapus: (id) =>
        set((s) => {
          const sisa = { ...s.konfirmasi };
          delete sisa[id];
          return { konfirmasi: sisa };
        }),
    }),
    { name: 'jejak-validasi-v1', storage: createJSONStorage(() => localStorage), version: 1 },
  ),
);
