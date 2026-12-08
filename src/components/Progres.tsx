// Progres penanganan satu kejadian: versi ringkas (titik-titik) dan versi rinci (kronologi langkah demi langkah).

import { useEffect, useRef, useState } from 'react';
import { infoJenis, langkahJenis, langkahUtama } from '../config/jenis';
import { NAMA_PD } from '../config/params';
import { kataKanal } from '../config/peran';
import { asetPerId } from '../data';
import type { RingkasKejadian } from '../hooks/useData';
import { WARNA_NADA, batasTahap, daftarPD, nadaKejadian, tahap, tahapTercapai } from '../lib/kalimat';
import { langkahDitunggu } from '../lib/sla';
import { formatMenit, jamWIB, menitAntara } from '../lib/waktu';
import Ikon from './Ikon';

/** Titik-titik tersambung garis; garis terisi bergerak saat tahap bertambah. */
export function ProgresRingkas({ r }: { r: RingkasKejadian }) {
  const utama = langkahUtama(r.k.jenis);
  const capai = tahapTercapai(r);
  const nada = nadaKejadian(r);
  const warna = WARNA_NADA[nada];
  const persen = (capai / (utama.length - 1)) * 100;
  return (
    <div className="relative mt-2 h-3">
      <div className="absolute inset-x-1 top-1/2 h-[3px] -translate-y-1/2 rounded bg-g1" />
      <div className="batang-isi absolute left-1 top-1/2 h-[3px] -translate-y-1/2 rounded" style={{ width: `calc(${persen}% - ${persen / 50}px)`, background: warna }} />
      <div className="absolute inset-0 flex items-center justify-between">
        {utama.map((l, i) => {
          const sudah = i <= capai;
          const sekarang = i === capai + 1 && r.k.status !== 'SELESAI';
          return (
            <span
              key={l}
              title={tahap(l, r.k.jenis).label}
              className={`relative h-3 w-3 rounded-full border-2 transition-colors duration-500 ${sekarang ? 'titik-denyut !h-3 !w-3' : ''}`}
              style={{ borderColor: sudah || sekarang ? warna : '#d4d4d4', background: sudah ? warna : '#fff', color: warna }}
            />
          );
        })}
      </div>
    </div>
  );
}

