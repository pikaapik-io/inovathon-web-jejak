// Tab "EWS banjir": muka air dari alat di rumah pompa, alarm, dan tombol membuat open ticket.
// Alarm tidak mengirim bantuan sendiri: operator memeriksa dulu, baru tiket dikirim.

import { useState } from 'react';
import { infoKelurahan } from '../../data';
import type { BarisEWS, EWS } from '../../hooks/useEWS';
import { KATA_EWS, PARAMS_EWS, WARNA_EWS, type AlatEWS, type Bacaan } from '../../lib/ews';
import { bagianWIB } from '../../lib/waktu';
import type { Kejadian } from '../../store/useCC112';
import Ikon from '../Ikon';
import { LabelData } from './umum';

const jamDetik = (t: number) => {
  const b = bagianWIB(t);
  return `${b.jam}.${b.menit}.${b.detik}`;
};

/** Garis muka air dengan batas aman. Geser penunjuk untuk membaca nilai tiap waktu. */
function GrafikAir({ riwayat, aman }: { riwayat: Bacaan[]; aman: AlatEWS['aman'] }) {
  const [sentuh, setSentuh] = useState<number | null>(null);
  const L = 300;
  const T = 84;
  const maks = Math.max(aman.maks + 20, ...riwayat.map((b) => b.cm)) * 1.08;
  const x = (i: number) => (i / (PARAMS_EWS.RIWAYAT - 1)) * L;
  const y = (cm: number) => T - (cm / maks) * T;
  const i = sentuh === null ? riwayat.length - 1 : Math.min(sentuh, riwayat.length - 1);
  const b = riwayat[i];
  if (!b) return null;
  return (
    <div>
      <div className="mb-1 text-[12px] text-slate-600">
        Pukul {jamDetik(b.waktu)}: <b className="text-slate-900 tabular">{b.cm} cm</b>
        {sentuh === null && ' (terakhir)'}
      </div>
      <svg
        viewBox={`0 0 ${L} ${T}`}
        className="block w-full overflow-visible"
        role="img"
        aria-label={`Muka air ${riwayat.length} bacaan terakhir, sekarang ${riwayat[riwayat.length - 1].cm} cm, batas aman ${aman.maks} cm`}
        onPointerMove={(e) => {
          const k = e.currentTarget.getBoundingClientRect();
          setSentuh(Math.max(0, Math.min(riwayat.length - 1, Math.round(((e.clientX - k.left) / k.width) * (PARAMS_EWS.RIWAYAT - 1)))));
        }}
        onPointerLeave={() => setSentuh(null)}
      >
        <rect width={L} height={T} fill="transparent" />
        <line x1={0} x2={L} y1={T} y2={T} stroke="#CBD5E1" />
        <line x1={0} x2={L} y1={y(aman.maks)} y2={y(aman.maks)} stroke="#C8102E" strokeWidth={1.2} strokeDasharray="4 3" />
        <polyline points={riwayat.map((r, j) => `${x(j)},${y(r.cm)}`).join(' ')} fill="none" stroke="#1D4ED8" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        <text x={0} y={y(aman.maks) - 5} fontSize={10} fill="#475569" stroke="#fff" strokeWidth={3} paintOrder="stroke">
          Batas aman {aman.maks} cm
        </text>
        {sentuh !== null && <line x1={x(i)} x2={x(i)} y1={0} y2={T} stroke="#94A3B8" />}
        <circle cx={x(i)} cy={y(b.cm)} r={4} fill="#1D4ED8" stroke="#fff" strokeWidth={2} />
      </svg>
    </div>
  );
}

const ALUR = ['Siapkan', 'Sambung', 'Baca', 'LCD', 'Alarm', 'Kirim'];

