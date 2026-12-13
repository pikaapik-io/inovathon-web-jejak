// Langkah 4: cari dan kirim bantuan. Sistem menghitung kebutuhan dari tingkat bahaya, menghubungi
// 10 posko, mencari jalan tercepat pada jam ini, dan memeriksa damkar / rumah sakit / rumah pompa.
// Hasilnya: unit tiap OPD yang dikerahkan (tugas, perkiraan tiba) dan pilihan posko lain bila perlu.

import { useState } from 'react';
import { CC112 } from '../../data/bpbd';
import { bawaan, kataLalin, rapikanPeringatan } from '../../lib/kirim';
import type { HasilRekomendasi, Opsi } from '../../lib/rekomendasi';
import { singkatJalan } from '../../lib/rute';
import { OPD, tibaPertama, type UnitTugas } from '../../lib/unit';
import Ikon from '../Ikon';
import { LabelData, namaPosko } from './umum';

export type FaseCari = 'KEBUTUHAN' | 'POSKO' | 'RUTE' | 'MITRA' | 'SIAP';
export const URUT_FASE: FaseCari[] = ['KEBUTUHAN', 'POSKO', 'RUTE', 'MITRA', 'SIAP'];
export const JEDA_FASE: Record<FaseCari, number> = { KEBUTUHAN: 0, POSKO: 700, RUTE: 2000, MITRA: 3100, SIAP: 3800 };
const WARNA_RUTE = OPD.BPBD.warna;

const ALASAN_LAIN = ['Posko yang disarankan sedang sibuk', 'Ada info jalan ditutup', 'Permintaan pimpinan / info lapangan'];

const judulTim = (o: Opsi) => {
  const tim = o.tim.filter((t) => t.peran !== 'KIRIM_ALAT');
  return tim.length > 1 ? `${namaPosko(tim[0].posko.nama)} + ${namaPosko(tim[1].posko.nama).replace('Posko ', '')}` : namaPosko(tim[0].posko.nama);
};

const KATA_TIPE: Record<Opsi['tipe'], string> = {
  TERCEPAT: 'paling cepat sampai',
  SEPI: 'lewat jalan lebih lancar',
  WILAYAH: 'posko penanggung jawab wilayah',
  CADANGAN: 'posko cadangan',
  GABUNGAN: 'gabungan dua posko',
};

