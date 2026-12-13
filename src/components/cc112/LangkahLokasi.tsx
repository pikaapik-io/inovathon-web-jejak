// Langkah 1: memastikan lokasi. Operator mengetik nama jalan / tempat yang disebut penelepon,
// memilih dari daftar, atau mengklik peta. Kelurahan dan kecamatan terisi otomatis.

import { useMemo, useState } from 'react';
import { namaEntri } from '../../data';
import { indeksRisiko, kelasRisiko } from '../../data/bpbd';
import { cariTempat, entriDariId, geocodeBerlapis, hasilDariEntri, type EntriTerindeks } from '../../lib/geocode';
import type { PanggilanContoh } from '../../lib/panggilan';
import type { EntriGazetteer, HasilGeocode } from '../../types';
import Ikon from '../Ikon';
import { LabelData, Tanya } from './umum';

interface Calon {
  id: string;
  nama: string;
  ket: string;
  entri: EntriGazetteer;
}

const rapat = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Urutan calon: nama yang disebut persis oleh penelepon paling atas, nama yang hanya menunjuk kelurahan paling bawah. */
function kecocokan(e: EntriGazetteer, ucapan: string): number {
  if (e.jenis === 'KELURAHAN' || rapat(e.nama) === rapat(e.kelurahan_nama)) return -1;
  return rapat(ucapan).includes(rapat(e.nama)) ? e.nama.length : 0;
}