/** Langkah diagram alir alat: hijau = berjalan, kuning = sedang diulang. */
function AlurAlat({ b }: { b: BarisEWS }) {
  const { langkah } = b.keadaan;
  const keadaan = (i: number): 'jalan' | 'ulang' | '' => {
    if (langkah === 'SIAPKAN') return i === 0 ? 'ulang' : '';
    if (langkah === 'SAMBUNG') return i === 0 ? 'jalan' : i === 1 ? 'ulang' : '';
    return !b.internet && (i === 1 || i === 5) ? 'ulang' : 'jalan';
  };
  return (
    <ol className="grid grid-cols-6 gap-1 text-center text-[11px] font-semibold">
      {ALUR.map((n, i) => {
        const k = keadaan(i);
        return (
          <li key={n} className={k === 'jalan' ? 'text-slate-800' : k === 'ulang' ? 'text-amber-800' : 'text-slate-500'}>
            <span className={`mb-1 block h-1.5 rounded-full ${k === 'jalan' ? 'bg-emerald-600' : k === 'ulang' ? 'denyut-lembut bg-amber-500' : 'bg-slate-200'}`} />
            {n}
          </li>
        );
      })}
    </ol>
  );
}

interface PropsAlat {
  b: BarisEWS;
  buka: boolean;
  /** tiket berjalan yang berasal dari alat ini */
  tiket?: Kejadian;
  onBuka: () => void;
  onSorot: () => void;
  onTiket: () => void;
  onLihatTiket: () => void;
  onAtur: EWS['atur'];
}

