// Langkah 3: seberapa parah. Operator menanyakan beberapa hal sederhana; tingkat bahaya dihitung
// langsung dari jawaban. Rekomendasi bantuan BARU dicari setelah tingkat ini jelas.

import { useState } from 'react';
import type { Skala } from '../../config/kebutuhan';
import type { PanggilanContoh } from '../../lib/panggilan';
import { AMBANG_TRIASE, KELOMPOK, type HasilTriase, type KelompokJenis } from '../../lib/triase';
import Ikon from '../Ikon';
import { ARTI_SKALA, ChipSkala, KATA_SKALA_AWAM, LabelData, LATAR_SKALA, Tanya, TandaDengar, WARNA_SKALA } from './umum';

const SKALA: Skala[] = ['RINGAN', 'SEDANG', 'BESAR'];

export function MeterBahaya({ t, skala }: { t: HasilTriase; skala: Skala }) {
  // 0..14 poin dipetakan ke tiga ruas: ringan 0–4, sedang 4–8, besar 8–14
  const MAKS = 14;
  const lebar = [AMBANG_TRIASE.SEDANG / MAKS, (AMBANG_TRIASE.BESAR - AMBANG_TRIASE.SEDANG) / MAKS, (MAKS - AMBANG_TRIASE.BESAR) / MAKS];
  const awalRuas = [0, lebar[0], lebar[0] + lebar[1]];
  const i = SKALA.indexOf(skala);
  // jarum tidak boleh berada di bawah ruas tingkat yang berlaku (tingkat bisa naik karena nyawa terancam)
  const posisi = Math.min(0.97, Math.max(Math.max(0, t.poin) / MAKS, awalRuas[i] + 0.04));
  const selesai = !t.berikutnya;
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="text-[13px] font-semibold text-slate-600">{selesai ? 'Tingkat bahaya' : 'Tingkat bahaya sementara'}</div>
        <div className="flex items-center gap-1.5">
          {t.nyawa && (
            <span className="denyut-lembut inline-flex items-center gap-1 rounded-full bg-red-600 px-2 py-0.5 text-[12px] font-bold text-white">
              <Ikon nama="awas" ukuran={12} tebal={2.6} /> Nyawa terancam
            </span>
          )}
          <span className="text-[20px] font-extrabold leading-none transition-colors" style={{ color: WARNA_SKALA[skala] }}>
            {KATA_SKALA_AWAM[skala]}
          </span>
        </div>
      </div>
      <div className="relative">
        <div className="flex h-3 overflow-hidden rounded-full">
          {SKALA.map((s, k) => (
            <div key={s} style={{ width: `${lebar[k] * 100}%`, background: k <= i ? WARNA_SKALA[s] : LATAR_SKALA[s] }} className="transition-colors duration-500" />
          ))}
        </div>
        <div className="absolute -top-1 h-5 w-5 -translate-x-1/2 rounded-full border-[3px] border-white shadow-md transition-all duration-500" style={{ left: `${posisi * 100}%`, background: WARNA_SKALA[skala] }} />
      </div>
      <div className="mt-1.5 flex text-[11px] font-semibold text-slate-400">
        {SKALA.map((s, k) => (
          <div key={s} style={{ width: `${lebar[k] * 100}%` }} className="text-center">
            {KATA_SKALA_AWAM[s]}
          </div>
        ))}
      </div>
      <div className="mt-1 text-[12px] text-slate-500">
        Terjawab {t.terjawab} dari {t.total} pertanyaan
        {t.alasan.length > 0 && <> · karena {t.alasan.slice(0, 2).join(', ')}</>}
      </div>
    </div>
  );
}

