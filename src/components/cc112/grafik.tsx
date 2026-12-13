// Grafik batang sederhana tanpa pustaka. Satu deret = satu warna; nilai selalu tertulis atau muncul saat disentuh.

import { useState } from 'react';

const BIRU = '#1D4ED8';
const BIRU_MUDA = '#BFD3F8';
const angka = (n: number) => Math.round(n).toLocaleString('id-ID');

/** Batang mendatar berurut dengan nama di kiri dan nilai di kanan. */
export function BatangDatar({ data, satuan = '' }: { data: [string, number][]; satuan?: string }) {
  const maks = Math.max(1, ...data.map((d) => d[1]));
  return (
    <ul className="space-y-1">
      {data.map(([nama, n]) => (
        <li key={nama} title={`${nama}: ${angka(n)}${satuan}`} className="grid grid-cols-[112px_1fr_48px] items-center gap-2 rounded px-1 py-0.5 text-[12px] hover:bg-slate-100">
          <span className="truncate text-slate-700">{nama}</span>
          <span className="block h-2.5">
            <span className="block h-full rounded-r" style={{ width: `${Math.max(1.5, (n / maks) * 100)}%`, background: BIRU }} />
          </span>
          <span className="text-right font-semibold text-slate-900 tabular">{angka(n)}</span>
        </li>
      ))}
    </ul>
  );
}

/** 24 batang per jam; jam sekarang lebih gelap. Nilai jam muncul saat disentuh atau difokus. */
export function BatangJam({ data, jam, satuan }: { data: readonly number[]; jam: number; satuan: string }) {
  const [sentuh, setSentuh] = useState<number | null>(null);
  const maks = Math.max(1, ...data);
  const i = sentuh ?? jam;
  return (
    <div>
      <div className="mb-1 text-[12px] text-slate-600">
        Pukul {String(i).padStart(2, '0')}.00: <b className="text-slate-900 tabular">{angka(data[i])} {satuan}</b>
        {sentuh === null && ' (jam ini)'}
      </div>
      <div className="flex h-[72px] items-end gap-[2px] border-b border-slate-300" onMouseLeave={() => setSentuh(null)}>
        {data.map((n, j) => (
          <button
            key={j}
            type="button"
            aria-label={`Pukul ${j}.00, ${angka(n)} ${satuan}`}
            onMouseEnter={() => setSentuh(j)}
            onFocus={() => setSentuh(j)}
            onBlur={() => setSentuh(null)}
            className="flex h-full flex-1 cursor-default items-end"
          >
            <span className="block w-full rounded-t-[3px] transition-colors" style={{ height: `${(n / maks) * 100}%`, background: j === i ? BIRU : BIRU_MUDA }} />
          </button>
        ))}
      </div>
      <div className="mt-0.5 flex justify-between text-[10px] text-slate-500 tabular">
        {['00', '06', '12', '18', '23'].map((x) => (
          <span key={x}>{x}</span>
        ))}
      </div>
    </div>
  );
}
