// Tab "Prediksi": siaga cuaca dari prakiraan BMKG × peta risiko BPBD, usulan penempatan posko,
// muka air rumah pompa (contoh), dan daftar kesiapan di sepanjang patahan aktif.

import { useState } from 'react';
import { pad2 } from '../../hooks/useSekarang';
import type { Prediksi, SumberPilih } from '../../hooks/usePrediksi';
import { ATRIBUSI_BMKG, SKENARIO_CUACA, type JenisSkenario } from '../../lib/cuaca';
import { INFO_FASILITAS, type JenisFasilitas } from '../../lib/fasilitas';
import { formatJarak } from '../../lib/geo';
import { bebanPanggilan, PARAMS_PATAHAN, semuaZonaPatahan, slotMulai, type ZonaPatahan } from '../../lib/prediksi';
import { KATA_TINGKAT, PARAMS_SIAGA, URUT_TINGKAT, WARNA_TINGKAT, type StatusKelurahan } from '../../lib/siaga';
import Ikon from '../Ikon';
import { LabelData, namaPosko } from './umum';

const koma = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');
export const tanggalJam = (ms: number) => {
  const d = new Date(ms);
  return `${d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' })}, ${pad2(new Date(ms + 7 * 3600_000).getUTCHours())}.00`;
};

/** Sebab utama status satu kelurahan, dalam kata sehari-hari. */
export function sebab(s: StatusKelurahan): string {
  const d: string[] = [];
  // sebut angka yang memang menentukan statusnya: hujan sesaat atau hujan yang menumpuk seharian
  const menumpuk = s.hujan24 / PARAMS_SIAGA.HUJAN_24J_PENUH > s.hujan3 / PARAMS_SIAGA.HUJAN_3J_PENUH;
  if (s.skorBanjir >= s.skorAngin || s.banjir !== 'NORMAL') d.push(`hujan ${menumpuk ? `${koma(s.hujan24)} mm dalam 24 jam` : `${koma(s.hujan3)} mm per 3 jam`}${s.risikoBanjir > 0.45 ? ', daerah rawan banjir' : ''}`);
  if (s.angin_status !== 'NORMAL') d.push(`angin ${Math.round(s.angin)} km/jam`);
  return d.join(', ');
}

