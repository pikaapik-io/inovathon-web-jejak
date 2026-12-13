// Komponen kecil yang dipakai bersama di layar CC112 dan HP petugas.

import { useEffect, useState, type ReactNode } from 'react';
import type { Skala } from '../../config/kebutuhan';
import Ikon from '../Ikon';

export const WARNA_SKALA: Record<Skala, string> = { RINGAN: '#16A34A', SEDANG: '#D97706', BESAR: '#DC2626' };
export const LATAR_SKALA: Record<Skala, string> = { RINGAN: '#DCFCE7', SEDANG: '#FEF3C7', BESAR: '#FEE2E2' };
export const KATA_SKALA_AWAM: Record<Skala, string> = { RINGAN: 'Ringan', SEDANG: 'Sedang', BESAR: 'Besar' };
export const ARTI_SKALA: Record<Skala, string> = {
  RINGAN: 'Cukup ditangani 1 tim kecil dari posko terdekat.',
  SEDANG: 'Perlu 1 tim lengkap dengan peralatan, dinas terkait ikut diberi tahu.',
  BESAR: 'Perlu beberapa tim dan dinas sekaligus, kemungkinan ada evakuasi warga.',
};

export const namaPosko = (n: string) => n.replace('Posko Terpadu ', 'Posko ');

export function ChipSkala({ skala, besar = false }: { skala: Skala; besar?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-bold ${besar ? 'px-3 py-1 text-[14px]' : 'px-2 py-0.5 text-[12px]'}`}
      style={{ background: LATAR_SKALA[skala], color: WARNA_SKALA[skala] }}
    >
      <span className="h-2 w-2 rounded-full" style={{ background: WARNA_SKALA[skala] }} />
      {KATA_SKALA_AWAM[skala]}
    </span>
  );
}

const KET_LABEL = {
  CONTOH: 'Data contoh untuk demo, bukan kejadian asli.',
  ASUMSI: 'Perkiraan atau aturan rancangan tim, perlu dikalibrasi bersama BPBD.',
  FAKTA: 'Dari data resmi (paparan CC112 2026, daftar posko dan peralatan BPBD, peta risiko).',
} as const;

/** Tanda asal data: FAKTA (data resmi), ASUMSI (perkiraan tim), CONTOH (data demo). */
export function LabelData({ jenis, className = '' }: { jenis: keyof typeof KET_LABEL; className?: string }) {
  const gaya = {
    FAKTA: 'bg-slate-800 text-white',
    ASUMSI: 'bg-white text-slate-700 ring-1 ring-slate-300',
    CONTOH: 'bg-white text-slate-500 ring-1 ring-dashed ring-slate-300',
  }[jenis];
  return (
    <span title={KET_LABEL[jenis]} className={`inline-flex shrink-0 cursor-help items-center rounded px-1.5 text-[10px] font-bold leading-[17px] ${gaya} ${className}`}>
      {jenis === 'FAKTA' ? 'Data resmi' : jenis === 'ASUMSI' ? 'Perkiraan' : 'Contoh'}
    </span>
  );
}

/** true setelah `jeda` ms sejak `kunci` terakhir berubah (untuk jawaban penelepon yang "terdengar"). */
export function useMuncul(kunci: string, jeda: number): boolean {
  const [muncul, setMuncul] = useState(false);
  useEffect(() => {
    setMuncul(false);
    const id = setTimeout(() => setMuncul(true), jeda);
    return () => clearTimeout(id);
  }, [kunci, jeda]);
  return muncul;
}

/**
 * Satu tanya-jawab: kalimat yang diucapkan operator, lalu jawaban penelepon (hanya pada telepon simulasi).
 * Pada telepon sungguhan hanya petunjuk "Tanyakan" yang tampil.
 */
export function Tanya({ ucap, jawab, kunci, children }: { ucap: string; jawab?: string | null; kunci: string; children?: ReactNode }) {
  const terdengar = useMuncul(kunci, 1100);
  return (
    <div className="space-y-2">
      <div className="muncul flex items-start gap-2.5">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white">
          <Ikon nama="pesan" ukuran={15} />
        </span>
        <div className="min-w-0">
          <div className="text-[12px] font-semibold uppercase tracking-wide text-blue-700">Tanyakan</div>
          <div className="text-[16px] font-semibold leading-snug text-slate-900">“{ucap}”</div>
        </div>
      </div>
      {jawab && (
        <div className="flex items-start gap-2.5 pl-1">
          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-200 text-slate-600">
            <Ikon nama="telepon" ukuran={13} />
          </span>
          {terdengar ? (
            <div className="muncul rounded-2xl rounded-tl-sm bg-slate-100 px-3.5 py-2 text-[15px] leading-snug text-slate-800">
              <span className="mr-1 text-[12px] font-semibold text-slate-500">Penelepon:</span>
              {jawab}
            </div>
          ) : (
            <div className="rounded-2xl rounded-tl-sm bg-slate-100 px-3.5 py-3">
              <span className="titik-ketik">
                <i />
                <i />
                <i />
              </span>
            </div>
          )}
        </div>
      )}
      {children}
    </div>
  );
}

/** Tanda kecil "sesuai ucapan penelepon" pada pilihan jawaban (telepon simulasi saja). */
export function TandaDengar() {
  return (
    <span title="Sesuai ucapan penelepon" className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-blue-100 text-blue-700">
      <Ikon nama="telinga" ukuran={12} tebal={2.4} />
    </span>
  );
}

export function Toast({ pesan }: { pesan: { id: number; teks: string; jenis: 'ok' | 'galat' }[] }) {
  return (
    <div className="pointer-events-none fixed bottom-5 left-1/2 z-[60] flex -translate-x-1/2 flex-col items-center gap-2">
      {pesan.map((p) => (
        <div key={p.id} className={`muncul rounded-xl px-4 py-2.5 text-[14px] font-semibold text-white shadow-lg ${p.jenis === 'ok' ? 'bg-slate-900' : 'bg-red-600'}`}>
          {p.teks}
        </div>
      ))}
    </div>
  );
}
