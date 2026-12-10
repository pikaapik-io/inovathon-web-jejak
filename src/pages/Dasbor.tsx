// Dasbor Komando gaya layar dispatch: peta adalah layar utama, daftar kejadian di kiri,
// kronologi langkah demi langkah kejadian terpilih di kanan, dan aktivitas terbaru yang masuk dari semua PD.
// Tanpa GPS armada: posisi unit tidak digambar. Fase (menunggu unit / dalam perjalanan / di lokasi)
// ditunjukkan dengan lencana berkedip di penanda kejadian, berdasarkan status yang dikirim aplikasi PD.

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AngkaHidup from '../components/AngkaHidup';
import Ikon from '../components/Ikon';
import PetaH3, { type SelPeta } from '../components/PetaH3';
import { JalurMasuk, Kronologi, ProgresRingkas } from '../components/Progres';
import { LencanaLabel } from '../components/ui';
import { JENIS, TOTAL_DATA_2026, URUTAN_JENIS, infoJenis, jumlahPD } from '../config/jenis';
import { NAMA_PD, PARAMS } from '../config/params';
import { ASET, asetPerId } from '../data';
import { urutAktif, useLangkahPerKejadian, useRingkasanKejadian, useSekarang, type RingkasKejadian } from '../hooks/useData';
import { frekuensiSel, medianDurasi, tingkatFrekuensi } from '../lib/dasbor';
import { KATA_NADA, WARNA_NADA, faseKejadian, kalimatStatus, kataFase, lalu, nadaKejadian, tahap, type Nada } from '../lib/kalimat';
import { formatMenit } from '../lib/waktu';
import { useJejak } from '../store/useJejak';
import { SKENARIO, useSimulasi } from '../store/useSimulasi';
import type { JenisKejadian } from '../types';

const RUMAH_POMPA = ASET.filter((a) => a.jenis === 'RUMAH_POMPA');
const POS_PANTAU = ASET.filter((a) => a.jenis === 'POS_PANTAU');

type Filter = JenisKejadian | 'SEMUA';
const cocok = (f: Filter, j: JenisKejadian) => f === 'SEMUA' || f === j || (f === 'GENANGAN' && j === 'BANJIR');
type NamaIkon = Parameters<typeof Ikon>[0]['nama'];
/** Label pendek untuk deret saring agar muat satu baris. */
const LABEL_CHIP: Partial<Record<JenisKejadian, string>> = { POHON_TUMBANG: 'Pohon', KEBAKARAN_LAHAN: 'Karhutla', DARURAT_MEDIS: 'Medis' };

