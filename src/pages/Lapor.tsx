import { JENIS, URUTAN_JENIS } from '../config/jenis';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PetaH3, { type SelPeta, type TitikPeta } from '../components/PetaH3';
import { ChipPita, Kartu } from '../components/ui';
import { PARAMS } from '../config/params';
import { ASET, GARIS_KOTA, namaEntri } from '../data';
import { CONTOH_LAPORAN } from '../data/contohLaporan';
import { muatGazetteerLuas } from '../data/gazetteerLuas';
import { useSekarang } from '../hooks/useData';
import { cariDuplikat } from '../lib/dedup';
import {
  analisisKoordinat,
  cariTempat,
  entriDariId,
  geocodeBerlapis,
  hasilDariEntri,
  hasilDariKandidat,
  hasilKoordinat,
  hasilManual,
  indeksSeluruhKota,
  type AnalisisGeocode,
  type EntriTerindeks,
} from '../lib/geocode';
import { asetTerdekat, formatJarak } from '../lib/geo';
import { bacaKoordinat, NAMA_ASAL } from '../lib/koordinat';
import { ambilTinggiCm } from '../lib/teks';
import { dariInputWIB, keInputWIB, selisihKata } from '../lib/waktu';
import { useJejak, useToast, type InputLaporan } from '../store/useJejak';
import type { EntriGazetteer, HasilGeocode, Kejadian, SumberLaporan } from '../types';

const NAMA_SUMBER: Record<SumberLaporan, string> = {
  CC112: 'Command Center 112',
  WARGA_WA: 'WA warga',
  PETUGAS: 'Petugas lapangan',
  MEDSOS: 'Media sosial',
};

const NAMA_METODE: Record<string, string> = {
  OTOMATIS: 'diterima otomatis (pita TINGGI)',
  PILIH_KANDIDAT: 'dipilih operator dari kandidat',
  KLIK_PETA: 'ditunjuk operator di peta',
  CARI_GAZETTEER: 'dipilih operator dari daftar tempat',
  KOORDINAT: 'dari koordinat yang dikirim pelapor',
  SEED: 'data seed',
};

/** Contoh isian kolom titik (titik di Kel. Babat Jerawat, Pakal: jauh dari daftar tempat kurasi). */
const CONTOH_TITIK = 'https://maps.google.com/?q=-7.236300,112.629000';

const ketJenis = (e: Pick<EntriGazetteer, 'jenis' | 'kategori'>) =>
  e.kategori ?? (e.jenis === 'JALAN' ? 'jalan' : e.jenis === 'KELURAHAN' ? 'kelurahan' : 'tempat');

const koma = (x: number) => x.toFixed(2).replace('.', ',');

function MeteranKeyakinan({ nilai }: { nilai: number }) {
  const warna = nilai >= PARAMS.PITA.TINGGI ? '#111111' : nilai >= PARAMS.PITA.SEDANG ? '#D99A00' : '#C8102E';
  return (
    <div>
      <div className="relative h-3 overflow-hidden rounded bg-g1">
        <div className="h-full" style={{ width: `${Math.round(nilai * 100)}%`, background: warna }} />
        {[PARAMS.PITA.SEDANG, PARAMS.PITA.TINGGI].map((b) => (
          <span key={b} className="absolute inset-y-0 w-px bg-ink/60" style={{ left: `${b * 100}%` }} />
        ))}
      </div>
      <div className="relative mt-0.5 h-4 text-[10px] text-muted tabular">
        <span className="absolute left-0">0</span>
        <span className="absolute -translate-x-1/2" style={{ left: `${PARAMS.PITA.SEDANG * 100}%` }}>
          {String(PARAMS.PITA.SEDANG).replace('.', ',')} · SEDANG
        </span>
        <span className="absolute -translate-x-1/2" style={{ left: `${PARAMS.PITA.TINGGI * 100}%` }}>
          {String(PARAMS.PITA.TINGGI).replace('.', ',')} · TINGGI
        </span>
        <span className="absolute right-0">1</span>
      </div>
    </div>
  );
}

