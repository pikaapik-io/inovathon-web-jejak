// Analisis pos pantau: apakah 22 pos pantau BPBD sudah berada di tempat yang paling sering butuh?
// Semua angka dihitung langsung di browser dari kejadian yang tercatat di JEJAK (saat ini CONTOH),
// sehingga begitu data kejadian ber-lokasi dari BPBD masuk, halaman ini langsung memakai data asli.

import L from 'leaflet';
import { useEffect, useMemo, useState } from 'react';
import { Circle, CircleMarker, MapContainer, Marker, Polyline, TileLayer, Tooltip, ZoomControl } from 'react-leaflet';
import AngkaHidup from '../components/AngkaHidup';
import Ikon, { svgIkon } from '../components/Ikon';
import { Kartu, LencanaLabel } from '../components/ui';
import { JENIS, URUTAN_JENIS } from '../config/jenis';
import { PARAMS } from '../config/params';
import { ASET, ENTRI_KELURAHAN } from '../data';
import { jarakM, pusatSel } from '../lib/geo';
import { ASUMSI_POS, analisisPosPantau, radiusDariMenit, type LokasiPos, type TitikPermintaan } from '../lib/posPantau';
import { useJejak } from '../store/useJejak';
import type { JenisKejadian } from '../types';

type Filter = JenisKejadian | 'SEMUA';
const cocok = (f: Filter, j: JenisKejadian) => f === 'SEMUA' || f === j || (f === 'GENANGAN' && j === 'BANJIR');

const POS_ADA: LokasiPos[] = ASET.filter((a) => a.jenis === 'POS_PANTAU').map((a) => ({ id: a.asset_id, nama: a.nama, lat: a.lat, lng: a.lng }));
// Kandidat lokasi baru: titik pusat tiap kelurahan yang belum punya pos dalam radius 400 m.
const KANDIDAT: LokasiPos[] = ENTRI_KELURAHAN.filter((e) => POS_ADA.every((p) => jarakM(p, e) > 400)).map((e) => ({
  id: e.id,
  nama: `Kel. ${e.nama}`,
  lat: e.lat,
  lng: e.lng,
}));

const ikonPos = (jenis: 'ada' | 'baru' | 'bekas', nomor?: number, sorot = false) =>
  L.divIcon({
    className: 'ikon-aset',
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    html:
      jenis === 'bekas'
        ? `<div class="aset" style="width:18px;height:18px;margin:4px;border-radius:9px;border:1.5px dashed #8A8A8A;background:rgba(255,255,255,.7)"></div>`
        : `<div class="aset ${jenis === 'baru' ? 'anim-letup' : ''} ${sorot ? 'aset-sorot' : ''}" style="position:relative;width:24px;height:24px;margin:1px;border-radius:12px;background:${jenis === 'baru' ? '#1F8A4C' : '#fff'};border:2px solid ${jenis === 'baru' ? '#fff' : '#111'};display:flex;align-items:center;justify-content:center;box-shadow:0 1px 4px rgba(0,0,0,.35)">${svgIkon('target', 13, jenis === 'baru' ? '#fff' : '#111', 2.4)}${
            nomor ? `<span style="position:absolute;top:-7px;right:-8px;min-width:15px;height:15px;border-radius:8px;background:#111;color:#fff;font:700 9px/15px Inter,sans-serif;text-align:center;padding:0 3px">${nomor}</span>` : ''
          }</div>`,
  });

