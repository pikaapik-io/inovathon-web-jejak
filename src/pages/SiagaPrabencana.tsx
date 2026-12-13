// Siaga Prabencana: prakiraan BMKG (atau skenario latihan) × peta risiko KRB BPBD → kelurahan mana yang
// perlu diwaspadai, rumah pompa mana yang mulai meluap, posko mana yang perlu disiagakan, lalu peringatan
// dini dikirim ke OPD dan kelurahan. Semua keputusan tercatat (akar masalah 2), status memakai kode
// kelurahan Kemendagri dan asset_id pompa/posko (akar masalah 1), sumber tiap angka berlabel (akar masalah 3).

import L from 'leaflet';
import { useEffect, useMemo, useState } from 'react';
import { MapContainer, Marker, Polygon, Polyline, TileLayer, Tooltip, useMap, ZoomControl } from 'react-leaflet';
import Ikon from '../components/Ikon';
import { svgIkon } from '../components/Ikon';
import { LencanaLabel } from '../components/ui';
import { PARAMS } from '../config/params';
import { GARIS_KOTA, WILAYAH, batasKelurahan } from '../data';
import { PATAHAN, POSKO, SUMBER_RISIKO, indeksRisiko, kelasRisiko } from '../data/bpbd';
import { useSekarang } from '../hooks/useData';
import { ATRIBUSI_BMKG, SKENARIO_CUACA, buatSkenario, muatBMKG, type JenisSkenario, type PrakiraanKota } from '../lib/cuaca';
import {
  KATA_TINGKAT, PARAMS_SIAGA, URUT_TINGKAT, WARNA_TINGKAT, pusatKelurahan, statusKelurahan, statusPompa, usulanPraPosisi,
  type StatusKelurahan, type StatusPompa, type Tingkat, type UsulanPosko,
} from '../lib/siaga';
import { jamWIB, tanggalWIB } from '../lib/waktu';
import { useKomando } from '../store/useKomando';
import { NAMA_PERAN, useJejak, useToast } from '../store/useJejak';

type Sumber = 'BMKG' | JenisSkenario;
type Lapisan = 'BANJIR' | 'ANGIN' | 'GEMPA';

const WARNA_POMPA: Record<StatusPompa['status'], string> = { NORMAL: '#1D4ED8', WASPADA: '#E3B505', SIAGA: '#EA7A0C', MELUAP: '#C8102E' };
const KATA_POMPA: Record<StatusPompa['status'], string> = { NORMAL: 'Normal', WASPADA: 'Waspada', SIAGA: 'Mendekati batas', MELUAP: 'Mulai meluap' };

const ikonCache = new Map<string, L.DivIcon>();
function ikonPompa(s: StatusPompa['status']) {
  let i = ikonCache.get(s);
  if (!i) {
    i = L.divIcon({ className: 'ikon-aset', iconSize: [14, 14], iconAnchor: [7, 7], html: `<div class="pompa-sensor ${s === 'MELUAP' ? 'meluap' : ''}" style="background:${WARNA_POMPA[s]}"></div>` });
    ikonCache.set(s, i);
  }
  return i;
}
function ikonPosko(nama: string, personel: number, siaga: boolean) {
  const k = `p-${nama}-${personel}-${siaga}`;
  let i = ikonCache.get(k);
  if (!i) {
    i = L.divIcon({
      className: 'ikon-aset',
      iconSize: [150, 24],
      iconAnchor: [10, 12],
      html: `<div class="posko ${siaga ? 'siaga' : ''}">${svgIkon('perisai', 12, '#fff', 2.4)}<span>${nama.replace('Posko Terpadu ', '').replace('Surabaya ', 'Sby ')}</span><span class="n">${personel}</span></div>`,
    });
    ikonCache.set(k, i);
  }
  return i;
}

