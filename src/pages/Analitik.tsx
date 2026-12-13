// Halaman "Analitik": dari log kejadian ke titik rawan, lalu ke usulan letak posko.
//   Kiri   titik rawan per kelurahan, tren bulanan, ruas rawan kecelakaan
//   Tengah peta: makin pekat makin banyak kejadian; posko lama, posko usulan, dan arah pindahnya
//   Kanan  usulan pindah / tambah posko dengan dampak sebelum dan sesudah

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import Ikon, { type NamaIkon } from '../components/Ikon';
import Peta3D, { WARNA_USULAN, type GarisRute, type Kamera, type PenandaPosko, type WarnaWilayah } from '../components/Peta3D';
import Kepala from '../components/cc112/Kepala';
import { BatangDatar } from '../components/cc112/grafik';
import { LabelData } from '../components/cc112/umum';
import { infoKelurahan } from '../data';
import { CC112, POSKO, poskoPerId } from '../data/bpbd';
import { useSekarang } from '../hooks/useSekarang';
import {
  BEBAN, bacaLog, JENIS_LOG, KEL, layanan, LETAK_KINI, logContoh, titikCalon, titikRawan, ukur, usulkanLetak,
  type JenisLog, type LogSendiri, type Usulan,
} from '../lib/analitikPos';
import { fasilitasPerId, isiPopupFasilitas } from '../lib/fasilitas';
import { KET_TREN, trenBulanan } from '../lib/trenBulanan';

const IKON_JENIS: Record<JenisLog, NamaIkon> = { SEMUA: 'grafik', KECELAKAAN: 'mobil', KEBAKARAN: 'api', GENANGAN: 'gelombang', ANGIN: 'pohon' };
const WARNA_RAWAN = '#C2410C';
const MAKS_MB = 15;
/** ruang yang tertutup panel kiri dan kanan di layar lebar */
const RUANG = { top: 70, bottom: 70, left: 370, right: 405 };

const bulat = (n: number) => Math.round(n).toLocaleString('id-ID');
const koma = (n: number) => n.toFixed(1).replace('.', ',');
const persen = (p: number) => `${koma(p * 100)}%`;
const kel = (kode: string) => infoKelurahan(kode).kelurahan;
const kec = (kode: string) => infoKelurahan(kode).kecamatan;
/** sudut kota Surabaya, supaya seluruh kelurahan masuk di antara dua panel */
const SEKOTA: [number, number][] = [[-7.36, 112.59], [-7.19, 112.85]];