export default function LangkahTingkat({
  sim,
  kelompok,
  jawaban,
  triase,
  ubah,
  uraian,
  onUraian,
  onJawab,
  onHapus,
  onUbah,
  onLanjut,
}: {
  sim: PanggilanContoh | null;
  kelompok: KelompokJenis;
  jawaban: Record<string, string>;
  triase: HasilTriase;
  ubah: { skala: Skala; alasan: string } | null;
  /** isian "Kejadian" di open ticket */
  uraian: string;
  onUraian: (x: string) => void;
  onJawab: (q: string, p: string) => void;
  onHapus: (q: string) => void;
  onUbah: (u: { skala: Skala; alasan: string } | null) => void;
  onLanjut: () => void;
}) {
  const info = KELOMPOK[kelompok];
  const [lewati, setLewati] = useState(false);
  const [bukaUbah, setBukaUbah] = useState(!!ubah);
  const q = lewati ? null : triase.berikutnya;
  const skala = ubah?.skala ?? triase.skala;
  const butuhAlasan = !!ubah && ubah.skala !== triase.skala && ubah.alasan.trim().length < 4;

  return (
    <div className="space-y-3.5">
      <div className="sticky top-0 z-10 -mx-1 bg-[#F3F5F8]/95 px-1 pb-1 pt-0.5 backdrop-blur">
        <MeterBahaya t={triase} skala={skala} />
      </div>

      {/* pertanyaan yang sudah dijawab */}
      {triase.terjawab > 0 && (
        <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
          {info.pertanyaan
            .filter((x) => jawaban[x.id])
            .map((x) => {
              const p = x.pilihan.find((o) => o.id === jawaban[x.id])!;
              return (
                <div key={x.id} className="flex items-center gap-2.5 px-3.5 py-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                    <Ikon nama="centang" ukuran={12} tebal={3} />
                  </span>
                  <span className="min-w-0 flex-1 text-[13px] text-slate-500">{x.judul}</span>
                  <span className={`text-[14px] font-semibold ${p.nyawa ? 'text-red-600' : 'text-slate-900'}`}>{p.label}</span>
                  <button className="text-[12px] font-semibold text-blue-700 hover:underline" onClick={() => (setLewati(false), onHapus(x.id))}>
                    ubah
                  </button>
                </div>
              );
            })}
        </div>
      )}

      {/* pertanyaan berikutnya */}
      {q && (
        <div key={q.id} className="muncul rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 text-[12px] font-bold uppercase tracking-wide text-slate-400">
            Pertanyaan {triase.terjawab + 1} dari {triase.total}
          </div>
          <Tanya kunci={q.id} ucap={q.ucap} jawab={sim ? sim.ucapan.jawaban[q.id] : null}>
            <div className="grid grid-cols-2 gap-2 pt-1">
              {q.pilihan.map((p) => (
                <button
                  key={p.id}
                  onClick={() => onJawab(q.id, p.id)}
                  className={`relative rounded-xl border-2 px-3.5 py-3 text-left text-[15px] font-semibold leading-snug transition hover:-translate-y-0.5 hover:shadow ${p.nyawa ? 'border-red-200 bg-red-50/60 text-red-800 hover:border-red-400' : 'border-slate-200 bg-white text-slate-800 hover:border-blue-400'}`}
                >
                  {sim?.jawaban[q.id] === p.id && <TandaDengar />}
                  {p.label}
                </button>
              ))}
            </div>
          </Tanya>
          {triase.cukup && (
            <button className="mt-3 text-[13px] font-semibold text-slate-500 hover:text-blue-700 hover:underline" onClick={() => setLewati(true)}>
              Keadaan sudah jelas? Lewati pertanyaan sisanya →
            </button>
          )}
        </div>
      )}

      {/* hasil */}
      {!q && (
        <div className="muncul rounded-2xl border-2 p-4" style={{ borderColor: WARNA_SKALA[skala], background: LATAR_SKALA[skala] + '66' }}>
          <div className="flex items-center gap-2">
            <span className="text-[13px] font-semibold text-slate-600">Kesimpulan tingkat bahaya:</span>
            <ChipSkala skala={skala} besar />
            <LabelData jenis="ASUMSI" />
          </div>
          <p className="mt-2 text-[15px] font-semibold text-slate-800">{ARTI_SKALA[skala]}</p>
          {triase.alasan.length === 0 && (
            <p className="mt-1.5 text-[14px] text-slate-600">Dari jawaban di atas tidak ada tanda bahaya.</p>
          )}
          {triase.alasan.length > 0 && (
            <ul className="mt-2 space-y-0.5 text-[14px] text-slate-700">
              {triase.alasan.slice(0, 4).map((a) => (
                <li key={a} className="flex gap-2">
                  <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: WARNA_SKALA[skala] }} />
                  {a.charAt(0).toUpperCase() + a.slice(1)}
                </li>
              ))}
            </ul>
          )}
          {ubah && ubah.skala !== triase.skala && (
            <div className="mt-2 text-[13px] text-slate-600">
              Hitungan sistem: <b>{KATA_SKALA_AWAM[triase.skala]}</b>, diubah operator.
            </div>
          )}

          {!bukaUbah ? (
            <button className="mt-3 text-[13px] font-semibold text-slate-600 underline-offset-2 hover:text-blue-700 hover:underline" onClick={() => setBukaUbah(true)}>
              Menurut Anda tidak sesuai? Ubah tingkat
            </button>
          ) : (
            <div className="mt-3 rounded-xl bg-white p-3">
              <div className="mb-2 text-[13px] font-semibold text-slate-600">Tingkat menurut operator</div>
              <div className="flex gap-2">
                {SKALA.map((s) => (
                  <button
                    key={s}
                    onClick={() => onUbah(s === triase.skala ? null : { skala: s, alasan: ubah?.alasan ?? '' })}
                    className="flex-1 rounded-xl border-2 py-2 text-[14px] font-bold transition"
                    style={skala === s ? { borderColor: WARNA_SKALA[s], background: LATAR_SKALA[s], color: WARNA_SKALA[s] } : { borderColor: '#E2E8F0', color: '#475569' }}
                  >
                    {KATA_SKALA_AWAM[s]}
                  </button>
                ))}
              </div>
              {ubah && ubah.skala !== triase.skala && (
                <input
                  className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-[14px] outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                  placeholder="Alasan singkat (wajib), contoh: penelepon panik, terdengar banyak korban"
                  value={ubah.alasan}
                  onChange={(e) => onUbah({ skala: ubah.skala, alasan: e.target.value })}
                />
              )}
            </div>
          )}
        </div>
      )}

      {!q && (
        <label className="block rounded-2xl border border-slate-200 bg-white p-3.5">
          <span className="block text-[13px] font-semibold text-slate-900">Uraian kejadian di tiket</span>
          <span className="block text-[12px] text-slate-600">Dibaca semua dinas. Tambahkan nama korban atau keadaan khusus bila disebut penelepon.</span>
          <textarea
            className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-[15px] leading-snug outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
            rows={3}
            value={uraian}
            onChange={(e) => onUraian(e.target.value)}
          />
        </label>
      )}

      {!q && (
        <button className="tbl tbl-merah tbl-besar w-full" disabled={butuhAlasan} onClick={onLanjut}>
          <Ikon nama="cari" ukuran={18} />
          Cari bantuan terdekat
        </button>
      )}
    </div>
  );
}