export default function LangkahLokasi({
  sim,
  indeksLuas,
  lokasi,
  alamat,
  patokan,
  onLokasi,
  onPatokan,
  onLanjut,
}: {
  sim: PanggilanContoh | null;
  indeksLuas?: EntriTerindeks[];
  lokasi: HasilGeocode | null;
  alamat: string;
  patokan: string;
  onLokasi: (h: HasilGeocode, alamat: string) => void;
  onPatokan: (s: string) => void;
  onLanjut: () => void;
}) {
  const [cari, setCari] = useState('');

  // calon dari ucapan penelepon (telepon simulasi)
  const dariUcapan = useMemo<Calon[]>(() => {
    if (!sim) return [];
    const a = geocodeBerlapis(sim.ucapan.lokasi, indeksLuas);
    return a.kandidat
      .map((k) => (k.entri_id ? entriDariId(k.entri_id) : undefined))
      .filter((e): e is EntriGazetteer => !!e)
      .sort((a, b) => kecocokan(b, sim.ucapan.lokasi) - kecocokan(a, sim.ucapan.lokasi))
      .map((e) => ({ id: e.id, nama: namaEntri(e), ket: `Kel. ${e.kelurahan_nama}, Kec. ${e.kecamatan_nama}`, entri: e }));
  }, [sim, indeksLuas]);

  // pencarian yang diketik operator
  const hasilCari = useMemo<Calon[]>(() => {
    const q = cari.trim();
    if (q.length < 3) return [];
    let daftar = cariTempat(q, indeksLuas, 6);
    if (!daftar.length) {
      const a = geocodeBerlapis(q, indeksLuas);
      daftar = a.kandidat.map((k) => (k.entri_id ? entriDariId(k.entri_id) : undefined)).filter((e): e is EntriGazetteer => !!e);
    }
    return daftar.map((e) => ({ id: e.id, nama: namaEntri(e), ket: `Kel. ${e.kelurahan_nama}, Kec. ${e.kecamatan_nama}`, entri: e }));
  }, [cari, indeksLuas]);

  const pilih = (c: Calon) => {
    const teks = sim ? sim.ucapan.lokasi.replace(/^Di /, '').replace(/\.$/, '') : c.nama;
    onLokasi(hasilDariEntri(c.entri), teks);
    setCari('');
  };

  const daftar = cari.trim().length >= 3 ? hasilCari : dariUcapan;
  const rawanBanjir = lokasi ? kelasRisiko(indeksRisiko(lokasi.kelurahan_code, 'BANJIR')) : null;

  return (
    <div className="space-y-4">
      <Tanya
        kunci="sapa"
        ucap="Command Center 112 Surabaya, ada yang bisa kami bantu?"
        jawab={sim ? sim.ucapan.pembuka : null}
      />
      <Tanya kunci="lokasi" ucap="Di mana lokasinya? Sebutkan nama jalan dan patokan terdekat." jawab={sim ? sim.ucapan.lokasi : null} />

      <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
        <label className="mb-1.5 block text-[13px] font-semibold text-slate-600">Cari nama jalan, gang, atau tempat</label>
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
            <Ikon nama="cari" ukuran={18} />
          </span>
          <input
            className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-3 text-[16px] outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
            placeholder="contoh: Jl. Kalibokor, Pasar Wonokromo"
            value={cari}
            autoFocus={!sim}
            onChange={(e) => setCari(e.target.value)}
          />
        </div>
        {daftar.length > 0 && (
          <div className="mt-2.5">
            {!cari.trim() && sim && <div className="mb-1.5 text-[12px] font-semibold text-slate-500">Tempat yang cocok dengan ucapan penelepon:</div>}
            <div className="space-y-1.5">
              {daftar.slice(0, 4).map((c) => {
                const dipilih = lokasi?.cocok_dengan.startsWith(c.nama);
                return (
                  <button
                    key={c.id}
                    onClick={() => pilih(c)}
                    className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition ${dipilih ? 'border-blue-500 bg-blue-50' : 'border-slate-200 hover:border-blue-400 hover:bg-blue-50/50'}`}
                  >
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${dipilih ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'}`}>
                      <Ikon nama={dipilih ? 'centang' : 'pin'} ukuran={16} />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] font-semibold text-slate-900">{c.nama}</span>
                      <span className="block truncate text-[13px] text-slate-500">{c.ket}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {cari.trim().length >= 3 && !hasilCari.length && <div className="mt-2 text-[13px] text-slate-500">Tidak ketemu. Coba nama lain, atau klik langsung di peta.</div>}
        <div className="mt-2.5 flex items-start gap-2 text-[13px] text-slate-500">
          <Ikon nama="target" ukuran={15} className="mt-0.5 shrink-0" />
          <span>
            Atau <b className="font-semibold text-slate-700">klik titik di peta</b> bila penelepon menyebut patokan yang tidak ada di daftar.
          </span>
        </div>
      </div>

      {lokasi && (
        <div className="muncul rounded-2xl border-2 border-emerald-500 bg-emerald-50 p-4">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
              <Ikon nama="pin" ukuran={20} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[12px] font-semibold uppercase tracking-wide text-emerald-700">Lokasi kejadian</div>
              <div className="text-[17px] font-bold leading-snug text-slate-900">{alamat}</div>
              <div className="text-[14px] text-slate-700">
                Kelurahan {lokasi.kelurahan_nama}, Kecamatan {lokasi.kecamatan_nama}
              </div>
              {rawanBanjir === 'TINGGI' && (
                <div className="mt-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-amber-700">
                  <Ikon nama="air" ukuran={14} /> Kelurahan ini rawan banjir <LabelData jenis="FAKTA" />
                </div>
              )}
            </div>
          </div>
          <label className="mb-1 mt-3 block text-[13px] font-semibold text-slate-600">Patokan tambahan (boleh dikosongkan)</label>
          <input
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-[15px] outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
            placeholder="contoh: gang sebelah masjid, rumah pagar hijau"
            value={patokan}
            onChange={(e) => onPatokan(e.target.value)}
          />
        </div>
      )}

      <button className="tbl tbl-biru tbl-besar w-full" disabled={!lokasi} onClick={onLanjut}>
        Lokasi sudah benar, lanjut
        <Ikon nama="kanan" ukuran={18} />
      </button>
    </div>
  );
}
