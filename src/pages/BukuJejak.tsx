import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Ikon from '../components/Ikon';
import Linimasa, { namaLangkah } from '../components/Linimasa';
import PetaH3 from '../components/PetaH3';
import { ChipPD, ChipPita, ChipSLA, ChipStatusKejadian, Info, Kartu, Kosong, LencanaLabel } from '../components/ui';
import { infoJenis, langkahJenis } from '../config/jenis';
import { NAMA_PD, PARAMS, SEMUA_PD } from '../config/params';
import { ASET, asetPerId } from '../data';
import { useRingkasanKejadian, useSekarang } from '../hooks/useData';
import { asetTerdekat, formatJarak } from '../lib/geo';
import { langkahBerikutnyaPD, langkahDitunggu, langkahTidakUrut } from '../lib/sla';
import { dariInputWIB, formatMenit, formatUmur, isoWIB, keInputWIB, tanggalJamWIB } from '../lib/waktu';
import { NAMA_PERAN, PD_DARI_PERAN, useJejak, useToast } from '../store/useJejak';
import type { KodePD, Langkah } from '../types';

export default function BukuJejak() {
  const { eventId = '' } = useParams();
  const sekarang = useSekarang(1000);
  const ringkasan = useRingkasanKejadian(sekarang);
  const r = ringkasan.find((x) => x.k.event_id === eventId);
  const laporan = useJejak((s) => s.laporan);
  const padanan = useJejak((s) => s.padanan);
  const peran = useJejak((s) => s.peran);
  const catatLangkah = useJejak((s) => s.catatLangkah);
  const tambahPadanan = useJejak((s) => s.tambahPadanan);
  const tampilkan = useToast((s) => s.tampilkan);

  const pdPeran = PD_DARI_PERAN[peran];
  const [pd, setPd] = useState<KodePD>(pdPeran);
  const [langkahPilih, setLangkahPilih] = useState<Langkah | ''>('');
  const [waktu, setWaktu] = useState('');
  const [petugas, setPetugas] = useState('');
  const [asetPilih, setAsetPilih] = useState('');
  const [catatan, setCatatan] = useState('');
  const [pdPadanan, setPdPadanan] = useState<KodePD>('DINSOS');
  const [idInternal, setIdInternal] = useState('');

  const tidakUrut = useMemo(() => langkahTidakUrut(r?.langkah ?? []), [r?.langkah]);
  useEffect(() => {
    setPd(pdPeran);
    setLangkahPilih('');
    setAsetPilih('');
  }, [pdPeran]);

  if (!r) {
    return (
      <Kartu judul="Buku Jejak">
        <Kosong>
          Kejadian {eventId} tidak ditemukan. <Link to="/jejak" className="underline">Lihat semua kejadian</Link>
        </Kosong>
      </Kartu>
    );
  }

  const k = r.k;
  const saranLangkah = langkahBerikutnyaPD(r.langkah, pd, k.jenis) ?? langkahDitunggu(r.langkah, k.jenis)?.langkah ?? 'SELESAI';
  const langkahForm = (langkahPilih || saranLangkah) as Langkah;
  const waktuForm = waktu || keInputWIB(sekarang);
  const asetPD = asetTerdekat(k, ASET.filter((a) => a.pd_pemilik === pd && (a.jenis === 'ARMADA' || a.jenis === 'RUMAH_POMPA')), ['ARMADA', 'RUMAH_POMPA'], { maks: 8 });
  const draf = {
    id: '__draf',
    event_id: k.event_id,
    langkah: langkahForm,
    pd,
    waktu: isoWIB(waktu ? dariInputWIB(waktu) : sekarang),
    petugas: '',
    kanal: 'FORMULIR' as const,
    label_data: 'CONTOH' as const,
  };
  const drafTidakUrut = langkahTidakUrut([...r.langkah, draf]).has('__draf');
  const laporanKejadian = laporan.filter((l) => k.laporan_ids.includes(l.id));
  const padananKejadian = padanan.filter((p) => p.kunci_bersama === k.event_id);
  const pompa = k.aset_terdekat.map((id) => asetPerId.get(id)).filter((a): a is NonNullable<typeof a> => !!a);
  const pompaTerdekatLuar = pompa.length ? null : asetTerdekat(k, ASET, ['RUMAH_POMPA'], { maks: 1 })[0];

  function simpanLangkah() {
    // Kosong = "sekarang" sampai detik (input datetime-local hanya sampai menit).
    const waktuMs = waktu ? dariInputWIB(waktu) : Date.now();
    if (!Number.isFinite(waktuMs)) {
      tampilkan('Waktu tidak valid', 'galat');
      return;
    }
    catatLangkah({
      event_id: k.event_id,
      langkah: langkahForm,
      pd,
      waktu: isoWIB(waktuMs),
      petugas: petugas.trim() || `Petugas ${NAMA_PD[pd]}`,
      asset_id: asetPilih || undefined,
      catatan: catatan.trim() || undefined,
      kanal: 'FORMULIR',
    });
    tampilkan(`Tercatat: ${namaLangkah(langkahForm, k.jenis)} · ${NAMA_PD[pd]}${drafTidakUrut ? ' (tidak urut)' : ''}`);
    setLangkahPilih('');
    setWaktu('');
    setCatatan('');
    setAsetPilih('');
  }

  function simpanPadanan() {
    const hasil = tambahPadanan({
      pd: pdPadanan,
      id_internal: idInternal,
      jenis_kunci: 'EVENT',
      kunci_bersama: k.event_id,
      dipetakan_oleh: NAMA_PERAN[peran],
      metode: 'MANUAL',
    });
    if ('galat' in hasil) tampilkan(hasil.galat, 'galat');
    else {
      tampilkan(`${hasil.id_internal} (${NAMA_PD[hasil.pd]}) dipetakan ke ${k.event_id}`);
      setIdInternal('');
    }
  }

  async function salin() {
    try {
      await navigator.clipboard.writeText(k.event_id);
      tampilkan(`${k.event_id} disalin`);
    } catch {
      tampilkan('Gagal menyalin', 'galat');
    }
  }

  return (
    <div className="space-y-3">
      <section className="rounded-lg border border-line bg-card p-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="tabular text-[28px] font-extrabold leading-none tracking-tight">{k.event_id}</h1>
          <button className="tombol tombol-garis tombol-kecil" onClick={salin} title="Salin event_id">
            Salin
          </button>
          <ChipStatusKejadian status={k.status} />
          {k.status !== 'SELESAI' && <ChipSLA status={r.ringkas.status} label={r.ringkas.kritis?.label} menit={r.ringkas.kritis?.durasi_menit} />}
          <span className="ml-auto">
            <LencanaLabel label={k.label_data} />
          </span>
        </div>
        <div className="mt-3 grid grid-cols-6 gap-4">
          <Info label="Jenis">
            <span className="inline-flex items-center gap-1.5">
              <Ikon nama={infoJenis(k.jenis).ikon} ukuran={14} />
              {infoJenis(k.jenis).label} · {infoJenis(k.jenis).kategori}
            </span>
          </Info>
          <Info label="Kelurahan">
            {r.kelurahan}, {r.kecamatan}
          </Info>
          <Info label="Kode kelurahan">
            <span className="tabular">{k.kelurahan_code}</span>
          </Info>
          <Info label="location_id (sel H3)">
            <span className="tabular">{k.h3_cell}</span>
          </Info>
          <Info label="Waktu lapor">
            <span className="tabular">{tanggalJamWIB(k.waktu_lapor)}</span>
          </Info>
          <Info label={k.status === 'SELESAI' ? 'Status' : 'Umur'}>
            <span className="tabular">{k.status === 'SELESAI' ? 'Selesai' : formatUmur(sekarang - Date.parse(k.waktu_lapor))}</span>
          </Info>
        </div>
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)_420px] gap-3">
        <div className="space-y-3">
          <Kartu judul="Linimasa penanganan" label="CONTOH" isiClass="p-4">
            <Linimasa langkah={r.langkah} sla={r.sla} tidakUrut={tidakUrut} jenis={k.jenis} />
            {tidakUrut.size > 0 && (
              <p className="mt-1 text-[12px] text-muted">
                Tanda <b>tidak urut</b>: langkah prasyarat belum tercatat sebelumnya, atau PD yang sama mencatat tahap lebih lanjut lebih awal.
              </p>
            )}
          </Kartu>

          <Kartu judul={`Laporan yang tergabung (${laporanKejadian.length})`} label="CONTOH">
            <ul className="space-y-2">
              {laporanKejadian.map((l) => (
                <li key={l.id} className="rounded-md border border-line p-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="tabular font-semibold">{l.id}</span>
                    <span className="text-[12px] text-muted">
                      {l.sumber} · {tanggalJamWIB(l.waktu_lapor)}
                    </span>
                    <span className="ml-auto">
                      <ChipPita pita={l.hasil_geocode.pita} />
                    </span>
                  </div>
                  <p className="mt-1">“{l.teks_alamat}”</p>
                  <p className="mt-0.5 text-[12px] text-muted">
                    → {l.hasil_geocode.cocok_dengan} ({l.hasil_geocode.jenis_cocok}, keyakinan {l.hasil_geocode.keyakinan.toFixed(2).replace('.', ',')})
                    {l.tinggi_genangan_cm != null && ` · tinggi ${l.tinggi_genangan_cm} cm`}
                  </p>
                </li>
              ))}
            </ul>
          </Kartu>
        </div>

        <div className="space-y-3">
          <Kartu judul="SLA" label="ASUMSI">
            <table className="tabel">
              <thead>
                <tr>
                  <th>Ukuran</th>
                  <th>Nilai</th>
                  <th>Target</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {r.sla.map((s) => (
                  <tr key={s.kode}>
                    <td>
                      <div className="font-semibold">{s.label}</div>
                      <div className="text-[11px] text-muted">
                        {s.dari} → {s.ke}
                      </div>
                    </td>
                    <td className="tabular">
                      {s.durasi_menit == null ? '—' : formatMenit(s.durasi_menit)}
                      <div className="text-[11px] text-muted">{s.status === 'BELUM_MULAI' ? 'belum mulai' : s.selesai ? 'selesai' : 'berjalan'}</div>
                    </td>
                    <td className="tabular">{formatMenit(s.target_menit)}</td>
                    <td>
                      <ChipSLA status={s.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Kartu>

          <Kartu judul="Catat langkah" label="CONTOH">
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <label>
                  <span className="label-isian">PD</span>
                  <select className="isian" value={pd} onChange={(e) => { setPd(e.target.value as KodePD); setLangkahPilih(''); setAsetPilih(''); }}>
                    {SEMUA_PD.map((p) => (
                      <option key={p} value={p}>
                        {NAMA_PD[p]}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span className="label-isian">Langkah</span>
                  <select className="isian" value={langkahForm} onChange={(e) => setLangkahPilih(e.target.value as Langkah)}>
                    {langkahJenis(k.jenis).map((l) => (
                      <option key={l} value={l}>
                        {namaLangkah(l, k.jenis)} ({l})
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="block">
                <span className="label-isian">Waktu (WIB)</span>
                <div className="flex gap-2">
                  <input type="datetime-local" className="isian tabular" value={waktuForm} onChange={(e) => setWaktu(e.target.value)} />
                  <button className="tombol tombol-garis tombol-kecil" onClick={() => setWaktu('')}>
                    Sekarang
                  </button>
                </div>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label>
                  <span className="label-isian">Petugas</span>
                  <input className="isian" value={petugas} onChange={(e) => setPetugas(e.target.value)} placeholder={`Petugas ${NAMA_PD[pd]}`} />
                </label>
                <label>
                  <span className="label-isian">Aset</span>
                  <select className="isian" value={asetPilih} onChange={(e) => setAsetPilih(e.target.value)}>
                    <option value="">— tidak ada —</option>
                    {asetPD.map(({ aset, jarak_m }) => (
                      <option key={aset.asset_id} value={aset.asset_id}>
                        {aset.nama} ({formatJarak(jarak_m)})
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="block">
                <span className="label-isian">Catatan</span>
                <input className="isian" value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="opsional" />
              </label>
              {drafTidakUrut && (
                <p className="rounded-md border border-warn bg-warn-soft px-2 py-1.5 text-[12px]">
                  Langkah ini <b>tidak urut</b> (prasyarat: {PARAMS.PRASYARAT_LANGKAH[langkahForm].join(', ') || '—'}). Tetap boleh dicatat dan akan
                  diberi tanda.
                </p>
              )}
              <button className="tombol w-full" onClick={simpanLangkah}>
                Catat {namaLangkah(langkahForm, k.jenis)} · {NAMA_PD[pd]}
              </button>
              <p className="text-[11px] text-muted">Peran aktif: {NAMA_PERAN[peran]}. PD bawaan mengikuti peran di header.</p>
            </div>
          </Kartu>

          <Kartu judul="Padanan ID PD" label="CONTOH">
            {padananKejadian.length === 0 ? (
              <p className="text-[13px] text-muted">Belum ada ID internal PD yang dipetakan ke event_id ini.</p>
            ) : (
              <ul className="space-y-1">
                {padananKejadian.map((p) => (
                  <li key={p.id} className="flex items-center gap-2">
                    <ChipPD pd={p.pd} />
                    <span className="tabular font-semibold">{p.id_internal}</span>
                    <span className="ml-auto text-[11px] text-muted">{p.metode.toLowerCase()}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-2 flex gap-1.5 border-t border-line pt-2">
              <select className="isian !w-28" value={pdPadanan} onChange={(e) => setPdPadanan(e.target.value as KodePD)}>
                {SEMUA_PD.map((p) => (
                  <option key={p} value={p}>
                    {NAMA_PD[p]}
                  </option>
                ))}
              </select>
              <input className="isian" placeholder="ID internal PD, mis. DINSOS-BTN-2026-077" value={idInternal} onChange={(e) => setIdInternal(e.target.value)} />
              <button className="tombol tombol-kecil" onClick={simpanPadanan} disabled={!idInternal.trim()}>
                Tambah
              </button>
            </div>
          </Kartu>

          <Kartu judul="Lokasi dan aset terdekat" label="CONTOH" isiClass="p-0">
            <PetaH3
              sel={[{ h3: k.h3_cell, jenis: k.status === 'SELESAI' ? 'SOROT' : 'AKTIF', judul: k.h3_cell }]}
              aset={[...pompa, ...ASET.filter((a) => a.jenis === 'POS_PANTAU')]}
              pusat={[k.lat, k.lng]}
              zoom={15}
              tinggi={220}
              legenda={false}
            />
            <div className="p-3 text-[13px]">
              <div className="label-isian">Rumah pompa dalam {formatJarak(PARAMS.RADIUS_ASET_M)} (asset_id)</div>
              {pompa.length ? (
                <ul className="space-y-0.5">
                  {pompa.map((a) => (
                    <li key={a.asset_id} className="flex justify-between gap-2">
                      <span>
                        {a.nama} <span className="tabular text-muted">({a.asset_id})</span>
                      </span>
                      <span className={a.status === 'SIAP' ? '' : 'font-semibold text-accent'}>{a.status}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted">
                  Tidak ada.
                  {pompaTerdekatLuar && ` Terdekat: ${pompaTerdekatLuar.aset.nama} (${formatJarak(pompaTerdekatLuar.jarak_m)}).`}
                </p>
              )}
            </div>
          </Kartu>
        </div>
      </div>
    </div>
  );
}
