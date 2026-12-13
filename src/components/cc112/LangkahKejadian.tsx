// Langkah 2: apa yang terjadi. Tujuh pilihan besar bergambar, satu klik langsung lanjut.

import type { PanggilanContoh } from '../../lib/panggilan';
import { KELOMPOK, URUT_KELOMPOK, type KelompokJenis } from '../../lib/triase';
import Ikon from '../Ikon';
import { Tanya, TandaDengar } from './umum';

export default function LangkahKejadian({ sim, kelompok, onPilih }: { sim: PanggilanContoh | null; kelompok: KelompokJenis | null; onPilih: (k: KelompokJenis) => void }) {
  return (
    <div className="space-y-4">
      <Tanya kunci="kejadian" ucap="Apa yang terjadi?" jawab={sim ? sim.ucapan.kejadian : null} />
      <div className="grid grid-cols-2 gap-2.5">
        {URUT_KELOMPOK.map((k) => {
          const info = KELOMPOK[k];
          const dipilih = kelompok === k;
          return (
            <button
              key={k}
              onClick={() => onPilih(k)}
              className={`relative flex items-center gap-3 rounded-2xl border-2 p-3 text-left transition hover:-translate-y-0.5 hover:shadow-md ${dipilih ? 'bg-white shadow-md' : 'border-slate-200 bg-white'}`}
              style={dipilih ? { borderColor: info.warna } : undefined}
            >
              {sim?.kelompok === k && <TandaDengar />}
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: info.warna }}>
                <Ikon nama={info.ikon} ukuran={22} />
              </span>
              <span className="min-w-0">
                <span className="block text-[15px] font-bold leading-tight text-slate-900">{info.label}</span>
                <span className="block text-[12px] leading-snug text-slate-500">{info.ket}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