/** Kronologi lengkap: langkah wajib + opsional yang tercatat, siapa yang mencatat, dan lewat jalur apa. */
export function Kronologi({ r, sekarang }: { r: RingkasKejadian; sekarang: number }) {
  const jenis = r.k.jenis;
  const tunggu = langkahDitunggu(r.langkah, jenis);
  const nada = nadaKejadian(r);
  const tLapor = Date.parse(r.k.waktu_lapor);
  const utama = langkahUtama(jenis);
  const info = infoJenis(jenis);

  // Langkah yang masuk setelah panel dibuka diberi sorotan.
  const [kenal] = useState(() => new Set(r.langkah.map((s) => s.id)));

  // Gulir otomatis ke langkah yang sedang ditunggu setiap ada langkah baru.
  const sorotRef = useRef<HTMLLIElement | null>(null);
  useEffect(() => {
    sorotRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [r.langkah.length]);

  const baris = langkahJenis(jenis)
    .map((l) => ({ l, ada: r.langkah.filter((s) => s.langkah === l).sort((a, b) => Date.parse(a.waktu) - Date.parse(b.waktu))[0] }))
    .filter(({ l, ada }) => ada || utama.includes(l));

  return (
    <ol className="relative">
      {baris.map(({ l, ada }, i) => {
        const terakhir = i === baris.length - 1;
        const ditunggu = !ada && tunggu?.langkah === l && r.k.status !== 'SELESAI';
        const warna = ada ? '#111' : ditunggu ? WARNA_NADA[nada] : '#c4c4c4';
        const baru = ada && !kenal.has(ada.id);
        const batas = batasTahap(l, jenis);
        const menitBerjalan = (sekarang - tLapor) / 60000;
        const t = tahap(l, jenis);
        // Tanpa GPS: "dalam perjalanan" disimpulkan dari status BERANGKAT tanpa TIBA.
        const perjalanan = ditunggu && l === 'TIBA' && r.langkah.some((s) => s.langkah === 'BERANGKAT');
        return (
          <li
            key={l}
            ref={ditunggu || (r.k.status === 'SELESAI' && terakhir) ? sorotRef : undefined}
            className={`relative flex gap-3 pb-4 ${baru ? 'anim-geser' : ''}`}
          >
            {!terakhir && (
              <span className="absolute left-[15px] top-8 h-[calc(100%-26px)] w-[2px] rounded transition-colors duration-700" style={{ background: ada ? '#111' : '#e4e4e4' }} />
            )}
            <span
              className={`relative z-[1] flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 transition-all duration-500 ${ditunggu ? 'anim-kedip' : ''} ${baru ? 'anim-letup' : ''}`}
              style={{ borderColor: warna, background: ada ? '#111' : '#fff', color: ada ? '#fff' : warna }}
            >
              <Ikon nama={perjalanan ? 'truk' : t.ikon} ukuran={15} />
            </span>
            <div className={`min-w-0 flex-1 rounded-md px-2 py-0.5 ${baru ? 'anim-sorot' : ''}`}>
              <div className="flex items-baseline justify-between gap-2">
                <span className={`text-[14px] font-semibold ${ada ? 'text-ink' : ditunggu ? '' : 'text-g3'}`} style={ditunggu ? { color: warna } : undefined}>
                  {t.label}
                  {!ada && info.opsional.includes(l) && <span className="ml-1 text-[11px] font-normal text-muted">(bila perlu)</span>}
                </span>
                {ada && <span className="tabular text-[12px] text-muted">{jamWIB(ada.waktu)}</span>}
              </div>
              {ada ? (
                <div className="mt-0.5 space-y-0.5 text-[12px] text-muted">
                  <div>
                    <span className="font-semibold text-ink">{NAMA_PD[ada.pd]}</span> · {ada.petugas}
                    {ada.asset_id && asetPerId.get(ada.asset_id) && ` · ${asetPerId.get(ada.asset_id)!.nama}`}
                    {l !== 'LAPOR' && <span className="tabular"> · +{formatMenit(menitAntara(r.k.waktu_lapor, ada.waktu))} sejak lapor</span>}
                  </div>
                  <JalurMasuk kanal={ada.kanal} pd={ada.pd} />
                  {ada.catatan && l === 'BANTUAN' && <div className="italic">{ada.catatan}</div>}
                </div>
              ) : ditunggu ? (
                <div className="mt-0.5 text-[12px]" style={{ color: warna }}>
                  {perjalanan ? <span className="font-semibold">Unit dalam perjalanan</span> : <>Menunggu {daftarPD(tunggu!.pd)}</>}
                  {batas !== undefined && (
                    <span className="tabular">
                      {' · '}
                      {menitBerjalan > batas ? `lewat batas ${formatMenit(menitBerjalan - batas)}` : `batas ${formatMenit(batas)}, sisa ${formatMenit(batas - menitBerjalan)}`}
                    </span>
                  )}
                  {perjalanan && <div className="text-[11px] text-muted">Status dari aplikasi unit, bukan pelacakan GPS.</div>}
                </div>
              ) : (
                <div className="mt-0.5 text-[12px] text-g3">Belum</div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Lencana kecil: catatan ini masuk otomatis dari sistem PD, atau diketuk manual. */
export function JalurMasuk({ kanal, pd }: { kanal: Parameters<typeof kataKanal>[0]; pd: Parameters<typeof kataKanal>[1] }) {
  const k = kataKanal(kanal, pd);
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-1.5 py-[1px] text-[11px] font-medium ${
        k.otomatis ? 'bg-[#e8f4ec] text-[#1F6B3E]' : 'bg-g1 text-g5'
      }`}
    >
      <Ikon nama={k.otomatis ? 'otomatis' : 'hp'} ukuran={11} tebal={2.4} />
      {k.teks}
    </span>
  );
}
