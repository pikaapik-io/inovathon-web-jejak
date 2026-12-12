// Panel kiri Pusat Komando: Kejadian, Unit, Prediksi & Peringatan, Pos Pantau, Lapisan.

import { jalurIkon } from './ikon';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { infoJenis } from '../config/jenis';
import { NAMA_PD } from '../config/params';
import type { RingkasKejadian } from '../hooks/useData';
import { jarakM } from '../lib/geo';
import { formatUmur, jamWIB } from '../lib/waktu';
import { analisisPosPantau, type LokasiPos, type HasilPosPantau } from '../lib/posPantau';
import { ASET } from '../data';
import { useToast } from '../store/useJejak';
import type { KodePD } from '../types';
import {
  INFO_UNIT, KELURAHAN, KERAWANAN, PETA_RISIKO, POLA_MUSIM, POSKO, RIWAYAT_GENANGAN, RIWAYAT_PER_KEL, TAHUN_RIWAYAT, UNIT, WARNA_PD, type Unit,
} from './data';
import { LABEL_HUJAN, NAMA_SUMBER_CUACA, type DataCuaca, type PeringatanKel } from './cuaca';
import { cariRute, formatDurasi } from './rute';
import { LABEL_STATUS, posisiSekarang, sisaETA, statusUnit, tugasAktif, useKomando, type StatusUnit } from './useKomando';
import type { Lapisan, PetaDasar } from './PetaKomando';
import { Angka, Chip, JudulPanel, Label, Saklar, Titik, Tombol } from './ui';

const WARNA_SLA = { MERAH: '#f43f5e', KUNING: '#f59e0b', NORMAL: '#38bdf8', BELUM_MULAI: '#94a3b8' } as const;

// ===================================================================== KEJADIAN
export function PanelKejadian({
  aktif,
  selesai,
  terpilih,
  sekarang,
  onPilih,
}: {
  aktif: RingkasKejadian[];
  selesai: number;
  terpilih: string | null;
  sekarang: number;
  onPilih: (id: string) => void;
}) {
  const tugas = useKomando((s) => s.tugas);
  const merah = aktif.filter((r) => r.ringkas.status === 'MERAH').length;
  const tanpaUnit = aktif.filter((r) => !tugas.some((t) => t.event_id === r.k.event_id && t.status !== 'SELESAI')).length;
  return (
    <>
      <JudulPanel
        judul="Kejadian aktif"
        sub="Urut dari SLA paling kritis. Klik untuk melihat tiket dan rekomendasi unit."
        aksi={
          <Link to="/lapor" className="rounded-lg bg-cyan-400 px-3 py-1.5 text-[13px] font-bold text-slate-950 hover:bg-cyan-300">
            + Tiket
          </Link>
        }
      />
      <div className="grid grid-cols-4 gap-2 border-b border-white/10 px-4 py-3">
        <Angka nilai={aktif.length} label="Aktif" />
        <Angka nilai={merah} label="Lewat SLA" warna={merah ? '#f43f5e' : '#64748b'} />
        <Angka nilai={tanpaUnit} label="Tanpa unit" warna={tanpaUnit ? '#f59e0b' : '#64748b'} />
        <Angka nilai={selesai} label="Selesai" warna="#4ade80" />
      </div>
      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-3">
        {aktif.map((r) => {
          const w = WARNA_SLA[r.ringkas.status];
          const unit = tugas.filter((t) => t.event_id === r.k.event_id && t.status !== 'SELESAI' && t.status !== 'KEMBALI');
          const umur = sekarang - new Date(r.k.waktu_lapor).getTime();
          return (
            <button
              key={r.k.event_id}
              onClick={() => onPilih(r.k.event_id)}
              className={`group w-full rounded-xl border p-2.5 text-left transition ${terpilih === r.k.event_id ? 'border-cyan-400/60 bg-cyan-400/10' : 'border-white/5 bg-white/[.03] hover:border-white/15 hover:bg-white/[.06]'}`}
            >
              <div className="flex items-center gap-2">
                <Titik warna={w} denyut={r.ringkas.status === 'MERAH'} />
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-slate-300"><path d={jalurIkon(r.k.jenis)} /></svg>
                <span className="text-[14px] font-semibold text-white">{infoJenis(r.k.jenis).label}</span>
                <span className="truncate text-[12px] text-slate-400">Kel. {r.kelurahan}</span>
                <span className="tabular ml-auto shrink-0 text-[12px] text-slate-400">{formatUmur(umur)}</span>
              </div>
              <div className="tabular mt-0.5 pl-[18px] text-[12px] text-slate-500">{r.k.event_id}</div>
              {r.peringatan[0] && (
                <div className="truncate pl-[18px] text-[12px]" style={{ color: w }}>
                  {r.peringatan[0].pesan.replace(`${r.k.event_id}: `, '')}
                </div>
              )}
              <div className="mt-1.5 flex flex-wrap gap-1 pl-[18px]">
                {unit.length === 0 ? (
                  <Chip warna="#f59e0b">belum ada unit</Chip>
                ) : (
                  unit.map((t) => {
                    const u = UNIT.find((x) => x.id === t.unit_id);
                    return u ? (
                      <Chip key={t.id} warna={INFO_UNIT[u.jenis].warna} title={`${u.nama}: ${LABEL_STATUS[t.status as StatusUnit]?.teks ?? t.status}`}>
                        {INFO_UNIT[u.jenis].ikon} {t.status === 'MENUJU' ? 'menuju' : 'di lokasi'}
                      </Chip>
                    ) : null;
                  })
                )}
              </div>
            </button>
          );
        })}
        {aktif.length === 0 && <p className="px-2 py-8 text-center text-[13px] text-slate-500">Tidak ada kejadian aktif.</p>}
      </div>
    </>
  );
}