function Alat({ b, buka, tiket, onBuka, onSorot, onTiket, onLihatTiket, onAtur }: PropsAlat) {
  const { alat, catatan: c, status, cm } = b;
  const w = infoKelurahan(alat.rp.kelurahan_code);
  return (
    <li className={`rounded-xl bg-white ring-1 ${b.bahaya ? 'ring-2 ring-red-600' : 'ring-slate-200'}`}>
      <button onClick={onBuka} aria-expanded={buka} className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left">
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white ${status === 'ALARM' ? 'denyut-lembut' : ''}`} style={{ background: WARNA_EWS[status] }}>
          <Ikon nama={status === 'AMAN' ? 'air' : status === 'MENYAMBUNG' ? 'ulang' : 'awas'} ukuran={17} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-bold leading-tight text-slate-900">{alat.rp.nama}</span>
          <span className="block truncate text-[12px] text-slate-600">
            <span className="tabular">{alat.id}</span>, {w.kelurahan}
          </span>
        </span>
        <span className="shrink-0 text-right leading-tight">
          <span className="block text-[16px] font-extrabold text-slate-900 tabular">{cm === null ? '–' : `${cm} cm`}</span>
          <span className="block text-[11px] font-bold" style={{ color: WARNA_EWS[status] }}>
            {KATA_EWS[status]}
          </span>
        </span>
      </button>

      {b.bahaya && (
        <div className="px-3 pb-3">
          {status === 'PUTUS' && c && <p className="mb-2 text-[12px] leading-snug text-slate-700">Alat putus saat alarm. Angka di atas adalah bacaan terakhir pukul {jamDetik(c.riwayat[c.riwayat.length - 1].waktu)}.</p>}
          {tiket ? (
            <button className="tbl tbl-putih tbl-kecil w-full" onClick={onLihatTiket}>
              Lihat tiket {tiket.event_id}
            </button>
          ) : (
            <button className="tbl tbl-merah tbl-kecil w-full" onClick={onTiket}>
              Periksa dan buat open ticket
            </button>
          )}
        </div>
      )}

      {buka && (
        <div className="muncul space-y-3 border-t border-slate-200 px-3 py-3">
          {status === 'CEK_SENSOR' && <p className="text-[12px] leading-snug text-slate-700">Bacaan di bawah {alat.aman.min} cm. Kemungkinan sensor lepas atau terhalang, minta petugas memeriksa.</p>}
          {c && <GrafikAir riwayat={c.riwayat} aman={alat.aman} />}
          <AlurAlat b={b} />
          <div className="flex items-center gap-3">
            <div className="shrink-0 rounded-lg bg-[#1E3A2F] px-2.5 py-2 font-mono text-[12px] leading-snug text-[#B7F5C9]" role="img" aria-label={`Tulisan di LCD alat: ${b.keadaan.lcd.join(', ')}`}>
              {b.keadaan.lcd.map((x, i) => (
                <div key={i} className="whitespace-pre">
                  {x.padEnd(16)}
                </div>
              ))}
            </div>
            <dl className="min-w-0 flex-1 text-[12px] leading-snug">
              {(
                [
                  ['Alarm alat', b.keadaan.alarm ? 'Nyala' : 'Mati'],
                  ['Data masuk', c ? jamDetik(c.diterima) : '–'],
                  ...(c?.alarm_sejak ? [['Alarm sejak', jamDetik(c.alarm_sejak)]] : []),
                ] as [string, string][]
              ).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-2">
                  <dt className="text-slate-600">{k}</dt>
                  <dd className="font-bold text-slate-900 tabular">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
          {c && (
            <details className="text-[12px] text-slate-600">
              <summary className="cursor-pointer font-semibold">Isi pesan terakhir</summary>
              <code className="mt-1 block break-all rounded-lg bg-slate-100 p-2 text-[11px] text-slate-800">
                {PARAMS_EWS.TOPIK}
                {alat.id}
                <br />
                {c.isi_terakhir}
              </code>
            </details>
          )}
          <button className="text-[12px] font-semibold text-blue-700 hover:underline" onClick={onSorot}>
            Tampilkan di peta
          </button>
          <div className="rounded-lg bg-slate-100 p-2.5">
            <div className="mb-1.5 text-[12px] font-semibold text-slate-700">Simulasi untuk peragaan</div>
            <div className="grid grid-cols-2 gap-1.5">
              <button className="tbl tbl-putih tbl-kecil" onClick={() => onAtur(alat.id, { air: b.air === 'NAIK' ? 'BIASA' : 'NAIK' })}>
                {b.air === 'NAIK' ? 'Surutkan air' : 'Naikkan air'}
              </button>
              <button className="tbl tbl-putih tbl-kecil" onClick={() => onAtur(alat.id, { internet: !b.internet })}>
                {b.internet ? 'Putuskan internet' : 'Sambungkan lagi'}
              </button>
            </div>
          </div>
        </div>
      )}
    </li>
  );
}

interface Props {
  ews: EWS;
  pilih: string | null;
  /** kode alat → tiket berjalan */
  tiketAktif: Map<string, Kejadian>;
  onPilih: (id: string | null) => void;
  onSorot: (id: string) => void;
  onTiket: (b: BarisEWS) => void;
  onLihatTiket: (id: string) => void;
}

export default function PanelEWS({ ews, pilih, tiketAktif, onPilih, onSorot, onTiket, onLihatTiket }: Props) {
  const bahaya = ews.baris.filter((b) => b.bahaya).length;
  const n = (s: BarisEWS['status']) => ews.baris.filter((b) => b.status === s).length;
  const lain = [n('CEK_SENSOR') && `${n('CEK_SENSOR')} perlu cek sensor`, n('PUTUS') && `${n('PUTUS')} putus`, n('MENYAMBUNG') && `${n('MENYAMBUNG')} menyambung`].filter(Boolean).join(', ');
  return (
    <div className="space-y-3 p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[13px] font-bold text-slate-900">Peringatan dini banjir</h3>
        <LabelData jenis="CONTOH" />
      </div>
      <div>
        <p className="text-[17px] font-extrabold leading-snug" style={{ color: bahaya ? WARNA_EWS.ALARM : '#0f172a' }}>
          {bahaya ? `${bahaya} alat di atas batas aman` : 'Tidak ada alarm banjir'}
        </p>
        <p className="text-[12px] leading-snug text-slate-600">
          {n('AMAN')} dari {ews.baris.length} alat aman{lain && `, ${lain}`}. Sensor, titik alat, dan batas aman masih simulasi.
        </p>
      </div>
      <ul className="space-y-1.5">
        {ews.baris.map((b) => {
          const tiket = tiketAktif.get(b.alat.id);
          return (
            <Alat
              key={b.alat.id}
              b={b}
              buka={pilih === b.alat.id}
              tiket={tiket}
              onBuka={() => onPilih(pilih === b.alat.id ? null : b.alat.id)}
              onSorot={() => onSorot(b.alat.rp.asset_id)}
              onTiket={() => onTiket(b)}
              onLihatTiket={() => tiket && onLihatTiket(tiket.id)}
              onAtur={ews.atur}
            />
          );
        })}
      </ul>
    </div>
  );
}