export default function Lapor() {
  const navigasi = useNavigate();
  const kejadian = useJejak((s) => s.kejadian);
  const terbitkan = useJejak((s) => s.terbitkanKejadian);
  const gabungkan = useJejak((s) => s.gabungkanLaporan);
  const tampilkan = useToast((s) => s.tampilkan);
  const sekarang = useSekarang(15_000);

  const [sumber, setSumber] = useState<SumberLaporan>('CC112');
  const [teks, setTeks] = useState('');
  const [deskripsi, setDeskripsi] = useState('');
  const [tinggi, setTinggi] = useState('');
  const [jenis, setJenis] = useState<Kejadian['jenis']>('GENANGAN');
  // Waktu lapor bawaan = saat event_id diterbitkan, kecuali operator mengisinya sendiri.
  const [waktuManual, setWaktuManual] = useState<string | null>(null);
  const [analisis, setAnalisis] = useState<AnalisisGeocode | null>(null);
  const [hasil, setHasil] = useState<HasilGeocode | null>(null);
  const [modeKlik, setModeKlik] = useState(false);
  const [cari, setCari] = useState('');
  const [titikTeks, setTitikTeks] = useState('');
  const aksiRef = useRef<HTMLDivElement>(null);

  // Gazetteer seluruh kota (±21 ribu jalan dan tempat, OSM) dimuat sesudah halaman tampil.
  const [luas, setLuas] = useState<{ indeks: EntriTerindeks[]; jumlah: number } | 'memuat' | 'gagal'>('memuat');
  useEffect(() => {
    let hidup = true;
    muatGazetteerLuas()
      .then((l) => hidup && setLuas({ indeks: indeksSeluruhKota(l), jumlah: l.length }))
      .catch(() => hidup && setLuas('gagal'));
    return () => {
      hidup = false;
    };
  }, []);
  const indeksLuas = typeof luas === 'object' ? luas.indeks : undefined;

  const waktuMs = waktuManual ? dariInputWIB(waktuManual) : sekarang;
  const duplikat = useMemo(() => (hasil ? cariDuplikat(hasil, waktuMs, kejadian) : []), [hasil, waktuMs, kejadian]);
  const hasilCari = useMemo(() => (cari.trim().length >= 3 ? cariTempat(cari, indeksLuas) : []), [cari, indeksLuas]);

  // Kolom titik dari pelapor dibaca langsung saat diketik/ditempel.
  const bacaanTitik = useMemo(() => bacaKoordinat(titikTeks), [titikTeks]);
  const titikSiap = bacaanTitik && 'titik' in bacaanTitik ? hasilKoordinat(bacaanTitik.titik) : null;

  useEffect(() => {
    if (analisis || hasil) aksiRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [analisis, hasil, duplikat.length]);

  function bersihkan() {
    setAnalisis(null);
    setHasil(null);
    setModeKlik(false);
    setCari('');
  }

  function pakaiContoh(i: number) {
    const c = CONTOH_LAPORAN[i];
    setTeks(c.teks);
    setSumber(c.sumber);
    setDeskripsi('');
    setTinggi('');
    setWaktuManual(null);
    setTitikTeks('');
    bersihkan();
  }

  function terjemahkan() {
    if (!teks.trim() && !titikTeks.trim()) return;
    const cm = ambilTinggiCm(teks);
    if (!tinggi && cm) setTinggi(String(cm));
    setCari('');
    // 1. Koordinat / tautan peta / plus code (kolom titik dulu, lalu teks laporan): paling pasti.
    const bacaan = [bacaKoordinat(titikTeks), bacaKoordinat(teks)].find((b) => b && 'titik' in b);
    if (bacaan && 'titik' in bacaan) {
      const a = analisisKoordinat(teks.trim() || titikTeks.trim(), bacaan.titik);
      if ('galat' in a) {
        tampilkan(a.galat, 'galat');
        return;
      }
      setAnalisis(a);
      setHasil(a.hasil);
      setModeKlik(false);
      return;
    }
    const galatTitik = [bacaKoordinat(titikTeks), bacaKoordinat(teks)].find((b) => b && 'galat' in b);
    if (galatTitik && 'galat' in galatTitik) tampilkan(galatTitik.galat, 'galat');
    if (!teks.trim()) return;
    // 2. Nama tempat: gazetteer kurasi, lalu gazetteer seluruh kota.
    const a = geocodeBerlapis(teks, indeksLuas);
    setAnalisis(a);
    setHasil(a.hasil);
    setModeKlik(a.pita === 'RENDAH');
  }

  function pakaiTitik() {
    if (!bacaanTitik || !('titik' in bacaanTitik)) return;
    const a = analisisKoordinat(teks.trim() || titikTeks.trim(), bacaanTitik.titik);
    if ('galat' in a) {
      tampilkan(a.galat, 'galat');
      return;
    }
    setAnalisis(a);
    setHasil(a.hasil);
    setModeKlik(false);
    setCari('');
  }

  function pilihDariCari(e: EntriGazetteer) {
    setHasil(hasilDariEntri(e, analisis?.kandidat ?? []));
    setModeKlik(false);
    setCari('');
  }

  // Peta bisa diklik kapan saja selama titik belum ditetapkan; sesudahnya lewat "Ubah titik".
  function klikPeta(lat: number, lng: number) {
    if (hasil && !modeKlik) return;
    const m = hasilManual(lat, lng, analisis?.kandidat ?? []);
    if ('galat' in m) {
      tampilkan(m.galat, 'galat');
      return;
    }
    setHasil(m);
    setModeKlik(false);
  }

  function input(): InputLaporan {
    return {
      sumber,
      teks_alamat: teks.trim() || titikTeks.trim() || (hasil ? hasil.cocok_dengan : ''),
      deskripsi: deskripsi.trim(),
      tinggi_genangan_cm: tinggi ? Number(tinggi) : undefined,
      waktu_lapor: waktuManual ? dariInputWIB(waktuManual) : Date.now(),
      jenis,
    };
  }

  function terbitkanBaru() {
    if (!hasil) return;
    const id = terbitkan(input(), hasil);
    tampilkan(`event_id ${id} diterbitkan`);
    navigasi(`/jejak/${id}`);
  }

  function gabung(event_id: string) {
    if (!hasil) return;
    const lap = gabungkan(input(), hasil, event_id);
    tampilkan(`Laporan ${lap} digabung ke ${event_id}`);
    navigasi(`/jejak/${event_id}`);
  }

  // ------------------------------------------------------------ peta
  const aktif = kejadian.filter((k) => k.status !== 'SELESAI');
  const sel: SelPeta[] = [
    ...aktif.map((k) => ({ h3: k.h3_cell, jenis: 'AKTIF' as const, judul: k.event_id })),
    ...(hasil ? [{ h3: hasil.h3_cell, jenis: 'SOROT' as const, judul: `Sel laporan ini: ${hasil.h3_cell}` }] : []),
  ];
  const titik: TitikPeta[] = [];
  if (analisis && !hasil) {
    analisis.kandidat.forEach((k, i) =>
      titik.push({
        lat: k.lat,
        lng: k.lng,
        jenis: 'kandidat',
        nomor: i + 1,
        judul: `${i + 1}. ${k.nama} (${koma(k.keyakinan)})`,
        onKlik: () => k.entri_id && setHasil(hasilDariKandidat(analisis, k.entri_id)),
      }),
    );
  }
  if (hasil) titik.push({ lat: hasil.lat, lng: hasil.lng, jenis: 'hasil', judul: hasil.cocok_dengan });
  const pusat: [number, number] | undefined = hasil
    ? [hasil.lat, hasil.lng]
    : analisis?.kandidat[0]
      ? [analisis.kandidat[0].lat, analisis.kandidat[0].lng]
      : undefined;
  const zoom = hasil ? PARAMS.MAP_ZOOM_KEJADIAN : analisis?.kandidat.length ? 13 : PARAMS.MAP_ZOOM_KOTA;
  const pompaDekat = hasil
    ? asetTerdekat(hasil, ASET, ['RUMAH_POMPA'], { radius_m: PARAMS.RADIUS_ASET_M, maks: PARAMS.ASET_TERDEKAT_MAKS })
    : [];
  const asetPeta = ASET.filter((a) => a.jenis === 'RUMAH_POMPA' || a.jenis === 'POS_PANTAU');

  return (
    <div className="grid grid-cols-[460px_minmax(0,1fr)] gap-3">
      <div className="space-y-3">
        <Kartu judul="Laporan masuk" label="CONTOH">
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5">
              <span className="mr-1 text-[12px] font-semibold text-muted">Contoh laporan</span>
              {CONTOH_LAPORAN.map((c, i) => (
                <button
                  key={i}
                  className="tombol tombol-garis tombol-kecil flex-1"
                  title={`${c.teks}\nHarapan: ${c.harapan} — ${c.uji}`}
                  onClick={() => pakaiContoh(i)}
                >
                  No. {i + 1}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label>
                <span className="label-isian">Sumber</span>
                <select className="isian" value={sumber} onChange={(e) => setSumber(e.target.value as SumberLaporan)}>
                  {(Object.keys(NAMA_SUMBER) as SumberLaporan[]).map((s) => (
                    <option key={s} value={s}>
                      {NAMA_SUMBER[s]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="label-isian">Waktu lapor (WIB){waktuManual ? '' : ' · otomatis'}</span>
                <input
                  type="datetime-local"
                  className="isian tabular"
                  value={waktuManual ?? keInputWIB(sekarang)}
                  onChange={(e) => setWaktuManual(e.target.value || null)}
                />
              </label>
            </div>
            <label className="block">
              <span className="label-isian">Teks alamat (apa adanya dari pelapor) *</span>
              <textarea
                className="isian"
                rows={2}
                value={teks}
                onChange={(e) => {
                  setTeks(e.target.value);
                  bersihkan();
                }}
                placeholder='contoh: "banjir depan SD Kertajaya gang 3" atau "pohon tumbang jl manukan lor 4 tandes"'
              />
            </label>
            <div>
              <div className="flex items-baseline justify-between">
                <span className="label-isian">Titik dari pelapor (bila ada)</span>
                {!titikTeks && (
                  <button className="text-[11px] font-semibold text-muted underline hover:text-ink" onClick={() => setTitikTeks(CONTOH_TITIK)}>
                    isi contoh
                  </button>
                )}
              </div>
              <input
                className="isian"
                value={titikTeks}
                onChange={(e) => {
                  setTitikTeks(e.target.value);
                  bersihkan();
                }}
                placeholder="tempel share-lokasi WhatsApp, tautan Google Maps, -7.2575, 112.7521, atau plus code"
              />
              {titikTeks.trim() && (
                <div
                  className={`mt-1 flex items-center gap-2 rounded-md px-2 py-1.5 text-[12px] ${
                    titikSiap && !('galat' in titikSiap) ? 'bg-paper' : 'bg-accent-soft text-accent'
                  }`}
                >
                  {titikSiap && !('galat' in titikSiap) && bacaanTitik && 'titik' in bacaanTitik ? (
                    <>
                      <span className="min-w-0 flex-1">
                        <b>Terbaca dari {NAMA_ASAL[bacaanTitik.titik.asal]}:</b>{' '}
                        <span className="tabular">
                          {titikSiap.lat.toFixed(5)}, {titikSiap.lng.toFixed(5)}
                        </span>{' '}
                        · Kel. {titikSiap.kelurahan_nama}, Kec. {titikSiap.kecamatan_nama}
                      </span>
                      {hasil?.metode !== 'KOORDINAT' && (
                        <button className="tombol tombol-kecil shrink-0" onClick={pakaiTitik}>
                          Pakai titik ini
                        </button>
                      )}
                    </>
                  ) : (
                    <span>
                      {titikSiap && 'galat' in titikSiap
                        ? titikSiap.galat
                        : bacaanTitik && 'galat' in bacaanTitik
                          ? bacaanTitik.galat
                          : 'Belum terbaca sebagai koordinat. Contoh: -7.2575, 112.7521 · tautan maps.google.com/?q=… · 7°15\'27"S 112°45\'07"E · P6V2+4X'}
                    </span>
                  )}
                </div>
              )}
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_92px_112px] gap-2">
              <label>
                <span className="label-isian">Deskripsi</span>
                <input className="isian" value={deskripsi} onChange={(e) => setDeskripsi(e.target.value)} placeholder="opsional" />
              </label>
              <label>
                <span className="label-isian">Tinggi (cm)</span>
                <input type="number" min={0} className="isian tabular" value={tinggi} onChange={(e) => setTinggi(e.target.value)} />
              </label>
              <label>
                <span className="label-isian">Jenis</span>
                <select className="isian" value={jenis} onChange={(e) => setJenis(e.target.value as Kejadian['jenis'])}>
                  {URUTAN_JENIS.map((j) => (
                    <option key={j} value={j}>
                      {JENIS[j].label}
                    </option>
                  ))}
                  <option value="BANJIR">Banjir</option>
                </select>
              </label>
            </div>
            <div className="flex gap-2">
              <button className="tombol flex-1" onClick={terjemahkan} disabled={!teks.trim() && !titikTeks.trim()}>
                Terjemahkan lokasi
              </button>
              <button
                className="tombol tombol-garis"
                onClick={() => {
                  setTeks('');
                  setTitikTeks('');
                  bersihkan();
                }}
              >
                Bersihkan
              </button>
            </div>
            <p className="text-[11px] leading-snug text-muted">
              Urutan pencarian: koordinat/tautan dari pelapor → daftar kurasi (landmark, jalan rawan, 153 kelurahan) →{' '}
              {luas === 'memuat'
                ? 'memuat daftar jalan & tempat seluruh kota…'
                : luas === 'gagal'
                  ? 'daftar seluruh kota gagal dimuat'
                  : `${luas.jumlah.toLocaleString('id-ID')} jalan & tempat seluruh kota (OpenStreetMap, data contoh)`}{' '}
              → klik peta.
            </p>
          </div>
        </Kartu>

        {(analisis || hasil) && (
          <Kartu judul="Hasil penerjemah lokasi" aksi={analisis && <ChipPita pita={analisis.pita} />}>
            <div className="space-y-3">
              {analisis && (
                <div>
                  <div className="mb-1 flex items-baseline justify-between">
                    <span className="text-[12px] text-muted">
                      Keyakinan mesin
                      {analisis.lapis === 'SELURUH_KOTA' && ' · daftar seluruh kota'}
                      {analisis.lapis === 'KOORDINAT' && ' · koordinat pelapor'}
                    </span>
                    <span className="tabular text-[18px] font-bold">{koma(analisis.keyakinan)}</span>
                  </div>
                  <MeteranKeyakinan nilai={analisis.keyakinan} />
                </div>
              )}

              {analisis && !hasil && analisis.kandidat.length > 0 && (analisis.pita === 'SEDANG' || analisis.lapis === 'SELURUH_KOTA') && (
                <div>
                  <p className="mb-1.5 text-[13px] font-semibold">
                    {analisis.lapis === 'SELURUH_KOTA'
                      ? 'Ditemukan di daftar jalan & tempat seluruh kota (OSM, belum diverifikasi). Pilih yang benar:'
                      : 'Pilih salah satu kandidat (keyakinan sedang):'}
                  </p>
                  <ul className="space-y-1.5">
                    {analisis.kandidat.map((k, i) => {
                      const e = k.entri_id ? entriDariId(k.entri_id) : undefined;
                      return (
                        <li key={k.entri_id}>
                          <button
                            className="flex w-full items-start gap-2 rounded-md border border-line p-2 text-left hover:border-ink"
                            onClick={() => k.entri_id && setHasil(hasilDariKandidat(analisis, k.entri_id))}
                          >
                            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ink text-[11px] font-bold text-white">{i + 1}</span>
                            <span className="min-w-0 flex-1">
                              <span className="block font-semibold">{k.nama}</span>
                              <span className="text-[12px] text-muted">
                                {e ? ketJenis(e) : k.jenis} · Kel. {k.kelurahan_nama}, Kec. {k.kecamatan_nama}
                              </span>
                            </span>
                            <span className="tabular text-[13px] font-semibold">{koma(k.keyakinan)}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {analisis && !hasil && (analisis.pita === 'RENDAH' || modeKlik) && (
                <div className="rounded-md border-2 border-dashed border-accent bg-accent-soft p-2.5 text-[13px]">
                  <b className="text-accent">Tunjuk lokasinya.</b> Penerjemah tidak cukup yakin. Klik titik di peta, cari nama tempat di kotak
                  pencarian peta, atau minta pelapor mengirim share-lokasi WhatsApp lalu tempel tautannya di kolom <i>Titik dari pelapor</i>.
                </div>
              )}

              {hasil && (
                <div className="space-y-1 rounded-md bg-paper p-2.5 text-[13px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{hasil.cocok_dengan}</span>
                    <span className="rounded bg-g1 px-1.5 text-[11px] font-semibold">{hasil.jenis_cocok}</span>
                  </div>
                  <div>
                    Kel. {hasil.kelurahan_nama}, Kec. {hasil.kecamatan_nama} <span className="tabular text-muted">({hasil.kelurahan_code})</span>
                  </div>
                  <div className="tabular text-muted">
                    Sel H3 {hasil.h3_cell} · {hasil.lat.toFixed(5)}, {hasil.lng.toFixed(5)}
                  </div>
                  <div className="text-muted">
                    Lokasi {NAMA_METODE[hasil.metode ?? 'OTOMATIS']} · keyakinan {koma(hasil.keyakinan)}
                  </div>
                  <div className="text-muted">
                    Rumah pompa ≤ {formatJarak(PARAMS.RADIUS_ASET_M)}:{' '}
                    {pompaDekat.length ? pompaDekat.map((p) => `${p.aset.nama} (${formatJarak(p.jarak_m)})`).join(', ') : 'tidak ada'}
                  </div>
                  <button
                    className="text-[12px] font-semibold text-accent underline"
                    onClick={() => {
                      setHasil(null);
                      setModeKlik(true);
                    }}
                  >
                    Ubah lokasi (klik peta atau cari)
                  </button>
                </div>
              )}

              {analisis && (analisis.kata_arah.length > 0 || analisis.catatan.length > 0) && (
                <ul className="list-disc space-y-0.5 pl-4 text-[12px] text-muted">
                  {analisis.kata_arah.length > 0 && <li>Kata penunjuk arah dicatat, tidak dipakai mencocokkan: {analisis.kata_arah.join(', ')}</li>}
                  {analisis.catatan.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              )}
            </div>
          </Kartu>
        )}

        <div ref={aksiRef} className="scroll-mb-4">
          {hasil && duplikat.length > 0 && (
            <section className="rounded-lg border-2 border-warn bg-warn-soft p-3">
              <p className="font-semibold">
                Kemungkinan sama dengan {duplikat[0].kejadian.event_id} ({formatJarak(duplikat[0].jarak_m)},{' '}
                {selisihKata(duplikat[0].kejadian.waktu_lapor, waktuMs)} {Date.parse(duplikat[0].kejadian.waktu_lapor) <= waktuMs ? 'lalu' : 'sesudahnya'})
              </p>
              <p className="mt-0.5 text-[12px] text-muted">
                Kejadian AKTIF di sel yang sama atau 6 sel tetangga dalam {PARAMS.DEDUP_MENIT} menit.
                {duplikat.length > 1 && ` Ada ${duplikat.length - 1} kandidat lain.`}
              </p>
              <div className="mt-2 flex gap-2">
                <button className="tombol" onClick={() => gabung(duplikat[0].kejadian.event_id)}>
                  Gabungkan
                </button>
                <button className="tombol tombol-garis" onClick={terbitkanBaru}>
                  Tetap buat baru
                </button>
              </div>
            </section>
          )}

          {hasil && duplikat.length === 0 && (
            <button className="tombol tombol-merah w-full py-3 text-[15px]" onClick={terbitkanBaru}>
              Terbitkan event_id
            </button>
          )}
        </div>
      </div>

      <Kartu
        judul={hasil && !modeKlik ? 'Peta' : 'Peta · klik untuk menandai lokasi kejadian'}
        aksi={
          hasil &&
          !modeKlik && (
            <button
              className="tombol tombol-garis tombol-kecil"
              onClick={() => {
                setHasil(null);
                setModeKlik(true);
              }}
            >
              Ubah titik
            </button>
          )
        }
        isiClass="p-0"
        className="sticky top-[76px] h-[calc(100vh-96px)]"
      >
        <div className="relative h-full">
          <PetaH3
            sel={sel}
            aset={asetPeta}
            titik={titik}
            pusat={pusat}
            zoom={zoom}
            tinggi="100%"
            onKlikPeta={klikPeta}
            kursorSilang={!hasil || modeKlik}
            posisiZoom="bottomright"
            garisBatas={GARIS_KOTA}
          />
          {(!hasil || modeKlik) && (
            <div className="absolute left-3 top-3 z-[1100] w-[min(380px,calc(100%-24px))]">
              <div className="flex items-center gap-2 rounded-lg bg-white px-3 shadow-lg ring-1 ring-black/10">
                <span className="text-muted" aria-hidden>
                  ⌕
                </span>
                <input
                  className="min-w-0 flex-1 bg-transparent py-2.5 text-[14px] outline-none"
                  value={cari}
                  onChange={(e) => setCari(e.target.value)}
                  placeholder="Cari jalan, sekolah, masjid, pasar, kampung, kelurahan…"
                />
                {cari && (
                  <button className="text-[12px] text-muted hover:text-ink" onClick={() => setCari('')} aria-label="Hapus pencarian">
                    ✕
                  </button>
                )}
              </div>
              {cari.trim().length >= 3 && (
                <ul className="anim-masuk mt-1 max-h-[340px] divide-y divide-line overflow-auto rounded-lg bg-white shadow-xl ring-1 ring-black/10">
                  {hasilCari.length === 0 && (
                    <li className="px-3 py-2.5 text-[12px] text-muted">
                      Tidak ditemukan{luas === 'memuat' ? ' (daftar seluruh kota masih dimuat)' : ''}. Klik langsung di peta.
                    </li>
                  )}
                  {hasilCari.map((item) => (
                    <li key={item.id}>
                      <button className="w-full px-3 py-2 text-left hover:bg-paper" onClick={() => pilihDariCari(item)}>
                        <span className="block text-[13px] font-semibold leading-tight">{namaEntri(item)}</span>
                        <span className="text-[11px] text-muted">
                          {ketJenis(item)} · Kel. {item.kelurahan_nama}, Kec. {item.kecamatan_nama}
                          {item.id.startsWith('GZ-OSM') ? ' · OSM' : ''}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {(!hasil || modeKlik) && !cari && (
            <div className="pointer-events-none absolute bottom-4 left-1/2 z-[1100] -translate-x-1/2 rounded-full bg-ink/90 px-4 py-2 text-[12px] font-semibold text-white shadow-lg">
              Klik peta untuk menandai lokasi · garis putus-putus = batas Kota Surabaya
            </div>
          )}
        </div>
      </Kartu>
    </div>
  );
}
