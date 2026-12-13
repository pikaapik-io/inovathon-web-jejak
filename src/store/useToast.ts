import { create } from 'zustand';

interface Pesan {
  id: number;
  teks: string;
  jenis: 'ok' | 'galat';
}

interface StateToast {
  pesan: Pesan[];
  tampilkan: (teks: string, jenis?: Pesan['jenis']) => void;
}

/** Pesan singkat di pojok layar ("Bantuan terkirim ke 5 pihak"). */
export const useToast = create<StateToast>()((set) => ({
  pesan: [],
  tampilkan: (teks, jenis = 'ok') => {
    const id = Date.now() + Math.random();
    set((s) => ({ pesan: [...s.pesan, { id, teks, jenis }] }));
    setTimeout(() => set((s) => ({ pesan: s.pesan.filter((p) => p.id !== id) })), 3600);
  },
}));