export default function Dasbor() {
  const sekarang = useSekarang(1000);
  const ringkasan = useRingkasanKejadian(sekarang);
  const kejadianSemua = useJejak((s) => s.kejadian);
  const langkahSemua = useJejak((s) => s.langkah);
  const datasets = useJejak((s) => s.datasets);
  const per = useLangkahPerKejadian();
  const sim = useSimulasi();
  const navigasi = useNavigate();

  const [penuh, setPenuh] = useState(false);
  const [filter, setFilter] = useState<Filter>('SEMUA');
  const [lapisan, setLapisan] = useState({ rawan: true, pompa: true, pos: true });
  const [pilih, setPilih] = useState<string | null>(null);
  const [sorot, setSorot] = useState<string | null>(null);
  const [pandang, setPandang] = useState<{ pusat?: [number, number]; zoom?: number }>({});
  const [menuSim, setMenuSim] = useState(false);

  const aktifSemua = useMemo(() => urutAktif(ringkasan), [ringkasan]);
  const aktif = useMemo(() => aktifSemua.filter((r) => cocok(filter, r.k.jenis)), [aktifSemua, filter]);
  const kejadian = useMemo(() => kejadianSemua.filter((k) => cocok(filter, k.jenis)), [kejadianSemua, filter]);
  // Semua kejadian (termasuk yang baru selesai oleh simulasi) agar panel kanan tetap terbuka.
  const terpilih = ringkasan.find((r) => r.k.event_id === pilih) ?? null;

  function pilihKejadian(r: RingkasKejadian | null) {
    setPilih(r?.k.event_id ?? null);
    if (r) setPandang({ pusat: [r.k.lat, r.k.lng], zoom: 15 });
  }

  // Simulasi mulai → tampilkan semua jenis, pilih kejadiannya, dan terbang ke sana.
  useEffect(() => {
    if (!sim.eventId) return;
    const k = useJejak.getState().kejadian.find((x) => x.event_id === sim.eventId);
    if (k) {
      setFilter('SEMUA');
      setPilih(k.event_id);
      setPandang({ pusat: [k.lat, k.lng], zoom: 16 });
    }
  }, [sim.eventId]);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setPenuh(false);
      setMenuSim(false);
    };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, []);

  const hitung = { MERAH: 0, KUNING: 0, NORMAL: 0, SELESAI: 0 } as Record<Nada, number>;
  for (const r of aktif) hitung[nadaKejadian(r)]++;

  const menitKunci = Math.floor(sekarang / 60_000);
  const medTiba = useMemo(() => medianDurasi(kejadian, per, 'LAPOR', 'TIBA', menitKunci * 60_000, PARAMS.MEDIAN_JENDELA_HARI), [kejadian, per, menitKunci]);
  const medAtasi = useMemo(() => medianDurasi(kejadian, per, 'LAPOR', 'SURUT', menitKunci * 60_000, PARAMS.MEDIAN_JENDELA_HARI), [kejadian, per, menitKunci]);
  const rpSiap = RUMAH_POMPA.filter((a) => a.status === 'SIAP').length;
  const karantina = datasets.filter((d) => d.status === 'KARANTINA');

  // ---------------------------------------------------------------- lapisan peta
  const sel: SelPeta[] = useMemo(() => {
    // Satu penanda per sel: kejadian terpilih didahulukan, lalu yang paling mendesak (urutan `aktif`).
    const perSel = new Map<string, RingkasKejadian>();
    for (const r of [...(terpilih && cocok(filter, terpilih.k.jenis) ? [terpilih] : []), ...aktif]) if (!perSel.has(r.k.h3_cell)) perSel.set(r.k.h3_cell, r);
    const riwayat: SelPeta[] = [];
    if (lapisan.rawan) {
      const frek = frekuensiSel(kejadian, menitKunci * 60_000, PARAMS.RIWAYAT_PETA_HARI);
      const maks = Math.max(0, ...frek.values());
      for (const [h3, n] of frek) {
        if (perSel.has(h3)) continue;
        riwayat.push({ h3, jenis: 'RIWAYAT', tingkat: tingkatFrekuensi(n, maks), judul: `Titik rawan: ${n} kejadian dalam ${PARAMS.RIWAYAT_PETA_HARI} hari terakhir` });
      }
    }
    const titik: SelPeta[] = [...perSel.values()].map((r) => {
      const st = kalimatStatus(r);
      const fase = kataFase(faseKejadian(r), r.k.jenis);
      const info = infoJenis(r.k.jenis);
      return {
        h3: r.k.h3_cell,
        jenis: 'AKTIF',
        nada: st.nada,
        ikon: info.ikon,
        fase: r.k.status === 'SELESAI' ? undefined : { ikon: fase.ikon, kedip: fase.kedip },
        dipilih: r.k.event_id === pilih,
        baru: sekarang - Date.parse(r.k.waktu_lapor) < 6000,
        judul: (
          <div className="min-w-[180px]">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider" style={{ color: WARNA_NADA[st.nada] }}>
              <Ikon nama={info.ikon} ukuran={12} /> {info.label} · {KATA_NADA[st.nada]}
            </div>
            <div className="text-[13px] font-bold">{r.kelurahan}</div>
            <div className="flex items-center gap-1 text-[12px]">
              <Ikon nama={fase.ikon} ukuran={12} className={fase.kedip ? 'anim-kedip' : ''} />
              {fase.teks}
            </div>
            <div className="text-[11px] text-muted">Klik untuk melihat langkah demi langkah</div>
          </div>
        ),
        onKlik: () => pilihKejadian(r),
        onSorot: (masuk) => setSorot(masuk ? r.k.event_id : null),
      };
    });
    return [...riwayat, ...titik];
  }, [kejadian, aktif, terpilih, pilih, filter, menitKunci, lapisan.rawan, Math.floor(sekarang / 3000)]); // eslint-disable-line react-hooks/exhaustive-deps

  const asetPeta = useMemo(() => [...(lapisan.pompa ? RUMAH_POMPA : []), ...(lapisan.pos ? POS_PANTAU : [])], [lapisan.pompa, lapisan.pos]);
  const sorotH3 = ringkasan.find((r) => r.k.event_id === sorot)?.k.h3_cell ?? null;

  // ---------------------------------------------------------------- kalimat situasi
  const palingMendesak = aktif[0];
  const namaFilter = filter === 'SEMUA' ? 'kejadian' : `kejadian ${JENIS[filter].label.toLowerCase()}`;
  const judulSituasi =
    hitung.MERAH > 0
      ? `${hitung.MERAH} ${namaFilter} terlambat ditangani`
      : hitung.KUNING > 0
        ? `${hitung.KUNING} ${namaFilter} hampir lewat batas waktu`
        : aktif.length
          ? `Semua ${namaFilter} ditangani sesuai jadwal`
          : `Tidak ada ${namaFilter} aktif`;
  const nadaSituasi: Nada = hitung.MERAH ? 'MERAH' : hitung.KUNING ? 'KUNING' : 'NORMAL';

  const jumlahAktifJenis = (j: JenisKejadian) => aktifSemua.filter((r) => cocok(j, r.k.jenis)).length;
  const bingkai = penuh ? 'fixed inset-0 z-[1500] bg-paper' : 'relative h-[calc(100vh-96px)] min-h-[660px]';
  const durasiSim = sim.durasi || 1;

  return (
    <div className={bingkai}>
      <div className={`relative h-full overflow-hidden ${penuh ? '' : 'rounded-xl border border-line'}`}>
        <PetaH3
          sel={sel}
          aset={asetPeta}
          tinggi="100%"
          label="CONTOH"
          legenda={false}
          pusat={pandang.pusat}
          zoom={pandang.zoom}
          ukuranKunci={penuh}
          posisiZoom="bottomright"
          sorotH3={sorotH3}
          asetSorot={terpilih?.k.aset_terdekat}
        />

        {/* ---------------- bilah situasi (di atas panel samping agar menu simulasi tidak tertutup panel kanan) */}
        <div className="pointer-events-none absolute inset-x-3 top-3 z-[650] flex items-start gap-3">
          <section className="pointer-events-auto anim-masuk flex min-w-0 flex-1 items-center gap-4 rounded-xl bg-white/95 px-4 py-3 shadow-lg ring-1 ring-black/5 backdrop-blur">
            <span className="titik-denyut !h-3 !w-3" style={{ color: WARNA_NADA[nadaSituasi] }} />
            <div className="min-w-0 flex-1">
              <div key={judulSituasi} className="anim-masuk text-[17px] font-bold leading-tight" style={{ color: nadaSituasi === 'NORMAL' ? '#111' : WARNA_NADA[nadaSituasi] }}>
                {judulSituasi}
              </div>
              <div className="line-clamp-1 text-[13px] text-muted">
                {palingMendesak ? (
                  <>
                    Paling mendesak: <b className="text-ink">{infoJenis(palingMendesak.k.jenis).label} di {palingMendesak.kelurahan}</b> ·{' '}
                    {kalimatStatus(palingMendesak).judul.toLowerCase()}
                  </>
                ) : (
                  'Laporan baru akan muncul otomatis di peta.'
                )}
              </div>
            </div>
            <div className="hidden shrink-0 items-stretch xl:flex">
              <Statistik label="Ditangani" ikon="pin">
                <AngkaHidup nilai={aktif.length} />
                <span className="ml-2 inline-flex gap-1 align-middle">
                  {(['MERAH', 'KUNING', 'NORMAL'] as Nada[]).map((n) => (
                    <span key={n} title={KATA_NADA[n]} className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[11px] font-bold text-white" style={{ background: WARNA_NADA[n] }}>
                      {hitung[n]}
                    </span>
                  ))}
                </span>
              </Statistik>
              <Statistik label="Rata-rata tiba" ikon="truk" ket="lapor → tiba, 30 hari">
                {medTiba.median === null ? '—' : <AngkaHidup nilai={medTiba.median} format={(n) => formatMenit(n)} />}
              </Statistik>
              <Statistik label="Rata-rata teratasi" ikon="selesai" ket="lapor → teratasi">
                {medAtasi.median === null ? '—' : <AngkaHidup nilai={medAtasi.median} format={(n) => formatMenit(n)} />}
              </Statistik>
              <Statistik label="Pompa siap" ikon="pompa" ket="rumah pompa">
                <AngkaHidup nilai={rpSiap} />
                <span className="text-[14px] font-semibold text-muted">/{RUMAH_POMPA.length}</span>
              </Statistik>
            </div>
          </section>

          <div className="pointer-events-auto relative flex w-[244px] shrink-0 flex-col gap-2">
            <button
              onClick={() => (sim.berjalan ? sim.hentikan() : setMenuSim((m) => !m))}
              className={`flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-[14px] font-bold text-white shadow-lg transition active:scale-[0.98] ${sim.berjalan ? 'bg-g5' : 'bg-accent hover:brightness-110'}`}
            >
              <Ikon nama={sim.berjalan ? 'henti' : 'putar'} ukuran={16} />
              {sim.berjalan ? 'Hentikan simulasi' : 'Simulasikan laporan masuk'}
            </button>
            {menuSim && !sim.berjalan && (
              <>
                <button aria-label="Tutup pilihan" className="fixed inset-0 z-[790] cursor-default" onClick={() => setMenuSim(false)} />
                <div className="anim-skala absolute right-0 top-[52px] z-[800] w-[270px] overflow-hidden rounded-xl bg-white shadow-2xl ring-1 ring-black/10">
                  <div className="border-b border-line px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted">Simulasikan laporan jenis apa?</div>
                  {SKENARIO.map((sk, i) => (
                    <button
                      key={sk.jenis}
                      onClick={() => {
                        setMenuSim(false);
                        sim.mulai(sk.jenis);
                      }}
                      className="anim-masuk group flex w-full items-center gap-3 px-3 py-2.5 text-left transition hover:bg-paper"
                      style={{ animationDelay: `${i * 50}ms` }}
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ink text-white transition group-hover:scale-110">
                        <Ikon nama={sk.ikon} ukuran={17} />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[14px] font-semibold">{sk.judul}</span>
                        <span className="block text-[11px] text-muted">
                          {jumlahPD(sk.jenis)} dinas terlibat · ±{Math.round((sk.adegan[sk.adegan.length - 1].pada + 5000) / 1000)} detik
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}
            <div className="flex gap-2">
              <TombolPeta judul={penuh ? 'Kecilkan peta (Esc)' : 'Perbesar peta'} onClick={() => setPenuh((p) => !p)} ikon={penuh ? 'perkecil' : 'perbesar'} />
              <TombolPeta judul="Lihat seluruh kota" onClick={() => setPandang({ zoom: PARAMS.MAP_ZOOM_KOTA + Math.random() * 0.001 })} ikon="kota" />
              <TombolPeta judul="Bagaimana data dari tiap dinas masuk?" onClick={() => navigasi('/cara-kerja')} ikon="tanya" />
            </div>
          </div>
        </div>

        {/* ---------------- saring jenis kejadian */}
        <div className="pointer-events-none absolute left-3 right-[268px] top-[92px] z-[600] flex">
          <div className="tanpa-gulir pointer-events-auto anim-masuk flex min-w-0 gap-0.5 overflow-x-auto rounded-xl bg-white/95 p-1 shadow-md ring-1 ring-black/5 backdrop-blur" style={{ animationDelay: '60ms' }}>
            <ChipJenis aktif={filter === 'SEMUA'} onClick={() => setFilter('SEMUA')} ikon="lapisan" label="Semua" jumlah={aktifSemua.length} judul="Semua jenis kejadian" />
            {URUTAN_JENIS.map((j) => {
              const info = JENIS[j];
              return (
                <ChipJenis
                  key={j}
                  aktif={filter === j}
                  onClick={() => setFilter(filter === j ? 'SEMUA' : j)}
                  ikon={info.ikon}
                  label={LABEL_CHIP[j] ?? info.label}
                  jumlah={jumlahAktifJenis(j)}
                  judul={`${info.label}: ${info.data2026.toLocaleString('id-ID')} kejadian Jan–Okt 2026 (data BPBD) · ${jumlahPD(j)} dinas terlibat`}
                />
              );
            })}
          </div>
        </div>

        {/* ---------------- panel kiri: daftar kejadian + aktivitas */}
        <aside className="pointer-events-none absolute bottom-3 left-3 top-[136px] z-[600] flex w-[330px] flex-col gap-3">
          <section className="pointer-events-auto anim-masuk flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl bg-white/95 shadow-lg ring-1 ring-black/5 backdrop-blur" style={{ animationDelay: '80ms' }}>
            <header className="flex items-center justify-between border-b border-line px-4 py-2.5">
              <h2 className="text-[14px] font-bold">
                {filter === 'SEMUA' ? 'Kejadian berjalan' : JENIS[filter].label} · {aktif.length}
              </h2>
              <LencanaLabel label="CONTOH" />
            </header>
            <ul className="min-h-0 flex-1 overflow-auto p-2">
              {aktif.length === 0 && <li className="py-8 text-center text-[13px] text-muted">Tidak ada kejadian aktif untuk jenis ini.</li>}
              {aktif.map((r, i) => (
                <KartuKejadian
                  key={r.k.event_id}
                  r={r}
                  sekarang={sekarang}
                  dipilih={r.k.event_id === pilih}
                  disorot={r.k.event_id === sorot}
                  onPilih={() => pilihKejadian(r)}
                  onSorot={(m) => setSorot(m ? r.k.event_id : null)}
                  tunda={i * 40}
                />
              ))}
            </ul>
            {karantina.length > 0 && (
              <Link to="/mutu" className="flex items-center gap-2 border-t border-line bg-accent-soft px-4 py-2 text-[12px] font-semibold text-accent">
                <Ikon nama="awas" ukuran={14} /> {karantina.length} dataset ditahan Gerbang Mutu
              </Link>
            )}
          </section>
          <Aktivitas langkah={langkahSemua} ringkasan={ringkasan} sekarang={sekarang} onPilih={(id) => pilihKejadian(ringkasan.find((r) => r.k.event_id === id) ?? null)} />
        </aside>

        {/* ---------------- panel kanan: kronologi kejadian terpilih, atau gambaran data 2026 */}
        <aside
          key={terpilih?.k.event_id ?? 'ringkasan'}
          className="anim-skala absolute bottom-14 right-3 top-[136px] z-[600] flex w-[350px] flex-col overflow-hidden rounded-xl bg-white/97 shadow-xl ring-1 ring-black/5 backdrop-blur"
        >
          {terpilih ? (
            <PanelKejadian r={terpilih} sekarang={sekarang} onTutup={() => setPilih(null)} />
          ) : (
            <PanelData2026 filter={filter} setFilter={setFilter} jumlahAktif={jumlahAktifJenis} />
          )}
        </aside>

        {/* ---------------- legenda + lapisan */}
        <div className="pointer-events-none absolute bottom-3 left-[345px] right-[365px] z-[600] flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-lg bg-white/95 px-3 py-1.5 text-[11px] shadow-md ring-1 ring-black/5">
          {(['MERAH', 'KUNING', 'NORMAL'] as Nada[]).map((n) => (
            <span key={n} className="flex items-center gap-1.5">
              <i className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: WARNA_NADA[n] }} />
              {KATA_NADA[n]}
            </span>
          ))}
          <span className="flex items-center gap-1.5" title="Tanpa GPS: lencana berkedip selama status unit 'berangkat' belum diikuti 'tiba'.">
            <span className="anim-kedip inline-flex h-3.5 w-3.5 items-center justify-center rounded-full border border-ink bg-white">
              <Ikon nama="truk" ukuran={8} />
            </span>
            berkedip = unit menuju lokasi
          </span>
          {lapisan.rawan && (
            <span className="flex items-center gap-1.5">
              <i className="inline-block h-2.5 w-5 rounded-sm" style={{ background: 'linear-gradient(90deg,#E6E6E6,#9A9A9A,#3A3A3A)' }} /> titik rawan
            </span>
          )}
        </div>
        <div title="Lapisan peta: klik untuk menampilkan atau menyembunyikan" className="absolute bottom-3 right-[48px] z-[600] flex items-center gap-0.5 rounded-lg bg-white/95 px-1.5 py-1 text-[11px] shadow-md ring-1 ring-black/5">
          <ChipLapisan aktif={lapisan.rawan} onClick={() => setLapisan((l) => ({ ...l, rawan: !l.rawan }))} label="Titik rawan" warna="linear-gradient(90deg,#E6E6E6,#9A9A9A,#3A3A3A)" />
          <ChipLapisan aktif={lapisan.pompa} onClick={() => setLapisan((l) => ({ ...l, pompa: !l.pompa }))} label="Pompa" ikon="pompa" />
          <ChipLapisan aktif={lapisan.pos} onClick={() => setLapisan((l) => ({ ...l, pos: !l.pos }))} label="Pos pantau" ikon="target" />
        </div>

        {/* ---------------- narasi simulasi */}
        {sim.berjalan && sim.adegan >= 0 && sim.daftar[sim.adegan] && (
          // Diletakkan di celah antara panel kiri (330 px) dan panel kanan (350 px) agar tidak menimpa keduanya.
          <div className="pointer-events-none absolute bottom-[92px] left-[354px] right-[374px] z-[700] flex justify-center">
            <div key={sim.adegan} className="anim-masuk pointer-events-auto w-full max-w-[540px] rounded-2xl bg-ink/95 px-5 py-4 text-white shadow-2xl">
              <div className="flex items-start gap-3">
                <span className="anim-letup mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15">
                  <Ikon nama={sim.daftar[sim.adegan].ikon} ukuran={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-white/60">
                    Simulasi · langkah {sim.adegan + 1} dari {sim.daftar.length}
                  </div>
                  <p className="mt-0.5 text-[14px] leading-snug">{sim.daftar[sim.adegan].narasi}</p>
                </div>
              </div>
              <div className="mt-3 h-1 overflow-hidden rounded bg-white/15">
                <div className="h-full rounded bg-white/80 transition-[width] duration-1000 ease-linear" style={{ width: `${Math.min(100, ((sekarang - sim.mulaiPada) / durasiSim) * 100)}%` }} />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Statistik({ label, ikon, ket, children }: { label: string; ikon: NamaIkon; ket?: string; children: React.ReactNode }) {
  return (
    <div className="border-l border-line px-3" title={ket ? `${label} (${ket})` : label}>
      <div className="flex items-center gap-1 whitespace-nowrap text-[11px] text-muted">
        <Ikon nama={ikon} ukuran={12} />
        {label}
      </div>
      <div className="whitespace-nowrap text-[19px] font-bold leading-tight">{children}</div>
      {ket && <div className="whitespace-nowrap text-[10px] text-muted">{ket}</div>}
    </div>
  );
}

function TombolPeta({ judul, onClick, ikon }: { judul: string; onClick: () => void; ikon: NamaIkon }) {
  return (
    <button
      onClick={onClick}
      title={judul}
      aria-label={judul}
      className="flex h-10 flex-1 items-center justify-center rounded-xl bg-white/95 text-ink shadow-lg ring-1 ring-black/5 transition hover:-translate-y-0.5 hover:bg-white active:scale-95"
    >
      <Ikon nama={ikon} ukuran={18} />
    </button>
  );
}

function ChipJenis({ aktif, onClick, ikon, label, jumlah, judul }: { aktif: boolean; onClick: () => void; ikon: NamaIkon; label: string; jumlah: number; judul: string }) {
  return (
    <button
      onClick={onClick}
      title={judul}
      className={`group flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-[7px] py-1.5 text-[12px] font-semibold transition ${
        aktif ? 'bg-ink text-white shadow' : jumlah ? 'text-ink hover:bg-g1' : 'text-muted hover:bg-g1'
      }`}
    >
      <Ikon nama={ikon} ukuran={14} className="transition group-hover:scale-125" />
      {label}
      {jumlah > 0 && <span className={`ml-0.5 rounded-full px-[5px] text-[10px] leading-4 tabular ${aktif ? 'bg-white text-ink' : 'bg-g1 text-ink'}`}>{jumlah}</span>}
    </button>
  );
}

function ChipLapisan({ aktif, onClick, label, ikon, warna }: { aktif: boolean; onClick: () => void; label: string; ikon?: NamaIkon; warna?: string }) {
  return (
    <button
      onClick={onClick}
      title={`${aktif ? 'Sembunyikan' : 'Tampilkan'} ${label.toLowerCase()} di peta`}
      aria-pressed={aktif}
      className={`flex items-center gap-1.5 rounded-md px-1.5 py-0.5 font-semibold transition ${aktif ? 'text-ink hover:bg-g1' : 'text-g3 line-through hover:bg-g1'}`}
    >
      {ikon ? <Ikon nama={ikon} ukuran={12} /> : <i className="inline-block h-2.5 w-5 rounded-sm" style={{ background: aktif ? warna : '#e5e5e5' }} />}
      {label}
    </button>
  );
}

function KartuKejadian({
  r,
  sekarang,
  dipilih,
  disorot,
  onPilih,
  onSorot,
  tunda,
}: {
  r: RingkasKejadian;
  sekarang: number;
  dipilih: boolean;
  disorot: boolean;
  onPilih: () => void;
  onSorot: (masuk: boolean) => void;
  tunda: number;
}) {
  const st = kalimatStatus(r);
  const warna = WARNA_NADA[st.nada];
  const info = infoJenis(r.k.jenis);
  const fase = kataFase(faseKejadian(r), r.k.jenis);
  return (
    <li className="anim-masuk mb-1.5" style={{ animationDelay: `${tunda}ms` }}>
      <button
        onClick={onPilih}
        onMouseEnter={() => onSorot(true)}
        onMouseLeave={() => onSorot(false)}
        className={`block w-full rounded-lg border-l-[5px] px-3 py-2.5 text-left transition duration-200 ${
          dipilih ? 'bg-paper ring-2 ring-ink' : disorot ? 'translate-x-1 bg-white ring-2 ring-g3' : 'bg-white ring-1 ring-line hover:ring-g3'
        }`}
        style={{ borderLeftColor: warna }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-2">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white" style={{ background: warna }}>
              <Ikon nama={info.ikon} ukuran={13} />
            </span>
            <span className="min-w-0 truncate text-[14px] font-bold">{r.kelurahan}</span>
          </span>
          <span className="shrink-0 rounded-full px-2 text-[11px] font-bold leading-[18px] text-white" style={{ background: warna }}>
            {KATA_NADA[st.nada]}
          </span>
        </div>
        <div className="mt-1 flex items-center gap-1.5 whitespace-nowrap text-[11px] text-muted">
          <span className="font-semibold uppercase tracking-wide">{info.label}</span>
          <span className="text-g2">·</span>
          <span className={`flex min-w-0 items-center gap-1 truncate ${fase.kedip ? 'font-semibold text-ink' : ''}`}>
            <Ikon nama={fase.ikon} ukuran={12} className={fase.kedip ? 'anim-kedip' : ''} />
            {fase.teks}
          </span>
        </div>
        <div className="mt-0.5 text-[13px] font-medium" style={{ color: st.nada === 'NORMAL' ? '#111' : warna }}>
          {st.judul}
        </div>
        <div className="truncate text-[12px] text-muted">{st.sub}</div>
        <ProgresRingkas r={r} />
        <div className="mt-1.5 flex justify-between gap-2 whitespace-nowrap text-[11px] text-muted">
          <span className="tabular">{r.k.event_id}</span>
          <span className="tabular">lapor {lalu(sekarang - Date.parse(r.k.waktu_lapor))}</span>
        </div>
      </button>
    </li>
  );
}

function PanelKejadian({ r, sekarang, onTutup }: { r: RingkasKejadian; sekarang: number; onTutup: () => void }) {
  const st = kalimatStatus(r);
  const warna = WARNA_NADA[st.nada];
  const info = infoJenis(r.k.jenis);
  const semuaLaporan = useJejak((s) => s.laporan);
  const laporan = useMemo(() => semuaLaporan.filter((l) => l.event_id === r.k.event_id), [semuaLaporan, r.k.event_id]);
  const aset = r.k.aset_terdekat.map((id) => asetPerId.get(id)).filter((a) => a !== undefined);
  return (
    <>
      <header className="border-b border-line px-4 py-3" style={{ boxShadow: `inset 0 4px 0 ${warna}` }}>
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-start gap-3">
            <span className="anim-letup mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: warna }}>
              <Ikon nama={info.ikon} ukuran={20} />
            </span>
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                {info.label} · {info.kategori}
              </div>
              <div className="truncate text-[18px] font-bold leading-tight">
                {r.kelurahan}, {r.kecamatan}
              </div>
              <div className="tabular text-[12px] text-muted">{r.k.event_id}</div>
            </div>
          </div>
          <button onClick={onTutup} className="rounded-full p-1 text-muted transition hover:rotate-90 hover:bg-g1 hover:text-ink" aria-label="Tutup">
            <Ikon nama="tutup" ukuran={18} />
          </button>
        </div>
        <div className="mt-2 rounded-lg px-3 py-2 text-[13px]" style={{ background: `${warna}14`, color: st.nada === 'NORMAL' ? '#14532d' : warna }}>
          <div className="font-bold">{st.judul}</div>
          <div className="text-[12px] opacity-90">{st.sub}</div>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-auto px-4 pt-3">
        {laporan[0] && (
          <blockquote className="mb-3 rounded-lg bg-g1 px-3 py-2 text-[12px] italic text-g5">
            “{laporan[0].teks_alamat}”
            {laporan.length > 1 && <span className="not-italic"> · +{laporan.length - 1} laporan serupa digabung</span>}
          </blockquote>
        )}
        <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">Langkah demi langkah</div>
        <Kronologi r={r} sekarang={sekarang} />
        {aset.length > 0 && (
          <div className="mb-4 rounded-lg border border-line px-3 py-2 text-[12px]">
            <div className="mb-1 flex items-center gap-1.5 font-semibold">
              <Ikon nama={aset[0].jenis === 'RUMAH_POMPA' ? 'pompa' : 'target'} ukuran={13} />
              {aset[0].jenis === 'RUMAH_POMPA' ? 'Rumah pompa terdekat' : 'Pos pantau terdekat'}
              <span className="font-normal text-muted">(berdenyut di peta)</span>
            </div>
            {aset.map((a) => (
              <div key={a.asset_id} className="flex justify-between gap-2 text-muted">
                <span className="truncate">{a.nama}</span>
                <span className={a.status === 'SIAP' ? 'text-[#1F6B3E]' : 'text-accent'}>{a.status === 'SIAP' ? 'siap' : a.status.toLowerCase()}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <footer className="border-t border-line px-4 py-2.5">
        <Link to={`/jejak/${r.k.event_id}`} className="group flex items-center justify-center gap-1.5 text-[13px] font-semibold text-ink hover:underline">
          Buka catatan lengkap <Ikon nama="panah" ukuran={14} className="transition group-hover:translate-x-1" />
        </Link>
      </footer>
    </>
  );
}

/** Panel kanan saat belum ada kejadian dipilih: gambaran 23.734 kejadian BPBD 2026 per jenis (AKTUAL). */
function PanelData2026({ filter, setFilter, jumlahAktif }: { filter: Filter; setFilter: (f: Filter) => void; jumlahAktif: (j: JenisKejadian) => number }) {
  const maks = Math.max(...URUTAN_JENIS.map((j) => JENIS[j].data2026));
  const [siap, setSiap] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSiap(true), 60);
    return () => clearTimeout(t);
  }, []);
  return (
    <>
      <header className="border-b border-line px-4 py-3">
        <div className="flex items-center justify-between">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Kejadian BPBD Jan–Okt 2026</div>
          <LencanaLabel label="AKTUAL" />
        </div>
        <div className="mt-1 text-[22px] font-extrabold leading-tight">
          <AngkaHidup nilai={TOTAL_DATA_2026} format={(n) => Math.round(n).toLocaleString('id-ID')} durasi={1200} /> kejadian
        </div>
        <p className="text-[12px] text-muted">Klik satu jenis untuk menyaring peta. Klik titik di peta untuk melihat langkah penanganannya.</p>
      </header>
      <ul className="min-h-0 flex-1 overflow-auto px-2 py-2">
        {URUTAN_JENIS.map((j, i) => {
          const info = JENIS[j];
          const dipilih = filter === j;
          return (
            <li key={j}>
              <button onClick={() => setFilter(dipilih ? 'SEMUA' : j)} className={`group w-full rounded-lg px-2 py-2 text-left transition ${dipilih ? 'bg-ink text-white' : 'hover:bg-paper'}`}>
                <div className="flex items-center justify-between gap-2 text-[13px]">
                  <span className="flex items-center gap-2 font-semibold">
                    <Ikon nama={info.ikon} ukuran={15} className="transition group-hover:scale-125" />
                    {info.label}
                  </span>
                  <span className="tabular font-bold">{info.data2026.toLocaleString('id-ID')}</span>
                </div>
                <div className={`mt-1 h-1.5 overflow-hidden rounded ${dipilih ? 'bg-white/20' : 'bg-g1'}`}>
                  <div
                    className={`h-full rounded ${dipilih ? 'bg-white' : 'bg-ink'}`}
                    style={{ width: siap ? `${Math.max(1.5, (info.data2026 / maks) * 100)}%` : '0%', transition: `width 0.9s cubic-bezier(0.2,0.7,0.2,1) ${i * 70}ms` }}
                  />
                </div>
                <div className={`mt-1 flex justify-between text-[11px] ${dipilih ? 'text-white/70' : 'text-muted'}`}>
                  <span>
                    {((info.data2026 / TOTAL_DATA_2026) * 100).toLocaleString('id-ID', { maximumFractionDigits: 1 })}% · {jumlahPD(j)} dinas terlibat
                  </span>
                  <span>{jumlahAktif(j)} aktif sekarang</span>
                </div>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="border-t border-line px-4 py-2 text-[11px] leading-snug text-muted">
        Genangan hanya 0,8% dari semua kejadian, tetapi melibatkan dinas paling banyak. Karena itu genangan dipakai sebagai pilot; jenis lain memakai alur yang sama.
      </p>
    </>
  );
}

function Aktivitas({
  langkah,
  ringkasan,
  sekarang,
  onPilih,
}: {
  langkah: ReturnType<typeof useJejak.getState>['langkah'];
  ringkasan: RingkasKejadian[];
  sekarang: number;
  onPilih: (eventId: string) => void;
}) {
  const kenal = useRef<Set<string> | null>(null);
  const terbaru = useMemo(() => [...langkah].sort((a, b) => Date.parse(b.waktu) - Date.parse(a.waktu)).slice(0, 14), [langkah]);
  if (kenal.current === null) kenal.current = new Set(terbaru.map((l) => l.id));
  const perId = new Map(ringkasan.map((r) => [r.k.event_id, r]));
  useEffect(() => {
    const t = setTimeout(() => terbaru.forEach((l) => kenal.current!.add(l.id)), 3000);
    return () => clearTimeout(t);
  }, [terbaru]);

  return (
    <section className="pointer-events-auto anim-masuk flex max-h-[36%] min-h-[150px] flex-col overflow-hidden rounded-xl bg-white/95 shadow-lg ring-1 ring-black/5 backdrop-blur" style={{ animationDelay: '160ms' }}>
      <header className="flex items-center gap-2 border-b border-line px-4 py-2">
        <span className="titik-denyut !h-2 !w-2" style={{ color: '#1F8A4C' }} />
        <h2 className="text-[13px] font-bold">Aktivitas terbaru dari semua dinas</h2>
      </header>
      <ul className="min-h-0 flex-1 overflow-auto px-2 py-1">
        {terbaru.map((l) => {
          const baru = !kenal.current!.has(l.id);
          const r = perId.get(l.event_id);
          const t = tahap(l.langkah, r?.k.jenis);
          return (
            <li key={l.id} className={baru ? 'anim-geser' : ''}>
              <button onClick={() => onPilih(l.event_id)} className={`flex w-full items-start gap-2.5 rounded-md px-2 py-1.5 text-left transition hover:bg-paper ${baru ? 'anim-sorot' : ''}`}>
                <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-g1 text-ink ${baru ? 'anim-letup' : ''}`}>
                  <Ikon nama={t.ikon} ukuran={12} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex justify-between gap-2 text-[12px]">
                    <span className="truncate">
                      <b>{NAMA_PD[l.pd]}</b> · {t.label.toLowerCase()} · {r?.kelurahan ?? l.event_id}
                    </span>
                    <span className="shrink-0 text-muted">{lalu(sekarang - Date.parse(l.waktu))}</span>
                  </span>
                  <JalurMasuk kanal={l.kanal} pd={l.pd} />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
