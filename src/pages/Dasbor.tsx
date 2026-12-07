import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Linimasa, { namaLangkah } from '../components/Linimasa';
import PetaH3, { type SelPeta } from '../components/PetaH3';
import { ChipSLA, ChipStatusKejadian, Kartu, Kosong, LencanaLabel } from '../components/ui';
import { NAMA_PD, PARAMS } from '../config/params';
import { ASET } from '../data';
import { urutAktif, useLangkahPerKejadian, useRingkasanKejadian, useSekarang, type RingkasKejadian } from '../hooks/useData';
import { frekuensiSel, medianDurasi, tingkatFrekuensi } from '../lib/dasbor';
import { formatMenit, formatUmur } from '../lib/waktu';
import { useJejak } from '../store/useJejak';
import type { LabelTampil } from '../types';

function KartuRingkas({ judul, nilai, sub, merah = false, label = 'CONTOH' }: { judul: string; nilai: string; sub: string; merah?: boolean; label?: LabelTampil }) {
  return (
    <section className={`rounded-lg bg-card px-4 py-3 ${merah ? 'border-2 border-accent' : 'border border-line'}`}>
      <div className="flex items-start justify-between gap-2">
        <span className="min-w-0 truncate text-[13px] text-muted">{judul}</span>
        <LencanaLabel label={label} />
      </div>
      <div className={`tabular text-[32px] font-bold leading-tight ${merah ? 'text-accent' : ''}`}>{nilai}</div>
      <div className="truncate text-[12px] text-muted" title={sub}>
        {sub}
      </div>
    </section>
  );
}

const ASET_PETA = ASET.filter((a) => a.jenis === 'POS_PANTAU' || a.jenis === 'RUMAH_POMPA');
const RUMAH_POMPA = ASET.filter((a) => a.jenis === 'RUMAH_POMPA');

