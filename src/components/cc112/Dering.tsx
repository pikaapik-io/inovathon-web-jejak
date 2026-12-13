// Telepon berdering: layar penuh dengan nomor penelepon (disamarkan) dan tombol Angkat besar.
// Nada dering dibuat dengan Web Audio (tanpa berkas suara) dan berhenti saat diangkat.

import { useEffect } from 'react';
import Ikon from '../Ikon';

function useNadaDering(nyala: boolean) {
  useEffect(() => {
    if (!nyala) return;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ac = new AC();
    const bunyi = () => {
      const t0 = ac.currentTime;
      // pola dering telepon: dua ketukan pendek
      for (const mulai of [0, 0.45]) {
        const g = ac.createGain();
        g.gain.setValueAtTime(0, t0 + mulai);
        g.gain.linearRampToValueAtTime(0.07, t0 + mulai + 0.02);
        g.gain.setValueAtTime(0.07, t0 + mulai + 0.32);
        g.gain.linearRampToValueAtTime(0, t0 + mulai + 0.36);
        g.connect(ac.destination);
        for (const f of [440, 480]) {
          const o = ac.createOscillator();
          o.frequency.value = f;
          o.connect(g);
          o.start(t0 + mulai);
          o.stop(t0 + mulai + 0.38);
        }
      }
    };
    void ac.resume().then(bunyi).catch(() => undefined);
    const id = setInterval(bunyi, 2200);
    return () => {
      clearInterval(id);
      void ac.close();
    };
  }, [nyala]);
}

export default function Dering({ nomor, suara, onAngkat }: { nomor: string; suara: boolean; onAngkat: () => void }) {
  useNadaDering(suara);
  useEffect(() => {
    const tekan = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onAngkat();
      }
    };
    window.addEventListener('keydown', tekan);
    return () => window.removeEventListener('keydown', tekan);
  }, [onAngkat]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-[3px]">
      <div className="muncul-besar w-[360px] rounded-[28px] bg-white p-7 text-center shadow-2xl">
        <div className="relative mx-auto flex h-24 w-24 items-center justify-center">
          <span className="gelombang-dering absolute inset-0 rounded-full bg-emerald-400" />
          <span className="gelombang-dering absolute inset-0 rounded-full bg-emerald-400 [animation-delay:0.6s]" />
          <span className="getar relative flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg">
            <Ikon nama="telepon" ukuran={36} />
          </span>
        </div>
        <div className="mt-5 text-[13px] font-bold uppercase tracking-widest text-emerald-600">Panggilan masuk · 112</div>
        <div className="mt-1 text-[28px] font-extrabold tracking-wide text-slate-900 tabular">{nomor}</div>
        <div className="text-[13px] text-slate-500">Nomor disamarkan di layar ini</div>
        <button className="tbl tbl-hijau tbl-besar mt-6 w-full text-[18px]" onClick={onAngkat} autoFocus>
          <Ikon nama="telepon" ukuran={20} />
          Angkat
        </button>
        <div className="mt-2 text-[12px] text-slate-400">atau tekan Enter</div>
      </div>
    </div>
  );
}
