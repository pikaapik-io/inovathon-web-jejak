// Bilah paling atas yang sama di semua halaman: merek, menu, jam, dan tombol bantu.

import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { jamMenit } from '../../hooks/useSekarang';
import LogoJejak from '../LogoJejak';
import Ikon, { type NamaIkon } from '../Ikon';

const MENU: { ke: string; label: string; ikon: NamaIkon }[] = [
  { ke: '/', label: 'Layar 112', ikon: 'telepon' },
  { ke: '/mutu', label: 'Mutu Data', ikon: 'centang' },
  { ke: '/kunci', label: 'Kunci Bersama', ikon: 'tautan' },
  { ke: '/analitik', label: 'Analitik', ikon: 'grafik' },
  { ke: '/rekap', label: 'Rekap', ikon: 'dokumen' },
];

export function TombolIkon({ judul, ikon, onKlik }: { judul: string; ikon: NamaIkon; onKlik: () => void }) {
  return (
    <button title={judul} aria-label={judul} onClick={onKlik} className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900">
      <Ikon nama={ikon} ukuran={19} />
    </button>
  );
}

export const bukaHP = () => window.open('/petugas', 'jejak-hp-petugas', 'popup,width=410,height=840');

/** `tengah` menggantikan menu selama telepon berlangsung, supaya operator tidak sengaja pindah halaman. */
export default function Kepala({ sekarang, tengah, kanan }: { sekarang: number; tengah?: ReactNode; kanan?: ReactNode }) {
  return (
    <header className="z-30 flex min-h-[60px] shrink-0 items-center gap-2 border-b border-slate-200 bg-white px-3 py-1.5 sm:gap-4 sm:px-4">
      <div className="flex items-center gap-2.5">
        <LogoJejak />
        <div className="hidden leading-tight sm:block">
          <div className="text-[16px] font-extrabold text-slate-900">JEJAK</div>
          <div className="text-[12px] text-slate-500">Command Center 112 Surabaya</div>
        </div>
      </div>
      {tengah ?? (
        <nav className="flex min-w-0 items-center gap-0 overflow-x-auto sm:ml-1 sm:gap-1" aria-label="Menu utama">
          {MENU.map((m) => (
            <NavLink
              key={m.ke}
              to={m.ke}
              end
              className={({ isActive }) =>
                `flex items-center gap-1.5 whitespace-nowrap rounded-xl px-[7px] py-2 text-[12px] font-bold transition sm:px-3 sm:text-[14px] ${isActive ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`
              }
            >
              <Ikon nama={m.ikon} ukuran={16} className="hidden sm:block" />
              {m.label}
            </NavLink>
          ))}
        </nav>
      )}
      <div className="ml-auto flex items-center gap-1">
        <div className="mr-2 hidden text-right leading-tight md:block">
          <div className="text-[20px] font-extrabold text-slate-900 tabular">{jamMenit(sekarang)}</div>
          <div className="text-[11px] text-slate-500">{new Date(sekarang).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Jakarta' })}</div>
        </div>
        {kanan}
        <span className="hidden sm:block">
          <TombolIkon judul="Buka tampilan HP petugas (jendela baru)" ikon="hp" onKlik={bukaHP} />
        </span>
      </div>
    </header>
  );
}