export default function Analisis() {
  const kejadian = useJejak((s) => s.kejadian);
  const [filter, setFilter] = useState<Filter>('SEMUA');
  const [menit, setMenit] = useState(5);
  const [maksPindah, setMaksPindah] = useState(5);
  const [tahap, setTahap] = useState<number | null>(null); // null = tampilkan usulan penuh
  const [putar, setPutar] = useState(false);
  const [sorot, setSorot] = useState<number | null>(null);

  const permintaan: TitikPermintaan[] = useMemo(() => {
    const perSel = new Map<string, number>();
    for (const k of kejadian) if (cocok(filter, k.jenis)) perSel.set(k.h3_cell, (perSel.get(k.h3_cell) ?? 0) + 1);
    return [...perSel].map(([h3, n]) => ({ id: h3, ...pusatSel(h3), bobot: n }));
  }, [kejadian, filter]);
  const jumlahKejadian = permintaan.reduce((a, d) => a + d.bobot, 0);

  const hasil = useMemo(() => analisisPosPantau(permintaan, POS_ADA, KANDIDAT, menit, maksPindah), [permintaan, menit, maksPindah]);

  // Hasil baru → tampilkan langsung kondisi sesudah dipindah.
  useEffect(() => {
    setTahap(null);
    setPutar(false);
  }, [hasil]);

  // Animasi: pindahkan pos satu per satu.
  useEffect(() => {
    if (!putar) return;
    const t = setTimeout(() => {
      if (tahap === null || tahap >= hasil.pindah.length) setPutar(false);
      else setTahap(tahap + 1);
    }, tahap === 0 ? 700 : 1100);
    return () => clearTimeout(t);
  }, [putar, tahap, hasil.pindah.length]);

  const k = tahap ?? hasil.pindah.length; // jumlah pemindahan yang ditampilkan
  const pindahTampil = hasil.pindah.slice(0, k);
  const dariId = new Set(pindahTampil.map((p) => p.dari.id));
  const posTampil = [...POS_ADA.filter((p) => !dariId.has(p.id)), ...pindahTampil.map((p) => p.ke)];
  const persenTampil = k === 0 ? hasil.sekarang.persen : hasil.pindah[k - 1].persenSesudah;
  const terjangkau = useMemo(() => {
    const s = new Set<string>();
    for (const d of permintaan) if (posTampil.some((p) => jarakM(p, d) <= hasil.radiusM)) s.add(d.id);
    return s;
  }, [permintaan, posTampil.map((p) => p.id).join(), hasil.radiusM]); // eslint-disable-line react-hooks/exhaustive-deps
  const kejadianTerjangkau = permintaan.reduce((a, d) => a + (terjangkau.has(d.id) ? d.bobot : 0), 0);
  const naik = hasil.usulan.persen - hasil.sekarang.persen;

  function mainkan() {
    setSorot(null);
    setTahap(0);
    setPutar(true);
  }

  return (
    <div className="space-y-4">
      {/* ---------------- pertanyaan yang dijawab */}
      <section className="anim-masuk flex items-start gap-4 rounded-xl bg-ink px-5 py-4 text-white">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-ink">
          <Ikon nama="target" ukuran={22} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[12px] font-semibold uppercase tracking-wider text-white/60">Analisis pos pantau</div>
          <h1 className="text-[20px] font-bold leading-tight">Apakah {POS_ADA.length} pos pantau BPBD sudah berada di tempat yang paling sering butuh?</h1>
          <p className="mt-1 max-w-[880px] text-[14px] leading-snug text-white/80">
            JEJAK menghitung berapa persen kejadian yang bisa dijangkau dari pos terdekat dalam batas waktu tempuh, lalu mencari pos mana yang paling layak
            dipindah. Hasilnya bahan rapat penempatan pos dan anggaran, bukan keputusan otomatis.
          </p>
        </div>
        <LencanaLabel label="CONTOH" className="!border-white/40 !bg-white/10 !text-white" />
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        {/* ---------------- peta */}
        <section className="anim-masuk relative h-[640px] overflow-hidden rounded-xl border border-line" style={{ animationDelay: '60ms' }}>
          <MapContainer center={PARAMS.MAP_CENTER} zoom={12} minZoom={10} style={{ height: '100%', width: '100%' }} scrollWheelZoom zoomControl={false}>
            <ZoomControl position="bottomright" />
            <TileLayer url={PARAMS.BASEMAP.url} maxZoom={19} crossOrigin className="peta-dasar" attribution={PARAMS.BASEMAP.atribusi} />

            {posTampil.map((p) => {
              const baru = pindahTampil.some((m) => m.ke.id === p.id);
              return (
                <Circle
                  key={`c-${p.id}`}
                  center={[p.lat, p.lng]}
                  radius={hasil.radiusM}
                  pathOptions={{ color: baru ? '#1F8A4C' : '#111', weight: baru ? 1.5 : 1, opacity: 0.5, fillColor: baru ? '#1F8A4C' : '#111', fillOpacity: baru ? 0.12 : 0.05 }}
                />
              );
            })}

            {permintaan.map((d) => {
              const kena = terjangkau.has(d.id);
              return (
                <CircleMarker
                  key={`${d.id}-${kena}`}
                  center={[d.lat, d.lng]}
                  radius={3.5 + Math.sqrt(d.bobot) * 2.2}
                  pathOptions={{ color: kena ? '#111' : '#C8102E', weight: 1.5, fillColor: kena ? '#4A4A4A' : '#C8102E', fillOpacity: kena ? 0.55 : 0.75, className: kena ? '' : 'titik-luput' }}
                >
                  <Tooltip direction="top" offset={[0, -4]}>
                    <b>{d.bobot} kejadian</b> di sel ini · {kena ? 'terjangkau' : `di luar ${menit} menit dari pos mana pun`}
                  </Tooltip>
                </CircleMarker>
              );
            })}

            {pindahTampil.map((m, i) => (
              <Polyline
                key={`l-${m.dari.id}`}
                positions={[
                  [m.dari.lat, m.dari.lng],
                  [m.ke.lat, m.ke.lng],
                ]}
                pathOptions={{ color: '#1F8A4C', weight: sorot === i ? 4 : 2, opacity: 0.9, className: 'garis-alir' }}
              />
            ))}
            {pindahTampil.map((m) => (
              <Marker key={`b-${m.dari.id}`} position={[m.dari.lat, m.dari.lng]} icon={ikonPos('bekas')}>
                <Tooltip direction="top">Posisi lama: {m.dari.nama}</Tooltip>
              </Marker>
            ))}
            {posTampil.map((p) => {
              const iPindah = pindahTampil.findIndex((m) => m.ke.id === p.id);
              const baru = iPindah >= 0;
              return (
                <Marker key={`p-${p.id}-${baru}-${sorot === iPindah}`} position={[p.lat, p.lng]} icon={ikonPos(baru ? 'baru' : 'ada', baru ? iPindah + 1 : undefined, baru && sorot === iPindah)}>
                  <Tooltip direction="top" offset={[0, -10]}>
                    {baru ? (
                      <>
                        <b>Usulan #{iPindah + 1}: {p.nama}</b>
                        <br />
                        dipindah dari {pindahTampil[iPindah].dari.nama} · +{pindahTampil[iPindah].tambah} kejadian terjangkau
                      </>
                    ) : (
                      <>
                        <b>{p.nama}</b>
                        <br />
                        menjangkau {permintaan.filter((d) => jarakM(p, d) <= hasil.radiusM).reduce((a, d) => a + d.bobot, 0)} kejadian dalam {menit} menit
                      </>
                    )}
                  </Tooltip>
                </Marker>
              );
            })}
          </MapContainer>

          {/* status di atas peta */}
          <div className="pointer-events-none absolute left-3 top-3 z-[600] rounded-xl bg-white/95 px-4 py-2.5 shadow-lg ring-1 ring-black/5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              {k === 0 ? 'Posisi pos sekarang' : k === hasil.pindah.length ? `Sesudah ${k} pos dipindah` : `Memindah pos ke-${k} dari ${hasil.pindah.length}`}
            </div>
            <div className="text-[24px] font-extrabold leading-tight">
              <AngkaHidup nilai={persenTampil} format={(n) => `${Math.round(n)}%`} durasi={600} />
              <span className="ml-2 text-[13px] font-semibold text-muted">
                kejadian terjangkau ≤ {menit} menit ({kejadianTerjangkau}/{jumlahKejadian})
              </span>
            </div>
          </div>
          <div className="pointer-events-none absolute bottom-3 left-3 z-[600] flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-white/95 px-3 py-1.5 text-[11px] shadow-md ring-1 ring-black/5">
            <span className="flex items-center gap-1.5">
              <i className="inline-block h-2.5 w-2.5 rounded-full bg-g4" /> kejadian terjangkau
            </span>
            <span className="flex items-center gap-1.5">
              <i className="anim-kedip inline-block h-2.5 w-2.5 rounded-full bg-accent" /> belum terjangkau
            </span>
            <span className="flex items-center gap-1.5">
              <i className="inline-block h-3 w-3 rounded-full border-2 border-ink bg-white" /> pos sekarang
            </span>
            <span className="flex items-center gap-1.5">
              <i className="inline-block h-3 w-3 rounded-full bg-[#1F8A4C]" /> lokasi usulan
            </span>
            <span>lingkaran = jangkauan {menit} menit (±{(hasil.radiusM / 1000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} km)</span>
          </div>
        </section>

        {/* ---------------- panel kendali dan hasil */}
        <aside className="anim-masuk flex flex-col gap-3" style={{ animationDelay: '120ms' }}>
          <section className="rounded-xl border border-line bg-white p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Hasil</div>
            <Batang label="Posisi sekarang" persen={hasil.sekarang.persen} warna="#4A4A4A" />
            <Batang label={hasil.pindah.length ? `Bila ${hasil.pindah.length} pos dipindah` : 'Tidak ada pemindahan yang menambah jangkauan'} persen={hasil.usulan.persen} warna="#1F8A4C" />
            {naik > 0.5 ? (
              <p className="mt-2 text-[13px] leading-snug">
                Memindah <b>{hasil.pindah.length} dari {POS_ADA.length} pos</b> menambah{' '}
                <b className="text-[#1F6B3E]">{hasil.usulan.tercakup - hasil.sekarang.tercakup} kejadian</b> yang terjangkau ≤ {menit} menit, tanpa menambah pos baru.
              </p>
            ) : (
              <p className="mt-2 text-[13px] leading-snug text-muted">Letak pos sekarang sudah paling baik untuk batas waktu ini.</p>
            )}
            <p className="mt-1 text-[12px] text-muted">
              Pembanding: bila semua {POS_ADA.length} pos ditempatkan dari nol, jangkauan maksimal ±{Math.round(hasil.ideal.persen)}%.
            </p>
            <button
              onClick={mainkan}
              disabled={!hasil.pindah.length || putar}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-ink py-2.5 text-[14px] font-bold text-white transition hover:brightness-125 active:scale-[0.98] disabled:opacity-40"
            >
              <Ikon nama={putar ? 'jam' : 'putar'} ukuran={15} className={putar ? 'anim-kedip' : ''} />
              {putar ? 'Memindahkan pos satu per satu…' : 'Putar pemindahan di peta'}
            </button>
            <div className="mt-2 flex gap-1 text-[12px]">
              <button onClick={() => { setPutar(false); setTahap(0); }} className={`flex-1 rounded-md py-1.5 font-semibold transition ${k === 0 ? 'bg-g1 text-ink' : 'text-muted hover:bg-g1'}`}>
                Lihat sekarang
              </button>
              <button onClick={() => { setPutar(false); setTahap(null); }} className={`flex-1 rounded-md py-1.5 font-semibold transition ${k === hasil.pindah.length && k > 0 ? 'bg-g1 text-ink' : 'text-muted hover:bg-g1'}`}>
                Lihat usulan
              </button>
            </div>
          </section>

          <section className="rounded-xl border border-line bg-white p-4">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">Atur pertanyaan</div>
            <div className="mb-3 flex flex-wrap gap-1">
              {(['SEMUA', ...URUTAN_JENIS] as Filter[]).map((f) => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-semibold transition ${filter === f ? 'bg-ink text-white' : 'bg-g1 text-ink hover:bg-g2'}`}
                >
                  {f !== 'SEMUA' && <Ikon nama={JENIS[f].ikon} ukuran={12} />}
                  {f === 'SEMUA' ? 'Semua jenis' : JENIS[f].label}
                </button>
              ))}
            </div>
            <Penggeser
              label="Batas waktu tempuh dari pos"
              nilai={menit}
              min={3}
              maks={15}
              onUbah={setMenit}
              tampil={`${menit} menit`}
              ket={`≈ ${(radiusDariMenit(menit) / 1000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} km garis lurus`}
            />
            <Penggeser label="Pos yang boleh dipindah" nilai={maksPindah} min={0} maks={10} onUbah={setMaksPindah} tampil={`${maksPindah} pos`} ket={`dari ${POS_ADA.length} pos, jumlah pos tetap`} />
          </section>

          <section className="min-h-0 flex-1 rounded-xl border border-line bg-white p-4">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">Usulan pemindahan (urut dari yang paling berdampak)</div>
            {hasil.pindah.length === 0 && <p className="text-[13px] text-muted">Tidak ada pemindahan yang menambah jangkauan.</p>}
            <ol className="space-y-1">
              {hasil.pindah.map((m, i) => (
                <li key={m.dari.id}>
                  <button
                    onMouseEnter={() => setSorot(i)}
                    onMouseLeave={() => setSorot(null)}
                    onClick={() => { setPutar(false); setTahap(i + 1); }}
                    className={`flex w-full items-start gap-2.5 rounded-lg px-2 py-1.5 text-left transition ${i < k ? 'hover:bg-paper' : 'opacity-45 hover:opacity-80'} ${sorot === i ? 'bg-paper' : ''}`}
                  >
                    <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white ${i < k ? 'bg-[#1F8A4C]' : 'bg-g3'}`}>{i + 1}</span>
                    <span className="min-w-0 flex-1 text-[13px] leading-snug">
                      <span className="block truncate">
                        <span className="text-muted">{m.dari.nama.replace('Pos Pantau ', 'Pos ')}</span> → <b>{m.ke.nama}</b>
                      </span>
                      <span className="text-[12px] text-[#1F6B3E]">+{m.tambah} kejadian terjangkau · total {Math.round(m.persenSesudah)}%</span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Kartu judul="Asumsi perhitungan (dikonfirmasi bersama BPBD)" label="ASUMSI" isiClass="p-4">
          <ul className="list-disc space-y-1 pl-5 text-[13px] leading-snug">
            <li>
              Kecepatan unit {ASUMSI_POS.KECEPATAN_M_PER_MENIT} m/menit (±24 km/jam) dan jarak jalan = {ASUMSI_POS.FAKTOR_JALAN.toLocaleString('id-ID')} × jarak garis lurus.
            </li>
            <li>Posisi {POS_ADA.length} pos pantau adalah ilustrasi (pusat kelurahan), bukan lokasi pos sebenarnya.</li>
            <li>
              Kejadian = {jumlahKejadian} titik CONTOH di JEJAK. Dataset BPBD 2026 (23.734 kejadian) baru berupa jumlah per bulan tanpa lokasi; begitu kejadian
              ber-lokasi tersedia, angka di atas dihitung ulang otomatis.
            </li>
            <li>Lokasi usulan dipilih dari titik pusat {KANDIDAT.length} kelurahan. Di lapangan perlu dicek ketersediaan lahan atau bangunan.</li>
          </ul>
        </Kartu>
        <Kartu judul="Untuk apa hasil ini dipakai?" isiClass="p-4">
          <ul className="space-y-2 text-[13px] leading-snug">
            <li className="flex gap-2">
              <Ikon nama="target" ukuran={16} className="mt-[1px] shrink-0" />
              <span>
                <b>Penempatan pos:</b> pos yang jarang menjangkau kejadian bisa digeser ke kelurahan yang sering terdampak tetapi jauh dari pos.
              </span>
            </li>
            <li className="flex gap-2">
              <Ikon nama="grafik" ukuran={16} className="mt-[1px] shrink-0" />
              <span>
                <b>Usulan anggaran:</b> angka “naik dari X% ke Y% tanpa menambah pos” lebih mudah dipertahankan daripada usulan menambah pos.
              </span>
            </li>
            <li className="flex gap-2">
              <Ikon nama="awas" ukuran={16} className="mt-[1px] shrink-0" />
              <span>
                <b>Titik merah berkedip</b> = wilayah yang kejadiannya sering tetapi belum terjangkau; prioritas patroli atau siaga musim hujan.
              </span>
            </li>
          </ul>
        </Kartu>
      </div>
    </div>
  );
}

function Batang({ label, persen, warna }: { label: string; persen: number; warna: string }) {
  return (
    <div className="mt-2">
      <div className="flex items-baseline justify-between gap-2 text-[13px]">
        <span className="truncate">{label}</span>
        <span className="text-[22px] font-extrabold leading-tight" style={{ color: warna }}>
          <AngkaHidup nilai={persen} format={(n) => `${Math.round(n)}%`} />
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded bg-g1">
        <div className="h-full rounded transition-[width] duration-700 ease-out" style={{ width: `${persen}%`, background: warna }} />
      </div>
    </div>
  );
}

function Penggeser({ label, nilai, min, maks, onUbah, tampil, ket }: { label: string; nilai: number; min: number; maks: number; onUbah: (n: number) => void; tampil: string; ket: string }) {
  return (
    <label className="mb-3 block">
      <span className="flex items-baseline justify-between text-[13px]">
        <span>{label}</span>
        <b className="tabular">{tampil}</b>
      </span>
      <input type="range" min={min} max={maks} value={nilai} onChange={(e) => onUbah(Number(e.target.value))} className="w-full accent-[#111]" />
      <span className="text-[11px] text-muted">{ket}</span>
    </label>
  );
}
