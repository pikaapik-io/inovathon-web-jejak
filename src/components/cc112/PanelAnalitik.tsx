// Tab "Analitik": kinerja hari ini dari tiket di layar ini, dan pola kejadian 2026 dari paparan CC112.

import type { ReactNode } from 'react';
import { CC112 } from '../../data/bpbd';
import { bebanPanggilan } from '../../lib/prediksi';
import { targetTiba } from '../../lib/nada';
import { LABEL_SINGKAT, URUT_KELOMPOK } from '../../lib/triase';
import { menitTiba, type Kejadian } from '../../store/useCC112';
import { BatangDatar, BatangJam } from './grafik';
import { LabelData } from './umum';

const urut = (o: Record<string, number>, n = 99) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n) as [string, number][];

function Bagian({ judul, label, children }: { judul: string; label: 'FAKTA' | 'ASUMSI' | 'CONTOH'; children: ReactNode }) {
  return (
    <section className="border-t border-slate-200 pt-3.5 first:border-0 first:pt-0">
      <div className="mb-2 flex items-start justify-between gap-2">
        <h3 className="text-[13px] font-bold leading-snug text-slate-900">{judul}</h3>
        <LabelData jenis={label} />
      </div>
      {children}
    </section>
  );
}

function Ubin({ nilai, ekor, label }: { nilai: string; ekor?: string; label: string }) {
  return (
    <div className="rounded-xl bg-white px-3 py-2 ring-1 ring-slate-200">
      <div className="text-[20px] font-extrabold leading-tight text-slate-900 tabular">
        {nilai}
        {ekor && <span className="ml-0.5 text-[12px] font-semibold text-slate-500">{ekor}</span>}
      </div>
      <div className="text-[12px] leading-snug text-slate-600">{label}</div>
    </div>
  );
}

export default function PanelAnalitik({ hariIni, panggilan, jam }: { hariIni: Kejadian[]; panggilan: number; jam: number }) {
  const tiba = hariIni.map((k) => ({ k, m: menitTiba(k) })).filter((x): x is { k: Kejadian; m: number } => x.m !== null);
  const rata = tiba.length ? tiba.reduce((a, x) => a + x.m, 0) / tiba.length : null;
  const persen = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : '–');
  const jenis = URUT_KELOMPOK.map((j) => [LABEL_SINGKAT[j], hariIni.filter((k) => k.kelompok === j).length] as [string, number])
    .filter((x) => x[1] > 0)
    .sort((a, b) => b[1] - a[1]);
  const J = Math.floor(jam);
  return (
    <div className="space-y-4 p-4">
      <Bagian judul="Kinerja hari ini" label="CONTOH">
        <div className="grid grid-cols-2 gap-1.5">
          <Ubin nilai={String(panggilan)} label="panggilan masuk" />
          <Ubin nilai={rata === null ? '–' : String(Math.round(rata))} ekor={rata === null ? '' : 'menit'} label={`rata-rata tiba, standar ${CC112.standar_respons_menit} menit`} />
          <Ubin nilai={persen(tiba.filter((x) => x.m <= targetTiba(x.k)).length, tiba.length)} label="tiba sesuai target jarak" />
          <Ubin nilai={persen(hariIni.filter((k) => k.opsi.sesuai_saran).length, hariIni.length)} label="posko sesuai saran sistem" />
        </div>
        {jenis.length > 0 && (
          <div className="mt-3">
            <BatangDatar data={jenis} satuan=" kejadian" />
          </div>
        )}
      </Bagian>

      <Bagian judul="Perkiraan panggilan per jam" label="ASUMSI">
        <BatangJam data={bebanPanggilan()} jam={J} satuan="panggilan" />
        <p className="mt-1.5 text-[11px] leading-snug text-slate-500">Rata-rata {CC112.panggilan_per_hari} panggilan per hari, dibagi menurut pola kecelakaan per jam karena pola panggilan per jam belum tersedia.</p>
      </Bagian>

      <Bagian judul="Darurat medis dan kecelakaan mendominasi kejadian 2026" label="FAKTA">
        <BatangDatar data={urut(CC112.kejadian_per_jenis, 8)} satuan=" kejadian" />
      </Bagian>
      <Bagian judul="Surabaya Timur dan Selatan paling banyak kejadian" label="FAKTA">
        <BatangDatar data={urut(CC112.kejadian_per_wilayah)} satuan=" kejadian" />
      </Bagian>
      <Bagian judul="Kecelakaan paling sering pukul 06.00–08.00" label="FAKTA">
        <BatangJam data={CC112.kecelakaan_per_jam} jam={J} satuan="kecelakaan" />
      </Bagian>
      <Bagian judul="Jalan dengan kecelakaan terbanyak" label="FAKTA">
        <BatangDatar data={urut(CC112.ruas_rawan)} satuan=" kecelakaan" />
        <p className="mt-2 text-[11px] leading-snug text-slate-500">Sumber: {CC112.sumber}, Januari–November 2026.</p>
      </Bagian>
    </div>
  );
}
