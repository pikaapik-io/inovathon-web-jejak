// Komponen kecil bertema gelap untuk Pusat Komando.

import type { ReactNode } from 'react';
import type { LabelData } from '../types';

export function Kaca({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`kaca rounded-2xl border border-white/10 bg-[#0b1324]/80 shadow-[0_10px_40px_rgba(0,0,0,.45)] backdrop-blur-xl ${className}`}>{children}</div>;
}

export function JudulPanel({ judul, sub, aksi }: { judul: string; sub?: ReactNode; aksi?: ReactNode }) {
  return (
    <div className="flex items-start gap-2 border-b border-white/10 px-4 pb-3 pt-4">
      <div className="min-w-0 flex-1">
        <h2 className="text-[18px] font-semibold leading-tight text-white">{judul}</h2>
        {sub && <div className="mt-0.5 text-[12px] leading-snug text-slate-400">{sub}</div>}
      </div>
      {aksi}
    </div>
  );
}

export function Chip({ children, warna = '#94a3b8', className = '', title }: { children: ReactNode; warna?: string; className?: string; title?: string }) {
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1 rounded-full px-2 py-[1px] text-[12px] font-semibold leading-[18px] ${className}`}
      style={{ color: warna, background: `${warna}1f`, boxShadow: `inset 0 0 0 1px ${warna}40` }}
    >
      {children}
    </span>
  );
}

export function Titik({ warna, denyut = false }: { warna: string; denyut?: boolean }) {
  return (
    <span className="relative inline-flex h-2.5 w-2.5 shrink-0">
      {denyut && <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60" style={{ background: warna }} />}
      <span className="relative inline-flex h-2.5 w-2.5 rounded-full" style={{ background: warna }} />
    </span>
  );
}

export function Label({ label }: { label: LabelData | 'ASUMSI' }) {
  const t = { AKTUAL: 'Fakta', ASUMSI: 'Asumsi', CONTOH: 'Data contoh' }[label];
  const w = { AKTUAL: '#e2e8f0', ASUMSI: '#fbbf24', CONTOH: '#94a3b8' }[label];
  return (
    <span
      className="inline-flex shrink-0 rounded px-1.5 text-[12px] font-bold leading-[16px]"
      style={{ color: w, border: `1px ${label === 'CONTOH' ? 'dashed' : 'solid'} ${w}66` }}
      title={label === 'CONTOH' ? 'Data dummy untuk demo, bukan kondisi sebenarnya' : label === 'AKTUAL' ? 'Dari berkas resmi BPBD/Pemkot' : 'Rancangan tim, perlu konfirmasi BPBD'}
    >
      {t}
    </span>
  );
}

export function Tombol({
  children,
  onClick,
  jenis = 'biasa',
  className = '',
  disabled,
  title,
}: {
  children: ReactNode;
  onClick?: () => void;
  jenis?: 'utama' | 'biasa' | 'bahaya' | 'hantu';
  className?: string;
  disabled?: boolean;
  title?: string;
}) {
  const gaya = {
    utama: 'bg-cyan-400 text-slate-950 hover:bg-cyan-300',
    biasa: 'bg-white/8 text-slate-100 ring-1 ring-white/15 hover:bg-white/15',
    bahaya: 'bg-rose-500 text-white hover:bg-rose-400',
    hantu: 'text-slate-300 hover:bg-white/10',
  }[jenis];
  return (
    <button
      title={title}
      aria-label={typeof children === 'string' ? undefined : title}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${gaya} ${className}`}
    >
      {children}
    </button>
  );
}

export function Saklar({ nyala, onUbah, label, ket }: { nyala: boolean; onUbah: (v: boolean) => void; label: ReactNode; ket?: ReactNode }) {
  return (
    <button role="switch" aria-checked={nyala} onClick={() => onUbah(!nyala)} className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left transition hover:bg-white/5">
      <span className={`relative h-[18px] w-8 shrink-0 rounded-full transition ${nyala ? 'bg-cyan-400' : 'bg-white/15'}`}>
        <span className={`absolute top-[2px] h-[14px] w-[14px] rounded-full bg-white shadow transition-all ${nyala ? 'left-[16px]' : 'left-[2px]'}`} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-medium text-slate-100">{label}</span>
        {ket && <span className="block text-[12px] leading-snug text-slate-400">{ket}</span>}
      </span>
    </button>
  );
}

export function Angka({ nilai, label, warna = '#e2e8f0', sub }: { nilai: ReactNode; label: string; warna?: string; sub?: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="tabular text-[24px] font-semibold leading-none" style={{ color: warna }}>
        {nilai}
      </div>
      <div className="mt-1 truncate text-[12px] font-semibold text-slate-400">{label}</div>
      {sub && <div className="text-[12px] text-slate-500">{sub}</div>}
    </div>
  );
}
