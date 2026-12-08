// Komponen UI kecil yang dipakai di semua halaman.

import type { ReactNode } from 'react';
import { NAMA_PD } from '../config/params';
import type { StatusSLA } from '../lib/sla';
import { formatMenit } from '../lib/waktu';
import type { KodePD, LabelTampil, Pita, StatusKejadian, StatusTemuan, Tingkat } from '../types';

const KET_LABEL: Record<LabelTampil, string> = {
  AKTUAL: 'FAKTA: data resmi dari sumber yang disebut (dataset BPBD 2026, kode wilayah Kemendagri), dicek langsung oleh tim',
  ASUMSI: 'ASUMSI: rancangan tim, belum dikonfirmasi BPBD',
  CONTOH: 'DATA CONTOH: data dummy atau simulasi, bukan kondisi sebenarnya',
  ILUSTRASI: 'Ilustrasi metode dengan data dummy',
};

/** Teks label mengikuti istilah Bimtek Innovathon: FAKTA, ASUMSI, DATA CONTOH. Kode internal tetap AKTUAL/CONTOH. */
const TEKS_LABEL: Record<LabelTampil, string> = { AKTUAL: 'FAKTA', ASUMSI: 'ASUMSI', CONTOH: 'DATA CONTOH', ILUSTRASI: 'ILUSTRASI' };

/** Lencana label data: FAKTA hitam, ASUMSI bergaris, DATA CONTOH garis putus-putus. */
export function LencanaLabel({ label, className = '' }: { label: LabelTampil; className?: string }) {
  const gaya: Record<LabelTampil, string> = {
    AKTUAL: 'bg-ink text-white border border-ink',
    ASUMSI: 'bg-white border border-ink text-ink',
    CONTOH: 'bg-white border border-dashed border-muted text-muted',
    ILUSTRASI: 'bg-white border border-dashed border-ink text-ink',
  };
  return (
    <span
      title={KET_LABEL[label]}
      className={`inline-flex shrink-0 items-center rounded-[3px] px-1.5 text-[11px] font-semibold uppercase leading-[18px] tracking-wide ${gaya[label]} ${className}`}
    >
      {TEKS_LABEL[label]}
    </span>
  );
}

export function Kartu({
  judul,
  label,
  aksi,
  children,
  className = '',
  isiClass = 'p-3',
}: {
  judul?: ReactNode;
  label?: LabelTampil;
  aksi?: ReactNode;
  children: ReactNode;
  className?: string;
  isiClass?: string;
}) {
  return (
    <section className={`flex min-h-0 flex-col rounded-lg border border-line bg-card ${className}`}>
      {(judul || label || aksi) && (
        <header className="flex items-center gap-2 border-b border-line px-3 py-2">
          <h2 className="min-w-0 flex-1 truncate text-[13px] font-semibold">{judul}</h2>
          {aksi}
          {label && <LencanaLabel label={label} />}
        </header>
      )}
      <div className={`min-h-0 flex-1 ${isiClass}`}>{children}</div>
    </section>
  );
}

const GAYA_SLA: Record<StatusSLA, string> = {
  MERAH: 'bg-accent text-white border-accent',
  KUNING: 'bg-warn text-ink border-warn',
  NORMAL: 'bg-white text-ink border-line',
  BELUM_MULAI: 'bg-white text-muted border-dashed border-line',
};
const KATA_SLA: Record<StatusSLA, string> = { MERAH: 'MERAH', KUNING: 'KUNING', NORMAL: 'NORMAL', BELUM_MULAI: 'BELUM MULAI' };

/** Status selalu dengan warna + teks ("MERAH · 25 mnt"), tidak hanya warna. */
export function ChipSLA({ status, menit, label }: { status: StatusSLA; menit?: number | null; label?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded border px-1.5 text-[11px] font-semibold leading-[18px] tabular ${GAYA_SLA[status]}`}>
      {KATA_SLA[status]}
      {label ? ` · ${label}` : ''}
      {menit != null ? ` · ${formatMenit(menit)}` : ''}
    </span>
  );
}

export function ChipPita({ pita }: { pita: Pita }) {
  const g = { TINGGI: 'bg-ink text-white border-ink', SEDANG: 'bg-warn text-ink border-warn', RENDAH: 'bg-accent text-white border-accent' }[pita];
  return <span className={`inline-flex rounded border px-1.5 text-[11px] font-bold leading-[18px] ${g}`}>PITA {pita}</span>;
}

export function ChipStatusKejadian({ status }: { status: StatusKejadian }) {
  const g = { AKTIF: 'border-accent text-accent', SURUT: 'border-ink text-ink', SELESAI: 'border-line text-muted' }[status];
  return <span className={`inline-flex rounded border bg-white px-1.5 text-[11px] font-semibold leading-[18px] ${g}`}>{status}</span>;
}

export function ChipPD({ pd }: { pd: KodePD }) {
  return (
    <span className="inline-flex rounded bg-g1 px-1.5 text-[11px] font-semibold leading-[18px] text-ink">{NAMA_PD[pd]}</span>
  );
}

export function ChipTingkat({ tingkat }: { tingkat: Tingkat }) {
  const g = { TINGGI: 'bg-accent text-white', SEDANG: 'bg-g5 text-white', RENDAH: 'bg-g2 text-ink' }[tingkat];
  return <span className={`inline-flex rounded px-1.5 text-[11px] font-semibold leading-[18px] ${g}`}>{tingkat}</span>;
}

export function ChipStatusTemuan({ status }: { status: StatusTemuan }) {
  const g = { BARU: 'border-line text-muted', DIKONFIRMASI: 'border-ink bg-ink text-white', DIBANTAH: 'border-ink text-ink line-through' }[status];
  return <span className={`inline-flex rounded border px-1.5 text-[11px] font-semibold leading-[18px] ${g}`}>{status}</span>;
}

export function Kosong({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-[13px] text-muted">{children}</p>;
}

/** Baris "label: nilai" kecil. */
export function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</div>
      <div className="truncate">{children}</div>
    </div>
  );
}