function Pilihan({ label, nilai, opsi, onUbah }: { label: string; nilai: number; opsi: number[]; onUbah: (n: number) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[13px] font-semibold text-slate-800">{label}</span>
      <div className="flex rounded-lg bg-slate-100 p-0.5" role="group" aria-label={label}>
        {opsi.map((n) => (
          <button
            key={n}
            aria-pressed={n === nilai}
            onClick={() => onUbah(n)}
            className={`h-8 w-9 rounded-md text-[14px] font-bold tabular transition ${n === nilai ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Angka sebelum → sesudah. `arah` = angka yang lebih kecil atau lebih besar yang baik. */
function Banding({ label, dari, ke, tulis, baik }: { label: string; dari: number; ke: number; tulis: (n: number) => string; baik: 'kecil' | 'besar' }) {
  const a = tulis(dari);
  const b = tulis(ke);
  const warna = a === b ? 'text-slate-900' : ke < dari === (baik === 'kecil') ? 'text-green-700' : 'text-red-700';
  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <span className="text-[13px] leading-snug text-slate-700">{label}</span>
      <span className="flex shrink-0 items-center gap-1.5 text-[15px] tabular">
        <span className="text-slate-600">{a}</span>
        <Ikon nama="panah" ukuran={13} className="text-slate-400" />
        <b className={warna}>{b}</b>
      </span>
    </div>
  );
}

function Seksi({ judul, label, children }: { judul: string; label: 'FAKTA' | 'ASUMSI' | 'CONTOH'; children: ReactNode }) {
  return (
    <section className="border-t border-slate-200 px-4 py-3.5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-[14px] font-bold text-slate-900">{judul}</h3>
        <LabelData jenis={label} />
      </div>
      {children}
    </section>
  );
}

function GrafikBulan({ jenis }: { jenis: JenisLog }) {
  const data = useMemo(() => trenBulanan(jenis), [jenis]);
  const puncak = data.reduce((a, d, i) => (d.jumlah > data[a].jumlah ? i : a), 0);
  const [sentuh, setSentuh] = useState<number | null>(null);
  const i = sentuh ?? puncak;
  return (
    <>
      <p className="mb-1.5 text-[12px] leading-snug text-slate-600">
        {sentuh === null ? 'Terbanyak di ' : ''}
        <b className="text-slate-900">{data[i].bulan}</b>: <b className="text-slate-900 tabular">{bulat(data[i].jumlah)}</b> {KET_TREN[jenis]}
      </p>
      <div className="flex h-[76px] items-end gap-1 border-b border-slate-300" onMouseLeave={() => setSentuh(null)}>
        {data.map((d, n) => (
          <button
            key={d.bulan}
            type="button"
            aria-label={`${d.bulan}: ${bulat(d.jumlah)}`}
            onMouseEnter={() => setSentuh(n)}
            onFocus={() => setSentuh(n)}
            onBlur={() => setSentuh(null)}
            className="flex h-full flex-1 cursor-default items-end"
          >
            <span
              className="block w-full rounded-t-[4px] transition-all duration-500"
              style={{ height: `${Math.max(2, (d.jumlah / Math.max(1, data[puncak].jumlah)) * 100)}%`, background: n === i ? '#1D4ED8' : '#BFD3F8' }}
            />
          </button>
        ))}
      </div>
      <div className="mt-0.5 flex gap-1 text-center text-[10px] text-slate-600">
        {data.map((d) => (
          <span key={d.bulan} className="flex-1">
            {d.bulan.slice(0, 3)}
          </span>
        ))}
      </div>
      <p className="mt-1.5 text-[11px] leading-snug text-slate-600">Satu Data Surabaya, BPBD 2026. Bulan November masih kosong di berkas sumbernya.</p>
    </>
  );
}

function KartuUsulan({ u, nomor, terpilih, onPilih }: { u: Usulan; nomor: number; terpilih: boolean; onPilih: () => void }) {
  return (
    <li>
      <button onClick={onPilih} aria-pressed={terpilih} className={`block w-full rounded-xl bg-white p-3 text-left transition ${terpilih ? 'shadow-lg ring-2 ring-green-700' : 'ring-1 ring-slate-200 hover:ring-slate-400'}`}>
        <div className="flex items-start gap-2.5">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-green-700 text-[14px] font-extrabold text-white">{nomor}</span>
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-bold leading-snug text-slate-900">
              {u.dari ? `Pindahkan ${u.dari.nama} ke sekitar` : 'Tambah satu posko di sekitar'} Kel. {kel(u.kode)}
            </div>
            <div className="text-[12px] text-slate-600">
              Kec. {kec(u.kode)}
              {u.dari && `, ${koma(u.jarak_km)} km dari letak sekarang`}
            </div>
          </div>
        </div>
        <div className="mt-2 text-[12px] font-semibold text-slate-600">Yang paling terbantu (waktu tiba)</div>
        <ul className="mt-0.5 space-y-0.5 text-[12.5px] text-slate-700">
          {u.terbantu.map((t) => (
            <li key={t.kode} className="flex justify-between gap-2">
              <span className="truncate">Kel. {kel(t.kode)}</span>
              <span className="shrink-0 tabular">
                {bulat(t.dari)} → <b className="text-green-700">{bulat(t.ke)} mnt</b>
              </span>
            </li>
          ))}
        </ul>
        {u.melambat.length > 0 ? (
          <p className="mt-2 rounded-lg bg-amber-50 px-2 py-1.5 text-[12px] leading-snug text-amber-900">
            <b>{u.melambat.length} kelurahan jadi lebih lama.</b> Paling terasa di Kel. {kel(u.melambat[0].kode)}: {bulat(u.melambat[0].dari)} → {bulat(u.melambat[0].ke)} mnt.
          </p>
        ) : (
          <p className="mt-2 text-[12px] text-slate-600">Tidak ada kelurahan yang jadi lebih lama.</p>
        )}
      </button>
    </li>
  );
}

export default function Analitik() {
  const sekarang = useSekarang(1000);
  const [jenis, setJenis] = useState<JenisLog>('SEMUA');
  const [log, setLog] = useState<(LogSendiri & { nama: string; contoh: boolean }) | null>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const [pindah, setPindah] = useState(2);
  const [tambah, setTambah] = useState(0);
  const [pilih, setPilih] = useState<{ jenis: 'KEL'; kode: string } | { jenis: 'USUL'; n: number } | null>(null);
  const [semuaTitik, setSemuaTitik] = useState(false);
  const berkasRef = useRef<HTMLInputElement>(null);
  const lebar = useLebar();

  const beban = log?.beban ?? BEBAN[jenis];
  const info = JENIS_LOG.find((j) => j.id === jenis)!;
  const hasil = useMemo(() => usulkanLetak(beban, pindah, tambah), [beban, pindah, tambah]);
  const kini = useMemo(() => ukur(LETAK_KINI, beban), [beban]);
  const nanti = useMemo(() => ukur(hasil.letak, beban), [hasil, beban]);
  const rawan = useMemo(() => titikRawan(beban), [beban]);
  const menitNanti = useMemo(() => layanan(hasil.letak).menit, [hasil]);
  const total = beban.reduce((a, b) => a + b, 0);
  const porsi10 = rawan.slice(0, 10).reduce((a, r) => a + r.jumlah, 0) / Math.max(1, total);

  // usulan lama tidak berlaku lagi begitu data atau jumlah posko diganti
  useEffect(() => setPilih(null), [beban, pindah, tambah]);

  const muat = (teks: string, nama: string, contoh: boolean) => {
    const h = bacaLog(teks);
    if ('galat' in h) return setGalat(h.galat);
    setGalat(null);
    setLog({ ...h, nama, contoh });
  };
  const bacaBerkas = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > MAKS_MB * 1024 * 1024) return setGalat(`Berkas lebih dari ${MAKS_MB} MB. Pecah dulu per tahun atau per bulan.`);
    muat(await f.text(), f.name, false);
  };

  const wilayah = useMemo((): WarnaWilayah => {
    const maks = Math.max(...beban, 1e-9);
    const { menit, oleh } = layanan(LETAK_KINI);
    const nilai: WarnaWilayah['nilai'] = new Map();
    KEL.forEach((kode, i) => {
      if (beban[i] <= 0) return;
      const ubah = Math.abs(menitNanti[i] - menit[i]) >= 0.5 ? `<div>Dengan usulan: <b>${bulat(menitNanti[i])} menit</b></div>` : '';
      nilai.set(kode, {
        warna: WARNA_RAWAN,
        pekat: 0.05 + 0.6 * (beban[i] / maks) ** 1.3,
        teks: `<div class="pp"><div class="pp-jenis" style="color:${WARNA_RAWAN}">${log ? '' : '±'}${bulat(beban[i])} kejadian</div><div class="pp-nama">Kel. ${kel(kode)}</div><div>Terdekat ${LETAK_KINI[oleh[i]].nama}, tiba ±${bulat(menit[i])} menit.</div>${ubah}</div>`,
      });
    });
    return { kunci: `rawan:${log ? `${log.nama}:${log.terpakai}` : jenis}:${pindah}:${tambah}`, nilai };
  }, [beban, menitNanti]); // eslint-disable-line react-hooks/exhaustive-deps

  const peta = useMemo(() => {
    const fokus = pilih?.jenis === 'USUL' ? hasil.usulan[pilih.n] : undefined;
    const dipindah = new Set(hasil.usulan.map((u) => u.dari?.id));
    const posko: PenandaPosko[] = POSKO.map((p) => ({
      id: p.id, lat: p.lat, lng: p.lng, nama: p.nama, siap: p.personel, total: p.personel, keadaan: dipindah.has(p.id) ? 'redup' : 'biasa',
    }));
    const rute: GarisRute[] = [];
    for (const u of hasil.usulan) {
      const redup = !!fokus && fokus !== u;
      posko.push({
        id: `usul-${u.ke.id}-${u.kode}`,
        lat: u.ke.lat,
        lng: u.ke.lng,
        nama: `Usulan: ${kel(u.kode)}`,
        siap: u.dari ? poskoPerId.get(u.dari.id)!.personel : '+',
        total: 0,
        keadaan: redup ? 'redup' : 'terpilih',
        warna: WARNA_USULAN,
      });
      if (u.dari) rute.push({ id: `pindah:${u.ke.id}:${u.kode}`, titik: lengkung([u.dari.lat, u.dari.lng], [u.ke.lat, u.ke.lng]), warna: WARNA_USULAN, tebal: 4.5, redup, gaya: 'GERAK' });
    }
    const sekitar = (t: [number, number], r: number): [number, number][] => [[t[0] + r, t[1] + r], [t[0] - r, t[1] - r]];
    const padding = lebar ? { top: 90, bottom: 90, left: RUANG.left + 30, right: RUANG.right + 30 } : 24;
    let kamera: Kamera;
    if (fokus) {
      const batas = sekitar([fokus.ke.lat, fokus.ke.lng], 0.018);
      if (fokus.dari) batas.push([fokus.dari.lat, fokus.dari.lng]);
      kamera = { kunci: `usul:${fokus.ke.id}:${fokus.kode}:${lebar}`, batas, pitch: 0, bearing: 0, padding };
    } else if (pilih?.jenis === 'KEL') {
      kamera = { kunci: `kel:${pilih.kode}:${lebar}`, batas: sekitar(titikCalon(KEL.indexOf(pilih.kode)), 0.02), pitch: 0, bearing: 0, padding };
    } else {
      kamera = { kunci: `kota:${lebar}`, batas: SEKOTA, pitch: 0, bearing: 0, padding: lebar ? { top: 40, bottom: 70, left: RUANG.left, right: RUANG.right } : 16 };
    }
    return { posko, rute, kamera };
  }, [hasil, pilih, lebar]);

  const isiPopup = (id: string) => {
    const f = fasilitasPerId.get(id);
    return f ? isiPopupFasilitas(f, null) : '';
  };

  return (
    <div className="flex h-full flex-col bg-[#F3F5F8]">
      <Kepala sekarang={sekarang} />
      <main className="peta-utama relative min-h-0 flex-1 overflow-y-auto lg:overflow-hidden" style={{ '--panel-kanan': lebar ? '400px' : '0px' } as CSSProperties}>
        <div className="relative h-[46vh] lg:absolute lg:inset-0 lg:h-auto">
          <Peta3D
            className="absolute inset-0"
            graf={null}
            jamLalin={7}
            lalin={false}
            tigaD={false}
            kontrol={false}
            posko={peta.posko}
            rute={peta.rute}
            kamera={peta.kamera}
            kelurahan={pilih?.jenis === 'KEL' ? pilih.kode : null}
            wilayah={wilayah}
            isiPopup={isiPopup}
            ruang={lebar ? RUANG : undefined}
          />
          <Legenda adaUsulan={hasil.usulan.length > 0} />
        </div>

        {/* -------------------------------------------------------- kiri: titik rawan */}
        <aside className="kartu-peta m-3 overflow-hidden lg:absolute lg:bottom-3 lg:left-3 lg:top-3 lg:m-0 lg:w-[350px] lg:overflow-y-auto">
          <div className="px-4 pb-3 pt-3.5">
            <div className="flex items-start justify-between gap-2">
              <h1 className="text-[18px] font-extrabold leading-tight text-slate-900">Titik rawan dari log kejadian</h1>
              <LabelData jenis={log ? (log.contoh ? 'CONTOH' : 'FAKTA') : 'ASUMSI'} className="mt-0.5" />
            </div>
            {log ? (
              <div className="mt-2 rounded-xl bg-blue-50 px-3 py-2 text-[12.5px] leading-snug text-blue-950">
                <b>{log.contoh ? 'Log contoh' : log.nama}</b>: {bulat(log.terpakai)} kejadian dipakai
                {log.dilewati > 0 && `, ${bulat(log.dilewati)} baris dilewati karena lokasinya tidak terbaca`}.
                <button className="mt-1 block font-bold text-blue-700 hover:underline" onClick={() => setLog(null)}>
                  Kembali ke data CC112
                </button>
              </div>
            ) : (
              <>
                <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="Jenis kejadian">
                  {JENIS_LOG.map((j) => (
                    <button
                      key={j.id}
                      aria-pressed={j.id === jenis}
                      onClick={() => setJenis(j.id)}
                      className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12.5px] font-bold transition ${j.id === jenis ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}
                    >
                      <Ikon nama={IKON_JENIS[j.id]} ukuran={14} />
                      {j.label}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-[12px] leading-snug text-slate-600">
                  <b className="text-slate-900 tabular">{bulat(info.jumlah)}</b> kejadian, Januari sampai November 2026. {info.cara}
                </p>
              </>
            )}
          </div>

          <section className="border-t border-slate-200 px-2 pb-2.5 pt-3">
            <p className="px-2 pb-1.5 text-[13px] leading-snug text-slate-700">
              10 dari {KEL.length} kelurahan menampung <b className="text-slate-900 tabular">{bulat(porsi10 * 100)}%</b> kejadian. Klik untuk melihatnya di peta.
            </p>
            <ol>
              {rawan.slice(0, semuaTitik ? 20 : 8).map((r, i) => {
                const ke = menitNanti[KEL.indexOf(r.kode)];
                const aktif = pilih?.jenis === 'KEL' && pilih.kode === r.kode;
                return (
                  <li key={r.kode}>
                    <button
                      onClick={() => setPilih(aktif ? null : { jenis: 'KEL', kode: r.kode })}
                      aria-pressed={aktif}
                      className={`grid w-full grid-cols-[18px_1fr_78px] items-center gap-2 rounded-lg px-2 py-1.5 text-left transition ${aktif ? 'bg-orange-100' : 'hover:bg-slate-100'}`}
                    >
                      <span className="text-[12px] font-bold text-slate-600 tabular">{i + 1}</span>
                      <span className="min-w-0">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-[13px] font-bold text-slate-900">{kel(r.kode)}</span>
                          <span className="shrink-0 text-[12px] text-slate-600 tabular">
                            {log ? '' : '±'}
                            {bulat(r.jumlah)}
                          </span>
                        </span>
                        <span className="mt-1 block h-1.5 rounded-full bg-slate-200/70">
                          <span className="block h-full rounded-full transition-[width] duration-500" style={{ width: `${(r.jumlah / rawan[0].jumlah) * 100}%`, background: WARNA_RAWAN }} />
                        </span>
                      </span>
                      <span className="text-right text-[12px] leading-tight text-slate-600 tabular">
                        tiba {bulat(r.menit)} mnt
                        {Math.abs(r.menit - ke) >= 0.5 && <b className={`block ${ke < r.menit ? 'text-green-700' : 'text-red-700'}`}>jadi {bulat(ke)} mnt</b>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
            <button className="mx-2 mt-1 text-[12.5px] font-bold text-blue-700 hover:underline" onClick={() => setSemuaTitik((x) => !x)}>
              {semuaTitik ? 'Ringkas lagi' : 'Tampilkan 20 teratas'}
            </button>
          </section>

          {!log && (
            <Seksi judul="Kapan paling sering" label="FAKTA">
              <GrafikBulan key={jenis} jenis={jenis} />
            </Seksi>
          )}
          {!log && (jenis === 'SEMUA' || jenis === 'KECELAKAAN') && (
            <Seksi judul="Ruas jalan paling rawan kecelakaan" label="FAKTA">
              <BatangDatar data={Object.entries(CC112.ruas_rawan).slice(0, 6)} />
            </Seksi>
          )}

          <section className="border-t border-slate-200 px-4 py-3.5">
            <h3 className="text-[14px] font-bold text-slate-900">Pakai log milik Anda</h3>
            <p className="mt-1 text-[12px] leading-snug text-slate-600">
              Berkas CSV dengan kolom <b>lat</b> dan <b>lng</b>, atau <b>kode_kelurahan</b>. Dihitung di komputer ini, tidak dikirim ke mana pun. Hanya kolom lokasi yang dibaca.
            </p>
            <input
              ref={berkasRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                void bacaBerkas(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <div className="mt-2 flex gap-2">
              <button className="rounded-lg bg-slate-900 px-3 py-2 text-[13px] font-bold text-white hover:bg-slate-700" onClick={() => berkasRef.current?.click()}>
                Pilih berkas CSV
              </button>
              <button className="rounded-lg px-3 py-2 text-[13px] font-bold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-100" onClick={() => muat(logContoh(), 'contoh', true)}>
                Coba log contoh
              </button>
            </div>
            {galat && (
              <p role="alert" className="mt-2 text-[12.5px] font-semibold text-red-700">
                {galat}
              </p>
            )}
          </section>
        </aside>

        {/* -------------------------------------------------------- kanan: usulan letak posko */}
        <aside className="kartu-peta m-3 overflow-hidden lg:absolute lg:bottom-3 lg:right-3 lg:top-3 lg:m-0 lg:w-[384px] lg:overflow-y-auto">
          <div className="px-4 pb-3 pt-3.5">
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-[18px] font-extrabold leading-tight text-slate-900">Usulan letak posko</h2>
              <LabelData jenis={log?.contoh ? 'CONTOH' : 'ASUMSI'} className="mt-0.5" />
            </div>
            <div className="mt-3 space-y-2">
              <Pilihan label="Posko yang boleh dipindah" nilai={pindah} opsi={[0, 1, 2, 3]} onUbah={setPindah} />
              <Pilihan label="Posko baru yang ditambah" nilai={tambah} opsi={[0, 1, 2]} onUbah={setTambah} />
            </div>
          </div>
          <div className="border-t border-slate-200 bg-slate-50 px-4 py-2.5">
            <Banding label="Rata-rata waktu tiba (menit)" dari={kini.rata} ke={nanti.rata} tulis={koma} baik="kecil" />
            <Banding label={`Kejadian terjangkau ≤ ${CC112.standar_respons_menit} menit`} dari={kini.tepat} ke={nanti.tepat} tulis={persen} baik="besar" />
            <Banding label="Kejadian menunggu > 20 menit" dari={kini.lama} ke={nanti.lama} tulis={persen} baik="kecil" />
          </div>
          <div className="border-t border-slate-200 px-3 py-3">
            {hasil.usulan.length ? (
              <>
                <p className="mb-2 px-1 text-[12px] text-slate-600">Klik usulan untuk melihatnya di peta.</p>
                <ol className="space-y-2">
                  {hasil.usulan.map((u, n) => {
                    const aktif = pilih?.jenis === 'USUL' && pilih.n === n;
                    return <KartuUsulan key={`${u.ke.id}:${u.kode}`} u={u} nomor={n + 1} terpilih={aktif} onPilih={() => setPilih(aktif ? null : { jenis: 'USUL', n })} />;
                  })}
                </ol>
              </>
            ) : (
              <p className="px-1 py-3 text-[13px] leading-snug text-slate-600">
                {pindah + tambah === 0
                  ? 'Pilih berapa posko yang boleh dipindah atau ditambah. Usulannya langsung dihitung.'
                  : 'Letak posko sekarang sudah yang terbaik untuk kejadian ini. Memindahkannya tidak mempercepat kedatangan.'}
              </p>
            )}
          </div>
          <section className="border-t border-slate-200 px-4 py-3.5 text-[12px] leading-relaxed text-slate-600">
            <h3 className="mb-1 text-[13px] font-bold text-slate-900">Cara membacanya</h3>
            <ul className="list-disc space-y-1 pl-4">
              <li>Komputer mencoba semua kelurahan untuk tiap posko, lalu memilih yang paling mempersingkat rata-rata waktu tiba.</li>
              <li>Waktu tiba dihitung lewat jalan pada jam terpadat (07.00), sudah termasuk 3 menit persiapan, ke beberapa alamat di tiap kelurahan.</li>
              <li>Belum dihitung: ketersediaan lahan, biaya, dan posko yang sedang sibuk. Tetap perlu survei lapangan sebelum diputuskan.</li>
            </ul>
          </section>
        </aside>
      </main>
    </div>
  );
}

function Legenda({ adaUsulan }: { adaUsulan: boolean }) {
  return (
    <div className="kartu-peta pointer-events-none absolute bottom-8 left-1/2 z-10 flex -translate-x-1/2 items-center gap-4 whitespace-nowrap px-3.5 py-2 text-[12px] text-slate-700 lg:left-[calc(50%-17px)]">
      <span className="flex items-center gap-1.5">
        Sedikit
        <span className="h-2.5 w-16 rounded-full" style={{ background: `linear-gradient(90deg, ${WARNA_RAWAN}18, ${WARNA_RAWAN}cc)` }} />
        Banyak kejadian
      </span>
      <span className="flex items-center gap-1.5">
        <span className="h-3 w-3 rounded bg-[#1E3A8A]" /> Posko
      </span>
      {adaUsulan && (
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded" style={{ background: WARNA_USULAN }} /> Usulan
        </span>
      )}
    </div>
  );
}

/** Garis melengkung dari letak lama ke letak usulan (bukan rute jalan). */
function lengkung(a: [number, number], b: [number, number]): [number, number][] {
  const c = [(a[0] + b[0]) / 2 + (b[1] - a[1]) * 0.18, (a[1] + b[1]) / 2 - (b[0] - a[0]) * 0.18];
  return Array.from({ length: 33 }, (_, i) => {
    const t = i / 32;
    const u = 1 - t;
    return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]];
  });
}

function useLebar(): boolean {
  const [x, setX] = useState(() => window.matchMedia('(min-width: 1024px)').matches);
  useEffect(() => {
    const m = window.matchMedia('(min-width: 1024px)');
    const ubah = () => setX(m.matches);
    m.addEventListener('change', ubah);
    return () => m.removeEventListener('change', ubah);
  }, []);
  return x;
}