function Zona({ z, onSorot }: { z: ZonaPatahan; onSorot: (id: string) => void }) {
  const [buka, setBuka] = useState(false);
  const n = (j: JenisFasilitas) => z.sarana.filter((s) => s.jenis === j).length;
  return (
    <li className="rounded-xl bg-white ring-1 ring-slate-200">
      <button onClick={() => setBuka((x) => !x)} aria-expanded={buka} className="flex w-full items-start gap-2.5 px-3 py-2.5 text-left">
        <span className="mt-2 h-0 w-6 shrink-0 border-t-[3px] border-dashed border-[#7C2D12]" />
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-bold leading-tight text-slate-900">
            {z.patahan.nama}, segmen {z.patahan.segmen}
          </span>
          <span className="block text-[12px] text-slate-600">
            Panjang {koma(z.patahan.panjang_m / 1000)} km, kekuatan maksimum M{koma(z.patahan.mmax)}
          </span>
          <span className="block text-[12px] text-slate-600">
            {z.kelurahan.length} kelurahan dan {z.sarana.length} sarana penting dalam jarak {PARAMS_PATAHAN.ZONA_M / 1000} km
          </span>
        </span>
        <Ikon nama={buka ? 'bawah' : 'kanan'} ukuran={16} className="mt-0.5 text-slate-500" />
      </button>
      {buka && (
        <div className="muncul border-t border-slate-200 px-3 py-2.5">
          <div className="text-[12px] font-semibold text-slate-700">Kelurahan yang didahulukan kesiapannya</div>
          <table className="mt-1 w-full text-[12px]">
            <thead>
              <tr className="text-left text-[11px] text-slate-500">
                <th className="font-medium">Kelurahan</th>
                <th className="text-right font-medium">Gempa</th>
                <th className="text-right font-medium" title="Tanah berubah seperti lumpur saat gempa">Tanah lunak</th>
                <th className="text-right font-medium">Jarak</th>
              </tr>
            </thead>
            <tbody>
              {z.kelurahan.slice(0, 5).map((k) => (
                <tr key={k.kode} className="border-t border-slate-100">
                  <td className="py-1 font-semibold text-slate-900">{k.nama}</td>
                  <td className="text-right tabular">{koma(k.gempa)}</td>
                  <td className="text-right tabular">{koma(k.likuefaksi)}</td>
                  <td className="text-right tabular">{formatJarak(k.jarak_m)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-2.5 text-[12px] font-semibold text-slate-700">
            Sarana di zona ini: {n('posko')} posko, {n('faskes')} RS/puskesmas 24 jam, {n('damkar')} damkar, {n('pompa')} rumah pompa
          </div>
          <ul className="mt-1">
            {z.sarana.slice(0, 6).map((s) => (
              <li key={s.id}>
                <button onClick={() => onSorot(s.id)} className="flex w-full items-center gap-2 rounded-md px-1 py-1 text-left text-[12px] hover:bg-slate-100">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: INFO_FASILITAS[s.jenis].warna }} />
                  <span className="min-w-0 flex-1 truncate text-slate-800">{s.nama}</span>
                  <span className="text-slate-500 tabular">{formatJarak(s.jarak_m)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </li>
  );
}

export default function PanelPrediksi({ p, jam, onSorot }: { p: Prediksi; jam: number; onSorot: (id: string) => void }) {
  const h = p.hitung;
  const latihan = p.sumber !== 'BMKG';
  const beban = bebanPanggilan();
  const jamDepan = (Math.floor(jam) + 1) % 24;
  const jumlah = Object.fromEntries(URUT_TINGKAT.map((t) => [t, h?.kelurahan.filter((k) => k.tingkat === t).length ?? 0]));
  const siaga = jumlah.SIAGA + jumlah.AWAS;
  const teratas = h ? [...h.kelurahan].filter((k) => k.tingkat !== 'NORMAL').sort((a, b) => Math.max(b.skorBanjir, b.skorAngin) - Math.max(a.skorBanjir, a.skorAngin)).slice(0, 5) : [];
  const waktu = p.prakiraan?.waktu ?? [];
  const iWaktu = p.waktu === null ? slotMulai(waktu, Date.now()) : waktu.indexOf(p.waktu);

  return (
    <div className="space-y-4 p-4">
      <section>
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[13px] font-bold text-slate-900">Siaga cuaca</h3>
          <LabelData jenis={latihan ? 'CONTOH' : 'ASUMSI'} />
        </div>
        <div className="mt-2 grid grid-cols-2 gap-1 rounded-xl bg-slate-200/70 p-1">
          {(
            [
              [false, 'Prakiraan BMKG'],
              [true, 'Mode latihan'],
            ] as const
          ).map(([l, t]) => (
            <button key={t} onClick={() => p.setSumber(l ? 'HUJAN_LEBAT' : 'BMKG')} className={`rounded-lg py-1.5 text-[13px] font-bold ${latihan === l ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>
              {t}
            </button>
          ))}
        </div>
        {latihan && (
          <select className="muncul mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-[13px] font-semibold" value={p.sumber} onChange={(e) => p.setSumber(e.target.value as SumberPilih)} aria-label="Pilih skenario latihan">
            {(Object.keys(SKENARIO_CUACA) as JenisSkenario[]).map((s) => (
              <option key={s} value={s}>
                {SKENARIO_CUACA[s].label}
              </option>
            ))}
          </select>
        )}

        {p.galat ? (
          <div className="mt-3 rounded-xl bg-amber-50 p-3 text-[13px] leading-snug text-amber-900 ring-1 ring-amber-200">
            {p.galat}
            <button className="tbl tbl-putih tbl-kecil mt-2" onClick={p.muat}>
              Coba lagi
            </button>
          </div>
        ) : !h ? (
          <div className="mt-3 text-[13px] text-slate-600">
            <span className="memuat-titik">
              Mengambil prakiraan BMKG, {p.kemajuan[0]} dari {p.kemajuan[1]} kecamatan
            </span>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200">
              <div className="h-full rounded-full bg-blue-700 transition-[width]" style={{ width: `${(p.kemajuan[0] / p.kemajuan[1]) * 100}%` }} />
            </div>
          </div>
        ) : (
          <>
            <p className="mt-3 text-[17px] font-extrabold leading-snug" style={{ color: jumlah.AWAS ? '#B91C1C' : siaga ? '#C2410C' : '#0f172a' }}>
              {siaga
                ? `${siaga} kelurahan perlu disiagakan`
                : jumlah.WASPADA
                  ? `${jumlah.WASPADA} kelurahan waspada, belum perlu siaga`
                  : 'Cuaca aman, tidak ada kelurahan siaga'}
            </p>
            <p className="text-[12px] text-slate-600">
              {p.waktu === null
                ? `Keadaan terburuk 24 jam ke depan${h.puncak.waktu_puncak && h.puncak.teratas.length ? `, puncaknya sekitar ${tanggalJam(h.puncak.waktu_puncak)}` : ''}. Hujan paling deras ${koma(h.puncak.hujan_maks)} mm per 3 jam, angin ${Math.round(h.puncak.angin_maks)} km/jam.`
                : `Keadaan pada ${tanggalJam(p.waktu)} WIB.`}
            </p>
            <div className="mt-2.5 grid grid-cols-4 gap-1.5">
              {URUT_TINGKAT.map((t) => (
                <div key={t} className="rounded-xl bg-white px-2 py-1.5 ring-1 ring-slate-200">
                  <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                    <span className="h-2 w-2 rounded-full" style={{ background: WARNA_TINGKAT[t] }} /> {KATA_TINGKAT[t]}
                  </div>
                  <div className="text-[18px] font-extrabold leading-tight text-slate-900 tabular">{jumlah[t]}</div>
                </div>
              ))}
            </div>

            <div className="mt-3">
              <input
                type="range"
                min={0}
                max={Math.max(0, waktu.length - 1)}
                value={iWaktu}
                onChange={(e) => p.setWaktu(waktu[Number(e.target.value)])}
                className="w-full accent-slate-900"
                aria-label="Geser waktu prakiraan, 3 hari ke depan"
              />
              <div className="flex items-center justify-between gap-2 text-[12px]">
                <span className="text-slate-600">{p.waktu === null ? 'Geser untuk melihat 3 hari ke depan' : tanggalJam(p.waktu)}</span>
                {p.waktu !== null && (
                  <button className="font-semibold text-blue-700 hover:underline" onClick={() => p.setWaktu(null)}>
                    Lihat yang terburuk
                  </button>
                )}
              </div>
            </div>

            {teratas.length > 0 && (
              <ul className="mt-2 divide-y divide-slate-200 rounded-xl bg-white px-3 ring-1 ring-slate-200">
                {teratas.map((k) => (
                  <li key={k.kode} className="flex items-start gap-2.5 py-2">
                    <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: WARNA_TINGKAT[k.tingkat] }} />
                    <span className="min-w-0 flex-1 text-[12px] leading-snug text-slate-600">
                      <b className="text-[13px] text-slate-900">{k.nama}</b>, {k.kecamatan}
                      <br />
                      {sebab(k)}
                    </span>
                    <span className="text-[12px] font-bold text-slate-800">{KATA_TINGKAT[k.tingkat]}</span>
                  </li>
                ))}
              </ul>
            )}

            {h.usulan.length > 0 && (
              <div className="mt-3">
                <div className="mb-1.5 text-[13px] font-bold text-slate-900">Siapkan posko lebih awal</div>
                <ul className="space-y-1.5">
                  {h.usulan.slice(0, 4).map((u) => (
                    <li key={u.posko.id}>
                      <button onClick={() => onSorot(u.posko.id)} className="w-full rounded-xl bg-white px-3 py-2 text-left ring-1 ring-slate-200 hover:ring-slate-400">
                        <span className="flex justify-between gap-2 text-[13px] font-bold text-slate-900">
                          {namaPosko(u.posko.nama)}
                          <span className="tabular">{u.personel} orang</span>
                        </span>
                        <span className="block text-[12px] leading-snug text-slate-600">
                          Untuk {u.kelurahan.slice(0, 3).map((k) => k.nama).join(', ')}
                          {u.kelurahan.length > 3 && ` dan ${u.kelurahan.length - 3} kelurahan lain`}.{' '}
                          {u.alat.map((a) => `${a.label} ${a.jumlah}`).join(', ')}
                          {u.personel_perlu > u.personel && `. Perlu tambahan ${u.personel_perlu - u.personel} orang`}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-3">
              <div className="mb-1 flex items-center justify-between text-[13px] font-bold text-slate-900">
                Muka air rumah pompa <LabelData jenis="CONTOH" />
              </div>
              <p className="mb-1.5 text-[12px] leading-snug text-slate-600">Data resmi belum punya sensor muka air. Angka ini perkiraan dari hujan, untuk peragaan.</p>
              <ul className="space-y-1">
                {h.pompa.slice(0, 3).map((x) => (
                  <li key={x.rp.asset_id}>
                    <button onClick={() => onSorot(x.rp.asset_id)} className="grid w-full grid-cols-[1fr_70px_40px] items-center gap-2 rounded-md px-1 py-1 text-left text-[12px] hover:bg-slate-100">
                      <span className="truncate text-slate-800">{x.rp.nama}</span>
                      <span className="h-1.5 overflow-hidden rounded-full bg-slate-200">
                        <span className="block h-full rounded-full bg-[#0369A1]" style={{ width: `${Math.min(100, x.muka)}%` }} />
                      </span>
                      <span className="text-right font-semibold tabular">{x.muka}%</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            <p className="mt-2 text-[11px] leading-snug text-slate-500">
              {latihan ? `Skenario latihan: ${SKENARIO_CUACA[p.sumber as JenisSkenario].ket}. Bukan prakiraan.` : `${ATRIBUSI_BMKG}. Tingkat siaga dihitung tim dari prakiraan dan peta risiko BPBD, bukan peringatan resmi BMKG.`}
              {p.prakiraan?.catatan && !latihan ? ` ${p.prakiraan.catatan.join(' ')}` : ''}
            </p>
          </>
        )}
      </section>

      <section className="border-t border-slate-200 pt-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[13px] font-bold text-slate-900">Kesiapan gempa di patahan aktif</h3>
          <LabelData jenis="FAKTA" />
        </div>
        <p className="mb-2 mt-1 text-[12px] leading-snug text-slate-600">Waktu gempa tidak bisa diramal. Yang bisa disiapkan: wilayah dan sarana di dekat garis patahan.</p>
        <ul className="space-y-1.5">
          {semuaZonaPatahan().map((z) => (
            <Zona key={z.patahan.id} z={z} onSorot={onSorot} />
          ))}
        </ul>
      </section>

      <section className="border-t border-slate-200 pt-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[13px] font-bold text-slate-900">Beban telepon 112</h3>
          <LabelData jenis="ASUMSI" />
        </div>
        <p className="mt-1 text-[13px] leading-snug text-slate-700">
          Pukul {pad2(jamDepan)}.00 diperkirakan <b className="text-slate-900">±{Math.round(beban[jamDepan])} panggilan</b> per jam. Grafik lengkap ada di tab Analitik.
        </p>
      </section>
    </div>
  );
}
