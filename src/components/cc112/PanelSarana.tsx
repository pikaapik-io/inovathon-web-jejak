// Tab "Pos & sarana": semua posko, damkar, faskes, rumah pompa, dan pos pantau. Klik untuk melihat di peta.

import { useMemo, useState } from 'react';
import { infoKelurahan } from '../../data';
import { indeksRisiko, poskoPerId } from '../../data/bpbd';
import { alatKunciPosko, fasilitasJenis, INFO_FASILITAS, jumlahWilayah, URUT_FASILITAS, type JenisFasilitas } from '../../lib/fasilitas';
import { analisisPosPantau } from '../../lib/posPantau';
import { namaKelurahan, pusatKelurahan } from '../../lib/siaga';
import type { hitungSibuk } from '../../store/useCC112';
import Ikon from '../Ikon';
import { LabelData } from './umum';

const MENIT_PANTAU = 5;
const MAKS_PINDAH = 3;

/** Saran pemindahan pos pantau: permintaan = kelurahan berbobot indeks risiko banjir BPBD. */
function SaranPosPantau() {
  const h = useMemo(() => {
    const kel = [...pusatKelurahan.entries()];
    const pos = fasilitasJenis('pantau').map((f) => ({ id: f.id, nama: f.nama, lat: f.lat, lng: f.lng }));
    return analisisPosPantau(
      kel.map(([kode, t]) => ({ id: kode, ...t, bobot: indeksRisiko(kode, 'BANJIR') })).filter((d) => d.bobot > 0),
      pos,
      kel.map(([kode, t]) => ({ id: kode, nama: `Kel. ${namaKelurahan(kode)}`, ...t })),
      MENIT_PANTAU,
      MAKS_PINDAH,
    );
  }, []);
  return (
    <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200">
      <div className="flex items-start justify-between gap-2">
        <div className="text-[13px] font-bold leading-snug text-slate-900">
          Pindahkan {h.pindah.length} pos, jangkauan naik dari {Math.round(h.sekarang.persen)}% ke {Math.round(h.usulan.persen)}%
        </div>
        <LabelData jenis="CONTOH" />
      </div>
      <p className="mt-0.5 text-[12px] leading-snug text-slate-600">Bagian wilayah rawan banjir yang bisa dicapai pos pantau dalam {MENIT_PANTAU} menit.</p>
      <ul className="mt-1.5 space-y-1 text-[12px] text-slate-800">
        {h.pindah.map((p) => (
          <li key={p.dari.id} className="flex items-center gap-1.5">
            {p.dari.nama.replace('Pos Pantau ', '')} <Ikon nama="panah" ukuran={12} className="text-slate-400" /> <b>{p.ke.nama}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function PanelSarana({ sibuk, onSorot, sorot }: { sibuk: ReturnType<typeof hitungSibuk>; onSorot: (id: string) => void; sorot: string | null }) {
  const [jenis, setJenis] = useState<JenisFasilitas>('posko');
  const [cari, setCari] = useState('');
  const [hanya24, setHanya24] = useState(true);
  const q = cari.trim().toLowerCase();
  const info = INFO_FASILITAS[jenis];
  const daftar = fasilitasJenis(jenis).filter((f) => {
    if (jenis === 'faskes' && hanya24 && !f.buka24) return false;
    if (!q) return true;
    const w = infoKelurahan(f.kelurahan_code);
    return `${f.nama} ${f.id} ${f.alamat} ${w.kelurahan} ${w.kecamatan}`.toLowerCase().includes(q);
  });
  return (
    <div className="space-y-3 p-4">
      <div className="flex flex-wrap gap-1.5">
        {URUT_FASILITAS.map((j) => {
          const i = INFO_FASILITAS[j];
          const a = jenis === j;
          return (
            <button key={j} onClick={() => setJenis(j)} aria-pressed={a} className={`flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[12px] font-bold ring-1 ${a ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white text-slate-700 ring-slate-200 hover:ring-slate-400'}`}>
              <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: i.warna }} />
              {i.label} <span className={a ? 'text-slate-300' : 'text-slate-500'}>{fasilitasJenis(j).length}</span>
            </button>
          );
        })}
      </div>
      <label className="flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 focus-within:border-blue-600">
        <Ikon nama="cari" ukuran={15} className="text-slate-500" />
        <input className="min-w-0 flex-1 bg-transparent text-[13px] outline-none" placeholder="Cari nama, kode, atau kelurahan" value={cari} onChange={(e) => setCari(e.target.value)} />
      </label>
      {jenis === 'faskes' && (
        <label className="flex cursor-pointer items-center gap-2 text-[13px] text-slate-700">
          <input type="checkbox" className="h-4 w-4 accent-slate-900" checked={hanya24} onChange={(e) => setHanya24(e.target.checked)} /> Hanya yang buka 24 jam
        </label>
      )}
      {jenis === 'pantau' && <SaranPosPantau />}
      <div className="flex items-center justify-between text-[12px] text-slate-600">
        {daftar.length} ditampilkan <LabelData jenis={info.asal} />
      </div>
      <ul className="space-y-1.5">
        {daftar.length === 0 && <li className="py-6 text-center text-[13px] text-slate-500">Tidak ada yang cocok dengan “{cari}”.</li>}
        {daftar.map((f) => {
          const w = infoKelurahan(f.kelurahan_code);
          const p = jenis === 'posko' ? poskoPerId.get(f.id) : undefined;
          const siap = p ? Math.max(0, p.personel - (sibuk.personel.get(p.id) ?? 0)) : 0;
          return (
            <li key={f.id}>
              <button onClick={() => onSorot(f.id)} className={`flex w-full items-start gap-2.5 rounded-xl bg-white px-3 py-2 text-left ring-1 ${sorot === f.id ? 'ring-2 ring-slate-900' : 'ring-slate-200 hover:ring-slate-400'}`}>
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white" style={{ background: info.warna }}>
                  <Ikon nama={info.ikon} ukuran={15} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-bold leading-tight text-slate-900">{f.nama}</span>
                  <span className="block text-[12px] text-slate-600">
                    <span className="tabular">{f.id}</span> · {w.kelurahan}
                    {p && ` · ${jumlahWilayah(f.id)} kelurahan`}
                  </span>
                  {p && <span className="mt-0.5 block text-[11px] leading-snug text-slate-500">{alatKunciPosko(f.id, sibuk.alat).slice(0, 4).map((a) => `${a.label} ${a.jumlah}`).join(', ')}</span>}
                </span>
                {p && (
                  <span className="shrink-0 text-right leading-tight">
                    <span className={`block text-[15px] font-extrabold tabular ${siap ? 'text-slate-900' : 'text-red-600'}`}>
                      {siap}/{p.personel}
                    </span>
                    <span className="block text-[10px] text-slate-500">siap</span>
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="text-[11px] leading-snug text-slate-500">
        Sumber: {info.sumber}.{jenis === 'posko' && ' Pembagian alat per posko masih contoh, karena daftar peralatan belum mencatat lokasi simpan.'}
      </p>
    </div>
  );
}