export default function Dasbor() {
  const sekarang = useSekarang(1000);
  const ringkasan = useRingkasanKejadian(sekarang);
  const aktif = useMemo(() => urutAktif(ringkasan), [ringkasan]);
  const kejadian = useJejak((s) => s.kejadian);
  const datasets = useJejak((s) => s.datasets);
  const temuan = useJejak((s) => s.temuan);
  const per = useLangkahPerKejadian();
  const [pilih, setPilih] = useState<string | null>(null);
  const terpilih = aktif.find((r) => r.k.event_id === pilih) ?? aktif[0];

  const merah = aktif.filter((r) => r.ringkas.status === 'MERAH').length;
  const kuning = aktif.filter((r) => r.ringkas.status === 'KUNING').length;
  const menitKunci = Math.floor(sekarang / 60_000);
  const medTiba = useMemo(
    () => medianDurasi(kejadian, per, 'LAPOR', 'TIBA', menitKunci * 60_000, PARAMS.MEDIAN_JENDELA_HARI),
    [kejadian, per, menitKunci],
  );
  const medSurut = useMemo(
    () => medianDurasi(kejadian, per, 'LAPOR', 'SURUT', menitKunci * 60_000, PARAMS.MEDIAN_JENDELA_HARI),
    [kejadian, per, menitKunci],
  );
  const rpSiap = RUMAH_POMPA.filter((a) => a.status === 'SIAP').length;

  const sel: SelPeta[] = useMemo(() => {
    const frek = frekuensiSel(kejadian, menitKunci * 60_000, PARAMS.RIWAYAT_PETA_HARI);
    const maks = Math.max(0, ...frek.values());
    const perSelAktif = new Map<string, RingkasKejadian[]>();
    for (const r of aktif) perSelAktif.set(r.k.h3_cell, [...(perSelAktif.get(r.k.h3_cell) ?? []), r]);
    const riwayat: SelPeta[] = [...frek]
      .filter(([h]) => !perSelAktif.has(h))
      .map(([h3, n]) => ({
        h3,
        jenis: 'RIWAYAT',
        tingkat: tingkatFrekuensi(n, maks),
        judul: `${n} kejadian dalam ${PARAMS.RIWAYAT_PETA_HARI} hari`,
        popup: (
          <div>
            <b>Sel sering tergenang</b>
            <br />
            {n} kejadian dalam {PARAMS.RIWAYAT_PETA_HARI} hari terakhir
            <br />
            <span className="text-muted">sel {h3}</span>
          </div>
        ),
      }));
    const aktifSel: SelPeta[] = [...perSelAktif].map(([h3, daftar]) => ({
      h3,
      jenis: 'AKTIF',
      judul: daftar.map((r) => r.k.event_id).join(', '),
      popup: (
        <div className="space-y-2">
          {daftar.map((r) => (
            <div key={r.k.event_id}>
              <div className="font-bold">{r.k.event_id}</div>
              <div>
                {r.kelurahan}, {r.kecamatan}
              </div>
              <div className="my-1 flex flex-wrap gap-1">
                <ChipStatusKejadian status={r.k.status} />
                <ChipSLA status={r.ringkas.status} label={r.ringkas.kritis?.label} menit={r.ringkas.kritis?.durasi_menit} />
              </div>
              <Link to={`/jejak/${r.k.event_id}`} className="font-semibold text-accent underline">
                Buka Buku Jejak →
              </Link>
            </div>
          ))}
        </div>
      ),
    }));
    return [...riwayat, ...aktifSel];
  }, [kejadian, aktif, menitKunci]);

  // Satu baris per kejadian: ukuran SLA yang paling kritis.
  const peringatanSLA = aktif
    .filter((r) => r.peringatan.length > 0)
    .map((r) => r.peringatan[0])
    .sort((a, b) => (a.status === b.status ? b.menit - a.menit : a.status === 'MERAH' ? -1 : 1));
  const karantina = datasets.filter((d) => d.status === 'KARANTINA');

  return (
    <div className="flex h-[calc(100vh-96px)] min-h-[600px] flex-col gap-3">
      <div className="grid shrink-0 grid-cols-4 gap-3">
        <KartuRingkas judul="Kejadian aktif" nilai={String(aktif.length)} sub={`genangan · ${merah} merah · ${kuning} kuning`} merah={merah > 0} />
        <KartuRingkas
          judul="Lapor → tiba"
          nilai={formatMenit(medTiba.median)}
          sub={`median ${PARAMS.MEDIAN_JENDELA_HARI} hari · ${medTiba.n} kejadian`}
        />
        <KartuRingkas
          judul="Lapor → surut"
          nilai={formatMenit(medSurut.median)}
          sub={`median ${PARAMS.MEDIAN_JENDELA_HARI} hari · ${medSurut.n} kejadian`}
        />
        <KartuRingkas judul="Rumah pompa siap" nilai={`${rpSiap} / ${RUMAH_POMPA.length}`} sub="rumah pompa (lokasi OSM, status contoh)" />
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_380px] gap-3">
        <Kartu judul="Peta sel H3 · resolusi 9" isiClass="p-0">
          <PetaH3 sel={sel} aset={ASET_PETA} tinggi="100%" label="CONTOH" />
        </Kartu>

        <div className="flex min-h-0 flex-col gap-3">
          <Kartu judul={`Kejadian aktif (${aktif.length})`} label="CONTOH" className="max-h-[44%] shrink-0" isiClass="overflow-auto">
            {aktif.length === 0 ? (
              <Kosong>Tidak ada kejadian aktif.</Kosong>
            ) : (
              <ul>
                {aktif.map((r) => {
                  const gaya =
                    r.ringkas.status === 'MERAH'
                      ? 'border-accent bg-accent-soft'
                      : r.ringkas.status === 'KUNING'
                        ? 'border-warn bg-warn-soft'
                        : 'border-transparent';
                  const dipilih = terpilih?.k.event_id === r.k.event_id;
                  return (
                    <li key={r.k.event_id} className="border-b border-line last:border-b-0">
                      <button
                        onClick={() => setPilih(r.k.event_id)}
                        className={`block w-full border-l-4 px-3 py-1.5 text-left ${gaya} ${dipilih ? 'outline outline-1 -outline-offset-1 outline-ink' : ''}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="tabular font-semibold">{r.k.event_id}</span>
                          <span className="tabular text-[12px] text-muted">{formatUmur(sekarang - Date.parse(r.k.waktu_lapor))}</span>
                        </div>
                        <div className="mt-0.5 flex items-center justify-between gap-2 text-[12px]">
                          <span className="min-w-0 truncate text-muted">
                            {r.kelurahan}
                            {r.terakhir && ` · ${namaLangkah(r.terakhir.langkah)} · ${NAMA_PD[r.terakhir.pd]}`}
                          </span>
                          <ChipSLA status={r.ringkas.status} label={r.ringkas.kritis?.label} menit={r.ringkas.kritis?.durasi_menit} />
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Kartu>

          <Kartu
            judul={terpilih ? `Jejak ${terpilih.k.event_id}` : 'Linimasa'}
            aksi={
              terpilih && (
                <Link to={`/jejak/${terpilih.k.event_id}`} className="text-[12px] font-semibold text-accent">
                  Buka Buku Jejak →
                </Link>
              )
            }
            className="min-h-[130px] flex-1"
            isiClass="overflow-auto p-3"
          >
            {terpilih ? <Linimasa langkah={terpilih.langkah} sla={terpilih.sla} ringkas /> : <Kosong>Pilih kejadian.</Kosong>}
          </Kartu>

          <Kartu judul="Peringatan" className="max-h-[30%] shrink-0" isiClass="overflow-auto p-3">
            {peringatanSLA.length === 0 && karantina.length === 0 ? (
              <Kosong>Tidak ada peringatan.</Kosong>
            ) : (
              <ul className="space-y-2 text-[13px]">
                {peringatanSLA.map((p) => (
                  <li key={`${p.event_id}-${p.kode}`} className="flex items-start gap-2">
                    <span className={`mt-0.5 rounded px-1.5 text-[11px] font-bold leading-[18px] ${p.status === 'MERAH' ? 'bg-accent text-white' : 'bg-warn text-ink'}`}>
                      SLA
                    </span>
                    <Link to={`/jejak/${p.event_id}`} className="hover:underline">
                      {p.status === 'KUNING' && <span className="font-semibold">Mendekati batas · </span>}
                      {p.pesan}
                    </Link>
                  </li>
                ))}
                {karantina.map((d) => {
                  const utama = temuan.find((t) => t.dataset_id === d.id && t.status !== 'DIBANTAH' && t.tingkat === 'TINGGI');
                  return (
                    <li key={d.id} className="flex items-start gap-2">
                      <span className="mt-0.5 rounded bg-accent px-1.5 text-[11px] font-bold leading-[18px] text-white">MUTU</span>
                      <Link to="/mutu" className="hover:underline">
                        Dataset “{d.nama}” dikarantina (skor {d.skor.total})
                        {utama && `: ${utama.baris_terkait.length ? `${utama.baris_terkait.length} baris — ` : ''}${utama.pesan}`}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Kartu>
        </div>
      </div>
    </div>
  );
}
