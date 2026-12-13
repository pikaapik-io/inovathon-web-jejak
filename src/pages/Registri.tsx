import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChipPD, ChipStatusKejadian, Kartu, LencanaLabel } from '../components/ui';
import { KETERANGAN_PARAMETER, NAMA_PD, PARAMS, SEMUA_PD } from '../config/params';
import { ASET, asetPerId, infoKelurahan } from '../data';
import { ALAT, POSKO, RUMAH_POMPA, SUMBER_ALAT, SUMBER_POMPA } from '../data/bpbd';
import { LABEL_STOK, STOK_POSKO } from '../lib/sarana';
import { useLangkahPerKejadian } from '../hooks/useData';
import { isoWIB, tanggalJamWIB } from '../lib/waktu';
import { periksaWebhook } from '../lib/webhook';
import { NAMA_PERAN, useJejak, useToast } from '../store/useJejak';
import type { Aset, KodePD, Langkah, PadananID } from '../types';

type Tab = 'KEJADIAN' | 'LOKASI' | 'BPBD' | 'ASET' | 'PADANAN';
const TAB: [Tab, string][] = [
  ['KEJADIAN', 'Kejadian'],
  ['LOKASI', 'Lokasi'],
  ['BPBD', 'Aset BPBD'],
  ['ASET', 'Aset contoh'],
  ['PADANAN', 'Padanan ID'],
];

const CONTOH_PAYLOAD = `{
  "event_id": "SBY-20261208-0047",
  "pd": "DPKP",
  "id_internal": "DPKP-SDT-2026-1182",
  "langkah": "SEDOT",
  "waktu": "2026-12-08T16:42:00+07:00",
  "asset_id": "AST-DPKP-TRK02",
  "petugas": "Regu 3"
}`;