function Pandang({ pusat, kunci }: { pusat: [number, number] | null; kunci: string }) {
  const map = useMap();
  useEffect(() => {
    if (pusat) map.flyTo(pusat, 14, { duration: 0.7 });
  }, [kunci]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export default function SiagaPrabencana() {
  const sekarang = useSekarang(30_000);
  const peran = useJejak((s) => s.peran);
  const siaga = useKomando((s) => s.siaga);
  const riwayat = useKomando((s) => s.peringatan);
  const tampilkan = useToast((s) => s.tampilkan);

  const [sumber, setSumber] = useState<Sumber>('BMKG');
  const [bmkg, setBmkg] = useState<PrakiraanKota | null>(null);
  const [muat, setMuat] = useState<{ selesai: number; total: number } | null>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const [iWaktu, setIWaktu] = useState(0);
  const [main, setMain] = useState(false);
  const [lapisan, setLapisan] = useState<Lapisan>('BANJIR');
  const [pilihKel, setPilihKel] = useState<string | null>(null);
  const [modal, setModal] = useState(false);

  // --------------------------------------------------------------- data cuaca
  function ambilBMKG() {
    setGalat(null);
    setMuat({ selesai: 0, total: 31 });
    const ac = new AbortController();
    muatBMKG((selesai, total) => setMuat({ selesai, total }), ac.signal)
      .then((p) => {
        if (ac.signal.aborted) return;
        setBmkg(p);
        setGalat(null);
        setMuat(null);
      })
      .catch((e: Error) => {
        if (ac.signal.aborted) return;
        setMuat(null);
        setGalat(`${e.message}. Periksa koneksi internet, atau pakai skenario latihan.`);
      });
    return ac;
  }
  useEffect(() => {
    const ac = ambilBMKG();
    return () => ac.abort();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const prakiraan: PrakiraanKota | null = useMemo(() => {
    if (sumber === 'BMKG') return bmkg;
    return buatSkenario(sumber, Date.now(), pusatKelurahan);
  }, [sumber, bmkg]);

  // waktu awal: slot yang sedang berjalan (BMKG) atau 3 jam sebelum puncak (skenario)
  useEffect(() => {
    if (!prakiraan) return;
    const t = Date.now();
    let i = 0;
    prakiraan.waktu.forEach((w, k) => w <= t && (i = k));
    setIWaktu(i);
  }, [prakiraan]);

  useEffect(() => {
    if (!main || !prakiraan) return;
    const id = setInterval(() => setIWaktu((i) => (i + 1 >= prakiraan.waktu.length ? 0 : i + 1)), 1100);
    return () => clearInterval(id);
  }, [main, prakiraan]);

  const t = prakiraan?.waktu[iWaktu] ?? sekarang;
  const kel = useMemo(() => (prakiraan ? statusKelurahan(prakiraan, t) : []), [prakiraan, t]);
  const pompa = useMemo(() => (prakiraan ? statusPompa(prakiraan, t, prakiraan.waktu[iWaktu - 1]) : []), [prakiraan, t, iWaktu]);
  const usulan = useMemo(() => usulanPraPosisi(kel, pompa), [kel, pompa]);
  const perKode = useMemo(() => new Map(kel.map((k) => [k.kode, k])), [kel]);

  const hitungTingkat = (f: (k: StatusKelurahan) => Tingkat) => {
    const c: Record<Tingkat, number> = { NORMAL: 0, WASPADA: 0, SIAGA: 0, AWAS: 0 };
    for (const k of kel) c[f(k)]++;
    return c;
  };
  const cBanjir = hitungTingkat((k) => k.banjir);
  const cAngin = hitungTingkat((k) => k.angin_status);
  const pompaKritis = pompa.filter((p) => p.status === 'MELUAP' || p.status === 'SIAGA').sort((a, b) => b.muka - a.muka);
  const daftar = kel
    .filter((k) => (lapisan === 'ANGIN' ? k.angin_status : k.banjir) !== 'NORMAL')
    .sort((a, b) => (lapisan === 'ANGIN' ? b.skorAngin - a.skorAngin : b.skorBanjir - a.skorBanjir));

  // grafik hujan kota per slot
  const grafik = useMemo(() => {
    if (!prakiraan) return [];
    return prakiraan.waktu.map((w) => {
      let maks = 0;
      let jml = 0;
      let angin = 0;
      for (const s of prakiraan.perKecamatan.values()) {
        const x = s.find((q) => q.waktu === w);
        if (x) {
          maks = Math.max(maks, x.tp);
          jml += x.tp;
          angin = Math.max(angin, x.ws);
        }
      }
      return { w, maks, rata: jml / Math.max(1, prakiraan.perKecamatan.size), angin };
    });
  }, [prakiraan]);
  const maksGrafik = Math.max(10, ...grafik.map((g) => g.maks));
  const iPuncak = grafik.reduce((b, g, i) => (g.maks > (grafik[b]?.maks ?? -1) ? i : b), 0);
  const puncak = grafik[iPuncak];
  const statusPuncak = useMemo(() => {
    if (!prakiraan || !puncak) return null;
    const st = statusKelurahan(prakiraan, puncak.w);
    return { awas: st.filter((k) => k.tingkat === 'AWAS').length, siaga: st.filter((k) => k.tingkat === 'SIAGA').length, waspada: st.filter((k) => k.tingkat === 'WASPADA').length };
  }, [prakiraan, puncak]);

  const kelTerpilih = pilihKel ? perKode.get(pilihKel) ?? null : null;
  const pusatPilih = pilihKel ? pusatKelurahan.get(pilihKel) : null;

  function siagakan(u: UsulanPosko) {
    useKomando.getState().siagakanPosko(u.posko.id, `${u.personel} personel siaga untuk ${u.kelurahan.length} kelurahan`);
    tampilkan(`${u.posko.nama.replace('Posko Terpadu ', 'Posko ')} disiagakan (${u.personel} personel).`);
  }

  function kirim(pesan: string, penerima: string[]) {
    const awas = kel.filter((k) => k.tingkat === 'AWAS');
    const siagaK = kel.filter((k) => k.tingkat === 'SIAGA');
    const tingkat: 'WASPADA' | 'SIAGA' | 'AWAS' = awas.length ? 'AWAS' : siagaK.length ? 'SIAGA' : 'WASPADA';
    useKomando.getState().kirimPeringatan({
      id: `PD-${Date.now()}`,
      waktu: Date.now(),
      sumber_cuaca: prakiraan?.sumber ?? 'SKENARIO',
      judul: `${KATA_TINGKAT[tingkat]} ${lapisan === 'ANGIN' ? 'angin kencang' : 'banjir'} · ${tanggalWIB(t)} ${jamWIB(t)}`,
      tingkat,
      kelurahan: [...awas, ...siagaK].map((k) => k.kode),
      pompa: pompaKritis.map((p) => p.rp.asset_id),
      posko: usulan.map((u) => u.posko.id),
      penerima,
      pesan,
      oleh: NAMA_PERAN[peran],
    });
    setModal(false);
    tampilkan(`Peringatan dini terkirim ke ${penerima.length} penerima.`);
  }

  const labelSumber = prakiraan?.sumber === 'BMKG' ? 'AKTUAL' : 'CONTOH';

  return (
    <div className="-m-5 flex h-[calc(100vh-56px)] min-h-[640px] flex-col">
      {/* bilah atas */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-card px-4 py-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-warn text-ink">
            <Ikon nama="awas" ukuran={17} />
          </span>
          <div className="leading-tight">
            <div className="text-[15px] font-bold">Siaga Prabencana</div>
            <div className="text-[11px] text-muted">prakiraan cuaca × peta risiko KRB → peringatan dini per kelurahan</div>
          </div>
        </div>
        <div className="flex items-center gap-1 rounded-lg bg-paper p-1 text-[12px] font-semibold">
          <button onClick={() => setSumber('BMKG')} className={`rounded-md px-2.5 py-1 ${sumber === 'BMKG' ? 'bg-ink text-white' : 'hover:bg-white'}`}>
            BMKG langsung
          </button>
          {(Object.keys(SKENARIO_CUACA) as JenisSkenario[]).map((k) => (
            <button key={k} onClick={() => setSumber(k)} title={SKENARIO_CUACA[k].ket} className={`rounded-md px-2.5 py-1 ${sumber === k ? 'bg-ink text-white' : 'hover:bg-white'}`}>
              {SKENARIO_CUACA[k].label}
            </button>
          ))}
        </div>
        <LencanaLabel label={labelSumber} />
        {sumber === 'BMKG' && muat && (
          <span className="flex items-center gap-1.5 text-[12px] text-muted">
            <span className="h-3 w-3 rounded-full border-2 border-g2 border-t-ink putar" /> mengambil BMKG {muat.selesai}/{muat.total} kecamatan
          </span>
        )}
        {sumber === 'BMKG' && galat && (
          <span className="text-[12px] text-accent">
            {galat}{' '}
            <button className="underline" onClick={() => ambilBMKG()}>
              coba lagi
            </button>
          </span>
        )}
        {sumber === 'BMKG' && bmkg && !muat && <span className="text-[11px] text-muted">diambil {jamWIB(bmkg.diambil)} WIB · 31 kecamatan</span>}
        <div className="ml-auto flex items-center gap-1 rounded-lg bg-paper p-1 text-[12px] font-semibold">
          {(
            [
              ['BANJIR', 'Banjir', 'air'],
              ['ANGIN', 'Angin / pohon', 'pohon'],
              ['GEMPA', 'Patahan', 'gelombang'],
            ] as const
          ).map(([k, l, i]) => (
            <button key={k} onClick={() => setLapisan(k)} className={`flex items-center gap-1 rounded-md px-2.5 py-1 ${lapisan === k ? 'bg-ink text-white' : 'hover:bg-white'}`}>
              <Ikon nama={i} ukuran={12} /> {l}
            </button>
          ))}
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_420px]">
        {/* --------------------------------------------------------- peta */}
        <section className="relative min-h-0">
          <MapContainer center={PARAMS.MAP_CENTER} zoom={12} minZoom={10} zoomControl={false} style={{ height: '100%', width: '100%' }}>
            <ZoomControl position="bottomright" />
            <TileLayer url={PARAMS.BASEMAP.url} maxZoom={19} crossOrigin className="peta-dasar" attribution={PARAMS.BASEMAP.atribusi} />
            <Pandang pusat={pusatPilih ? [pusatPilih.lat, pusatPilih.lng] : null} kunci={pilihKel ?? ''} />
            <Polyline positions={GARIS_KOTA} interactive={false} pathOptions={{ color: '#111', weight: 1.6, opacity: 0.55, dashArray: '6 5' }} />
            {WILAYAH.kelurahan.map((k) => {
              const s = perKode.get(k.kode);
              const ring = batasKelurahan(k.kode);
              if (!ring.length || !s) return null;
              let warna = '#000';
              let isi = 0;
              if (lapisan === 'GEMPA') {
                const r = indeksRisiko(k.kode, 'LIKUEFAKSI');
                warna = r > 0.6 ? '#C8102E' : r >= 0.3 ? '#EA7A0C' : '#E3B505';
                isi = 0.08 + r * 0.45;
              } else {
                const tk = lapisan === 'ANGIN' ? s.angin_status : s.banjir;
                // kelurahan normal: abu-abu sebanding risiko KRB (kerentanan dasar tanpa hujan)
                const dasar = lapisan === 'ANGIN' ? s.risikoCuaca : s.risikoBanjir;
                warna = tk === 'NORMAL' ? '#475569' : WARNA_TINGKAT[tk];
                isi = tk === 'NORMAL' ? 0.03 + 0.25 * Math.min(1, dasar / 0.7) : tk === 'WASPADA' ? 0.32 : tk === 'SIAGA' ? 0.45 : 0.58;
              }
              const dipilih = k.kode === pilihKel;
              return (
                <Polygon
                  key={k.kode}
                  positions={ring}
                  eventHandlers={{ click: () => setPilihKel(k.kode) }}
                  pathOptions={{ color: dipilih ? '#111' : warna, weight: dipilih ? 3 : 0.8, opacity: dipilih ? 1 : 0.5, fillColor: warna, fillOpacity: isi }}
                >
                  <Tooltip sticky>
                    <b>{k.nama}</b> · {s.kecamatan}
                    <br />
                    {lapisan === 'GEMPA' ? (
                      <>Likuefaksi KRB {indeksRisiko(k.kode, 'LIKUEFAKSI').toFixed(2)}</>
                    ) : lapisan === 'ANGIN' ? (
                      <>
                        {KATA_TINGKAT[s.angin_status]} · angin {s.angin} km/jam · risiko cuaca ekstrem {s.risikoCuaca.toFixed(2)}
                      </>
                    ) : (
                      <>
                        {KATA_TINGKAT[s.banjir]} · hujan {s.hujan3} mm/3 jam ({Math.round(s.hujan24)} mm/24 jam) · risiko banjir {s.risikoBanjir.toFixed(2)}
                      </>
                    )}
                  </Tooltip>
                </Polygon>
              );
            })}
            {lapisan === 'GEMPA' &&
              PATAHAN.map((p) => (
                <Polyline key={p.id} positions={p.garis} pathOptions={{ color: '#7C2D12', weight: 4, dashArray: '12 6' }}>
                  <Tooltip sticky>
                    <b>{p.nama}</b> · segmen {p.segmen}
                    <br />
                    {(p.panjang_m / 1000).toFixed(1)} km · magnitudo maks {p.mmax}
                  </Tooltip>
                </Polyline>
              ))}
            {lapisan === 'BANJIR' &&
              pompa.map((p) => (
                <Marker key={p.rp.asset_id} position={[p.rp.lat, p.rp.lng]} icon={ikonPompa(p.status)} zIndexOffset={p.status === 'MELUAP' ? 500 : 0}>
                  <Tooltip direction="top" offset={[0, -6]}>
                    <b>{p.rp.nama}</b> · {p.rp.asset_id}
                    <br />
                    Muka air {p.muka}% batas ({KATA_POMPA[p.status].toLowerCase()}){p.naik ? ` · ${p.naik > 0 ? '+' : ''}${p.naik} dari 3 jam lalu` : ''}
                    <br />
                    <i>muka air = data contoh (belum ada sensor)</i>
                  </Tooltip>
                </Marker>
              ))}
            {POSKO.map((p) => (
              <Marker key={p.id} position={[p.lat, p.lng]} icon={ikonPosko(p.nama, p.personel, !!siaga[p.id])} zIndexOffset={600}>
                <Tooltip direction="top" offset={[40, -10]}>
                  <b>{p.nama}</b>
                  <br />
                  {siaga[p.id] ? `Disiagakan ${jamWIB(siaga[p.id].waktu)}: ${siaga[p.id].ket}` : `${p.personel} personel`}
                </Tooltip>
              </Marker>
            ))}
          </MapContainer>

          {/* garis waktu */}
          {prakiraan && (
            <div className="absolute inset-x-3 bottom-3 z-[600] rounded-xl bg-white/95 p-3 shadow-lg">
              <div className="flex items-center gap-3">
                <button className="tombol tombol-kecil" onClick={() => setMain((m) => !m)} title={main ? 'Jeda' : 'Putar garis waktu'}>
                  <Ikon nama={main ? 'henti' : 'putar'} ukuran={12} />
                </button>
                <div className="min-w-[150px] leading-tight">
                  <div className="text-[15px] font-bold tabular">
                    {tanggalWIB(t)} · {jamWIB(t)}
                  </div>
                  <div className="text-[11px] text-muted">
                    {t < sekarang - 3 * 3600_000 ? 'sudah lewat' : t <= sekarang ? 'sekarang' : t - sekarang < 3600_000 ? 'kurang dari 1 jam lagi' : `${Math.round((t - sekarang) / 3600_000)} jam lagi`} · per 3 jam
                  </div>
                </div>
                <div className="flex h-12 min-w-0 flex-1 items-end gap-[2px]">
                  {grafik.map((g, i) => (
                    <button
                      key={g.w}
                      onClick={() => {
                        setIWaktu(i);
                        setMain(false);
                      }}
                      title={`${tanggalWIB(g.w)} ${jamWIB(g.w)} · hujan maks ${g.maks} mm/3 jam · angin maks ${g.angin} km/jam`}
                      className={`relative flex h-full flex-1 items-end rounded-sm ${i === iWaktu ? 'bg-ink/10 ring-1 ring-ink' : 'hover:bg-g1'}`}
                    >
                      <span
                        className="block w-full rounded-sm batang-isi"
                        style={{
                          height: `${Math.max(3, (g.maks / maksGrafik) * 100)}%`,
                          background: g.maks >= 30 ? '#C8102E' : g.maks >= 15 ? '#EA7A0C' : g.maks >= 3 ? '#1D4ED8' : '#cfd8e3',
                        }}
                      />
                      {new Date(g.w + 7 * 3600_000).getUTCHours() < 3 && <span className="absolute -top-0.5 left-0 h-[calc(100%+4px)] border-l border-dashed border-g3" />}
                    </button>
                  ))}
                </div>
                <div className="w-[120px] text-[11px] leading-tight text-muted">
                  batang = hujan tertinggi antarkecamatan (mm/3 jam)
                  <div className="mt-0.5">
                    {prakiraan.sumber === 'BMKG' ? 'BMKG' : 'skenario'} · {prakiraan.waktu.length} slot
                  </div>
                </div>
              </div>
            </div>
          )}
          {/* legenda */}
          <div className="pointer-events-none absolute left-3 top-3 z-[600] rounded-lg bg-white/95 p-2 text-[11px] shadow">
            {lapisan === 'GEMPA' ? (
              <>
                <div className="font-semibold">Kerentanan likuefaksi (KRB)</div>
                <div className="flex items-center gap-1">
                  <i className="inline-block h-2.5 w-6 rounded-sm" style={{ background: 'linear-gradient(90deg,#E3B505,#EA7A0C,#C8102E)' }} /> rendah → tinggi
                </div>
                <div className="flex items-center gap-1">
                  <i className="inline-block h-0.5 w-6" style={{ background: '#7C2D12' }} /> patahan aktif (BPBD)
                </div>
              </>
            ) : (
              <>
                <div className="font-semibold">{lapisan === 'ANGIN' ? 'Angin kencang / pohon tumbang' : 'Status banjir kelurahan'}</div>
                <div className="flex items-center gap-1">
                  <i className="inline-block h-2.5 w-6 rounded-sm" style={{ background: 'linear-gradient(90deg,#47556910,#47556966)' }} /> Normal (gelap = risiko KRB tinggi)
                </div>
                {URUT_TINGKAT.slice(1).map((k) => (
                  <div key={k} className="flex items-center gap-1">
                    <i className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: WARNA_TINGKAT[k] }} /> {KATA_TINGKAT[k]}
                  </div>
                ))}
                {lapisan === 'BANJIR' && (
                  <div className="mt-1 border-t border-line pt-1">
                    <div className="font-semibold">Rumah pompa (83)</div>
                    {(Object.keys(WARNA_POMPA) as StatusPompa['status'][]).map((k) => (
                      <div key={k} className="flex items-center gap-1">
                        <i className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: WARNA_POMPA[k] }} /> {KATA_POMPA[k]}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </section>

        {/* --------------------------------------------------------- panel kanan */}
        <aside className="flex min-h-0 flex-col border-l border-line bg-card">
          <div className="min-h-0 flex-1 overflow-y-auto">
            {!prakiraan && (
              <div className="p-4 text-[13px] text-muted">
                {muat ? 'Mengambil prakiraan BMKG…' : 'Prakiraan belum tersedia. Pilih skenario latihan di atas.'}
              </div>
            )}
            {prakiraan && (
              <>
                <div className="grid grid-cols-4 gap-2 border-b border-line p-3">
                  {(['AWAS', 'SIAGA', 'WASPADA'] as Tingkat[]).map((k) => (
                    <div key={k} className="rounded-lg p-2 text-center" style={{ background: `${WARNA_TINGKAT[k]}1f` }}>
                      <div className="text-[20px] font-extrabold tabular" style={{ color: WARNA_TINGKAT[k] }}>
                        {lapisan === 'ANGIN' ? cAngin[k] : cBanjir[k]}
                      </div>
                      <div className="text-[10.5px] font-semibold uppercase tracking-wide">{KATA_TINGKAT[k]}</div>
                    </div>
                  ))}
                  <div className="rounded-lg bg-paper p-2 text-center">
                    <div className={`text-[20px] font-extrabold tabular ${pompaKritis.length ? 'text-accent' : ''}`}>{pompaKritis.length}</div>
                    <div className="text-[10.5px] font-semibold uppercase leading-tight tracking-wide">pompa kritis</div>
                  </div>
                  {puncak && statusPuncak && (
                    <div className="col-span-4 flex items-center gap-2 rounded-lg border border-line px-2 py-1.5 text-[12px]">
                      <span className="min-w-0 flex-1 leading-snug">
                        <b>Puncak {prakiraan.waktu.length * 3} jam:</b> {tanggalWIB(puncak.w)} {jamWIB(puncak.w)}, hujan maks {puncak.maks} mm/3 jam, angin {puncak.angin} km/jam
                        {' · '}
                        {statusPuncak.awas + statusPuncak.siaga + statusPuncak.waspada === 0 ? (
                          <span className="text-muted">semua kelurahan normal</span>
                        ) : (
                          <span>
                            {statusPuncak.awas} awas, {statusPuncak.siaga} siaga, {statusPuncak.waspada} waspada
                          </span>
                        )}
                      </span>
                      {iPuncak !== iWaktu && (
                        <button
                          className="tombol tombol-garis tombol-kecil shrink-0"
                          onClick={() => {
                            setIWaktu(iPuncak);
                            setMain(false);
                          }}
                        >
                          Lihat puncak
                        </button>
                      )}
                    </div>
                  )}
                  <div className="col-span-4 text-[11px] leading-snug text-muted">
                    {lapisan === 'ANGIN' ? 'kelurahan berisiko pohon tumbang' : 'kelurahan'} pada {tanggalWIB(t)} {jamWIB(t)} WIB · {prakiraan.sumber === 'BMKG' ? ATRIBUSI_BMKG : prakiraan.catatan[0]}
                  </div>
                </div>

                {kelTerpilih && <DetailKelurahan k={kelTerpilih} pompa={pompa.filter((p) => p.rp.kelurahan_code === kelTerpilih.kode)} onTutup={() => setPilihKel(null)} />}

                {lapisan === 'GEMPA' ? (
                  <PanelGempa onPilih={setPilihKel} />
                ) : (
                  <>
                    <Bagian judul={lapisan === 'ANGIN' ? 'Kelurahan rawan pohon tumbang' : 'Kelurahan perlu diwaspadai'} label="ASUMSI">
                      {daftar.length === 0 && <div className="text-[12.5px] text-muted">Tidak ada kelurahan di atas ambang waspada pada jam ini.</div>}
                      <ul className="space-y-0.5">
                        {daftar.slice(0, 12).map((k) => {
                          const tk = lapisan === 'ANGIN' ? k.angin_status : k.banjir;
                          return (
                            <li key={k.kode}>
                              <button onClick={() => setPilihKel(k.kode)} className={`flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left text-[12.5px] hover:bg-paper ${k.kode === pilihKel ? 'bg-paper' : ''}`}>
                                <span className="w-[62px] shrink-0 rounded px-1 text-center text-[10px] font-bold uppercase text-white" style={{ background: WARNA_TINGKAT[tk] }}>
                                  {KATA_TINGKAT[tk]}
                                </span>
                                <span className="min-w-0 flex-1 truncate">
                                  <b>{k.nama}</b> <span className="text-muted">· {k.kecamatan}</span>
                                </span>
                                <span className="shrink-0 tabular text-[11px] text-muted">{lapisan === 'ANGIN' ? `${k.angin} km/j` : `${k.hujan3} mm · KRB ${k.risikoBanjir.toFixed(2)}`}</span>
                              </button>
                            </li>
                          );
                        })}
                        {daftar.length > 12 && <li className="pl-2 text-[11px] text-muted">+{daftar.length - 12} kelurahan lain</li>}
                      </ul>
                    </Bagian>

                    {lapisan === 'BANJIR' && (
                      <Bagian judul="Rumah pompa mulai meluap" label="CONTOH">
                        {pompaKritis.length === 0 && <div className="text-[12.5px] text-muted">Semua rumah pompa di bawah {PARAMS_SIAGA.POMPA.SIAGA}% batas.</div>}
                        <ul className="space-y-1">
                          {pompaKritis.slice(0, 8).map((p) => (
                            <li key={p.rp.asset_id} className="text-[12.5px]">
                              <div className="flex items-center gap-2">
                                <span className="min-w-0 flex-1 truncate">
                                  <b>{p.rp.nama}</b> <span className="text-muted">· {p.rp.asset_id}</span>
                                </span>
                                <span className="shrink-0 text-[11px] font-semibold" style={{ color: WARNA_POMPA[p.status] }}>
                                  {KATA_POMPA[p.status]}
                                </span>
                              </div>
                              <div className="mt-0.5 flex items-center gap-2">
                                <div className="h-1.5 flex-1 overflow-hidden rounded bg-g1">
                                  <div className="h-full rounded batang-isi" style={{ width: `${Math.min(100, p.muka)}%`, background: WARNA_POMPA[p.status] }} />
                                </div>
                                <span className="w-[70px] text-right text-[11px] tabular text-muted">
                                  {p.muka}% {p.naik > 0 ? `▲${p.naik}` : ''}
                                </span>
                              </div>
                            </li>
                          ))}
                        </ul>
                        <p className="mt-1.5 text-[11px] leading-snug text-muted">
                          Lokasi 83 rumah pompa = FAKTA (Data Rumah Pompa 2025). Muka air = DATA CONTOH: berkas BPBD belum memuat sensor tinggi air dan kapasitas pompa.
                        </p>
                      </Bagian>
                    )}

                    <Bagian judul="Usulan pra-posisi posko" label="ASUMSI">
                      {usulan.length === 0 && <div className="text-[12.5px] text-muted">Belum perlu menyiagakan posko pada jam ini.</div>}
                      <ul className="space-y-2">
                        {usulan.map((u) => (
                          <li key={u.posko.id} className="rounded-lg border border-line p-2.5 text-[12.5px]">
                            <div className="flex items-center gap-2">
                              <span className="h-2.5 w-2.5 rounded-full" style={{ background: WARNA_TINGKAT[u.tingkat] }} />
                              <b className="flex-1">{u.posko.nama.replace('Posko Terpadu ', 'Posko ')}</b>
                              {siaga[u.posko.id] ? (
                                <span className="text-[11px] font-semibold text-[#8a6200]">disiagakan {jamWIB(siaga[u.posko.id].waktu)}</span>
                              ) : (
                                <button className="tombol tombol-kecil" onClick={() => siagakan(u)}>
                                  Siagakan
                                </button>
                              )}
                            </div>
                            <div className="mt-1">
                              {u.personel} personel siaga untuk {u.kelurahan.length} kelurahan: {u.kelurahan.slice(0, 4).map((k) => k.nama).join(', ')}
                              {u.kelurahan.length > 4 ? ` +${u.kelurahan.length - 4}` : ''}
                            </div>
                            {u.personel_perlu > u.personel && (
                              <div className="text-accent">
                                Kurang {u.personel_perlu - u.personel} personel: tambah dari posko yang tidak terdampak, TRC, atau relawan (Tagana/KSB).
                              </div>
                            )}
                            {u.alat.length > 0 && (
                              <div className="text-muted">
                                Siapkan:{' '}
                                {u.alat
                                  .map((a) => `${a.label.toLowerCase()} ${a.jumlah}${a.stok >= a.jumlah ? '' : a.dari_gudang ? ` (${Math.min(a.stok, a.jumlah)} di posko, ${a.dari_gudang} dari gudang Jemursari)` : ' (stok kurang)'}`)
                                  .join(', ')}
                              </div>
                            )}
                            {u.pompa.length > 0 && <div className="text-muted">Minta DSDABM cek: {u.pompa.slice(0, 3).map((p) => p.rp.nama).join(', ')}</div>}
                          </li>
                        ))}
                      </ul>
                    </Bagian>
                  </>
                )}

                {riwayat.length > 0 && (
                  <Bagian judul="Peringatan terkirim">
                    <ul className="space-y-1.5">
                      {riwayat.slice(0, 5).map((r) => (
                        <li key={r.id} className="text-[12px]">
                          <div className="flex items-center gap-1.5">
                            <span className="rounded px-1 text-[10px] font-bold text-white" style={{ background: WARNA_TINGKAT[r.tingkat] }}>
                              {r.tingkat}
                            </span>
                            <b className="truncate">{r.judul}</b>
                          </div>
                          <div className="text-muted">
                            dikirim {jamWIB(r.waktu)} oleh {r.oleh} ke {r.penerima.length} penerima · sumber {r.sumber_cuaca === 'BMKG' ? 'BMKG' : 'skenario latihan'}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </Bagian>
                )}
              </>
            )}
          </div>
          {prakiraan && lapisan !== 'GEMPA' && (
            <div className="border-t border-line bg-paper p-3">
              <button className="tombol w-full py-2.5 text-[14px]" disabled={daftar.length === 0 && pompaKritis.length === 0} onClick={() => setModal(true)}>
                <Ikon nama="awas" ukuran={15} /> Kirim peringatan dini ke OPD & kelurahan
              </button>
            </div>
          )}
        </aside>
      </div>

      {modal && prakiraan && (
        <ModalPeringatan
          t={t}
          sumber={prakiraan.sumber}
          lapisan={lapisan}
          kel={kel}
          pompa={pompaKritis}
          usulan={usulan}
          onBatal={() => setModal(false)}
          onKirim={kirim}
        />
      )}
    </div>
  );
}

function Bagian({ judul, label, children }: { judul: string; label?: 'ASUMSI' | 'CONTOH' | 'AKTUAL'; children: React.ReactNode }) {
  return (
    <section className="border-b border-line px-3 py-2.5">
      <div className="mb-1.5 flex items-center gap-2">
        <h3 className="flex-1 text-[12px] font-semibold uppercase tracking-wider text-muted">{judul}</h3>
        {label && <LencanaLabel label={label} />}
      </div>
      {children}
    </section>
  );
}

function DetailKelurahan({ k, pompa, onTutup }: { k: StatusKelurahan; pompa: StatusPompa[]; onTutup: () => void }) {
  return (
    <div className="anim-masuk border-b border-line bg-paper px-3 py-2.5 text-[12.5px]">
      <div className="flex items-center gap-2">
        <b className="flex-1 text-[14px]">
          Kel. {k.nama} <span className="font-normal text-muted">· Kec. {k.kecamatan}</span>
        </b>
        <button onClick={onTutup} className="text-muted hover:text-ink">
          <Ikon nama="tutup" ukuran={14} />
        </button>
      </div>
      <div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5">
        <span className="text-muted">Status banjir</span>
        <b style={{ color: WARNA_TINGKAT[k.banjir] }}>{KATA_TINGKAT[k.banjir]}</b>
        <span className="text-muted">Hujan 3 jam / 24 jam</span>
        <span className="tabular">
          {k.hujan3} / {Math.round(k.hujan24)} mm{k.petir ? ' · petir' : ''}
        </span>
        <span className="text-muted">Indeks risiko banjir KRB</span>
        <span className="tabular">
          {k.risikoBanjir.toFixed(2)} ({kelasRisiko(k.risikoBanjir).toLowerCase()}) <LencanaLabel label="AKTUAL" className="scale-90" />
        </span>
        <span className="text-muted">Angin</span>
        <span className="tabular">
          {k.angin} km/jam · {KATA_TINGKAT[k.angin_status].toLowerCase()}
        </span>
        <span className="text-muted">Skor banjir</span>
        <span className="tabular">
          {k.skorBanjir.toFixed(2)} <span className="text-muted">(awas ≥ {PARAMS_SIAGA.AMBANG.AWAS})</span>
        </span>
      </div>
      {pompa.length > 0 && (
        <div className="mt-1 text-muted">
          Rumah pompa: {pompa.map((p) => `${p.rp.nama} ${p.muka}%`).join(', ')}
        </div>
      )}
      <div className="mt-1 text-[11px] text-muted">Indeks KRB diturunkan dari {SUMBER_RISIKO.split(';')[0]}.</div>
    </div>
  );
}

function PanelGempa({ onPilih }: { onPilih: (k: string) => void }) {
  const likuefaksi = WILAYAH.kelurahan
    .map((k) => ({ k, r: indeksRisiko(k.kode, 'LIKUEFAKSI'), g: indeksRisiko(k.kode, 'GEMPA') }))
    .sort((a, b) => b.r + b.g - (a.r + a.g))
    .slice(0, 8);
  return (
    <>
      <Bagian judul="Patahan aktif Surabaya" label="AKTUAL">
        <ul className="space-y-1.5 text-[12.5px]">
          {PATAHAN.map((p) => (
            <li key={p.id}>
              <b>{p.nama}</b> · segmen {p.segmen}
              <div className="text-muted">
                {(p.panjang_m / 1000).toFixed(1)} km · magnitudo maks {p.mmax} · {p.lokasi.split(',').slice(0, 3).join(', ')}
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-1.5 text-[11px] leading-snug text-muted">
          Gempa tidak dapat diprakirakan. Lapisan ini dipakai untuk kesiapan: saat BMKG mengumumkan gempa, kelurahan di dekat patahan dengan kerentanan likuefaksi tinggi diperiksa lebih dulu.
        </p>
      </Bagian>
      <Bagian judul="Prioritas pemeriksaan bila terjadi gempa" label="AKTUAL">
        <ul className="space-y-0.5">
          {likuefaksi.map(({ k, r, g }) => (
            <li key={k.kode}>
              <button onClick={() => onPilih(k.kode)} className="flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left text-[12.5px] hover:bg-paper">
                <span className="min-w-0 flex-1 truncate">
                  <b>{k.nama}</b>
                </span>
                <span className="tabular text-[11px] text-muted">
                  likuefaksi {r.toFixed(2)} · gempa {g.toFixed(2)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Bagian>
    </>
  );
}

function ModalPeringatan({
  t, sumber, lapisan, kel, pompa, usulan, onBatal, onKirim,
}: {
  t: number;
  sumber: 'BMKG' | 'SKENARIO';
  lapisan: Lapisan;
  kel: StatusKelurahan[];
  pompa: StatusPompa[];
  usulan: UsulanPosko[];
  onBatal: () => void;
  onKirim: (pesan: string, penerima: string[]) => void;
}) {
  const angin = lapisan === 'ANGIN';
  const tk = (k: StatusKelurahan) => (angin ? k.angin_status : k.banjir);
  const awas = kel.filter((k) => tk(k) === 'AWAS');
  const siaga = kel.filter((k) => tk(k) === 'SIAGA');
  const waspada = kel.filter((k) => tk(k) === 'WASPADA');
  const daftarNama = (d: StatusKelurahan[]) => d.slice(0, 10).map((k) => k.nama).join(', ') + (d.length > 10 ? ` dan ${d.length - 10} lainnya` : '');
  const awal = [
    `[PERINGATAN DINI BPBD SURABAYA${sumber === 'SKENARIO' ? ' · LATIHAN' : ''}]`,
    `${angin ? 'Angin kencang' : 'Hujan'} diperkirakan ${tanggalWIB(t)} pukul ${jamWIB(t)} WIB (${sumber === 'BMKG' ? 'sumber: BMKG' : 'skenario latihan'}).`,
    awas.length ? `AWAS ${angin ? 'pohon tumbang' : 'banjir'}: ${daftarNama(awas)}.` : '',
    siaga.length ? `SIAGA: ${daftarNama(siaga)}.` : '',
    waspada.length ? `WASPADA: ${daftarNama(waspada)}.` : '',
    !angin && pompa.length ? `Rumah pompa mendekati batas: ${pompa.slice(0, 6).map((p) => `${p.rp.nama} (${p.muka}%)`).join(', ')}. DSDABM mohon memastikan pompa menyala.` : '',
    usulan.length ? `Posko disiagakan: ${usulan.map((u) => `${u.posko.nama.replace('Posko Terpadu ', '')} ${u.personel} org`).join(', ')}.` : '',
    angin ? 'DLH/DSDABM siapkan regu pemotong pohon; PLN pantau jaringan.' : 'Dinsos siapkan logistik; kelurahan informasikan warga di bantaran saluran.',
  ]
    .filter(Boolean)
    .join('\n');
  const semua = ['BPBD (10 posko)', 'DSDABM', 'DPKP', 'Dinsos', 'CC112', 'Kelurahan terdampak', 'Kecamatan terdampak', ...(angin ? ['DLH', 'PLN'] : ['PDAM'])];
  const [pesan, setPesan] = useState(awal);
  const [pilih, setPilih] = useState(new Set(semua));
  return (
    <div className="fixed inset-0 z-[3000] flex items-center justify-center bg-black/40 p-4" onClick={onBatal}>
      <div className="anim-skala flex max-h-[90vh] w-[640px] max-w-full flex-col rounded-xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 border-b border-line px-4 py-3">
          <Ikon nama="awas" ukuran={18} />
          <h2 className="flex-1 text-[15px] font-bold">Kirim peringatan dini</h2>
          <button onClick={onBatal} className="text-muted hover:text-ink">
            <Ikon nama="tutup" ukuran={18} />
          </button>
        </div>
        <div className="grid min-h-0 flex-1 grid-cols-[200px_1fr] overflow-hidden">
          <div className="overflow-y-auto border-r border-line p-3">
            <div className="mb-1 text-[12px] font-semibold text-muted">Penerima ({pilih.size})</div>
            {semua.map((x) => (
              <label key={x} className="flex cursor-pointer items-center gap-2 py-1 text-[12.5px]">
                <input
                  type="checkbox"
                  checked={pilih.has(x)}
                  onChange={(e) =>
                    setPilih((s) => {
                      const n = new Set(s);
                      if (e.target.checked) n.add(x);
                      else n.delete(x);
                      return n;
                    })
                  }
                />
                {x}
              </label>
            ))}
          </div>
          <div className="flex min-h-0 flex-col p-3">
            <div className="mb-1 text-[12px] font-semibold text-muted">Isi pesan</div>
            <textarea className="isian min-h-[240px] flex-1 font-mono text-[12px] leading-snug" value={pesan} onChange={(e) => setPesan(e.target.value)} />
            <div className="mt-2 text-[11px] text-muted">Di prototipe, peringatan tersimpan di riwayat. Di produksi dikirim lewat S.I.A.G.A / WhatsApp gateway ke grup OPD dan kelurahan.</div>
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-line px-4 py-3">
          <button className="tombol tombol-garis" onClick={onBatal}>
            Batal
          </button>
          <button className="tombol" disabled={pilih.size === 0} onClick={() => onKirim(pesan, [...pilih])}>
            Kirim peringatan
          </button>
        </div>
      </div>
    </div>
  );
}
