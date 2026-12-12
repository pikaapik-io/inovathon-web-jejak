// Pusat Komando CC112: satu layar untuk operator mengambil keputusan.
// Peta memenuhi layar; fitur dibagi ke tab di rel kiri, tiket + rekomendasi di laci kanan.

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { infoJenis } from '../config/jenis';
import { urutAktif, useRingkasanKejadian, useSekarang } from '../hooks/useData';
import { jamDetikWIB, tanggalWIB } from '../lib/waktu';
import { useJejak, useToast } from '../store/useJejak';
import { Toasts } from '../components/Layout';
import { INFO_UNIT, KERAWANAN, UNIT, unitPerId } from './data';
import { hitungPeringatan, muatCuaca, simulasiHujan, LABEL_HUJAN, hujanKedepan, type DataCuaca } from './cuaca';
import DetailKejadian from './DetailKejadian';
import PetaKomando, { type GarisRute, type Lapisan, type PetaDasar, type PosPantauPeta, type Tema } from './PetaKomando';
import { PanelKejadian, PanelLapisan, PanelMenu, PanelPosPantau, PanelPrediksi, PanelUnit, WARNA_SIAGA, hitungPosPantau, type PengaturanPos } from './Panel';
import { TOMTOM_KEY } from './rute';
import { posisiSekarang, statusUnit, tugasAktif, useKomando } from './useKomando';
import { Chip, Kaca, Titik } from './ui';

type Tab = 'kejadian' | 'unit' | 'prediksi' | 'pos' | 'lapisan' | 'menu';

const TAB: { id: Tab; label: string; ikon: string }[] = [
  { id: 'kejadian', label: 'Kejadian', ikon: 'M12 2 2 20h20L12 2zm0 6v6m0 3v.01' },
  { id: 'unit', label: 'Unit', ikon: 'M3 13h11v5H3zM14 15h4l3 3h-7zM6 18.5a1.5 1.5 0 1 0 0 .01M17 18.5a1.5 1.5 0 1 0 0 .01M5 13V9h7v4' },
  { id: 'prediksi', label: 'Prediksi', ikon: 'M7 16a4 4 0 1 1 .9-7.9A5.5 5.5 0 0 1 18.5 9 3.5 3.5 0 0 1 18 16H7zm2 3-1 2m5-2-1 2m5-2-1 2' },
  { id: 'pos', label: 'Pos Pantau', ikon: 'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11zm0-8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z' },
  { id: 'lapisan', label: 'Lapisan', ikon: 'm12 3 9 5-9 5-9-5 9-5zm-9 9 9 5 9-5M3 16l9 5 9-5' },
  { id: 'menu', label: 'Menu', ikon: 'M4 6h16M4 12h16M4 18h16' },
];

const SIMBOL: Record<string, string> = {
  GENANGAN: '≈',
  BANJIR: '≋',
  KEBAKARAN: '▲',
  KEBAKARAN_LAHAN: '△',
  POHON_TUMBANG: 'Ψ',
  RUMAH_RUSAK: '⌂',
  KECELAKAAN: '✕',
  DARURAT_MEDIS: '✚',
};

const WARNA_SLA = { MERAH: '#f43f5e', KUNING: '#f59e0b', NORMAL: '#fb923c', BELUM_MULAI: '#94a3b8' } as const;

function Ikon({ d, ukuran = 20 }: { d: string; ukuran?: number }) {
  return (
    <svg width={ukuran} height={ukuran} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}

function bunyiAlarm() {
  try {
    const ctx = new AudioContext();
    [0, 0.35, 0.7].forEach((t) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'square';
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.15, ctx.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.25);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.3);
    });
  } catch {
    /* browser menolak audio sebelum ada interaksi */
  }
}