function Ceklis({ fase, h, jam }: { fase: FaseCari; h: HasilRekomendasi | null; jam: number }) {
  const i = URUT_FASE.indexOf(fase);
  const kepadatan = h ? (h.kepadatan > 0.75 ? 'padat' : h.kepadatan > 0.45 ? 'cukup ramai' : 'lancar') : '';
  const baris: { judul: string; ket: string }[] = [
    { judul: 'Menghitung kebutuhan', ket: h ? `${h.personel_perlu} orang · ${h.kendaraan}` : '' },
    { judul: 'Menghubungi 10 posko terpadu', ket: h ? `${h.kandidat.filter((k) => k.personel_tersedia > 0).length} posko punya personel siap` : '' },
    { judul: `Mencari jalan tercepat jam ${String(Math.floor(jam)).padStart(2, '0')}.00`, ket: h ? `Lalu lintas kota sedang ${kepadatan}` : '' },
    {
      judul: 'Memeriksa damkar, rumah sakit, rumah pompa',
      ket: h ? [h.damkar.length && `${h.damkar.length} pos damkar`, h.faskes.length && `${h.faskes.length} rumah sakit 24 jam`, h.pompa.length && `${h.pompa.length} rumah pompa`].filter(Boolean).join(' · ') || 'Tidak diperlukan' : '',
    },
  ];
  return (
    <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4">
      {baris.map((b, k) => {
        const selesai = i > k;
        const jalan = i === k;
        return (
          <div key={b.judul} className={`flex items-center gap-3 transition-opacity ${i < k ? 'opacity-35' : ''}`}>
            <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${selesai ? 'bg-emerald-500 text-white' : jalan ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-400'}`}>
              {selesai ? <Ikon nama="centang" ukuran={14} tebal={3} /> : jalan ? <span className="putar-kecil" /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}
            </span>
            <div className="min-w-0">
              <div className="text-[14px] font-semibold text-slate-800">{b.judul}</div>
              {selesai && b.ket && <div className="muncul text-[13px] text-slate-500">{b.ket}</div>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function KartuUtama({ o, h }: { o: Opsi; h: HasilRekomendasi }) {
  const utama = o.tim[0];
  const lalin = kataLalin(utama.rute.porsi_ramai);
  const tepat = o.menit <= CC112.standar_respons_menit;
  const bawa = bawaan(h, o);
  return (
    <div className="muncul overflow-hidden rounded-2xl border-2 bg-white shadow-md" style={{ borderColor: WARNA_RUTE }}>
      <div className="flex items-center justify-between gap-2 px-4 py-2 text-white" style={{ background: WARNA_RUTE }}>
        <span className="text-[13px] font-bold">{o.disarankan ? 'Posko BPBD yang disarankan' : `Posko BPBD, pilihan ${o.id}`}</span>
        <span className="text-[12px] opacity-90">{KATA_TIPE[o.tipe]}</span>
      </div>
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[20px] font-extrabold leading-tight text-slate-900">{judulTim(o)}</div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-slate-700">
              <span className="inline-flex items-center gap-1.5">
                <Ikon nama="warga" ukuran={16} /> {o.personel} orang
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Ikon nama="mobil" ukuran={16} /> {o.kendaraan}
              </span>
            </div>
          </div>
          <div className="shrink-0 text-right">
            <div className="text-[12px] text-slate-500">Perkiraan tiba</div>
            <div className="text-[28px] font-extrabold leading-none" style={{ color: tepat ? '#16A34A' : '#D97706' }}>
              {Math.round(o.menit)}
              <span className="ml-0.5 text-[15px] font-bold">menit</span>
            </div>
          </div>
        </div>

        <div className="mt-3 flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[14px] text-slate-700">
          <span className="mt-0.5 text-slate-400">
            <Ikon nama="navigasi" ukuran={15} />
          </span>
          <span>
            Lewat <b className="font-semibold">{utama.rute.lewat.map(singkatJalan).join(' → ') || 'jalan kampung'}</b>
            <span className="ml-1.5 inline-flex items-center gap-1 whitespace-nowrap rounded-full px-1.5 text-[12px] font-bold" style={{ color: lalin.warna, background: lalin.warna + '18' }}>
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: lalin.warna }} /> {lalin.kata}
            </span>
          </span>
        </div>

        {bawa.length > 0 && (
          <div className="mt-2.5">
            <div className="mb-1 text-[12px] font-semibold text-slate-500">Bawa</div>
            <div className="flex flex-wrap gap-1.5">
              {bawa.map((b) => (
                <span key={b} className="rounded-lg bg-slate-100 px-2 py-0.5 text-[13px] text-slate-700">
                  {b}
                </span>
              ))}
            </div>
          </div>
        )}

        {(o.personel_kurang > 0 || o.peringatan.length > 0) && (
          <div className="mt-2.5 space-y-1">
            {o.personel_kurang > 0 && (
              <div className="flex gap-2 text-[13px] text-amber-800">
                <Ikon nama="awas" ukuran={14} className="mt-0.5 shrink-0" /> Masih kurang {o.personel_kurang} orang: minta bantuan TRC atau relawan.
              </div>
            )}
            {o.peringatan
              .filter((p) => !p.startsWith('Masih kurang'))
              .slice(0, 2)
              .map((p) => (
                <div key={p} className="flex gap-2 text-[13px] text-amber-800">
                  <Ikon nama="awas" ukuran={14} className="mt-0.5 shrink-0" /> {rapikanPeringatan(p)}
                </div>
              ))}
          </div>
        )}
        <div className="mt-2.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1">
            Waktu tiba & lalu lintas <LabelData jenis="ASUMSI" />
          </span>
          <span className="inline-flex items-center gap-1">
            Personel & alat posko <LabelData jenis="FAKTA" />
          </span>
          <span>Standar CC112: {CC112.standar_respons_menit} menit</span>
        </div>
      </div>
    </div>
  );
}

/** Satu unit OPD: warna rute di peta, tugas, dan perkiraan tiba. Unit wajib tidak bisa dilepas. */
function KartuUnit({ u, aktif, onCentang, tunda = 0 }: { u: UnitTugas; aktif: boolean; onCentang: () => void; tunda?: number }) {
  const i = OPD[u.opd];
  return (
    <label
      className={`${aktif ? 'muncul border-slate-200 bg-white' : 'border-dashed border-slate-300 bg-white/60 hover:bg-white'} flex items-start gap-3 rounded-2xl border px-3 py-2.5 ${u.wajib ? '' : 'cursor-pointer'}`}
      style={{ animationDelay: `${tunda}ms` }}
      title={u.wajib ? 'Wajib ikut untuk kejadian ini' : undefined}
    >
      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: i.warna, opacity: aktif ? 1 : 0.45 }}>
        <Ikon nama={i.ikon} ukuran={18} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[12px] font-bold" style={{ color: i.warna }}>
          {i.singkat}
          {u.pimpin && aktif && <span className="ml-1.5 rounded bg-slate-900 px-1.5 py-px text-[10px] text-white">Memimpin</span>}
        </span>
        <span className="block text-[14px] font-bold leading-tight text-slate-900">{u.nama}</span>
        <span className="block text-[12px] leading-snug text-slate-600">{u.tugas}</span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        <input type="checkbox" className="h-[18px] w-[18px] accent-slate-900" checked={aktif} disabled={u.wajib} onChange={onCentang} aria-label={`Kerahkan ${u.nama}`} />
        {u.jenis === 'LAPANGAN' && u.menit !== undefined && <span className="text-[14px] font-extrabold text-slate-900 tabular">{Math.round(u.menit)} mnt</span>}
      </span>
    </label>
  );
}

export default function LangkahBantuan({
  hasil,
  fase,
  jam,
  opsiPilih,
  onOpsi,
  unit,
  aktif,
  onCentang,
  alasan,
  onAlasan,
  onKirim,
  galat,
}: {
  hasil: HasilRekomendasi | null;
  fase: FaseCari;
  jam: number;
  opsiPilih: string | null;
  onOpsi: (id: string) => void;
  /** semua unit OPD yang bisa dikerahkan untuk pilihan ini */
  unit: UnitTugas[];
  /** id unit yang dicentang (unit wajib selalu ikut) */
  aktif: Set<string>;
  onCentang: (id: string) => void;
  alasan: string;
  onAlasan: (s: string) => void;
  onKirim: () => void;
  galat: string | null;
}) {
  const [lihatLain, setLihatLain] = useState(false);
  const o = hasil?.opsi.find((x) => x.id === opsiPilih) ?? null;
  const saran = hasil?.opsi.find((x) => x.disarankan) ?? null;
  const terpilih = unit.filter((u) => aktif.has(u.id));
  const cadangan = unit.filter((u) => !aktif.has(u.id));
  const jumlahOPD = new Set(terpilih.map((u) => (u.opd === 'MITRA' ? u.id : u.opd))).size;
  const pertama = tibaPertama(terpilih);
  const bedaSaran = !!o && !!saran && o.id !== saran.id;
  const kurangAlasan = bedaSaran && alasan.trim().length < 4;

  if (galat) return <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-[14px] text-red-800">{galat}</div>;

  return (
    <div className="space-y-3.5">
      {fase !== 'SIAP' || !hasil || !o ? (
        <>
          <div className="flex items-center gap-2 text-[15px] font-semibold text-slate-700">
            <span className="putar-kecil" /> Mencari bantuan terdekat…
          </div>
          <Ceklis fase={fase} h={hasil} jam={jam} />
        </>
      ) : (
        <>
          <div className="muncul rounded-2xl bg-slate-900 px-4 py-3 text-white">
            <div className="text-[18px] font-extrabold leading-tight">{jumlahOPD} OPD dikerahkan</div>
            {pertama && (
              <div className="text-[13px] text-slate-300">
                Tiba pertama ±{Math.round(pertama.menit!)} menit, {pertama.nama}
              </div>
            )}
          </div>

          <div className="space-y-2">
            {terpilih.map((u, i) => (
              <KartuUnit key={u.id} u={u} aktif onCentang={() => onCentang(u.id)} tunda={i * 70} />
            ))}
          </div>
          {cadangan.length > 0 && (
            <div>
              <div className="mb-1.5 text-[13px] font-semibold text-slate-600">Tambah bila perlu</div>
              <div className="space-y-1.5">
                {cadangan.map((u) => (
                  <KartuUnit key={u.id} u={u} aktif={false} onCentang={() => onCentang(u.id)} />
                ))}
              </div>
            </div>
          )}

          <KartuUtama o={o} h={hasil} />

          {hasil.opsi.length > 1 && (
            <div>
              <button className="flex items-center gap-1 text-[14px] font-semibold text-slate-600 hover:text-blue-700" onClick={() => setLihatLain((x) => !x)}>
                <Ikon nama={lihatLain ? 'bawah' : 'kanan'} ukuran={16} />
                Pilihan posko lain ({hasil.opsi.length - 1})
              </button>
              {lihatLain && (
                <div className="mt-2 space-y-1.5">
                  {hasil.opsi
                    .filter((x) => x.id !== o.id)
                    .map((x) => (
                      <button
                        key={x.id}
                        onClick={() => onOpsi(x.id)}
                        className="muncul flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left hover:border-blue-400"
                      >
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[13px] font-bold text-slate-600">{x.id}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[14px] font-semibold text-slate-900">
                            {judulTim(x)} {x.disarankan && <span className="ml-1 rounded bg-indigo-100 px-1 text-[11px] font-bold text-indigo-700">SARAN</span>}
                          </span>
                          <span className="block truncate text-[12px] text-slate-500">
                            {KATA_TIPE[x.tipe]} · {x.personel} orang
                          </span>
                        </span>
                        <span className="shrink-0 text-[15px] font-bold text-slate-700">{Math.round(x.menit)} mnt</span>
                      </button>
                    ))}
                </div>
              )}
            </div>
          )}

          {bedaSaran && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5">
              <div className="mb-2 text-[13px] font-semibold text-amber-900">Anda memilih selain saran sistem. Apa alasannya?</div>
              <div className="flex flex-wrap gap-1.5">
                {ALASAN_LAIN.map((a) => (
                  <button
                    key={a}
                    onClick={() => onAlasan(a)}
                    className={`rounded-full border px-3 py-1 text-[13px] font-semibold ${alasan === a ? 'border-amber-600 bg-amber-600 text-white' : 'border-amber-300 bg-white text-amber-900'}`}
                  >
                    {a}
                  </button>
                ))}
              </div>
              <input
                className="mt-2 w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-[14px] outline-none focus:border-amber-500"
                placeholder="atau tulis alasan lain"
                value={ALASAN_LAIN.includes(alasan) ? '' : alasan}
                onChange={(e) => onAlasan(e.target.value)}
              />
            </div>
          )}

          <div className="sticky bottom-[-16px] z-10 -mx-4 border-t border-slate-200 bg-[#F3F5F8]/95 px-4 pb-4 pt-3 backdrop-blur">
            <button className="tbl tbl-merah tbl-besar w-full" disabled={kurangAlasan} onClick={onKirim}>
              <Ikon nama="truk" ukuran={20} />
              Kirim ke {jumlahOPD} OPD sekarang
            </button>
            <div className="mt-1.5 text-center text-[12px] text-slate-500">
              {kurangAlasan ? 'Isi dulu alasan memilih selain saran sistem' : 'Tiket langsung muncul di HP tiap dinas, dengan satu ID kejadian yang sama'}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
