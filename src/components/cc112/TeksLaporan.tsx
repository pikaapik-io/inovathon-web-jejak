// Teks laporan siap salin (open ticket atau laporan penanganan). Nama dan nomor disamarkan sampai operator membukanya.

import { useRef, useState } from 'react';
import Ikon from '../Ikon';

export default function TeksLaporan({ judul, buat }: { judul: string; buat: (samar: boolean) => string }) {
  const [buka, setBuka] = useState(false);
  const [samar, setSamar] = useState(true);
  const [salin, setSalin] = useState<'ok' | 'gagal' | null>(null);
  const kotak = useRef<HTMLTextAreaElement>(null);
  const teks = buka ? buat(samar) : '';

  async function salinTeks() {
    try {
      await navigator.clipboard.writeText(teks);
      setSalin('ok');
    } catch {
      // tanpa HTTPS (HP lewat alamat IP) papan klip ditutup browser: pilihkan teksnya
      kotak.current?.select();
      setSalin('gagal');
    }
    setTimeout(() => setSalin(null), 3000);
  }

  if (!buka)
    return (
      <button className="tbl w-full text-slate-800 ring-1 ring-slate-300 hover:bg-slate-100" onClick={() => setBuka(true)}>
        <Ikon nama="dokumen" ukuran={16} /> Lihat {judul.toLowerCase()}
      </button>
    );
  return (
    <div className="muncul">
      <div className="flex items-center justify-between gap-2">
        <div className="text-[13px] font-bold text-slate-900">{judul}</div>
        <button className="text-[12px] font-semibold text-blue-700 hover:underline" onClick={() => setBuka(false)}>
          Tutup
        </button>
      </div>
      <label className="mt-1.5 flex items-center gap-2 text-[13px] text-slate-700">
        <input type="checkbox" className="h-4 w-4 accent-slate-900" checked={samar} onChange={(e) => setSamar(e.target.checked)} />
        Samarkan data pribadi
      </label>
      <textarea ref={kotak} readOnly aria-label={judul} value={teks} rows={12} className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-[12px] leading-relaxed text-slate-900 outline-none focus:border-blue-500" />
      <button className="tbl tbl-biru mt-1.5 w-full" onClick={() => void salinTeks()}>
        <Ikon nama={salin === 'ok' ? 'centang' : 'dokumen'} ukuran={16} />
        {salin === 'ok' ? 'Tersalin' : salin === 'gagal' ? 'Teks sudah dipilih, tekan salin' : 'Salin teks'}
      </button>
    </div>
  );
}