export default function PusatKomando() {
  const sekarang = useSekarang(1000);
  const navigasi = useNavigate();
  const ringkasan = useRingkasanKejadian(sekarang);
  const aktif = useMemo(() => urutAktif(ringkasan), [ringkasan]);
  const selesai = ringkasan.length - aktif.length;
  const { tugas, perawatan, percepat, jalankan, alarmDiakui, akuiAlarm, resetKomando } = useKomando();
  const resetDemo = useJejak((s) => s.resetDemo);
  const tampilkan = useToast((s) => s.tampilkan);

  const [tab, setTab] = useState<Tab | null>('kejadian');
  const [terpilih, setTerpilih] = useState<string | null>(null);
  const [tema, setTemaState] = useState<Tema>(() => (localStorage.getItem('jejak-tema') === 'gelap' ? 'gelap' : 'terang'));
  const [dasar, setDasar] = useState<PetaDasar>(() => (localStorage.getItem('jejak-tema') === 'gelap' ? 'gelap' : 'terang'));
  function gantiTema() {
    const t: Tema = tema === 'terang' ? 'gelap' : 'terang';
    setTemaState(t);
    localStorage.setItem('jejak-tema', t);
    if (dasar === 'terang' || dasar === 'gelap') setDasar(t);
  }
  const [lapisan, setLapisan] = useState<Lapisan>({
    risiko: null,
    risikoOpasitas: 0.55,
    lalin: false,
    gedung3d: false,
    rumahPompa: false,
    posko: true,
    patahan: false,
    riwayat: false,
    peringatan: true,
    unitDiMarkas: true,
  });
  const [terbang, setTerbang] = useState<{ lat: number; lng: number; zoom?: number; t: number } | null>(null);
  const [usulan, setUsulan] = useState<GarisRute[]>([]);
  const [cuacaAsli, setCuacaAsli] = useState<DataCuaca | null>(null);
  const [simulasi, setSimulasi] = useState<DataCuaca | null>(null);
  const [modePrediksi, setModePrediksi] = useState<'peringatan' | 'kerawanan'>('peringatan');
  const [aturPos, setAturPos] = useState<PengaturanPos>({ himpunan: 'POSKO', menit: 7, maksPindah: 3, musimHujan: true });

  const cuaca = simulasi ?? cuacaAsli;
  const pilihTab = (t: Tab) => setTab((x) => (x === t ? null : t));
  const keTitik = useCallback((lat: number, lng: number, zoom?: number) => setTerbang({ lat, lng, zoom, t: Date.now() }), []);

  // simulasi gerak unit + status tiba otomatis
  useEffect(() => jalankan(sekarang), [sekarang]); // eslint-disable-line react-hooks/exhaustive-deps

  // cuaca: muat saat buka, ulang tiap 30 menit
  const muat = useCallback((paksa = false) => {
    void muatCuaca(paksa).then(setCuacaAsli);
  }, []);
  useEffect(() => {
    muat();
    const id = setInterval(() => muat(), 30 * 60_000);
    return () => clearInterval(id);
  }, [muat]);

  const menitKe = Math.floor(sekarang / 60_000);
  const peringatan = useMemo(() => hitungPeringatan(cuaca, sekarang), [cuaca, menitKe]); // eslint-disable-line react-hooks/exhaustive-deps
  const jumlahSiaga = peringatan.filter((p) => p.status === 'SIAGA').length;
  const kunciAlarm = `${cuaca?.sumber}-${cuaca?.diambil}-${jumlahSiaga}`;
  const alarmAktif = jumlahSiaga > 0 && !alarmDiakui.includes(kunciAlarm);
  const sudahBunyi = useRef('');
  useEffect(() => {
    if (alarmAktif && sudahBunyi.current !== kunciAlarm) {
      sudahBunyi.current = kunciAlarm;
      bunyiAlarm();
    }
  }, [alarmAktif, kunciAlarm]);

  // ------------------------------------------------------------ data untuk peta
  const titikKejadian = useMemo(
    () =>
      aktif.map((r) => ({
        id: r.k.event_id,
        lat: r.k.lat,
        lng: r.k.lng,
        warna: WARNA_SLA[r.ringkas.status],
        kritis: r.ringkas.status === 'MERAH',
        jenis: SIMBOL[r.k.jenis] ?? '!',
        label: `${infoJenis(r.k.jenis).label} · ${r.k.event_id} · Kel. ${r.kelurahan}`,
      })),
    [aktif],
  );
  const titikUnit = useMemo(
    () =>
      UNIT.map((u) => {
        const pos = posisiSekarang(u, tugas, sekarang, percepat);
        return { unit: u, ...pos, status: statusUnit(u, tugas, perawatan) };
      }),
    [tugas, perawatan, sekarang, percepat],
  );
  const rute: GarisRute[] = useMemo(
    () => [
      ...tugas
        .filter((t) => t.status === 'MENUJU')
        .map((t) => ({ id: t.id, garis: t.garis, warna: INFO_UNIT[unitPerId.get(t.unit_id)!.jenis].warna })),
      ...usulan,
    ],
    [tugas, usulan],
  );
  const warnaKel = useMemo(() => {
    const out: Record<string, string> = {};
    if (tab === 'prediksi' && modePrediksi === 'kerawanan') {
      for (const [kode, v] of KERAWANAN) if (v >= 0.2) out[kode] = v >= 0.6 ? '#f43f5e' : v >= 0.4 ? '#f97316' : '#facc15';
    } else for (const p of peringatan) if (p.status !== 'NORMAL') out[p.kel.kode] = WARNA_SIAGA[p.status];
    return out;
  }, [peringatan, tab, modePrediksi]);
  const hasilPos = useMemo(() => (tab === 'pos' ? hitungPosPantau(aturPos) : null), [tab, aturPos]);
  const posPantau: PosPantauPeta | null = useMemo(() => {
    if (!hasilPos) return null;
    const baru = new Set(hasilPos.pindah.map((p) => p.ke.id));
    return {
      pos: hasilPos.usulan.pos.map((p) => ({ ...p, baru: baru.has(p.id) })),
      radiusM: hasilPos.radiusM,
      pindah: hasilPos.pindah.map((p) => ({ dari: [p.dari.lng, p.dari.lat] as [number, number], ke: [p.ke.lng, p.ke.lat] as [number, number] })),
    };
  }, [hasilPos]);

  const r = terpilih ? ringkasan.find((x) => x.k.event_id === terpilih) : undefined;
  function pilihKejadian(id: string) {
    setTerpilih(id);
    const x = ringkasan.find((y) => y.k.event_id === id);
    if (x) keTitik(x.k.lat, x.k.lng, 14.5);
  }
  function pilihUnit(id: string) {
    const u = unitPerId.get(id);
    if (!u) return;
    const t = tugasAktif(id, tugas);
    if (t?.event_id) setTerpilih(t.event_id);
    const p = posisiSekarang(u, tugas, Date.now(), percepat);
    keTitik(p.lat, p.lng, 15);
  }
  function reset() {
    if (!window.confirm('Kembalikan semua data ke awal demo? Tiket, langkah, dan pengerahan unit yang dibuat akan dihapus.')) return;
    resetDemo();
    setTimeout(() => resetKomando(), 0);
    setTerpilih(null);
    setSimulasi(null);
    tampilkan('Data demo dikembalikan ke awal.');
  }

  const siap = titikUnit.filter((u) => u.status === 'SIAP').length;
  const bergerak = titikUnit.filter((u) => u.status === 'MENUJU' || u.status === 'DI_LOKASI').length;
  const merah = aktif.filter((x) => x.ringkas.status === 'MERAH').length;
  const hujanPusat = hujanKedepan(cuaca, '35.78.07', sekarang, 3);

  return (
    <div className={`komando fixed inset-0 overflow-hidden bg-[#05080f] text-slate-200 ${tema === 'terang' ? 'terang' : ''}`}>
      <PetaKomando
        tema={tema}
        dasar={dasar}
        lapisan={lapisan}
        kejadian={titikKejadian}
        unit={titikUnit}
        rute={rute}
        warnaKel={lapisan.peringatan ? warnaKel : {}}
        posPantau={posPantau}
        terpilih={terpilih}
        terbang={terbang}
        onPilihKejadian={pilihKejadian}
        onPilihUnit={pilihUnit}
      />

      {/* ------------------------------------------------ bilah atas */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start gap-3 p-3">
        <Kaca className="pointer-events-auto flex items-center gap-3 px-4 py-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-300 to-orange-500 text-[13px] font-black text-slate-950 shadow-[0_0_20px_rgba(251,146,60,.5)]">
            112
          </div>
          <div className="leading-tight">
            <div className="judul-merek text-[15px] font-bold tracking-wide text-white">JEJAK · Pusat Komando</div>
            <div className="text-[11px] text-slate-400">BPBD Kota Surabaya · Command Center 112</div>
          </div>
        </Kaca>
        <Kaca className="pointer-events-auto hidden items-center gap-5 px-4 py-2.5 lg:flex">
          <Statistik nilai={aktif.length} label="kejadian aktif" warna={merah ? '#f43f5e' : '#e2e8f0'} kedip={merah > 0} />
          <Statistik nilai={`${siap}/${UNIT.length}`} label="unit siap" warna="#4ade80" />
          <Statistik nilai={bergerak} label="unit bertugas" warna="#facc15" />
          <Statistik nilai={jumlahSiaga} label="kel. siaga" warna={jumlahSiaga ? '#f43f5e' : '#64748b'} kedip={jumlahSiaga > 0} />
        </Kaca>
        <div className="flex-1" />
        <Kaca className="pointer-events-auto flex items-center gap-3 px-4 py-2">
          <div className="text-right leading-tight">
            <div className="tabular text-[16px] font-bold text-white">{jamDetikWIB(sekarang)}</div>
            <div className="text-[11px] text-slate-400">{tanggalWIB(sekarang)} · WIB</div>
          </div>
          <div className="h-8 w-px bg-white/10" />
          <button onClick={() => setTab('prediksi')} className="text-left leading-tight" title="Prakiraan 3 jam, Kec. Genteng (pusat kota)">
            <div className="text-[12.5px] font-semibold text-slate-100">{!cuaca ? '…' : cuaca.sumber === 'TIDAK_ADA' ? 'Cuaca offline' : LABEL_HUJAN[hujanPusat.level]}</div>
            <div className="text-[10.5px] text-slate-400">
              {cuaca?.sumber === 'SIMULASI' ? 'simulasi' : cuaca?.sumber === 'OPEN_METEO' ? 'Open-Meteo · 3 jam' : cuaca?.sumber === 'TIDAK_ADA' ? 'BMKG tak terjangkau' : 'BMKG · 3 jam'}
            </div>
          </button>
          <div className="h-8 w-px bg-white/10" />
          <button
            onClick={gantiTema}
            title={tema === 'terang' ? 'Ganti ke tema gelap' : 'Ganti ke tema terang'}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white"
          >
            {tema === 'terang' ? (
              <Ikon d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" ukuran={17} />
            ) : (
              <Ikon d="M12 4V2m0 20v-2m8-8h2M2 12h2m13.7-5.7 1.4-1.4M4.9 19.1l1.4-1.4m0-11.4L4.9 4.9m14.2 14.2-1.4-1.4M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z" ukuran={17} />
            )}
          </button>
          <button onClick={reset} className="rounded-lg px-2 py-1 text-[11.5px] font-semibold text-slate-400 hover:bg-white/10 hover:text-white">
            Reset demo
          </button>
        </Kaca>
      </div>

      {/* ------------------------------------------------ alarm peringatan */}
      {alarmAktif && (
        <div className="absolute bottom-16 left-1/2 z-20 -translate-x-1/2">
          <div className="anim-alarm flex w-[560px] items-center gap-3 rounded-2xl border border-rose-400/60 bg-rose-600/90 px-4 py-3 text-white shadow-[0_0_40px_rgba(244,63,94,.6)] backdrop-blur">
            <span className="text-[22px]">⚠</span>
            <div className="leading-tight">
              <div className="text-[14px] font-bold">PERINGATAN DINI: hujan lebat di {jumlahSiaga} kelurahan rawan genangan</div>
              <div className="text-[12px] text-rose-100">
                {peringatan
                  .filter((p) => p.status === 'SIAGA')
                  .slice(0, 4)
                  .map((p) => p.kel.nama)
                  .join(', ')}
                {jumlahSiaga > 4 ? `, +${jumlahSiaga - 4} lainnya` : ''}. Siagakan pompa mobile & TRC.
              </div>
            </div>
            <button
              onClick={() => {
                setTab('prediksi');
                setModePrediksi('peringatan');
                akuiAlarm(kunciAlarm);
              }}
              className="rounded-lg bg-white px-3 py-1.5 text-[12.5px] font-bold text-rose-700 hover:bg-rose-50"
            >
              Tindak lanjuti
            </button>
            <button onClick={() => akuiAlarm(kunciAlarm)} className="text-[12px] font-semibold text-rose-100 hover:text-white">
              Tutup
            </button>
          </div>
        </div>
      )}

      {/* ------------------------------------------------ rel kiri + panel */}
      <div className="pointer-events-none absolute bottom-3 left-3 top-[76px] z-10 flex gap-3">
        <Kaca className="pointer-events-auto flex w-[64px] flex-col items-center gap-1 py-2">
          {TAB.map((t) => (
            <button
              key={t.id}
              onClick={() => pilihTab(t.id)}
              title={t.label}
              className={`relative flex w-[54px] flex-col items-center gap-0.5 rounded-xl py-2 text-[9.5px] font-semibold transition ${tab === t.id ? 'bg-cyan-400/15 text-cyan-300' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}
            >
              {tab === t.id && <span className="absolute -left-2 top-2 bottom-2 w-[3px] rounded-full bg-cyan-400" />}
              <Ikon d={t.ikon} />
              {t.label}
              {t.id === 'kejadian' && merah > 0 && <span className="absolute right-1 top-1 rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white">{merah}</span>}
              {t.id === 'prediksi' && jumlahSiaga > 0 && <span className="absolute right-1.5 top-1.5 h-2 w-2 animate-ping rounded-full bg-rose-500" />}
            </button>
          ))}
        </Kaca>
        {tab && (
          <Kaca className="anim-panel pointer-events-auto flex w-[360px] flex-col overflow-hidden">
            {tab === 'kejadian' && <PanelKejadian aktif={aktif} selesai={selesai} terpilih={terpilih} sekarang={sekarang} onPilih={pilihKejadian} />}
            {tab === 'unit' && <PanelUnit sekarang={sekarang} onPilihUnit={(u) => pilihUnit(u.id)} />}
            {tab === 'prediksi' && (
              <PanelPrediksi
                cuaca={cuaca}
                peringatan={peringatan}
                sekarang={sekarang}
                simulasi={!!simulasi}
                mode={modePrediksi}
                onMode={setModePrediksi}
                onSimulasi={(v) => setSimulasi(v ? simulasiHujan(cuacaAsli, 'SEMUA', 90) : null)}
                onMuatUlang={() => muat(true)}
                onTerbang={keTitik}
              />
            )}
            {tab === 'pos' && hasilPos && <PanelPosPantau atur={aturPos} onAtur={setAturPos} hasil={hasilPos} />}
            {tab === 'lapisan' && <PanelLapisan dasar={dasar} onDasar={setDasar} lapisan={lapisan} onLapisan={setLapisan} adaTomTom={!!TOMTOM_KEY} />}
            {tab === 'menu' && <PanelMenu />}
          </Kaca>
        )}
      </div>

      {/* ------------------------------------------------ laci kanan */}
      {r && (
        <div className="absolute bottom-3 right-14 top-[76px] z-10">
          <DetailKejadian
            key={r.k.event_id}
            r={r}
            sekarang={sekarang}
            cuaca={cuaca}
            semuaAktif={aktif}
            onTutup={() => setTerpilih(null)}
            onUsulan={setUsulan}
            onTerbang={keTitik}
          />
        </div>
      )}

      {/* ------------------------------------------------ keterangan bawah */}
      {!r && (
        <div className="pointer-events-none absolute bottom-3 right-14 z-10">
          <Kaca className="pointer-events-auto flex items-center gap-3 px-3 py-2 text-[11px] text-slate-400">
            <span className="flex items-center gap-1.5">
              <Titik warna="#f43f5e" denyut /> lewat SLA
            </span>
            <span className="flex items-center gap-1.5">
              <Titik warna="#f59e0b" /> mendekati
            </span>
            <span className="flex items-center gap-1.5">
              <Titik warna="#fb923c" /> dalam SLA
            </span>
            <span className="h-3 w-px bg-white/10" />
            <Chip warna="#4ade80">siap</Chip>
            <Chip warna="#facc15">menuju</Chip>
            <Chip warna="#f97316">di lokasi</Chip>
            <span className="h-3 w-px bg-white/10" />
            <button onClick={() => navigasi('/lapor')} className="font-semibold text-cyan-300 hover:text-cyan-200">
              + tiket baru
            </button>
          </Kaca>
        </div>
      )}
      <Toasts />
    </div>
  );
}

function Statistik({ nilai, label, warna, kedip }: { nilai: ReactNode; label: string; warna: string; kedip?: boolean }) {
  return (
    <div className="leading-tight">
      <div className={`tabular text-[18px] font-bold ${kedip ? 'anim-kedip' : ''}`} style={{ color: warna }}>
        {nilai}
      </div>
      <div className="text-[10.5px] uppercase tracking-wider text-slate-400">{label}</div>
    </div>
  );
}
