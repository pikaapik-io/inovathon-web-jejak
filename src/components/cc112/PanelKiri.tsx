// Panel kiri saat tidak ada telepon: kejadian berjalan (yang paling mendesak di atas) dan
// aktivitas terbaru dari semua dinas. Aktivitas berasal dari tombol HP petugas atau laporan HT.

import { useState } from 'react';
import { daftarAktivitas, KATA_NADA, kalimatStatus, lalu, nadaKejadian, WARNA_NADA } from '../../lib/nada';
import { KELOMPOK } from '../../lib/triase';
import { kataStatusUnit, langkahUnit, OPD, type UnitTugas } from '../../lib/unit';
import type { Kejadian } from '../../store/useCC112';
import Ikon from '../Ikon';
import { ChipSkala, LabelData } from './umum';

/** Progres satu unit: ikon OPD dan garis pendek per langkah. */
function ProgresUnit({ u }: { u: UnitTugas }) {
  const langkah = langkahUnit(u).slice(1);
  const i = langkah.indexOf(u.status);
  const w = OPD[u.opd].warna;
  return (
    <span className="flex items-center gap-1" title={`${u.nama}: ${kataStatusUnit(u)}`}>
      <span style={{ color: w }}>
        <Ikon nama={OPD[u.opd].ikon} ukuran={13} tebal={2.4} />
      </span>
      <span className="flex gap-[2px]">
        {langkah.map((s, j) => (
          <span key={s} className="h-1.5 w-2 rounded-full" style={{ background: j <= i ? w : '#E2E8F0' }} />
        ))}
      </span>
    </span>
  );
}

function Kartu({ k, sekarang, aktif, onPilih }: { k: Kejadian; sekarang: number; aktif: boolean; onPilih: () => void }) {
  const info = KELOMPOK[k.kelompok];
  const nada = nadaKejadian(k, sekarang);
  const w = WARNA_NADA[nada];
  return (
    <li>
      <button
        onClick={onPilih}
        aria-pressed={aktif}
        className={`muncul block w-full rounded-xl px-3 py-2.5 text-left transition ${aktif ? 'bg-slate-900/[0.04] ring-2 ring-slate-900' : 'bg-white ring-1 ring-slate-200 hover:ring-slate-400'}`}
      >
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-red-600 text-white">
            <Ikon nama={info.ikon} ukuran={15} />
          </span>
          <span className="min-w-0 flex-1 truncate text-[14px] font-bold text-slate-900">{info.label}</span>
          <span className="shrink-0 rounded-full px-2 text-[11px] font-bold leading-[19px] text-white" style={{ background: w }}>
            {KATA_NADA[nada]}
          </span>
        </div>
        <div className="mt-1.5 truncate text-[13px] text-slate-600">
          Kel. {k.lokasi.kelurahan_nama}, {k.lokasi.kecamatan_nama}
        </div>
        <div className="text-[13px] font-semibold leading-snug" style={{ color: nada === 'HIJAU' ? '#0f172a' : w }}>
          {kalimatStatus(k, sekarang)}
        </div>
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
          {k.unit.map((u) => (
            <ProgresUnit key={u.id} u={u} />
          ))}
        </div>
        <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-slate-500">
          <span className="flex items-center gap-1.5 tabular">
            <ChipSkala skala={k.skala} /> {k.event_id}
          </span>
          <span>{lalu(sekarang - k.waktu_kirim)}</span>
        </div>
      </button>
    </li>
  );
}

export default function PanelKiri({ berjalan, semua, sekarang, fokus, onFokus, judul }: { berjalan: Kejadian[]; semua: Kejadian[]; sekarang: number; fokus: string | null; onFokus: (id: string | null) => void; judul: string }) {
  const [tab, setTab] = useState<'BERJALAN' | 'SELESAI'>('BERJALAN');
  const selesai = semua.filter((k) => k.status === 'SELESAI').slice(0, 30);
  const daftar = tab === 'BERJALAN' ? berjalan : selesai;
  const aktivitas = daftarAktivitas(semua).slice(0, 30);
  return (
    <>
      <section className="kartu-peta flex min-h-0 flex-[3] flex-col overflow-hidden">
        <header className="flex items-center gap-1 border-b border-slate-200 px-2.5 py-2">
          {(
            [
              ['BERJALAN', `${judul} (${berjalan.length})`],
              ['SELESAI', `Selesai (${selesai.length})`],
            ] as const
          ).map(([t, l]) => (
            <button key={t} onClick={() => setTab(t)} className={`rounded-lg px-2 py-1 text-[13px] font-bold ${tab === t ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
              {l}
            </button>
          ))}
          <LabelData jenis="CONTOH" className="ml-auto" />
        </header>
        <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2.5">
          {daftar.length === 0 && (
            <li className="px-3 py-8 text-center text-[13px] text-slate-500">
              {tab === 'BERJALAN' ? 'Tidak ada kejadian berjalan. Telepon baru akan muncul di sini.' : 'Belum ada kejadian yang selesai.'}
            </li>
          )}
          {daftar.map((k) => (
            <Kartu key={k.id} k={k} sekarang={sekarang} aktif={fokus === k.id} onPilih={() => onFokus(fokus === k.id ? null : k.id)} />
          ))}
        </ul>
      </section>

      <section className="kartu-peta flex min-h-0 flex-[2] flex-col overflow-hidden">
        <header className="border-b border-slate-200 px-3.5 py-2 text-[13px] font-bold text-slate-900">Aktivitas terbaru dari semua dinas</header>
        <ul className="min-h-0 flex-1 overflow-y-auto px-2 py-1.5">
          {aktivitas.length === 0 && <li className="px-3 py-6 text-center text-[13px] text-slate-500">Belum ada laporan dari petugas.</li>}
          {aktivitas.map((a) => (
            <li key={a.kunci}>
              <button onClick={() => onFokus(a.kejadian_id)} className="muncul flex w-full items-start gap-2 rounded-lg px-1.5 py-1.5 text-left hover:bg-slate-100">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-white" style={{ background: OPD[a.unit.opd].warna }}>
                  <Ikon nama={OPD[a.unit.opd].ikon} ukuran={11} tebal={2.5} />
                </span>
                <span className="min-w-0 flex-1 text-[12px] leading-snug text-slate-700">
                  <b className="font-semibold text-slate-900">{a.unit.nama}</b> {a.teks}
                  <span className="text-slate-500"> · Kel. {a.kelurahan}</span>
                </span>
                <span className="shrink-0 text-[11px] text-slate-500">{lalu(sekarang - a.waktu)}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