// ===================================================================== UNIT
const URUT_PD: KodePD[] = ['BPBD', 'DPKP', 'DSDABM', 'DINKES', 'DINSOS', 'DISHUB'];

export function PanelUnit({ sekarang, onPilihUnit }: { sekarang: number; onPilihUnit: (u: Unit) => void }) {
  const { tugas, perawatan, percepat, setPercepat } = useKomando();
  const [filter, setFilter] = useState<KodePD | 'SEMUA'>('SEMUA');
  const status = useMemo(() => new Map(UNIT.map((u) => [u.id, statusUnit(u, tugas, perawatan)])), [tugas, perawatan]);
  const hitung = (s: StatusUnit) => [...status.values()].filter((x) => x === s).length;
  return (
    <>
      <JudulPanel judul="Status unit" sub={<>Semua armada lintas PD dan ketersediaannya saat ini. <Label label="CONTOH" /></>} />
      <div className="grid grid-cols-4 gap-2 border-b border-white/10 px-4 py-3">
        <Angka nilai={hitung('SIAP')} label="Siap" warna="#4ade80" sub={`dari ${UNIT.length}`} />
        <Angka nilai={hitung('MENUJU')} label="Menuju" warna="#facc15" />
        <Angka nilai={hitung('DI_LOKASI')} label="Di lokasi" warna="#f97316" />
        <Angka nilai={hitung('SIAGA') + hitung('KEMBALI') + hitung('PERAWATAN')} label="Lainnya" warna="#94a3b8" />
      </div>
      <div className="flex flex-wrap gap-1 border-b border-white/10 px-3 py-2">
        {(['SEMUA', ...URUT_PD] as const).map((p) => (
          <button
            key={p}
            onClick={() => setFilter(p)}
            className={`rounded-full px-2.5 py-0.5 text-[12px] font-semibold transition ${filter === p ? 'bg-white text-slate-900' : 'text-slate-400 hover:bg-white/10'}`}
          >
            {p === 'SEMUA' ? 'Semua' : NAMA_PD[p]}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {URUT_PD.filter((p) => filter === 'SEMUA' || filter === p).map((pd) => (
          <div key={pd} className="mb-3">
            <div className="mb-1 flex items-center gap-2 px-1 text-[12px] font-bold" style={{ color: WARNA_PD[pd] }}>
              {NAMA_PD[pd]} <span className="text-slate-600">{UNIT.filter((u) => u.pd === pd).length} unit</span>
            </div>
            {UNIT.filter((u) => u.pd === pd).map((u) => {
              const s = status.get(u.id)!;
              const t = tugasAktif(u.id, tugas);
              return (
                <button key={u.id} onClick={() => onPilihUnit(u)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-white/5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[12px] font-black text-slate-950" style={{ background: INFO_UNIT[u.jenis].warna }}>
                    {INFO_UNIT[u.jenis].ikon}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium text-slate-100">{u.nama}</span>
                    <span className="block truncate text-[12px] text-slate-500">
                      {t && s !== 'SIAP' ? `${t.jenis === 'SIAGA' ? 'Siaga di' : 'Ke'} ${t.tujuan.nama}${s === 'MENUJU' ? `, tiba ±${formatDurasi(sisaETA(t, sekarang, percepat))}` : ''}` : u.markas}
                    </span>
                  </span>
                  <span className="shrink-0 text-[12px] font-semibold" style={{ color: LABEL_STATUS[s].warna }}>
                    {LABEL_STATUS[s].teks}
                  </span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <div className="border-t border-white/10 px-4 py-2.5 text-[12px] text-slate-400">
        <div className="flex items-center gap-2">
          <span className="flex-1">Kecepatan simulasi gerak unit</span>
          {[1, 4, 8, 20].map((x) => (
            <button key={x} onClick={() => setPercepat(x)} className={`rounded px-1.5 font-bold ${percepat === x ? 'bg-white text-slate-900' : 'hover:bg-white/10'}`}>
              ×{x}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

// ===================================================================== PREDIKSI & PERINGATAN
const NAMA_BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
export const WARNA_SIAGA = { SIAGA: '#f43f5e', WASPADA: '#f59e0b', NORMAL: '#22c55e' } as const;

export function PanelPrediksi({
  cuaca,
  peringatan,
  sekarang,
  simulasi,
  mode,
  onMode,
  onSimulasi,
  onMuatUlang,
  onTerbang,
}: {
  cuaca: DataCuaca | null;
  peringatan: PeringatanKel[];
  sekarang: number;
  simulasi: boolean;
  mode: 'peringatan' | 'kerawanan';
  onMode: (m: 'peringatan' | 'kerawanan') => void;
  onSimulasi: (nyala: boolean) => void;
  onMuatUlang: () => void;
  onTerbang: (lat: number, lng: number, zoom?: number) => void;
}) {
  const { tugas, perawatan, percepat, kerahkan } = useKomando();
  const tampilkan = useToast((s) => s.tampilkan);
  const [sibuk, setSibuk] = useState(false);
  const siaga = peringatan.filter((p) => p.status === 'SIAGA');
  const waspada = peringatan.filter((p) => p.status === 'WASPADA');
  const bulanIni = new Date(sekarang + 7 * 3600_000).getUTCMonth();
  const totalBulan = useMemo(() => {
    const t = new Array(12).fill(0);
    for (const b of RIWAYAT_PER_KEL.values()) b.forEach((n, i) => (t[i] += n));
    return t.map((n) => n / TAHUN_RIWAYAT.length);
  }, []);
  const maksBulan = Math.max(...totalBulan);
  const rawan = useMemo(() => [...KELURAHAN].sort((a, b) => (KERAWANAN.get(b.kode) ?? 0) - (KERAWANAN.get(a.kode) ?? 0)).slice(0, 8), []);

  async function siagakan(daftar: PeringatanKel[]) {
    setSibuk(true);
    let n = 0;
    const dipakai = new Set<string>();
    for (const p of daftar.slice(0, 6)) {
      const kandidat = UNIT.filter((u) => (u.jenis === 'POMPA_MOBILE' || u.jenis === 'MOTOR_TRC') && !dipakai.has(u.id) && statusUnit(u, tugas, perawatan) === 'SIAP')
        .map((u) => ({ u, d: jarakM(posisiSekarang(u, tugas, Date.now(), percepat), p.kel) }))
        .sort((a, b) => (a.u.jenis === b.u.jenis ? a.d - b.d : a.u.jenis === 'POMPA_MOBILE' ? -1 : 1))[0];
      if (!kandidat) break;
      dipakai.add(kandidat.u.id);
      const rute = await cariRute(kandidat.u, p.kel, INFO_UNIT[kandidat.u.jenis].moda);
      kerahkan(kandidat.u, { lat: p.kel.lat, lng: p.kel.lng, nama: `Siaga Kel. ${p.kel.nama}` }, rute, { jenis: 'SIAGA' });
      n++;
    }
    setSibuk(false);
    tampilkan(n ? `${n} unit digeser siaga ke kelurahan rawan` : 'Tidak ada pompa mobile / TRC yang siap', n ? 'ok' : 'galat');
  }

  return (
    <>
      <JudulPanel judul="Prediksi & peringatan dini" sub="Prakiraan hujan BMKG × kerawanan genangan (riwayat musim hujan + peta risiko BPBD)." />
      <div className="space-y-3 overflow-y-auto p-4">
        {/* status sumber */}
        <div className="rounded-xl bg-white/5 p-3 text-[12px]">
          <div className="flex items-center gap-2">
            <Titik warna={cuaca?.sumber === 'BMKG' ? '#4ade80' : cuaca?.sumber === 'SIMULASI' ? '#a78bfa' : '#f59e0b'} />
            <span className="font-semibold text-slate-100">{cuaca ? NAMA_SUMBER_CUACA[cuaca.sumber] : 'Memuat prakiraan…'}</span>
          </div>
          {cuaca && <div className="mt-0.5 pl-[18px] text-slate-400">diperbarui {jamWIB(cuaca.diambil)} WIB</div>}
          <div className="mt-2 flex flex-wrap gap-1.5 pl-[18px]">
            <Tombol jenis="biasa" onClick={onMuatUlang}>
              Muat ulang
            </Tombol>
            <Tombol jenis={simulasi ? 'bahaya' : 'biasa'} onClick={() => onSimulasi(!simulasi)} title="Skenario demo: hujan lebat mulai 90 menit lagi di seluruh kota">
              {simulasi ? 'Hentikan simulasi' : 'Simulasi hujan lebat'}
            </Tombol>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <Angka nilai={siaga.length} label="Siaga" warna={siaga.length ? '#f43f5e' : '#64748b'} sub="kelurahan" />
          <Angka nilai={waspada.length} label="Waspada" warna={waspada.length ? '#f59e0b' : '#64748b'} sub="kelurahan" />
          <Angka nilai={peringatan.length - siaga.length - waspada.length} label="Normal" warna="#22c55e" />
        </div>

        <div className="flex gap-1 rounded-lg bg-white/5 p-1 text-[12px] font-semibold">
          {(['peringatan', 'kerawanan'] as const).map((m) => (
            <button key={m} onClick={() => onMode(m)} className={`flex-1 rounded-md py-1 transition ${mode === m ? 'bg-white text-slate-900' : 'text-slate-400 hover:text-white'}`}>
              {m === 'peringatan' ? 'Peringatan sekarang' : 'Kerawanan musim hujan'}
            </button>
          ))}
        </div>

        {mode === 'peringatan' && (
          <>
            {(siaga.length > 0 || waspada.length > 0) && (
              <Tombol jenis="bahaya" className="w-full py-2" disabled={sibuk} onClick={() => siagakan([...siaga, ...waspada])}>
                {sibuk ? 'Menghitung rute…' : `Siagakan unit ke ${Math.min(6, siaga.length + waspada.length)} kelurahan teratas`}
              </Tombol>
            )}
            <div className="space-y-1">
              {[...siaga, ...waspada].slice(0, 30).map((p) => (
                <button key={p.kel.kode} onClick={() => onTerbang(p.kel.lat, p.kel.lng, 14.5)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-white/5">
                  <Titik warna={WARNA_SIAGA[p.status]} denyut={p.status === 'SIAGA'} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold text-slate-100">
                      Kel. {p.kel.nama} <span className="font-normal text-slate-500">Kec. {p.kel.kecamatan}</span>
                    </span>
                    <span className="block truncate text-[12px] text-slate-400">
                      {LABEL_HUJAN[p.hujan.level]}
                      {p.hujan.mulai ? ` ±${jamWIB(p.hujan.mulai)}` : ''}, kerawanan {Math.round(p.kerawanan * 100)}
                    </span>
                  </span>
                  <span className="text-[12px] font-bold" style={{ color: WARNA_SIAGA[p.status] }}>
                    {p.status === 'SIAGA' ? 'Siaga' : p.status === 'WASPADA' ? 'Waspada' : 'Normal'}
                  </span>
                </button>
              ))}
              {siaga.length + waspada.length === 0 && (
                <p className="rounded-lg bg-emerald-400/5 px-3 py-3 text-[13px] text-emerald-300/90">
                  Tidak ada hujan sedang/lebat diprakirakan 6 jam ke depan di kelurahan rawan. Coba tombol “Simulasi hujan lebat” untuk melihat alur peringatan.
                </p>
              )}
            </div>
          </>
        )}

        {mode === 'kerawanan' && (
          <>
            <div className="rounded-xl bg-white/5 p-3">
              <div className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-slate-200">
                Rata-rata genangan per bulan <Label label="CONTOH" />
              </div>
              <div className="flex h-24 items-end gap-1">
                {totalBulan.map((n, i) => (
                  <div key={i} className="flex flex-1 flex-col items-center gap-1">
                    <div
                      className="w-full rounded-t"
                      style={{ height: `${(n / maksBulan) * 80}px`, background: i === bulanIni ? '#22d3ee' : POLA_MUSIM[i] >= 1 ? '#0e7490' : '#334155' }}
                      title={`${NAMA_BULAN[i]}: ${n.toFixed(0)} kejadian/tahun`}
                    />
                    <span className={`text-[12px] ${i === bulanIni ? 'font-bold text-cyan-300' : 'text-slate-500'}`}>{NAMA_BULAN[i][0]}</span>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-[12px] leading-snug text-slate-500">
                {RIWAYAT_GENANGAN.length.toLocaleString('id-ID')} titik riwayat {TAHUN_RIWAYAT[0]}–{TAHUN_RIWAYAT.at(-1)} (dummy dari indeks risiko banjir BPBD × pola musim). Ganti dengan
                riwayat SIAGA 112 ber-lokasi untuk prediksi asli.
              </p>
            </div>
            <div>
              <div className="mb-1 text-[13px] font-semibold text-slate-200">Kelurahan paling rawan saat musim hujan</div>
              {rawan.map((k, i) => (
                <button key={k.kode} onClick={() => onTerbang(k.lat, k.lng, 14.5)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-white/5">
                  <span className="w-4 text-[13px] font-semibold text-slate-200">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate text-[13px] text-slate-100">
                    {k.nama} <span className="text-slate-500">Kec. {k.kecamatan}</span>
                  </span>
                  <span className="h-1.5 w-16 overflow-hidden rounded-full bg-white/10">
                    <span className="block h-full rounded-full bg-gradient-to-r from-amber-400 to-rose-500" style={{ width: `${(KERAWANAN.get(k.kode) ?? 0) * 100}%` }} />
                  </span>
                </button>
              ))}
            </div>
          </>
        )}
        <p className="text-[12px] leading-snug text-slate-500">
          Aturan (ASUMSI): SIAGA = hujan lebat/petir ≤ 6 jam lagi dan kerawanan ≥ 45. WASPADA = hujan lebat dan kerawanan ≥ 25, atau hujan sedang dan kerawanan ≥ 55. Sumber cuaca: BMKG.
        </p>
      </div>
    </>
  );
}

// ===================================================================== POS PANTAU
const POS_CONTOH: LokasiPos[] = ASET.filter((a) => a.jenis === 'POS_PANTAU').map((a) => ({ id: a.asset_id, nama: a.nama, lat: a.lat, lng: a.lng }));
const POS_POSKO: LokasiPos[] = POSKO.map((p) => ({ id: p.id, nama: p.nama, lat: p.lat, lng: p.lng }));

export interface PengaturanPos {
  himpunan: 'POSKO' | 'POS_PANTAU';
  menit: number;
  maksPindah: number;
  musimHujan: boolean;
}

export function hitungPosPantau(a: PengaturanPos): HasilPosPantau {
  const posAda = a.himpunan === 'POSKO' ? POS_POSKO : POS_CONTOH;
  const perSel = new Map<string, { lat: number; lng: number; n: number }>();
  for (const t of RIWAYAT_GENANGAN) {
    if (a.musimHujan && POLA_MUSIM[t.bulan] < 1) continue;
    const kunci = `${t.lat.toFixed(3)},${t.lng.toFixed(3)}`;
    const x = perSel.get(kunci);
    if (x) x.n++;
    else perSel.set(kunci, { lat: t.lat, lng: t.lng, n: 1 });
  }
  const permintaan = [...perSel].map(([id, x]) => ({ id, lat: x.lat, lng: x.lng, bobot: x.n }));
  const kandidat = KELURAHAN.filter((k) => posAda.every((p) => jarakM(p, k) > 500)).map((k) => ({ id: k.kode, nama: `Kel. ${k.nama}`, lat: k.lat, lng: k.lng }));
  return analisisPosPantau(permintaan, posAda, kandidat, a.menit, a.maksPindah);
}

export function PanelPosPantau({ atur, onAtur, hasil }: { atur: PengaturanPos; onAtur: (a: PengaturanPos) => void; hasil: HasilPosPantau }) {
  const naik = hasil.usulan.persen - hasil.sekarang.persen;
  return (
    <>
      <JudulPanel judul="Optimasi pos pantau" sub="Berapa persen titik genangan terjangkau dalam batas waktu, dan pos mana yang paling layak dipindah (MCLP)." />
      <div className="space-y-3 overflow-y-auto p-4">
        <div className="flex gap-1 rounded-lg bg-white/5 p-1 text-[12px] font-semibold">
          {(
            [
              ['POSKO', `Posko Terpadu (${POS_POSKO.length})`],
              ['POS_PANTAU', `Pos pantau (${POS_CONTOH.length})`],
            ] as const
          ).map(([v, t]) => (
            <button key={v} onClick={() => onAtur({ ...atur, himpunan: v })} className={`flex-1 rounded-md py-1 transition ${atur.himpunan === v ? 'bg-white text-slate-900' : 'text-slate-400 hover:text-white'}`}>
              {t}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 text-[12px]">
          <Label label={atur.himpunan === 'POSKO' ? 'AKTUAL' : 'CONTOH'} />
          <span className="text-slate-500">titik permintaan: riwayat genangan</span>
          <Label label="CONTOH" />
        </div>
        <label className="block text-[12px] text-slate-300">
          Batas waktu tempuh: <b className="text-white">{atur.menit} menit</b> {atur.menit === 7 && <span className="text-cyan-300">(standar respons CC112)</span>}
          <input type="range" min={3} max={15} value={atur.menit} onChange={(e) => onAtur({ ...atur, menit: +e.target.value })} className="mt-1 w-full accent-cyan-400" />
        </label>
        <label className="block text-[12px] text-slate-300">
          Boleh pindah maksimal: <b className="text-white">{atur.maksPindah} pos</b>
          <input type="range" min={0} max={5} value={atur.maksPindah} onChange={(e) => onAtur({ ...atur, maksPindah: +e.target.value })} className="mt-1 w-full accent-cyan-400" />
        </label>
        <Saklar nyala={atur.musimHujan} onUbah={(v) => onAtur({ ...atur, musimHujan: v })} label="Hanya musim hujan (Nov–Mar)" />

        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-white/5 p-3">
            <Angka nilai={`${hasil.sekarang.persen.toFixed(0)}%`} label="Terjangkau sekarang" warna="#38bdf8" />
          </div>
          <div className="rounded-xl bg-emerald-400/10 p-3">
            <Angka nilai={`${hasil.usulan.persen.toFixed(0)}%`} label="Setelah dipindah" warna="#4ade80" sub={naik > 0 ? `+${naik.toFixed(0)} poin` : 'sudah optimal'} />
          </div>
        </div>
        <div className="text-[12px] text-slate-400">
          Batas atas (semua pos ditempatkan ulang): <b className="text-slate-200">{hasil.ideal.persen.toFixed(0)}%</b>, radius ±{(hasil.radiusM / 1000).toFixed(1)} km
        </div>
        {hasil.pindah.length > 0 && (
          <div>
            <div className="mb-1 text-[13px] font-semibold text-slate-200">Usulan pemindahan (urut dampak)</div>
            {hasil.pindah.map((p, i) => (
              <div key={p.dari.id} className="mb-1 rounded-lg bg-white/5 px-2.5 py-1.5 text-[12px]">
                <span className="font-bold text-emerald-300">{i + 1}.</span> <span className="text-slate-300">{p.dari.nama}</span>
                <span className="text-slate-500"> pindah ke </span>
                <span className="font-semibold text-white">{p.ke.nama}</span>
                <span className="block text-[12px] text-slate-500">
                  +{p.tambah} kejadian terjangkau, total {p.persenSesudah.toFixed(0)}%
                </span>
              </div>
            ))}
          </div>
        )}
        <p className="text-[12px] leading-snug text-slate-500">
          ASUMSI: kecepatan unit 24 km/jam, jarak jalan = 1,3 × garis lurus. Bahan rapat penempatan pos, bukan keputusan otomatis.
        </p>
      </div>
    </>
  );
}

// ===================================================================== LAPISAN
export function PanelLapisan({
  dasar,
  onDasar,
  lapisan,
  onLapisan,
  adaTomTom,
}: {
  dasar: PetaDasar;
  onDasar: (d: PetaDasar) => void;
  lapisan: Lapisan;
  onLapisan: (l: Lapisan) => void;
  adaTomTom: boolean;
}) {
  const ubah = (p: Partial<Lapisan>) => onLapisan({ ...lapisan, ...p });
  return (
    <>
      <JudulPanel judul="Lapisan peta" sub="Atur peta dasar dan data yang tampil." />
      <div className="space-y-4 overflow-y-auto p-4">
        <div className="grid grid-cols-4 gap-1.5">
          {(
            [
              ['terang', 'Terang', 'linear-gradient(135deg,#e8eeeb,#c9d6d1 60%,#b7c9c2)'],
              ['jalan', 'Jalan', 'linear-gradient(135deg,#fef3c7,#e5e7eb 50%,#bfdbfe)'],
              ['satelit', 'Satelit', 'linear-gradient(135deg,#365314,#78350f 60%,#1e3a8a)'],
              ['gelap', 'Gelap', 'linear-gradient(135deg,#0f172a,#1e293b)'],
            ] as const
          ).map(([v, t, bg]) => (
            <button key={v} onClick={() => onDasar(v)} className={`overflow-hidden rounded-xl text-left ring-2 transition ${dasar === v ? 'ring-cyan-400' : 'ring-white/10 hover:ring-white/30'}`}>
              <div className="h-12" style={{ background: bg }} />
              <div className="bg-black/40 px-1.5 py-1 text-[12px] font-semibold text-slate-100">{t}</div>
            </button>
          ))}
        </div>
        <p className="-mt-2 text-[12px] leading-snug text-slate-500">
          Terang dan Jalan memakai peta jalan asli ({adaTomTom ? 'TomTom' : 'OpenStreetMap'}), Satelit memakai foto udara asli (Esri), dan Gelap cocok untuk layar besar di ruang kontrol.
        </p>

        <div>
          <div className="mb-1 text-[13px] font-semibold text-slate-200">Operasional</div>
          <Saklar nyala={lapisan.lalin} onUbah={(v) => ubah({ lalin: v })} label="Lalu lintas langsung" ket={adaTomTom ? 'TomTom: hijau lancar, merah macet' : 'butuh API key TomTom'} />
          <Saklar nyala={lapisan.peringatan} onUbah={(v) => ubah({ peringatan: v })} label="Peringatan per kelurahan" ket="warna siaga / waspada atau kerawanan" />
          <Saklar nyala={lapisan.unitDiMarkas} onUbah={(v) => ubah({ unitDiMarkas: v })} label="Unit siap di markas" ket="matikan agar hanya unit bergerak yang tampil" />
          <Saklar nyala={lapisan.posko} onUbah={(v) => ubah({ posko: v })} label={<>Posko Terpadu <Label label="AKTUAL" /></>} ket="10 posko BPBD" />
          <Saklar nyala={lapisan.rumahPompa} onUbah={(v) => ubah({ rumahPompa: v })} label={<>Rumah pompa <Label label="AKTUAL" /></>} ket="83 rumah pompa DSDABM 2025" />
          <Saklar nyala={lapisan.gedung3d} onUbah={(v) => ubah({ gedung3d: v })} label="Gedung 3D" ket="Tampil saat zoom dekat (14 ke atas), OpenFreeMap" />
        </div>

        <div>
          <div className="mb-1 text-[13px] font-semibold text-slate-200">Analisis</div>
          <Saklar nyala={lapisan.riwayat} onUbah={(v) => ubah({ riwayat: v })} label={<>Riwayat genangan (heatmap) <Label label="CONTOH" /></>} />
          <Saklar nyala={lapisan.patahan} onUbah={(v) => ubah({ patahan: v })} label={<>Patahan aktif <Label label="AKTUAL" /></>} ket="Sesar Kendeng: Kali Jagir, Lidah, Warugunung" />
        </div>

        <div>
          <div className="mb-1 flex items-center gap-2 text-[13px] font-semibold text-slate-200">
            Peta risiko BPBD <Label label="AKTUAL" />
          </div>
          <select
            value={lapisan.risiko ?? ''}
            onChange={(e) => ubah({ risiko: e.target.value || null })}
            className="w-full rounded-lg border border-white/15 bg-slate-900 px-2 py-1.5 text-[13px] text-slate-100"
          >
            <option value="">— tidak ditampilkan —</option>
            {PETA_RISIKO.map((p) => (
              <option key={p.slug} value={p.slug}>
                Risiko {p.nama}
              </option>
            ))}
          </select>
          {lapisan.risiko && (
            <>
              <input
                type="range"
                min={0.15}
                max={0.9}
                step={0.05}
                value={lapisan.risikoOpasitas}
                onChange={(e) => ubah({ risikoOpasitas: +e.target.value })}
                className="mt-2 w-full accent-cyan-400"
              />
              <div className="mt-1 h-2 rounded-full" style={{ background: 'linear-gradient(90deg,#22c55e,#a3ce28 35%,#facc15 50%,#f97316 70%,#dc2626)' }} />
              <div className="mt-0.5 flex justify-between text-[12px] text-slate-500">
                <span>rendah</span>
                <span>sedang</span>
                <span>tinggi</span>
              </div>
              <p className="mt-1 text-[12px] text-slate-500">Diolah dari Peta Risiko BPBD (Juli 2026, metodologi BNPB). Posisi diselaraskan dari grid peta; selisih ±30 m.</p>
            </>
          )}
        </div>

        <div>
          <div className="mb-1 text-[13px] font-semibold text-slate-200">Simbol unit</div>
          <div className="grid grid-cols-2 gap-1">
            {Object.entries(INFO_UNIT).map(([k, v]) => (
              <div key={k} className="flex items-center gap-1.5 text-[12px] text-slate-300">
                <span className="flex h-4 w-4 items-center justify-center rounded text-[12px] font-black text-slate-950" style={{ background: v.warna }}>
                  {v.ikon}
                </span>
                {v.label}
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

export function PanelMenu() {
  const tautan: [string, string, string][] = [
    ['/lapor', 'Catat laporan / tiket baru', 'Alamat teks jadi titik peta dan event_id'],
    ['/jejak', 'Buku Jejak', 'kronologi penanganan per kejadian'],
    ['/ringkasan', 'Ringkasan SLA (dasbor lama)', 'kartu SLA, sel H3, peringatan'],
    ['/mutu', 'Gerbang Mutu', 'cek dataset sebelum terbit'],
    ['/registri', 'Registri Kunci', 'padanan nomor antardinas'],
    ['/analisis', 'Analisis pos pantau (lama)', 'versi Leaflet'],
    ['/validasi', 'Validasi & uji', 'asumsi, data, uji kasus'],
  ];
  return (
    <>
      <JudulPanel judul="Menu lain" sub="Halaman JEJAK yang sudah ada." />
      <div className="space-y-1 p-3">
        {tautan.map(([ke, t, k]) => (
          <Link key={ke} to={ke} className="block rounded-xl px-3 py-2 hover:bg-white/5">
            <span className="block text-[13px] font-semibold text-slate-100">{t}</span>
            <span className="block text-[12px] text-slate-500">{k}</span>
          </Link>
        ))}
        <div className="mt-3 border-t border-white/10 pt-3 text-[12px] text-slate-500">
          Tampilan HP petugas:{' '}
          {(['trc', 'dpkp', 'dsdabm', 'dinsos'] as const).map((k) => (
            <button
              key={k}
              onClick={() => window.open(`/pd/${k}`, `jejak-pd-${k}`, 'width=410,height=860')}
              className="mr-1 rounded bg-white/10 px-1.5 py-0.5 font-semibold text-slate-200 hover:bg-white/20"
            >
              {k}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
