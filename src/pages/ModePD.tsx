import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Toasts } from '../components/Layout';
import { namaLangkah } from '../components/Linimasa';
import { ChipSLA, LencanaLabel } from '../components/ui';
import { NAMA_PD, PARAMS } from '../config/params';
import { ASET } from '../data';
import { urutAktif, useRingkasanKejadian, useSekarang } from '../hooks/useData';
import { asetTerdekat, formatJarak } from '../lib/geo';
import { langkahBerikutnyaPD } from '../lib/sla';
import { formatUmur, isoWIB, jamDetikWIB } from '../lib/waktu';
import { useJejak, useToast } from '../store/useJejak';
import type { KodePD } from '../types';

const KODE: Record<string, KodePD> = { dpkp: 'DPKP', dsdabm: 'DSDABM', dinsos: 'DINSOS' };
const PETUGAS_BAWAAN: Partial<Record<KodePD, string>> = { DPKP: 'Regu 3', DSDABM: 'Petugas rumah pompa', DINSOS: 'Tim Dinsos' };

export default function ModePD() {
  const { kode = '' } = useParams();
  const pd = KODE[kode.toLowerCase()];
  const sekarang = useSekarang(1000);
  const ringkasan = useRingkasanKejadian(sekarang);
  const catatLangkah = useJejak((s) => s.catatLangkah);
  const tampilkan = useToast((s) => s.tampilkan);
  const [petugas, setPetugas] = useState(() => (pd ? PETUGAS_BAWAAN[pd] ?? '' : ''));

  const asetPD = useMemo(
    () => ASET.filter((a) => a.pd_pemilik === pd && (a.jenis === 'ARMADA' || a.jenis === 'RUMAH_POMPA')),
    [pd],
  );

  // Semua kejadian belum selesai (Dinsos tidak punya aset, jadi tidak disaring per aset).
  // Urutan: yang masih menunggu tindakan PD ini dulu, lalu yang terbaru; jarak ke aset PD ditampilkan.
  const daftar = useMemo(() => {
    if (!pd) return [];
    return urutAktif(ringkasan)
      .map((r) => ({
        r,
        perlu: langkahBerikutnyaPD(r.langkah, pd) !== null,
        dekat: asetPD.length ? (asetTerdekat(r.k, asetPD, ['ARMADA', 'RUMAH_POMPA'], { maks: 1 })[0] ?? null) : null,
      }))
      .sort((a, b) => Number(b.perlu) - Number(a.perlu) || Date.parse(b.r.k.waktu_lapor) - Date.parse(a.r.k.waktu_lapor));
  }, [ringkasan, asetPD, pd]);

  if (!pd) {
    return (
      <div className="p-6">
        Kode PD tidak dikenal. Pilih:{' '}
        {Object.keys(KODE).map((k) => (
          <Link key={k} to={`/pd/${k}`} className="mr-2 underline">
            {k}
          </Link>
        ))}
      </div>
    );
  }

  const urutanPD = PARAMS.MODE_PD_LANGKAH[pd] ?? [];

  function ketuk(eventId: string, lat: number, lng: number, langkah: NonNullable<ReturnType<typeof langkahBerikutnyaPD>>) {
    const aset = langkah === 'SURUT' || langkah === 'BANTUAN' ? undefined : asetTerdekat({ lat, lng }, asetPD, ['ARMADA', 'RUMAH_POMPA'], { maks: 1 })[0]?.aset;
    catatLangkah({
      event_id: eventId,
      langkah,
      pd,
      waktu: isoWIB(Date.now()),
      petugas: petugas.trim() || `Petugas ${NAMA_PD[pd]}`,
      asset_id: aset?.asset_id,
      catatan: 'Dicatat dari Mode PD',
      kanal: 'FORMULIR',
    });
    tampilkan(`Tercatat di Buku Jejak: ${namaLangkah(langkah)} · ${eventId.slice(-4)}`);
  }

  return (
    <div className="min-h-screen bg-paper">
      <header className="sticky top-0 z-10 bg-ink px-4 py-3 text-white">
        <div className="mx-auto flex max-w-[390px] items-center justify-between">
          <div>
            <div className="text-[18px] font-extrabold tracking-wide">JEJAK · Mode PD</div>
            <div className="text-[13px] text-white/75">{NAMA_PD[pd]} · {jamDetikWIB(sekarang)} WIB</div>
          </div>
          <div className="flex gap-1 text-[12px]">
            {Object.entries(KODE).map(([k, v]) => (
              <Link key={k} to={`/pd/${k}`} className={`rounded px-2 py-1 ${v === pd ? 'bg-white font-bold text-ink' : 'border border-white/40'}`}>
                {NAMA_PD[v]}
              </Link>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[390px] space-y-3 p-3">
        <label className="block">
          <span className="label-isian">Nama petugas / regu</span>
          <input className="isian !py-2.5 text-[16px]" value={petugas} onChange={(e) => setPetugas(e.target.value)} />
        </label>
        <div className="flex items-center justify-between">
          <span className="text-[13px] text-muted">{daftar.length} kejadian aktif</span>
          <LencanaLabel label="CONTOH" />
        </div>

        {daftar.map(({ r, dekat }) => {
          const berikut = langkahBerikutnyaPD(r.langkah, pd);
          const kritis = r.ringkas.status === 'MERAH';
          return (
            <article key={r.k.event_id} className={`rounded-xl bg-card p-4 ${kritis ? 'border-2 border-accent' : 'border border-line'}`}>
              <div className="tabular whitespace-nowrap text-[19px] font-extrabold leading-tight">{r.k.event_id}</div>
              <div className="mt-0.5 flex items-center justify-between gap-2">
                <span className="min-w-0 truncate text-[14px]">
                  {r.kelurahan}, {r.kecamatan}
                </span>
                <ChipSLA status={r.ringkas.status} label={r.ringkas.kritis?.label} />
              </div>
              <div className="mt-1 text-[13px] text-muted">
                Umur <span className="tabular font-semibold text-ink">{formatUmur(sekarang - Date.parse(r.k.waktu_lapor))}</span>
                {dekat && ` · ${formatJarak(dekat.jarak_m)} dari ${dekat.aset.nama}`}
              </div>
              <div className="mt-1 text-[12px] text-muted">
                Terakhir: {r.terakhir ? `${namaLangkah(r.terakhir.langkah)} · ${NAMA_PD[r.terakhir.pd]}` : '—'}
              </div>
              <div className="mt-3">
                {berikut ? (
                  <button
                    className={`h-14 w-full rounded-lg text-[18px] font-bold text-white active:scale-[0.99] ${kritis ? 'bg-accent' : 'bg-ink'}`}
                    onClick={() => ketuk(r.k.event_id, r.k.lat, r.k.lng, berikut)}
                  >
                    {namaLangkah(berikut).toUpperCase()}
                  </button>
                ) : (
                  <div className="rounded-lg bg-g1 py-3 text-center text-[14px] font-semibold text-muted">Semua langkah {NAMA_PD[pd]} tercatat ✓</div>
                )}
              </div>
              <div className="mt-2 flex gap-1.5 text-[12px]">
                {urutanPD.map((l) => {
                  const ada = r.langkah.some((s) => s.pd === pd && s.langkah === l);
                  return (
                    <span key={l} className={`rounded px-1.5 ${ada ? 'bg-ink text-white' : 'border border-line text-muted'}`}>
                      {ada ? '✓ ' : ''}
                      {namaLangkah(l)}
                    </span>
                  );
                })}
              </div>
            </article>
          );
        })}

        <p className="px-1 pb-6 pt-2 text-center text-[12px] text-muted">
          Dalam penerapan, langkah ini masuk otomatis lewat webhook dari aplikasi PD.
        </p>
      </main>
      <Toasts />
    </div>
  );
}
