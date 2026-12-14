// Langkah 5: bantuan sudah dikirim. Operator membacakan pesan ke penelepon: siapa yang datang,
// kapan perkiraan tiba, dan apa yang harus dilakukan sambil menunggu. Lalu panggilan diakhiri.

import { PESAN_KESELAMATAN, pesanNyawa } from '../../lib/triase';
import { OPD, tibaPertama } from '../../lib/unit';
import type { Kejadian } from '../../store/useCC112';
import { teksOpenTiket } from '../../lib/tiket112';
import Ikon from '../Ikon';
import TeksLaporan from './TeksLaporan';
import { ChipSkala } from './umum';

export default function LangkahPesan({ k, sapaan, onAkhiri }: { k: Kejadian; sapaan: string; onAkhiri: () => void }) {
  const pertama = tibaPertama(k.unit) ?? k.unit[0];
  const unit = [...k.unit].sort((a, b) => (a.menit ?? 999) - (b.menit ?? 999));
  const darurat = pesanNyawa(k.kelompok, k.jawaban);
  return (
    <div className="space-y-3.5">
      <div className="muncul flex items-center gap-3 rounded-2xl bg-emerald-600 p-4 text-white shadow-md">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/20">
          <Ikon nama="centang" ukuran={24} tebal={3} />
        </span>
        <div className="min-w-0">
          <div className="text-[18px] font-extrabold leading-tight">Bantuan sudah dikirim</div>
          <div className="text-[13px] opacity-90">
            <span className="block">No Laporan {k.id}</span>
            <span className="block">ID bersama {k.event_id}</span>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="text-[13px] font-semibold text-slate-600">Yang dikerahkan</div>
          <ChipSkala skala={k.skala} />
        </div>
        <ul className="mt-2 space-y-1.5">
          {unit.map((u) => (
            <li key={u.id} className="flex items-center gap-2.5 text-[14px]">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white" style={{ background: OPD[u.opd].warna }}>
                <Ikon nama={OPD[u.opd].ikon} ukuran={14} />
              </span>
              <span className="min-w-0 flex-1 truncate font-semibold text-slate-900">{u.nama}</span>
              <span className="shrink-0 text-[13px] font-semibold text-slate-600">{u.jenis === 'LAPANGAN' && u.menit !== undefined ? `±${Math.round(u.menit)} menit` : 'mendukung'}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* tiket dari alarm EWS tidak punya penelepon */}
      {!k.ews && (
        <div className="rounded-2xl border-2 border-blue-200 bg-blue-50/70 p-4">
          <div className="mb-2 flex items-center gap-2 text-[13px] font-bold uppercase tracking-wide text-blue-800">
            <Ikon nama="pesan" ukuran={15} /> Sampaikan ke penelepon
          </div>
          <p className="text-[16px] font-semibold leading-snug text-slate-900">
            “Baik {sapaan}, petugas dari {pertama?.nama} sedang disiapkan ke lokasi. Perkiraan tiba sekitar {Math.round(k.perkiraan_menit)} menit setelah berangkat.”
          </p>
          {darurat.length > 0 && (
            <div className="mt-3 rounded-xl bg-red-600 p-3 text-[15px] font-semibold leading-snug text-white">
              <div className="mb-1 flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wide opacity-90">
                <Ikon nama="awas" ukuran={13} /> Bacakan dulu
              </div>
              {darurat.map((d) => (
                <p key={d}>“{d}”</p>
              ))}
            </div>
          )}
          <div className="mt-3 text-[13px] font-semibold text-slate-600">Sambil menunggu:</div>
          <ol className="mt-1 space-y-1.5">
            {PESAN_KESELAMATAN[k.kelompok].map((p, i) => (
              <li key={p} className="flex gap-2.5 text-[15px] leading-snug text-slate-800">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-600 text-[12px] font-bold text-white">{i + 1}</span>
                {p}
              </li>
            ))}
          </ol>
          <p className="mt-3 text-[14px] text-slate-700">“Bila keadaan memburuk, segera telepon 112 lagi. Nomor {sapaan} sudah kami catat.”</p>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <TeksLaporan judul="Teks open ticket" buat={(samar) => teksOpenTiket(k, samar)} />
      </div>

      <button className="tbl tbl-biru tbl-besar w-full" onClick={onAkhiri}>
        <Ikon nama={k.ews ? 'centang' : 'tutupTelepon'} ukuran={19} />
        {k.ews ? 'Kembali ke peta' : 'Akhiri panggilan'}
      </button>
    </div>
  );
}