function formatNilai(v: unknown): string {
  if (typeof v === 'number' || typeof v === 'string') return String(v);
  return JSON.stringify(v).replace(/"/g, '').replace(/,/g, ', ').replace(/:/g, ': ');
}

export default function Registri() {
  const [tab, setTab] = useState<Tab>('PADANAN');
  const kejadian = useJejak((s) => s.kejadian);
  const padanan = useJejak((s) => s.padanan);
  const peran = useJejak((s) => s.peran);
  const tambahPadanan = useJejak((s) => s.tambahPadanan);
  const catatLangkah = useJejak((s) => s.catatLangkah);
  const tampilkan = useToast((s) => s.tampilkan);
  const per = useLangkahPerKejadian();

  const urutKejadian = useMemo(() => [...kejadian].sort((a, b) => Date.parse(b.waktu_lapor) - Date.parse(a.waktu_lapor)), [kejadian]);
  const terpetakan = new Set(padanan.map((p) => p.pd));

  // --- form padanan
  const [fPd, setFPd] = useState<KodePD>('DINSOS');
  const [fId, setFId] = useState('');
  const [fJenis, setFJenis] = useState<PadananID['jenis_kunci']>('EVENT');
  const [fKunci, setFKunci] = useState('');
  const pilihanKunci =
    fJenis === 'EVENT'
      ? urutKejadian.map((k) => ({ v: k.event_id, l: `${k.event_id} · ${k.status}` }))
      : fJenis === 'ASET'
        ? ASET.filter((a) => a.jenis !== 'POMPA').map((a) => ({ v: a.asset_id, l: `${a.asset_id} · ${a.nama}` }))
        : [...new Set(kejadian.map((k) => k.h3_cell))].map((h) => ({ v: h, l: h }));

  function simpanPadanan() {
    const kunci = fKunci || pilihanKunci[0]?.v;
    if (!kunci) return;
    const r = tambahPadanan({ pd: fPd, id_internal: fId, jenis_kunci: fJenis, kunci_bersama: kunci, dipetakan_oleh: NAMA_PERAN[peran], metode: 'MANUAL' });
    if ('galat' in r) tampilkan(r.galat, 'galat');
    else {
      tampilkan(`Padanan ${r.id_internal} → ${r.kunci_bersama} tersimpan`);
      setFId('');
    }
  }

  // --- simulator webhook
  const [payload, setPayload] = useState(() => {
    const target =
      kejadian.find((k) => k.status === 'AKTIF' && (per.get(k.event_id) ?? []).every((s) => s.langkah === 'LAPOR')) ??
      kejadian.find((k) => k.status === 'AKTIF');
    return JSON.stringify(
      {
        event_id: target?.event_id ?? 'SBY-20261208-0047',
        pd: 'DPKP',
        id_internal: 'DPKP-SDT-2026-1190',
        langkah: 'BERANGKAT',
        waktu: isoWIB(Date.now()),
        asset_id: 'AST-DPKP-TRK03',
        petugas: 'Regu 3',
      },
      null,
      2,
    );
  });

  function kirimWebhook() {
    let d: Record<string, string>;
    try {
      d = JSON.parse(payload);
    } catch {
      tampilkan('JSON tidak valid', 'galat');
      return;
    }
    const k = kejadian.find((x) => x.event_id === d.event_id);
    const pd = d.pd as KodePD;
    const langkah = d.langkah as Langkah;
    const waktu = d.waktu ? Date.parse(d.waktu) : Date.now();
    const galat = periksaWebhook(d, {
      eventId: (id) => kejadian.some((x) => x.event_id === id),
      asetId: (id) => asetPerId.has(id),
    });
    if (galat || !k) {
      tampilkan(`Webhook ditolak: ${galat}`, 'galat');
      return;
    }
    catatLangkah({
      event_id: k.event_id,
      langkah,
      pd,
      waktu: isoWIB(waktu),
      petugas: d.petugas || `Petugas ${NAMA_PD[pd]}`,
      asset_id: d.asset_id || undefined,
      catatan: d.id_internal ? `Webhook ${d.id_internal}` : 'Webhook',
      kanal: 'WEBHOOK',
    });
    let teksPadanan = '';
    if (d.id_internal && !padanan.some((p) => p.pd === pd && p.id_internal === d.id_internal)) {
      tambahPadanan({ pd, id_internal: d.id_internal, jenis_kunci: 'EVENT', kunci_bersama: k.event_id, dipetakan_oleh: `Webhook ${NAMA_PD[pd]}`, metode: 'OTOMATIS' });
      teksPadanan = `; padanan ${d.id_internal} dipetakan otomatis`;
    }
    tampilkan(`Webhook ${NAMA_PD[pd]} diterima: ${langkah} · ${k.event_id}${teksPadanan}`);
  }

  // --- data tab lokasi
  const lokasi = useMemo(() => {
    const batas = Date.now() - PARAMS.RIWAYAT_PETA_HARI * 86400_000;
    const peta = new Map<string, { h3: string; kode: string; total: number; baru: number; terakhir: string }>();
    for (const k of kejadian) {
      const x = peta.get(k.h3_cell) ?? { h3: k.h3_cell, kode: k.kelurahan_code, total: 0, baru: 0, terakhir: k.waktu_lapor };
      x.total += 1;
      if (Date.parse(k.waktu_lapor) >= batas) x.baru += 1;
      if (k.waktu_lapor > x.terakhir) x.terakhir = k.waktu_lapor;
      peta.set(k.h3_cell, x);
    }
    return [...peta.values()].sort((a, b) => b.total - a.total);
  }, [kejadian]);

  const rumahPompa = ASET.filter((a) => a.jenis === 'RUMAH_POMPA');
  const anak = (id: string) => ASET.filter((a) => a.induk_id === id);
  const warnaStatus = (a: Aset) => (a.status === 'SIAP' ? 'text-ink' : a.status === 'DIPAKAI' ? 'text-[#8a6200] font-semibold' : 'text-accent font-semibold');

  return (
    <div className="space-y-3">
      <Kartu
        judul={
          <div className="flex gap-1">
            {TAB.map(([t, l]) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`rounded-md px-3 py-1 text-[13px] ${tab === t ? 'bg-ink font-semibold text-white' : 'hover:bg-paper'}`}
              >
                {l}
              </button>
            ))}
          </div>
        }
        label="CONTOH"
        isiClass="max-h-[60vh] overflow-auto"
      >
        {tab === 'KEJADIAN' && (
          <table className="tabel">
            <thead>
              <tr>
                <th>event_id</th>
                <th>Status</th>
                <th>Kelurahan</th>
                <th>location_id (H3)</th>
                <th>Waktu lapor</th>
                <th>Laporan tergabung</th>
                <th>PD terlibat</th>
              </tr>
            </thead>
            <tbody>
              {urutKejadian.map((k) => (
                <tr key={k.event_id}>
                  <td>
                    <Link to={`/jejak/${k.event_id}`} className="tabular font-semibold underline decoration-line underline-offset-2">
                      {k.event_id}
                    </Link>
                  </td>
                  <td>
                    <ChipStatusKejadian status={k.status} />
                  </td>
                  <td>{infoKelurahan(k.kelurahan_code).kelurahan}</td>
                  <td className="tabular text-[12px]">{k.h3_cell}</td>
                  <td className="tabular">{tanggalJamWIB(k.waktu_lapor)}</td>
                  <td className="tabular text-[12px]">{k.laporan_ids.join(', ')}</td>
                  <td>
                    <div className="flex flex-wrap gap-1">
                      {[...new Set((per.get(k.event_id) ?? []).map((s) => s.pd))].map((pd) => (
                        <ChipPD key={pd} pd={pd} />
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'LOKASI' && (
          <table className="tabel">
            <thead>
              <tr>
                <th>location_id (sel H3 res. {PARAMS.H3_RES})</th>
                <th>Kelurahan</th>
                <th>Kode kelurahan</th>
                <th>Jumlah kejadian</th>
                <th>{PARAMS.RIWAYAT_PETA_HARI} hari terakhir</th>
                <th>Terakhir</th>
              </tr>
            </thead>
            <tbody>
              {lokasi.map((l) => (
                <tr key={l.h3}>
                  <td className="tabular">{l.h3}</td>
                  <td>{infoKelurahan(l.kode).kelurahan}</td>
                  <td className="tabular">{l.kode}</td>
                  <td className="tabular font-semibold">{l.total}</td>
                  <td className="tabular">{l.baru}</td>
                  <td className="tabular">{tanggalJamWIB(l.terakhir)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'BPBD' && <AsetBPBD />}

        {tab === 'ASET' && (
          <div className="grid grid-cols-3 gap-4">
            <div>
              <h3 className="mb-1 font-semibold">Rumah pompa → pompa ({rumahPompa.length})</h3>
              <p className="mb-2 text-[11px] text-muted">Lokasi dari OpenStreetMap (belum dicek); jumlah pompa dan status = CONTOH.</p>
              <ul className="space-y-1.5">
                {rumahPompa.map((rp) => (
                  <li key={rp.asset_id}>
                    <div className="flex justify-between gap-2">
                      <span>
                        <span className="tabular font-semibold">{rp.asset_id}</span> {rp.nama}
                      </span>
                      <span className={warnaStatus(rp)}>{rp.status}</span>
                    </div>
                    <ul className="ml-4 border-l border-line pl-2 text-[12px] text-muted">
                      {anak(rp.asset_id).map((p) => (
                        <li key={p.asset_id} className="flex justify-between">
                          <span className="tabular">{p.asset_id}</span>
                          <span className={warnaStatus(p)}>{p.status}</span>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="mb-1 font-semibold">Pos pantau ({ASET.filter((a) => a.jenis === 'POS_PANTAU').length})</h3>
              <p className="mb-2 text-[11px] text-muted">Posisi ilustrasi di pusat kelurahan, bukan lokasi pos BPBD sebenarnya.</p>
              <ul className="space-y-0.5 text-[13px]">
                {ASET.filter((a) => a.jenis === 'POS_PANTAU').map((a) => (
                  <li key={a.asset_id}>
                    <span className="tabular font-semibold">{a.asset_id}</span> {a.nama}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="mb-1 font-semibold">Armada ({ASET.filter((a) => a.jenis === 'ARMADA').length})</h3>
              <p className="mb-2 text-[11px] text-muted">DPKP di pos pemadam (OSM); unit BPBD di pusat kecamatan (ilustrasi).</p>
              <ul className="space-y-0.5 text-[13px]">
                {ASET.filter((a) => a.jenis === 'ARMADA').map((a) => (
                  <li key={a.asset_id} className="flex justify-between gap-2">
                    <span>
                      <span className="tabular font-semibold">{a.asset_id}</span> {a.nama}
                    </span>
                    <ChipPD pd={a.pd_pemilik} />
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {tab === 'PADANAN' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3 rounded-md bg-paper p-3">
              <span className="text-[18px] font-bold">
                PD terpetakan: <span className="tabular">{terpetakan.size}</span> dari {SEMUA_PD.length}
              </span>
              <div className="flex gap-1.5">
                {SEMUA_PD.map((pd) => (
                  <span
                    key={pd}
                    className={`rounded px-2 py-0.5 text-[12px] font-semibold ${terpetakan.has(pd) ? 'bg-ink text-white' : 'border border-dashed border-muted text-muted'}`}
                  >
                    {terpetakan.has(pd) ? '✓ ' : ''}
                    {NAMA_PD[pd]}
                  </span>
                ))}
              </div>
              <span className="text-[12px] text-muted">Aplikasi PD tidak diubah: hanya ID internalnya dipetakan ke kunci bersama.</span>
            </div>
            <table className="tabel">
              <thead>
                <tr>
                  <th>PD</th>
                  <th>ID internal PD</th>
                  <th>Jenis kunci</th>
                  <th>Kunci bersama</th>
                  <th>Dipetakan oleh</th>
                  <th>Waktu</th>
                  <th>Metode</th>
                </tr>
              </thead>
              <tbody>
                {padanan.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <ChipPD pd={p.pd} />
                    </td>
                    <td className="tabular font-semibold">{p.id_internal}</td>
                    <td>{p.jenis_kunci}</td>
                    <td className="tabular">
                      {p.jenis_kunci === 'EVENT' ? (
                        <Link className="underline decoration-line underline-offset-2" to={`/jejak/${p.kunci_bersama}`}>
                          {p.kunci_bersama}
                        </Link>
                      ) : (
                        p.kunci_bersama
                      )}
                    </td>
                    <td>{p.dipetakan_oleh}</td>
                    <td className="tabular">{tanggalJamWIB(p.waktu)}</td>
                    <td>{p.metode}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="grid grid-cols-[120px_minmax(0,1fr)_120px_minmax(0,1fr)_auto] items-end gap-2 border-t border-line pt-3">
              <label>
                <span className="label-isian">PD</span>
                <select className="isian" value={fPd} onChange={(e) => setFPd(e.target.value as KodePD)}>
                  {SEMUA_PD.map((p) => (
                    <option key={p} value={p}>
                      {NAMA_PD[p]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="label-isian">ID internal PD</span>
                <input className="isian" value={fId} onChange={(e) => setFId(e.target.value)} placeholder="mis. DINSOS-BTN-2026-0077" />
              </label>
              <label>
                <span className="label-isian">Jenis kunci</span>
                <select className="isian" value={fJenis} onChange={(e) => { setFJenis(e.target.value as PadananID['jenis_kunci']); setFKunci(''); }}>
                  <option value="EVENT">EVENT</option>
                  <option value="ASET">ASET</option>
                  <option value="LOKASI">LOKASI</option>
                </select>
              </label>
              <label>
                <span className="label-isian">Kunci bersama</span>
                <select className="isian" value={fKunci || pilihanKunci[0]?.v || ''} onChange={(e) => setFKunci(e.target.value)}>
                  {pilihanKunci.map((o) => (
                    <option key={o.v} value={o.v}>
                      {o.l}
                    </option>
                  ))}
                </select>
              </label>
              <button className="tombol" onClick={simpanPadanan} disabled={!fId.trim()}>
                Tambah padanan
              </button>
            </div>
          </div>
        )}
      </Kartu>

      <div className="grid grid-cols-2 gap-3">
        <Kartu judul="Contoh payload webhook dari aplikasi PD" label="CONTOH">
          <pre className="overflow-auto rounded-md bg-ink p-3 text-[12px] leading-relaxed text-white">{CONTOH_PAYLOAD}</pre>
          <p className="mt-2 text-[12px] text-muted">
            Aplikasi PD cukup mengirim event_id + ID internalnya. JEJAK mencatat langkah di Buku Jejak dan memetakan ID internal ke kunci bersama
            (federasi, bukan sentralisasi).
          </p>
        </Kartu>
        <Kartu judul="Simulasi kirim webhook" label="CONTOH">
          <textarea className="isian tabular !text-[12px]" rows={9} value={payload} onChange={(e) => setPayload(e.target.value)} spellCheck={false} />
          <div className="mt-2 flex items-center gap-2">
            <button className="tombol" onClick={kirimWebhook}>
              Kirim (simulasi)
            </button>
            <span className="text-[12px] text-muted">Tanpa jaringan: diproses di browser, sama seperti endpoint webhook.</span>
          </div>
        </Kartu>
      </div>

      <Kartu judul="Parameter (hanya baca)" label="ASUMSI" aksi={<span className="text-[12px] text-muted">src/config/params.ts</span>}>
        <table className="tabel text-[13px]">
          <thead>
            <tr>
              <th>Parameter</th>
              <th>Nilai</th>
              <th>Keterangan</th>
              <th>Asal</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(PARAMS).map(([kunci, nilai]) => {
              const ket = KETERANGAN_PARAMETER[kunci];
              return (
                <tr key={kunci}>
                  <td className="tabular font-semibold">{kunci}</td>
                  <td className="max-w-[420px] break-words tabular text-[12px]">{formatNilai(nilai)}</td>
                  <td>{ket?.ket ?? '—'}</td>
                  <td>
                    {ket && (
                      <span
                        className={`rounded px-1.5 text-[11px] font-semibold ${
                          ket.asal === 'BRIEF' ? 'bg-g1 text-ink' : ket.asal === 'DISESUAIKAN' ? 'bg-warn-soft text-[#7a5600]' : 'border border-ink text-ink'
                        }`}
                        title={ket.asal === 'DISESUAIKAN' ? 'Diubah dari brief agar sesuai proposal' : ket.asal === 'TAMBAHAN' ? 'Tidak ada di brief; ditambahkan tim' : 'Sesuai brief'}
                      >
                        {ket.asal}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-2 flex items-center gap-1 text-[12px] text-muted">
          Semua parameter berlabel <LencanaLabel label="ASUMSI" /> dan dapat diubah setelah validasi BPBD tanpa membongkar kode.
        </p>
      </Kartu>
    </div>
  );
}

/** Kunci aset dari berkas BPBD (FAKTA): dipakai Pusat Keputusan dan Siaga Prabencana. */
function AsetBPBD() {
  const [kat, setKat] = useState<string>('');
  const kategori = [...new Set(ALAT.map((a) => a.kategori))];
  const alat = ALAT.filter((a) => !kat || a.kategori === kat);
  return (
    <div className="space-y-3">
      <p className="text-[12.5px] leading-snug text-muted">
        Akar masalah 1: berkas BPBD belum punya kode aset. JEJAK memberi kode tetap (<b>PT-xx</b> posko, <b>RP-xxxx</b> rumah pompa,{' '}
        <b>ALT-xxx</b> peralatan) yang ikut di setiap keputusan: tiket yang dibuka menyebut posko dan alat dengan kode ini, sehingga OPD lain
        dan Buku Jejak merujuk benda yang sama.
      </p>
      <div className="grid grid-cols-[1fr_1fr_1.4fr] gap-4">
        <div>
          <h3 className="mb-1 flex items-center gap-2 font-semibold">
            Posko terpadu ({POSKO.length}) <LencanaLabel label="AKTUAL" />
          </h3>
          <p className="mb-2 text-[11px] text-muted">Lokasi Posko Terpadu Kedaruratan (shapefile BPBD). Personel = FAKTA; pembagian alat per posko = {LABEL_STOK === 'CONTOH' ? 'DATA CONTOH' : 'FAKTA'}.</p>
          <ul className="space-y-1 text-[13px]">
            {POSKO.map((p) => (
              <li key={p.id} className="flex justify-between gap-2">
                <span>
                  <span className="tabular font-semibold">{p.id}</span> {p.nama.replace('Posko Terpadu ', '')}
                </span>
                <span className="shrink-0 tabular text-muted">
                  {p.personel} org · {[...(STOK_POSKO.get(p.id)?.values() ?? [])].reduce((a, b) => a + b, 0)} alat
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="mb-1 flex items-center gap-2 font-semibold">
            Rumah pompa ({RUMAH_POMPA.length}) <LencanaLabel label="AKTUAL" />
          </h3>
          <p className="mb-2 text-[11px] text-muted">{SUMBER_POMPA}</p>
          <ul className="max-h-[48vh] space-y-0.5 overflow-auto text-[13px]">
            {RUMAH_POMPA.map((r) => (
              <li key={r.asset_id} className="flex justify-between gap-2">
                <span className="truncate">
                  <span className="tabular font-semibold">{r.asset_id}</span> {r.nama}
                </span>
                <span className="shrink-0 text-[11px] text-muted">{infoKelurahan(r.kelurahan_code).kelurahan}</span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="mb-1 flex items-center gap-2 font-semibold">
            Peralatan Darlog ({ALAT.length}) <LencanaLabel label="AKTUAL" />
          </h3>
          <p className="mb-2 text-[11px] text-muted">{SUMBER_ALAT}</p>
          <select className="isian mb-2 w-full text-[12.5px]" value={kat} onChange={(e) => setKat(e.target.value)}>
            <option value="">Semua kategori ({ALAT.length})</option>
            {kategori.map((k) => (
              <option key={k} value={k}>
                {k} ({ALAT.filter((a) => a.kategori === k).length})
              </option>
            ))}
          </select>
          <table className="tabel">
            <thead>
              <tr>
                <th>asset_id</th>
                <th>Nama</th>
                <th>Baik</th>
                <th>Rusak</th>
              </tr>
            </thead>
            <tbody>
              {alat.map((a) => (
                <tr key={a.id}>
                  <td className="tabular whitespace-nowrap">{a.id}</td>
                  <td>
                    {a.nama} {a.merk && a.merk !== '-' && <span className="text-[11px] text-muted">{a.merk}</span>}
                    {!/^\d+$/.test(a.jumlah_teks.trim()) && <span className="ml-1 text-[11px] text-accent">(jumlah tertulis "{a.jumlah_teks}")</span>}
                    {/\d/.test(a.kondisi_teks) && <span className="ml-1 text-[11px] text-accent">(kondisi tertulis "{a.kondisi_teks}")</span>}
                  </td>
                  <td className="tabular">{a.baik}</td>
                  <td className="tabular">{a.rusak || ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
