// Pusat Keputusan BPBD (dasbor 2). Dasbor 1 (SIPPHONE / penerima telepon CC112) membuka tiket;
// layar ini mengubah tiket menjadi keputusan: posko mana yang dihubungi, berapa orang berangkat,
// sarana apa yang dibawa, lewat jalan mana (ramai atau sepi), OPD mana yang dilibatkan.
// Setelah operator memilih opsi, tiket dibuka ke semua OPD dan tercatat di Buku Jejak dengan kunci bersama.

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import AngkaHidup from '../components/AngkaHidup';
import Ikon, { type NamaIkon } from '../components/Ikon';
import PetaKomando, { WARNA_OPSI, faseSudah, type FaseAnalisis, type LapisanKomando } from '../components/PetaKomando';
import { LencanaLabel } from '../components/ui';
import { JENIS } from '../config/jenis';
import { KATA_SKALA, KEBUTUHAN, KET_SKALA, URUTAN_SKALA, type Skala } from '../config/kebutuhan';
import { GAZETTEER } from '../data';
import { CC112, POSKO, kelasRisiko, poskoPerId } from '../data/bpbd';
import { muatGazetteerLuas } from '../data/gazetteerLuas';
import { useSekarang } from '../hooks/useData';
import { geocodeBerlapis, indeksSeluruhKota, type EntriTerindeks } from '../lib/geocode';
import { alatPerPosko, hitungRekomendasi, PARAMS_KEPUTUSAN, type HasilRekomendasi, type Opsi } from '../lib/rekomendasi';
import { kepadatanJam, muatGraf, singkatJalan, type Graf } from '../lib/rute';
import { LABEL_STOK } from '../lib/sarana';
import { buatTiketContoh, lokasiTiket, nomorTiket } from '../lib/tiketContoh';
import { isoWIB, jamWIB } from '../lib/waktu';
import { hitungSibuk, useKomando, type KanalTiket, type Penugasan, type Tiket } from '../store/useKomando';
import { NAMA_PERAN, useJejak, useToast } from '../store/useJejak';
import type { EntriGazetteer, JenisKejadian, KandidatLokasi } from '../types';

const JENIS_CEPAT: JenisKejadian[] = ['BANJIR', 'GENANGAN', 'KEBAKARAN', 'POHON_TUMBANG', 'KECELAKAAN', 'DARURAT_MEDIS', 'RUMAH_RUSAK', 'KEBAKARAN_LAHAN'];

const LANGKAH: { fase: FaseAnalisis; judul: string; ket: (h: HasilRekomendasi | null, t: Tiket) => string }[] = [
  { fase: 'LOKASI', judul: 'Memastikan lokasi', ket: (h, t) => `Kel. ${t.lokasi.kelurahan_nama}, Kec. ${t.lokasi.kecamatan_nama}${h ? ` · risiko banjir KRB ${kelasRisiko(h.risiko.banjir).toLowerCase()}` : ''}` },
  { fase: 'KEBUTUHAN', judul: 'Menghitung kebutuhan', ket: (h) => (h ? `${h.personel_perlu} personel · ${h.kendaraan} · ${h.sarana_perlu.length} jenis sarana` : '') },
  { fase: 'POSKO', judul: 'Menghubungi 10 posko terpadu', ket: (h) => (h?.kandidat[0]?.cepat ? `Terdekat ${h.kandidat[0].posko.nama.replace('Posko Terpadu ', '')}, ±${Math.round(h.kandidat[0].cepat.menit)} menit` : '') },
  { fase: 'RUTE', judul: 'Mencari rute pada jam ini', ket: (h) => (h ? `Kepadatan lalu lintas ${Math.round(h.kepadatan * 100)}% dari jam tersibuk` : '') },
  { fase: 'SARANA', judul: 'Memeriksa sarana & mitra', ket: (h) => (h ? [h.damkar.length && `${h.damkar.length} pos damkar`, h.faskes.length && `${h.faskes.length} faskes 24 jam`, h.pompa.length && `${h.pompa.length} rumah pompa`].filter(Boolean).join(' · ') || 'Stok alat per posko diperiksa' : '') },
  { fase: 'OPSI', judul: 'Menyusun opsi', ket: (h) => (h ? `${h.opsi.length} opsi · dihitung dalam ${h.waktu_hitung_ms} ms` : '') },
];
const JEDA_FASE: Record<FaseAnalisis, number> = { DIAM: 0, LOKASI: 0, KEBUTUHAN: 800, POSKO: 1500, RUTE: 3000, SARANA: 4700, OPSI: 5500 };

const KATA_KANAL: Record<KanalTiket, string> = { '112': 'Panggilan 112', TELEPON: 'Telepon', 'RIG/HT': 'RIG / HT', WHATSAPP: 'WhatsApp' };

function umur(ms: number) {
  const m = Math.max(0, Math.floor(ms / 60000));
  if (m < 1) return 'baru saja';
  if (m < 60) return `${m} mnt lalu`;
  return `${Math.floor(m / 60)} jam ${m % 60} mnt lalu`;
}
const pendekPosko = (n: string) => n.replace('Posko Terpadu ', 'Posko ');

export default function PusatKeputusan() {
  const sekarang = useSekarang(1000);
  const tiketSemua = useKomando((s) => s.tiket);
  const penugasan = useKomando((s) => s.penugasan);
  const siaga = useKomando((s) => s.siaga);
  const { tambahTiket, batalkanTiket, putuskan, tandaiTiba, tandaiSelesai } = useKomando.getState();
  const peran = useJejak((s) => s.peran);
  const tampilkan = useToast((s) => s.tampilkan);

  const [graf, setGraf] = useState<Graf | 'memuat' | 'gagal'>('memuat');
  const [tempat, setTempat] = useState<EntriGazetteer[]>(GAZETTEER);
  const [indeksLuas, setIndeksLuas] = useState<EntriTerindeks[] | undefined>();
  const [tab, setTab] = useState<'MASUK' | 'BERJALAN' | 'RIWAYAT'>('MASUK');
  const [pilih, setPilih] = useState<string | null>(null);
  const [skala, setSkala] = useState<Skala | null>(null);
  const [hasil, setHasil] = useState<HasilRekomendasi | null>(null);
  const [fase, setFase] = useState<FaseAnalisis>('DIAM');
  const [putaran, setPutaran] = useState(0);
  const [opsiAktif, setOpsiAktif] = useState<string | null>(null);
  const [opsiSorot, setOpsiSorot] = useState<string | null>(null);
  const [animasi, setAnimasi] = useState(() => localStorage.getItem('jejak-animasi-keputusan') !== '0');
  const [simulasi, setSimulasi] = useState(false);
  const [lapisan, setLapisan] = useState<LapisanKomando>({ pompa: false, damkar: true, faskes: false, patahan: false });
  const [modal, setModal] = useState(false);
  const [formManual, setFormManual] = useState(false);
  const [alasan, setAlasan] = useState('');
  const [tiketBaru, setTiketBaru] = useState<string | null>(null);

  const tiket = tiketSemua.find((t) => t.id === pilih) ?? null;
  const masuk = tiketSemua.filter((t) => t.status === 'BARU');
  const berjalan = penugasan.filter((p) => p.status !== 'SELESAI');
  const sibuk = useMemo(() => hitungSibuk(penugasan), [penugasan]);
  const personelSiap = useMemo(() => new Map(POSKO.map((p) => [p.id, Math.max(0, p.personel - (sibuk.personel.get(p.id) ?? 0))])), [sibuk]);
  const totalSiap = [...personelSiap.values()].reduce((a, b) => a + b, 0);
  const totalPersonel = POSKO.reduce((a, p) => a + p.personel, 0);
  const jamSekarang = new Date(sekarang + 7 * 3600_000).getUTCHours();

  // ---------------------------------------------------------------- muat data berat
  useEffect(() => {
    let hidup = true;
    muatGraf().then((g) => hidup && setGraf(g)).catch(() => hidup && setGraf('gagal'));
    muatGazetteerLuas()
      .then((l) => {
        if (!hidup) return;
        setTempat(l);
        setIndeksLuas(indeksSeluruhKota(l));
      })
      .catch(() => undefined);
    return () => {
      hidup = false;
    };
  }, []);

  // ---------------------------------------------------------------- tiket contoh
  function tiketMasuk(opsi: { jenis?: JenisKejadian; skala?: Skala } = {}, waktu = Date.now(), diam = false) {
    const ada = useKomando.getState().tiket.map((t) => t.id);
    const t = buatTiketContoh(tempat, waktu, ada, Math.random, opsi);
    if (!t) return null;
    tambahTiket(t);
    setTiketBaru(t.id);
    if (!diam) tampilkan(`Tiket baru dari SIPPHONE: ${JENIS[t.jenis].label} · ${t.lokasi.kelurahan_nama}`);
    return t;
  }
  // antrean awal agar layar tidak kosong saat pertama dibuka
  const sudahIsi = useRef(false);
  useEffect(() => {
    if (sudahIsi.current || tempat === GAZETTEER) return;
    sudahIsi.current = true;
    if (useKomando.getState().tiket.length === 0) {
      const t0 = Date.now();
      tiketMasuk({ jenis: 'BANJIR', skala: 'SEDANG' }, t0 - 6 * 60_000, true);
      tiketMasuk({ jenis: 'POHON_TUMBANG', skala: 'SEDANG' }, t0 - 4 * 60_000, true);
      tiketMasuk({ jenis: 'DARURAT_MEDIS', skala: 'RINGAN' }, t0 - 2 * 60_000, true);
      tiketMasuk({ jenis: 'KEBAKARAN', skala: 'SEDANG' }, t0 - 60_000, true);
    }
  }, [tempat]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!simulasi) return;
    let id: ReturnType<typeof setTimeout>;
    const jadwal = () => {
      id = setTimeout(() => {
        tiketMasuk();
        jadwal();
      }, 25_000 + Math.random() * 35_000);
    };
    tiketMasuk();
    jadwal();
    return () => clearTimeout(id);
  }, [simulasi]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------------------------------------------------------- analisis
  const skalaPakai = skala ?? tiket?.skala ?? 'RINGAN';
  useEffect(() => {
    setHasil(null);
    setOpsiAktif(null);
    setOpsiSorot(null);
    setAlasan('');
    if (!tiket || tiket.status !== 'BARU') {
      setFase('DIAM');
      return;
    }
    setFase('LOKASI');
    if (typeof graf !== 'object') return;
    const sibukSaatIni = hitungSibuk(useKomando.getState().penugasan);
    const id = setTimeout(() => {
      const h = hitungRekomendasi(graf, {
        jenis: tiket.jenis,
        skala: skalaPakai,
        lat: tiket.lokasi.lat,
        lng: tiket.lokasi.lng,
        kelurahan_code: tiket.lokasi.kelurahan_code,
        waktu: Date.now(),
        sibuk: sibukSaatIni,
      });
      setHasil(h);
      setOpsiAktif(h.opsi.find((o) => o.disarankan)?.id ?? null);
    }, 60);
    return () => clearTimeout(id);
  }, [tiket?.id, tiket?.status, skalaPakai, graf, putaran]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!tiket || tiket.status !== 'BARU') return;
    if (!animasi) {
      setFase(hasil ? 'OPSI' : 'LOKASI');
      return;
    }
    if (!hasil) return;
    const ids = (['KEBUTUHAN', 'POSKO', 'RUTE', 'SARANA', 'OPSI'] as FaseAnalisis[]).map((f) => setTimeout(() => setFase(f), JEDA_FASE[f]));
    return () => ids.forEach(clearTimeout);
  }, [hasil, animasi]); // eslint-disable-line react-hooks/exhaustive-deps

  function pilihTiket(id: string) {
    setPilih(id);
    setSkala(null);
    setPutaran((x) => x + 1);
  }

  const opsiTerpilih = hasil?.opsi.find((o) => o.id === opsiAktif) ?? null;
  const saran = hasil?.opsi.find((o) => o.disarankan) ?? null;
  const butuhAlasan = !!opsiTerpilih && !!saran && opsiTerpilih.id !== saran.id;

  // ---------------------------------------------------------------- buka tiket ke semua OPD
  function bukaTiket(penerima: string[], pesan: string) {
    if (!tiket || !hasil || !opsiTerpilih) return;
    const j = useJejak.getState();
    const utama = opsiTerpilih.tim[0];
    const event_id = j.terbitkanKejadian(
      { sumber: 'CC112', teks_alamat: tiket.teks_alamat, deskripsi: tiket.deskripsi, waktu_lapor: tiket.waktu, jenis: tiket.jenis },
      tiket.lokasi,
    );
    const kini = Date.now();
    j.catatLangkah({
      event_id,
      langkah: 'BERANGKAT',
      pd: 'BPBD',
      waktu: isoWIB(kini),
      petugas: `${pendekPosko(utama.posko.nama)} · ${opsiTerpilih.personel} personel`,
      catatan: `Pusat Keputusan: opsi ${opsiTerpilih.id} (${opsiTerpilih.judul})${opsiTerpilih.disarankan ? ', sesuai saran sistem' : `, saran sistem opsi ${saran?.id}. Alasan operator: ${alasan.trim()}`}. Rute ${utama.rute.lewat.map(singkatJalan).join(' → ')}, perkiraan tiba ${Math.round(opsiTerpilih.menit)} menit.`,
      asset_id: utama.posko.id,
      kanal: 'FORMULIR',
    });
    j.tambahPadanan({ pd: 'CC112', id_internal: tiket.id, jenis_kunci: 'EVENT', kunci_bersama: event_id, dipetakan_oleh: 'Pusat Keputusan (otomatis)', metode: 'OTOMATIS' });
    const alat: Penugasan['alat'] = [];
    for (const [pid, m] of alatPerPosko(opsiTerpilih)) for (const [aid, n] of m) alat.push({ posko_id: pid, alat_id: aid, jumlah: n });
    const p: Penugasan = {
      id: `TGS-${event_id}`,
      tiket_id: tiket.id,
      event_id,
      jenis: tiket.jenis,
      skala: skalaPakai,
      kelurahan_code: tiket.lokasi.kelurahan_code,
      lat: tiket.lokasi.lat,
      lng: tiket.lokasi.lng,
      waktu_putus: kini,
      oleh: NAMA_PERAN[peran],
      opsi_id: opsiTerpilih.id,
      opsi_tipe: opsiTerpilih.tipe,
      opsi_judul: opsiTerpilih.judul,
      sesuai_saran: opsiTerpilih.disarankan,
      skor: opsiTerpilih.skor,
      skor_saran: saran?.skor ?? opsiTerpilih.skor,
      alasan_operator: opsiTerpilih.disarankan ? '' : alasan.trim(),
      tim: opsiTerpilih.tim.map((t) => ({
        posko_id: t.posko.id,
        personel: t.personel,
        peran: t.peran,
        menit: t.rute.menit,
        panjang_m: t.rute.panjang_m,
        lewat: t.rute.lewat,
        porsi_ramai: t.rute.porsi_ramai,
        garis: t.rute.koordinat.filter((_, i, a) => i % Math.max(1, Math.ceil(a.length / 250)) === 0 || i === a.length - 1),
      })),
      alat,
      perkiraan_menit: opsiTerpilih.menit,
      kepadatan: hasil.kepadatan,
      penerima,
      pesan,
      status: 'BERANGKAT',
      label_data: 'CONTOH',
    };
    putuskan(tiket.id, p);
    setModal(false);
    tampilkan(`Tiket ${event_id} dibuka ke ${penerima.length} penerima. ${pendekPosko(utama.posko.nama)} berangkat.`);
  }

  function tandaiPenugasan(p: Penugasan, aksi: 'TIBA' | 'SELESAI') {
    const j = useJejak.getState();
    const kini = Date.now();
    const posko = poskoPerId.get(p.tim[0]?.posko_id ?? '');
    if (aksi === 'TIBA') {
      j.catatLangkah({ event_id: p.event_id, langkah: 'TIBA', pd: 'BPBD', waktu: isoWIB(kini), petugas: posko ? pendekPosko(posko.nama) : 'Posko', catatan: `Tiba ${Math.round((kini - p.waktu_putus) / 60000)} menit setelah berangkat (perkiraan ${Math.round(p.perkiraan_menit)} menit).`, asset_id: posko?.id, kanal: 'FORMULIR' });
      tandaiTiba(p.id, kini);
    } else {
      if (p.status === 'BERANGKAT') j.catatLangkah({ event_id: p.event_id, langkah: 'TIBA', pd: 'BPBD', waktu: isoWIB(kini), petugas: posko ? pendekPosko(posko.nama) : 'Posko', asset_id: posko?.id, kanal: 'FORMULIR' });
      j.catatLangkah({ event_id: p.event_id, langkah: 'SURUT', pd: 'BPBD', waktu: isoWIB(kini + 1000), petugas: posko ? pendekPosko(posko.nama) : 'Posko', catatan: 'Kejadian teratasi (dicatat dari Pusat Keputusan)', kanal: 'FORMULIR' });
      j.catatLangkah({ event_id: p.event_id, langkah: 'SELESAI', pd: 'BPBD', waktu: isoWIB(kini + 2000), petugas: NAMA_PERAN[peran], catatan: 'Tiket ditutup, personel dan sarana kembali ke posko', kanal: 'FORMULIR' });
      tandaiSelesai(p.id, kini);
    }
    tampilkan(aksi === 'TIBA' ? `${p.event_id}: unit tiba di lokasi` : `${p.event_id}: tiket ditutup, personel kembali siap`);
  }

  const ikonJenis = (tiket ? JENIS[tiket.jenis].ikon : 'pin') as NamaIkon;
  const titik = tiket ? { lat: tiket.lokasi.lat, lng: tiket.lokasi.lng, kelurahan_code: tiket.lokasi.kelurahan_code } : null;
  const penugasanTiket = tiket?.penugasan_id ? penugasan.find((p) => p.id === tiket.penugasan_id) ?? null : null;

  return (
    <div className="-m-5 flex h-[calc(100vh-56px)] min-h-[640px] flex-col">
      {/* bilah atas */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-line bg-card px-4 py-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-ink text-white">
            <Ikon nama="target" ukuran={17} />
          </span>
          <div className="leading-tight">
            <div className="text-[15px] font-bold">Pusat Keputusan</div>
            <div className="text-[11px] text-muted">Dasbor 2 BPBD · tiket SIPPHONE → rekomendasi → tiket ke semua OPD</div>
          </div>
        </div>
        <Statistik label="Tiket menunggu" nilai={masuk.length} merah={masuk.length > 0} />
        <Statistik label="Unit di lapangan" nilai={berjalan.length} />
        <Statistik label="Personel posko siap" nilai={totalSiap} akhiran={` / ${totalPersonel}`} label2="FAKTA" />
        <div className="leading-tight">
          <div className="text-[11px] text-muted">Lalu lintas jam {String(jamSekarang).padStart(2, '0')}.00</div>
          <div className="flex items-center gap-1.5">
            <span className="h-1.5 w-20 overflow-hidden rounded bg-g1">
              <span className="block h-full rounded bg-ink batang-isi" style={{ width: `${kepadatanJam(jamSekarang) * 100}%` }} />
            </span>
            <span className="text-[12px] font-semibold tabular">{Math.round(kepadatanJam(jamSekarang) * 100)}%</span>
          </div>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <label className="flex cursor-pointer items-center gap-1.5 text-[12px] font-semibold" title="Tiket contoh masuk otomatis tiap 25–60 detik, sebaran jenis mengikuti data CC112 2026">
            <input type="checkbox" checked={simulasi} onChange={(e) => setSimulasi(e.target.checked)} />
            Simulasi panggilan masuk
          </label>
          <label className="flex cursor-pointer items-center gap-1.5 text-[12px] text-muted" title="Animasi pencarian bantuan; matikan bila ingin langsung melihat opsi">
            <input
              type="checkbox"
              checked={animasi}
              onChange={(e) => {
                setAnimasi(e.target.checked);
                localStorage.setItem('jejak-animasi-keputusan', e.target.checked ? '1' : '0');
              }}
            />
            Animasi
          </label>
          <button className="tombol tombol-garis tombol-kecil" onClick={() => setFormManual(true)}>
            <Ikon nama="telepon" ukuran={13} /> Tiket manual
          </button>
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-[290px_minmax(0,1fr)_400px]">
        {/* ------------------------------------------------------------ kolom tiket */}
        <aside className="flex min-h-0 flex-col border-r border-line bg-card">
          <div className="flex border-b border-line text-[12px] font-semibold">
            {(
              [
                ['MASUK', `Masuk (${masuk.length})`],
                ['BERJALAN', `Berjalan (${berjalan.length})`],
                ['RIWAYAT', 'Riwayat'],
              ] as const
            ).map(([k, l]) => (
              <button key={k} onClick={() => setTab(k)} className={`flex-1 px-2 py-2.5 transition ${tab === k ? 'border-b-2 border-ink text-ink' : 'text-muted hover:text-ink'}`}>
                {l}
              </button>
            ))}
          </div>
          {tab === 'MASUK' && (
            <>
              <div className="border-b border-line px-3 py-2">
                <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted">Coba tiket masuk</div>
                <div className="flex flex-wrap gap-1">
                  {JENIS_CEPAT.map((j) => (
                    <button key={j} onClick={() => tiketMasuk({ jenis: j })} title={`Tiket contoh: ${JENIS[j].label}`} className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-line transition hover:bg-paper hover:ring-ink">
                      <Ikon nama={JENIS[j].ikon} ukuran={11} /> {JENIS[j].label.replace('Kebakaran lahan', 'Karhutla')}
                    </button>
                  ))}
                </div>
              </div>
              <ul className="min-h-0 flex-1 overflow-y-auto">
                {masuk.length === 0 && <li className="p-4 text-[13px] text-muted">Belum ada tiket menunggu. Tiket dari SIPPHONE akan muncul di sini.</li>}
                {masuk
                  .slice()
                  .sort((a, b) => a.waktu - b.waktu)
                  .map((t) => (
                    <KartuTiket key={t.id} t={t} sekarang={sekarang} aktif={t.id === pilih} baru={t.id === tiketBaru} onPilih={() => pilihTiket(t.id)} />
                  ))}
              </ul>
            </>
          )}
          {tab === 'BERJALAN' && (
            <ul className="min-h-0 flex-1 overflow-y-auto">
              {berjalan.length === 0 && <li className="p-4 text-[13px] text-muted">Belum ada unit di lapangan.</li>}
              {berjalan.map((p) => (
                <KartuTugas key={p.id} p={p} sekarang={sekarang} onTiba={() => tandaiPenugasan(p, 'TIBA')} onSelesai={() => tandaiPenugasan(p, 'SELESAI')} onPilih={() => pilihTiket(p.tiket_id)} />
              ))}
            </ul>
          )}
          {tab === 'RIWAYAT' && <Riwayat penugasan={penugasan} tiket={tiketSemua} />}
          <div className="border-t border-line px-3 py-2 text-[11px] leading-snug text-muted">
            Tiket di sini = <b>DATA CONTOH</b> (dasbor 1/SIPPHONE belum tersambung). Sebaran jenis mengikuti {Object.values(CC112.kejadian_per_jenis).reduce((a, b) => a + b, 0).toLocaleString('id-ID')} kejadian CC112 2026.
          </div>
        </aside>

        {/* ------------------------------------------------------------ peta */}
        <section className="relative min-h-0">
          <PetaKomando
            titik={titik}
            ikonJenis={ikonJenis}
            fase={fase}
            hasil={tiket?.status === 'BARU' ? hasil : null}
            opsiAktif={opsiAktif}
            opsiSorot={opsiSorot}
            lapisan={lapisan}
            penugasan={penugasan}
            sekarang={sekarang}
            personelSiap={personelSiap}
            poskoSiaga={new Set(Object.keys(siaga))}
            kunciAnimasi={`${pilih}-${putaran}-${skalaPakai}`}
            animasi={animasi}
            garisFokus={penugasanTiket?.tim[0]?.garis}
          />
          {/* narasi animasi */}
          {tiket && tiket.status === 'BARU' && fase !== 'OPSI' && (
            <div className="pointer-events-none absolute left-1/2 top-3 z-[600] -translate-x-1/2">
              <div className="anim-masuk flex items-center gap-2 rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-white shadow-lg">
                <span className="h-3.5 w-3.5 rounded-full border-2 border-white/30 border-t-white putar" />
                {typeof graf !== 'object' ? 'Memuat jaringan jalan Surabaya…' : (LANGKAH.find((l) => l.fase === fase)?.judul ?? 'Menganalisis') + '…'}
              </div>
            </div>
          )}
          {!tiket && (
            <div className="pointer-events-none absolute inset-x-0 top-3 z-[600] flex justify-center">
              <div className="rounded-full bg-white/95 px-4 py-2 text-[13px] shadow">
                {masuk.length ? <>Pilih tiket di kiri untuk mencari bantuan terdekat</> : <>Menunggu tiket dari SIPPHONE…</>}
              </div>
            </div>
          )}
          {/* lapisan */}
          <div className="absolute left-3 top-3 z-[600] rounded-lg bg-white/95 p-2 text-[12px] shadow">
            <div className="mb-1 font-semibold text-muted">Lapisan</div>
            {(
              [
                ['damkar', 'Pos damkar (13)', '#C2410C'],
                ['faskes', 'Faskes 24 jam', '#0F766E'],
                ['pompa', 'Rumah pompa (83)', '#1D4ED8'],
                ['patahan', 'Patahan aktif (3)', '#7C2D12'],
              ] as const
            ).map(([k, l, w]) => (
              <label key={k} className="flex cursor-pointer items-center gap-1.5 py-0.5">
                <input type="checkbox" checked={lapisan[k]} onChange={(e) => setLapisan((x) => ({ ...x, [k]: e.target.checked }))} />
                <i className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: w }} />
                {l}
              </label>
            ))}
          </div>
          <div className="pointer-events-none absolute bottom-3 left-3 z-[600] flex flex-wrap items-center gap-2 rounded bg-white/95 px-2 py-1 text-[11px] shadow-sm">
            <span className="flex items-center gap-1">
              <span className="rounded bg-ink px-1 font-bold text-white">Posko</span> personel siap / total
            </span>
            {hasil?.opsi.map((o) => (
              <span key={o.id} className="flex items-center gap-1">
                <i className="inline-block h-1 w-5 rounded" style={{ background: WARNA_OPSI[o.id] }} /> opsi {o.id}
              </span>
            ))}
            <LencanaLabel label="CONTOH" className="ml-1" />
            <span className="text-muted">jalan OSM</span>
          </div>
        </section>

        {/* ------------------------------------------------------------ panel keputusan */}
        <aside className="flex min-h-0 flex-col border-l border-line bg-card">
          {!tiket && <PanelKosong graf={graf} />}
          {tiket && (
            <div className="min-h-0 flex-1 overflow-y-auto">
              <KepalaTiket t={tiket} sekarang={sekarang} skala={skalaPakai} onSkala={tiket.status === 'BARU' ? (s) => setSkala(s) : undefined} onBatal={tiket.status === 'BARU' ? () => { batalkanTiket(tiket.id); setPilih(null); } : undefined} />
              {tiket.status === 'DIPUTUSKAN' && penugasanTiket && <SudahDiputuskan p={penugasanTiket} />}
              {tiket.status === 'BARU' && (
                <>
                  <LangkahAnalisis fase={fase} hasil={hasil} t={tiket} onUlang={() => setPutaran((x) => x + 1)} />
                  {hasil && faseSudah(fase, 'KEBUTUHAN') && <Kebutuhan h={hasil} ringkas={fase === 'OPSI'} />}
                  {hasil && fase === 'OPSI' && (
                    <div className="space-y-2 px-3 pb-3">
                      <div className="flex items-center justify-between pt-1">
                        <h3 className="text-[13px] font-bold">Opsi pengerahan</h3>
                        <span className="text-[11px] text-muted">urut sesuai skor · klik untuk memilih</span>
                      </div>
                      {hasil.opsi.length === 0 && <div className="rounded-lg bg-accent-soft p-3 text-[13px]">Semua personel posko sedang bertugas. Minta bantuan TRC atau Satgas OPD.</div>}
                      {hasil.opsi.map((o, i) => (
                        <KartuOpsi
                          key={o.id}
                          o={o}
                          urutan={i}
                          dipilih={o.id === opsiAktif}
                          onPilih={() => setOpsiAktif(o.id)}
                          onSorot={(m) => setOpsiSorot(m ? o.id : null)}
                        />
                      ))}
                      <Mitra h={hasil} />
                      <PeranOPD h={hasil} />
                    </div>
                  )}
                </>
              )}
            </div>
          )}
          {tiket && tiket.status === 'BARU' && hasil && fase === 'OPSI' && opsiTerpilih && (
            <div className="border-t border-line bg-paper p-3">
              {butuhAlasan && (
                <div className="mb-2">
                  <label className="label-isian">
                    Alasan memilih opsi {opsiTerpilih.id} (saran sistem: opsi {saran?.id}) <span className="text-accent">*</span>
                  </label>
                  <input className="isian" value={alasan} onChange={(e) => setAlasan(e.target.value)} placeholder="mis. posko terdekat sedang dipakai latihan" />
                </div>
              )}
              <button className="tombol w-full py-2.5 text-[14px]" disabled={butuhAlasan && alasan.trim().length < 5} onClick={() => setModal(true)}>
                <Ikon nama="otomatis" ukuran={15} /> Buka tiket ke semua OPD · opsi {opsiTerpilih.id}
              </button>
              <div className="mt-1 text-center text-[11px] text-muted">Keputusan dan alasannya tercatat di Buku Jejak (akar masalah 2)</div>
            </div>
          )}
        </aside>
      </div>

      {modal && tiket && hasil && opsiTerpilih && <ModalBuka t={tiket} h={hasil} o={opsiTerpilih} onBatal={() => setModal(false)} onKirim={bukaTiket} />}
      {formManual && (
        <FormManual
          indeks={indeksLuas}
          onBatal={() => setFormManual(false)}
          onSimpan={(t) => {
            tambahTiket(t);
            setFormManual(false);
            setTab('MASUK');
            pilihTiket(t.id);
          }}
        />
      )}
    </div>
  );
}

// ==================================================================== komponen kecil

function Statistik({ label, nilai, akhiran = '', merah = false, label2 }: { label: string; nilai: number; akhiran?: string; merah?: boolean; label2?: 'FAKTA' }) {
  return (
    <div className="leading-tight">
      <div className="flex items-center gap-1 text-[11px] text-muted">
        {label}
        {label2 && <LencanaLabel label="AKTUAL" className="scale-90" />}
      </div>
      <div className={`text-[18px] font-bold ${merah ? 'text-accent' : ''}`}>
        <AngkaHidup nilai={nilai} />
        <span className="text-[12px] font-semibold text-muted">{akhiran}</span>
      </div>
    </div>
  );
}

function KartuTiket({ t, sekarang, aktif, baru, onPilih }: { t: Tiket; sekarang: number; aktif: boolean; baru: boolean; onPilih: () => void }) {
  const lama = (sekarang - t.waktu) / 60000;
  return (
    <li className={`border-b border-line ${baru ? 'tiket-baru' : ''}`}>
      <button onClick={onPilih} className={`flex w-full gap-2.5 px-3 py-2.5 text-left transition ${aktif ? 'bg-ink text-white' : 'hover:bg-paper'}`}>
        <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${aktif ? 'bg-white text-ink' : 'bg-accent-soft text-accent'}`}>
          <Ikon nama={JENIS[t.jenis].ikon} ukuran={15} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-[13px] font-bold">{JENIS[t.jenis].label}</span>
            <span className={`rounded px-1 text-[10px] font-bold uppercase ${aktif ? 'bg-white/15' : t.skala === 'BESAR' ? 'bg-accent text-white' : t.skala === 'SEDANG' ? 'bg-warn-soft text-[#8a6200]' : 'bg-g1 text-g5'}`}>{KATA_SKALA[t.skala]}</span>
            <span className={`ml-auto shrink-0 text-[11px] tabular ${aktif ? 'text-white/70' : lama > PARAMS_KEPUTUSAN.TARGET_MENIT ? 'font-semibold text-accent' : 'text-muted'}`}>{umur(sekarang - t.waktu)}</span>
          </span>
          <span className={`block truncate text-[12px] ${aktif ? 'text-white/85' : ''}`}>{t.teks_alamat}</span>
          <span className={`block truncate text-[11px] ${aktif ? 'text-white/60' : 'text-muted'}`}>
            {t.id} · {KATA_KANAL[t.kanal]}
          </span>
        </span>
      </button>
    </li>
  );
}

function KartuTugas({ p, sekarang, onTiba, onSelesai, onPilih }: { p: Penugasan; sekarang: number; onTiba: () => void; onSelesai: () => void; onPilih: () => void }) {
  const utama = poskoPerId.get(p.tim[0]?.posko_id ?? '');
  const f = Math.min(1, (sekarang - p.waktu_putus) / (p.perkiraan_menit * 60000));
  const personel = p.tim.reduce((a, t) => a + t.personel, 0);
  return (
    <li className="border-b border-line px-3 py-2.5">
      <button onClick={onPilih} className="flex w-full items-center gap-2 text-left">
        <Ikon nama={JENIS[p.jenis].ikon} ukuran={14} />
        <span className="text-[13px] font-bold">{JENIS[p.jenis].label}</span>
        <span className="ml-auto font-mono text-[11px] text-muted">{p.event_id}</span>
      </button>
      <div className="mt-0.5 text-[12px]">
        {utama ? pendekPosko(utama.nama) : '-'} · {personel} personel · opsi {p.opsi_id}
      </div>
      {p.status === 'BERANGKAT' ? (
        <div className="mt-1.5">
          <div className="flex justify-between text-[11px] text-muted">
            <span className="anim-kedip font-semibold text-ink">Dalam perjalanan</span>
            <span className="tabular">perkiraan tiba {jamWIB(p.waktu_putus + p.perkiraan_menit * 60000)}</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded bg-g1">
            <div className="h-full rounded bg-ink batang-isi" style={{ width: `${f * 100}%` }} />
          </div>
        </div>
      ) : (
        <div className="mt-1 text-[11px] font-semibold text-[#1F8A4C]">
          Di lokasi sejak {jamWIB(p.waktu_tiba!)} · tiba {Math.round((p.waktu_tiba! - p.waktu_putus) / 60000)} mnt (perkiraan {Math.round(p.perkiraan_menit)})
        </div>
      )}
      <div className="mt-2 flex gap-1.5">
        {p.status === 'BERANGKAT' && (
          <button className="tombol tombol-garis tombol-kecil" onClick={onTiba}>
            <Ikon nama="pin" ukuran={12} /> Tiba
          </button>
        )}
        <button className="tombol tombol-garis tombol-kecil" onClick={onSelesai}>
          <Ikon nama="selesai" ukuran={12} /> Selesai & tutup tiket
        </button>
        <Link to={`/jejak/${p.event_id}`} className="tombol tombol-garis tombol-kecil ml-auto">
          Jejak
        </Link>
      </div>
    </li>
  );
}

function Riwayat({ penugasan, tiket }: { penugasan: Penugasan[]; tiket: Tiket[] }) {
  const total = penugasan.length;
  const sesuai = penugasan.filter((p) => p.sesuai_saran).length;
  const tiba = penugasan.filter((p) => p.waktu_tiba);
  const selisih = tiba.map((p) => (p.waktu_tiba! - p.waktu_putus) / 60000 - p.perkiraan_menit).sort((a, b) => a - b);
  const median = selisih.length ? selisih[Math.floor(selisih.length / 2)] : null;
  const batal = tiket.filter((t) => t.status === 'DIBATALKAN').length;
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="grid grid-cols-2 gap-2 border-b border-line p-3">
        <div className="rounded-lg bg-paper p-2">
          <div className="text-[11px] text-muted">Keputusan tercatat</div>
          <div className="text-[18px] font-bold">{total}</div>
        </div>
        <div className="rounded-lg bg-paper p-2">
          <div className="text-[11px] text-muted">Sesuai saran sistem</div>
          <div className="text-[18px] font-bold">{total ? Math.round((sesuai / total) * 100) : 0}%</div>
        </div>
        <div className="col-span-2 rounded-lg bg-paper p-2">
          <div className="text-[11px] text-muted">Selisih tiba nyata − perkiraan (median)</div>
          <div className="text-[15px] font-bold">{median === null ? 'belum ada data tiba' : `${median >= 0 ? '+' : ''}${median.toFixed(1)} menit`}</div>
          <div className="text-[11px] leading-snug text-muted">Dipakai untuk menyetel kecepatan rute (ASUMSI) dengan waktu tiba nyata.</div>
        </div>
        {batal > 0 && <div className="col-span-2 text-[11px] text-muted">{batal} tiket dibatalkan (laporan ganda / palsu).</div>}
      </div>
      <ul>
        {penugasan.map((p) => (
          <li key={p.id} className="border-b border-line px-3 py-2 text-[12px]">
            <div className="flex items-center gap-1.5">
              <Ikon nama={JENIS[p.jenis].ikon} ukuran={12} />
              <b>{JENIS[p.jenis].label}</b>
              <span className="text-muted">{jamWIB(p.waktu_putus)}</span>
              <span className={`ml-auto rounded px-1 text-[10px] font-bold ${p.sesuai_saran ? 'bg-g1 text-g5' : 'bg-warn-soft text-[#8a6200]'}`}>{p.sesuai_saran ? 'sesuai saran' : 'beda saran'}</span>
            </div>
            <div className="text-muted">
              Opsi {p.opsi_id} · {p.opsi_judul.toLowerCase()} · skor {p.skor}
              {!p.sesuai_saran && ` (saran ${p.skor_saran})`}
            </div>
            {p.alasan_operator && <div className="italic">“{p.alasan_operator}”</div>}
            <Link to={`/jejak/${p.event_id}`} className="font-mono text-[11px] underline">
              {p.event_id}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PanelKosong({ graf }: { graf: Graf | 'memuat' | 'gagal' }) {
  return (
    <div className="space-y-3 overflow-y-auto p-4 text-[13px]">
      <h2 className="text-[15px] font-bold">Bagaimana layar ini bekerja</h2>
      <ol className="space-y-2">
        {[
          ['telepon', 'Tiket masuk dari dasbor 1 (SIPPHONE): jenis, alamat, koordinat.'],
          ['target', 'Sistem mencari bantuan: 10 posko terpadu, pos damkar, faskes 24 jam, rumah pompa.'],
          ['truk', 'Rute dihitung pada jaringan jalan nyata dengan pola jam ramai, termasuk opsi lewat jalan sepi.'],
          ['perisai', 'Personel dan sarana dicek terhadap stok posko yang belum dipakai.'],
          ['otomatis', 'Operator memilih opsi → tiket dibuka ke semua OPD dengan satu nomor kejadian.'],
        ].map(([i, t], k) => (
          <li key={k} className="flex gap-2">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-g1">
              <Ikon nama={i as NamaIkon} ukuran={13} />
            </span>
            <span>{t}</span>
          </li>
        ))}
      </ol>
      <div className="rounded-lg border border-line p-3">
        <div className="mb-1 text-[12px] font-semibold">Menjawab 3 akar masalah</div>
        <ul className="space-y-1.5 text-[12px] leading-snug">
          <li>
            <b>1 · Kunci bersama.</b> Nomor tiket SIPPHONE dipadankan otomatis ke event_id; posko (PT-xx), alat (ALT-xxx), rumah pompa (RP-xxxx) memakai asset_id.
          </li>
          <li>
            <b>2 · Analitik untuk keputusan.</b> Keputusan tidak lagi bergantung pada orang yang sedang jaga: opsi, skor, dan alasan tercatat.
          </li>
          <li>
            <b>3 · Mutu data.</b> Tiap angka berlabel FAKTA / ASUMSI / DATA CONTOH; celah data BPBD (lokasi alat, sensor pompa) tampil di Gerbang Mutu.
          </li>
        </ul>
      </div>
      <div className="text-[12px] text-muted">
        Jaringan jalan: {graf === 'memuat' ? 'memuat…' : graf === 'gagal' ? 'gagal dimuat' : `${graf.n.toLocaleString('id-ID')} simpang, ${graf.m.toLocaleString('id-ID')} ruas (OSM)`}
      </div>
    </div>
  );
}

function KepalaTiket({ t, sekarang, skala, onSkala, onBatal }: { t: Tiket; sekarang: number; skala: Skala; onSkala?: (s: Skala) => void; onBatal?: () => void }) {
  return (
    <div className="border-b border-line p-3">
      <div className="flex items-start gap-2.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent text-white">
          <Ikon nama={JENIS[t.jenis].ikon} ukuran={19} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="text-[16px] font-bold leading-tight">{JENIS[t.jenis].label}</h2>
            <LencanaLabel label={t.label_data} />
          </div>
          <div className="text-[13px]">{t.teks_alamat}</div>
          <div className="text-[11px] text-muted">
            {t.id} · {KATA_KANAL[t.kanal]} · masuk {jamWIB(t.waktu)} ({umur(sekarang - t.waktu)})
          </div>
        </div>
        {onBatal && (
          <button className="text-[11px] text-muted underline hover:text-accent" onClick={onBatal} title="Batalkan tiket (laporan ganda/palsu)">
            batalkan
          </button>
        )}
      </div>
      <p className="mt-2 rounded-md bg-paper px-2.5 py-1.5 text-[13px]">“{t.deskripsi}”</p>
      <div className="mt-2 flex items-center gap-1.5">
        <span className="text-[11px] font-semibold text-muted">Skala</span>
        {URUTAN_SKALA.map((s) => (
          <button
            key={s}
            disabled={!onSkala}
            onClick={() => onSkala?.(s)}
            title={KET_SKALA[s]}
            className={`rounded-full px-2.5 py-0.5 text-[12px] font-semibold ring-1 transition ${s === skala ? 'bg-ink text-white ring-ink' : 'ring-line hover:ring-ink disabled:opacity-40'}`}
          >
            {KATA_SKALA[s]}
          </button>
        ))}
        <span className="ml-auto text-[11px] text-muted">{KET_SKALA[skala]}</span>
      </div>
    </div>
  );
}

function LangkahAnalisis({ fase, hasil, t, onUlang }: { fase: FaseAnalisis; hasil: HasilRekomendasi | null; t: Tiket; onUlang: () => void }) {
  const [buka, setBuka] = useState(false);
  if (fase === 'OPSI' && hasil && !buka) {
    return (
      <div className="flex items-center gap-2 border-b border-line px-3 py-2 text-[12px]">
        <span className="flex h-[18px] w-[18px] items-center justify-center rounded-full bg-ink text-white">
          <Ikon nama="selesai" ukuran={10} tebal={3} />
        </span>
        <span className="min-w-0 flex-1 truncate">
          <b>Bantuan ditemukan</b> <span className="text-muted">· 10 posko, {hasil.damkar.length + hasil.faskes.length + hasil.pompa.length} mitra, {hasil.opsi.length} opsi · {hasil.waktu_hitung_ms} ms</span>
        </span>
        <button className="font-semibold text-muted underline hover:text-ink" onClick={() => setBuka(true)}>
          langkah
        </button>
        <button className="flex items-center gap-1 font-semibold text-muted hover:text-ink" onClick={onUlang} title="Putar ulang animasi pencarian">
          <Ikon nama="putar" ukuran={10} /> ulang
        </button>
      </div>
    );
  }
  return (
    <div className="langkah-analisis border-b border-line px-3 py-2.5">
      <div className="mb-1.5 flex items-center justify-between">
        <h3 className="text-[12px] font-semibold uppercase tracking-wider text-muted">Mencari bantuan</h3>
        {fase === 'OPSI' && (
          <button className="flex items-center gap-1 text-[11px] font-semibold text-muted hover:text-ink" onClick={onUlang}>
            <Ikon nama="putar" ukuran={10} /> putar ulang
          </button>
        )}
      </div>
      <ol className="space-y-1">
        {LANGKAH.map((l) => {
          const selesai = faseSudah(fase, l.fase) && (fase !== l.fase || l.fase === 'OPSI') && !!hasil;
          const jalan = fase === l.fase && !(l.fase === 'OPSI' && hasil);
          const nanti = !selesai && !jalan;
          return (
            <li key={l.fase} className={`flex items-start gap-2 text-[12.5px] transition-opacity ${nanti ? 'opacity-35' : ''}`}>
              <span className={`bulat mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full border-2 ${selesai ? 'border-ink bg-ink text-white' : jalan ? 'border-ink' : 'border-g2'}`} style={{ width: 18, height: 18 }}>
                {selesai ? <Ikon nama="selesai" ukuran={10} tebal={3} /> : jalan ? <span className="h-2.5 w-2.5 rounded-full border-2 border-g2 border-t-ink putar" /> : null}
              </span>
              <span className="min-w-0">
                <span className="font-semibold">{l.judul}</span>
                {(selesai || jalan) && hasil && <span className="anim-masuk block text-[11.5px] text-muted">{l.ket(hasil, t)}</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function Kebutuhan({ h, ringkas }: { h: HasilRekomendasi; ringkas: boolean }) {
  const [buka, setBuka] = useState(false);
  const tampil = !ringkas || buka;
  return (
    <div className="anim-masuk border-b border-line px-3 py-2.5">
      <div className="mb-1 flex items-center gap-2">
        <h3 className="text-[12px] font-semibold uppercase tracking-wider text-muted">Kebutuhan</h3>
        <LencanaLabel label="ASUMSI" />
        {h.malam && <span className="rounded bg-g1 px-1 text-[10px] font-bold text-g5">MALAM: +lampu</span>}
        {ringkas && (
          <button className="ml-auto text-[11px] font-semibold text-muted underline hover:text-ink" onClick={() => setBuka((x) => !x)}>
            {buka ? 'ringkas' : `${h.sarana_perlu.length} jenis sarana`}
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5 text-[12px]">
        <span className="rounded-md bg-ink px-2 py-0.5 font-semibold text-white">{h.personel_perlu} personel</span>
        <span className="rounded-md bg-g1 px-2 py-0.5 font-semibold">{h.kendaraan}</span>
        {tampil && h.sarana_perlu.map((s) => (
          <span key={s.label} className="rounded-md px-2 py-0.5 ring-1 ring-line">
            {s.label} <b>{s.jumlah}</b>
          </span>
        ))}
        {tampil && h.diluar_darlog.map((s) => (
          <span key={s} className="rounded-md px-2 py-0.5 text-muted ring-1 ring-dashed ring-line" title="Tidak tercatat di daftar Darlog">
            {s}
          </span>
        ))}
      </div>
    </div>
  );
}

function KartuOpsi({ o, urutan, dipilih, onPilih, onSorot }: { o: Opsi; urutan: number; dipilih: boolean; onPilih: () => void; onSorot: (m: boolean) => void }) {
  const [rinci, setRinci] = useState(false);
  const utama = o.tim[0];
  const warna = WARNA_OPSI[o.id];
  const telat = o.menit > PARAMS_KEPUTUSAN.TARGET_MENIT;
  return (
    <div
      className={`kartu-opsi anim-masuk cursor-pointer rounded-lg border border-line bg-white ${dipilih ? 'dipilih' : ''}`}
      style={{ animationDelay: `${urutan * 120}ms` }}
      onClick={onPilih}
      onMouseEnter={() => onSorot(true)}
      onMouseLeave={() => onSorot(false)}
    >
      <div className="flex items-center gap-2 border-b border-line px-3 py-2">
        <span className="flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-bold text-white" style={{ background: warna }}>
          {o.id}
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <div className="flex items-center gap-1.5">
            <span className="text-[13.5px] font-bold">{o.judul}</span>
            {o.disarankan && <span className="rounded bg-ink px-1.5 text-[10px] font-bold uppercase tracking-wide text-white">disarankan</span>}
          </div>
          <div className="truncate text-[12px] text-muted">{pendekPosko(utama.posko.nama)} · {utama.posko.id}</div>
        </div>
        <div className="text-right leading-none">
          <div className="text-[20px] font-extrabold tabular">{o.skor}</div>
          <div className="text-[10px] text-muted">skor</div>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 px-3 py-2 text-center">
        <div>
          <div className={`text-[17px] font-bold tabular ${telat ? 'text-accent' : ''}`}>{Math.round(o.menit)}′</div>
          <div className="text-[10.5px] text-muted">tiba (target {PARAMS_KEPUTUSAN.TARGET_MENIT}′)</div>
        </div>
        <div>
          <div className="text-[17px] font-bold tabular">{(utama.rute.panjang_m / 1000).toFixed(1)}</div>
          <div className="text-[10.5px] text-muted">km</div>
        </div>
        <div>
          <div className="text-[17px] font-bold tabular">
            {o.personel}
            {o.personel_kurang > 0 && <span className="text-[12px] text-accent">−{o.personel_kurang}</span>}
          </div>
          <div className="text-[10.5px] text-muted">personel</div>
        </div>
      </div>
      <div className="px-3">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-semibold">Jalan ramai {Math.round(utama.rute.porsi_ramai * 100)}%</span>
          <span className="text-muted">sepi {Math.round((1 - utama.rute.porsi_ramai) * 100)}%</span>
        </div>
        <div className="mt-0.5 flex h-1.5 overflow-hidden rounded bg-[#d9f0e1]">
          <div className="h-full bg-accent batang-isi" style={{ width: `${utama.rute.porsi_ramai * 100}%` }} />
        </div>
        <div className="mt-1.5 text-[12px] leading-snug">
          <span className="text-muted">Lewat </span>
          {utama.rute.lewat.length ? utama.rute.lewat.map(singkatJalan).join(' → ') : 'jalan lingkungan'}
        </div>
      </div>
      <div className="space-y-1 px-3 py-2">
        {o.tim.map((t) => (
          <div key={t.posko.id + t.peran} className="flex items-center gap-1.5 text-[12px]">
            <Ikon nama={t.peran === 'KIRIM_ALAT' ? 'truk' : 'perisai'} ukuran={12} className="text-g4" />
            <span className="font-semibold">{pendekPosko(t.posko.nama)}</span>
            <span className="text-muted">{t.peran === 'KIRIM_ALAT' ? 'kirim alat' : `${t.personel} orang${t.peran === 'TAMBAHAN' ? ' (tambahan)' : ''}`}</span>
            <span className="ml-auto tabular text-muted">±{Math.round(t.rute.menit)}′</span>
          </div>
        ))}
        <div className="text-[11.5px] text-muted">Kendaraan: {o.kendaraan}</div>
      </div>
      {dipilih && (
        <div className="anim-masuk border-t border-line px-3 py-2 text-[12px]">
          <div className="mb-1 flex items-center gap-1.5 font-semibold">
            Sarana dibawa <LencanaLabel label={LABEL_STOK} />
          </div>
          <ul className="space-y-0.5">
            {o.sarana.map((b) => (
              <li key={b.label} className="flex gap-1.5">
                <span className={b.kurang ? 'text-accent' : ''}>{b.kurang ? '!' : '✓'}</span>
                <span className="min-w-0 flex-1">
                  {b.label} <b>{b.perlu - b.kurang}</b>/{b.perlu}
                  <span className="text-muted">
                    {' '}
                    · {b.ambil.map((a) => `${a.jumlah} dari ${a.posko_id}`).join(', ') || 'stok habis'}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="border-t border-line px-3 py-2 text-[12px]">
        <ul className="space-y-0.5">
          {o.alasan.map((a) => (
            <li key={a} className="flex gap-1.5">
              <span className="text-[#1F8A4C]">✓</span>
              <span>{a}</span>
            </li>
          ))}
          {o.peringatan.slice(0, dipilih ? 20 : 2).map((a) => (
            <li key={a} className="flex gap-1.5">
              <span className="text-accent">!</span>
              <span>{a}</span>
            </li>
          ))}
          {!dipilih && o.peringatan.length > 2 && <li className="pl-4 text-muted">+{o.peringatan.length - 2} catatan lain</li>}
        </ul>
        <button
          className="mt-1 text-[11px] font-semibold text-muted underline"
          onClick={(e) => {
            e.stopPropagation();
            setRinci((x) => !x);
          }}
        >
          {rinci ? 'sembunyikan' : 'lihat'} rincian skor
        </button>
        {rinci && (
          <table className="mt-1 w-full text-[11.5px]">
            <tbody>
              <tr>
                <td>Nilai awal</td>
                <td className="text-right tabular">100</td>
              </tr>
              {o.rincian_skor.map((r) => (
                <tr key={r.label}>
                  <td>{r.label}</td>
                  <td className="text-right tabular text-accent">{r.nilai}</td>
                </tr>
              ))}
              <tr className="font-bold">
                <td>Skor</td>
                <td className="text-right tabular">{o.skor}</td>
              </tr>
              <tr>
                <td colSpan={2} className="pt-1 text-muted">
                  Bobot skor = ASUMSI (src/lib/rekomendasi.ts), disetel bersama Pusdalops.
                </td>
              </tr>
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function Mitra({ h }: { h: HasilRekomendasi }) {
  if (!h.damkar.length && !h.faskes.length && !h.pompa.length) return null;
  return (
    <div className="anim-masuk rounded-lg border border-line p-3 text-[12px]">
      <div className="mb-1 flex items-center gap-2">
        <h3 className="text-[12px] font-semibold uppercase tracking-wider text-muted">Mitra lapangan terdekat</h3>
        <LencanaLabel label="CONTOH" />
      </div>
      <ul className="space-y-1">
        {h.damkar.map((d) => (
          <li key={d.pos.id} className="flex items-center gap-1.5">
            <Ikon nama="api" ukuran={12} className="text-[#C2410C]" />
            <span className="min-w-0 flex-1 truncate">{d.pos.nama}</span>
            <span className="tabular text-muted">±{Math.round(d.rute.menit)}′</span>
          </li>
        ))}
        {h.faskes.map((f) => (
          <li key={f.faskes.id} className="flex items-center gap-1.5">
            <Ikon nama="medis" ukuran={12} className="text-[#0F766E]" />
            <span className="min-w-0 flex-1 truncate">{f.faskes.nama}</span>
            <span className="tabular text-muted">rujuk ±{Math.round(f.rute.menit)}′</span>
          </li>
        ))}
        {h.pompa.map((p) => (
          <li key={p.rp.asset_id} className="flex items-center gap-1.5">
            <Ikon nama="pompa" ukuran={12} className="text-[#1D4ED8]" />
            <span className="min-w-0 flex-1 truncate">
              {p.rp.nama} <span className="text-muted">({p.rp.asset_id}, FAKTA)</span>
            </span>
            <span className="tabular text-muted">{(p.jarak_m / 1000).toFixed(1)} km</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PeranOPD({ h }: { h: HasilRekomendasi }) {
  return (
    <div className="anim-masuk rounded-lg border border-line p-3 text-[12px]">
      <div className="mb-1 flex items-center gap-2">
        <h3 className="text-[12px] font-semibold uppercase tracking-wider text-muted">Tiket dibuka ke</h3>
        <LencanaLabel label="ASUMSI" />
      </div>
      <ul className="space-y-1">
        {h.opd.map((o) => (
          <li key={o.nama} className={`flex gap-2 ${o.utama ? '' : 'text-muted'}`}>
            <span className={`mt-0.5 w-14 shrink-0 rounded px-1 text-center text-[10px] font-bold ${o.utama ? 'bg-ink text-white' : 'bg-g1 text-g5'}`}>{o.pd === 'MITRA' ? 'MITRA' : o.pd}</span>
            <span>
              {o.pd === 'MITRA' && <b>{o.nama}: </b>}
              {o.tugas}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SudahDiputuskan({ p }: { p: Penugasan }) {
  return (
    <div className="space-y-3 p-3">
      <div className="anim-skala rounded-lg bg-ink p-3 text-white">
        <div className="flex items-center gap-2 text-[13px] font-bold">
          <Ikon nama="selesai" ukuran={16} /> Tiket dibuka ke {p.penerima.length} penerima
        </div>
        <div className="mt-1 font-mono text-[13px]">{p.event_id}</div>
        <div className="text-[12px] text-white/70">
          Diputuskan {jamWIB(p.waktu_putus)} oleh {p.oleh} · opsi {p.opsi_id} ({p.opsi_judul.toLowerCase()})
        </div>
      </div>
      <div className="rounded-lg border border-line p-3 text-[12px]">
        <div className="mb-1 font-semibold">Kunci bersama (akar masalah 1)</div>
        <ul className="space-y-0.5 font-mono text-[11.5px]">
          <li>tiket SIPPHONE {p.tiket_id} ↔ event_id {p.event_id}</li>
          <li>posko {p.tim.map((t) => t.posko_id).join(', ')}</li>
          <li>alat {[...new Set(p.alat.map((a) => a.alat_id))].join(', ') || '-'}</li>
        </ul>
      </div>
      <div className="rounded-lg border border-line p-3 text-[12px]">
        <div className="mb-1 font-semibold">Pesan yang terkirim</div>
        <pre className="whitespace-pre-wrap font-sans text-[12px] leading-snug">{p.pesan}</pre>
      </div>
      <div className="flex gap-2">
        <Link to={`/jejak/${p.event_id}`} className="tombol tombol-garis flex-1">
          <Ikon nama="dokumen" ukuran={14} /> Buka Buku Jejak
        </Link>
        <Link to="/" className="tombol tombol-garis flex-1">
          <Ikon nama="monitor" ukuran={14} /> Peta Dispatch
        </Link>
      </div>
    </div>
  );
}

// ==================================================================== modal buka tiket

function susunPesan(t: Tiket, h: HasilRekomendasi, o: Opsi): string {
  const utama = o.tim[0];
  const alat = o.sarana.filter((b) => b.perlu - b.kurang > 0).map((b) => `${b.label.toLowerCase()} ${b.perlu - b.kurang}`).join(', ');
  const baris = [
    `[JEJAK · ${t.id}] ${JENIS[t.jenis].label.toUpperCase()} (${KATA_SKALA[h.input.skala].toLowerCase()})`,
    `Lokasi: ${t.teks_alamat}, Kec. ${t.lokasi.kecamatan_nama} (${t.lokasi.lat.toFixed(5)}, ${t.lokasi.lng.toFixed(5)})`,
    `Laporan: ${t.deskripsi}`,
    `BPBD: ${o.tim.filter((x) => x.personel > 0).map((x) => `${pendekPosko(x.posko.nama)} ${x.personel} org`).join(' + ')}, ${o.kendaraan}`,
    `Rute: ${utama.rute.lewat.map(singkatJalan).join(' → ') || 'jalan lingkungan'} · perkiraan tiba ${Math.round(o.menit)} menit`,
    alat ? `Sarana: ${alat}` : '',
    ...h.opd.filter((x) => x.utama && x.pd !== 'BPBD' && x.pd !== 'CC112').map((x) => `${x.pd === 'FASKES' ? 'Faskes' : x.nama}: ${x.tugas}`),
  ];
  return baris.filter(Boolean).join('\n');
}

function ModalBuka({ t, h, o, onBatal, onKirim }: { t: Tiket; h: HasilRekomendasi; o: Opsi; onBatal: () => void; onKirim: (penerima: string[], pesan: string) => void }) {
  const semua = useMemo(() => {
    const d: { id: string; nama: string; ket: string; wajib: boolean }[] = [];
    for (const x of o.tim) d.push({ id: x.posko.id, nama: pendekPosko(x.posko.nama), ket: x.peran === 'KIRIM_ALAT' ? 'kirim alat' : `${x.personel} personel`, wajib: x.peran === 'UTAMA' });
    for (const x of h.opd) d.push({ id: x.pd === 'MITRA' || x.pd === 'FASKES' ? x.nama : String(x.pd), nama: x.nama, ket: x.utama ? 'bertugas' : 'tembusan', wajib: x.pd === 'CC112' });
    return d.filter((x, i, a) => a.findIndex((y) => y.id === x.id) === i);
  }, [o, h]);
  const [dipilih, setDipilih] = useState<Set<string>>(() => new Set(semua.map((x) => x.id)));
  const [pesan, setPesan] = useState(() => susunPesan(t, h, o));
  return (
    <div className="fixed inset-0 z-[3000] flex items-center justify-center bg-black/40 p-4" onClick={onBatal}>
      <div className="anim-skala flex max-h-[90vh] w-[640px] max-w-full flex-col rounded-xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 border-b border-line px-4 py-3">
          <Ikon nama="otomatis" ukuran={18} />
          <h2 className="flex-1 text-[15px] font-bold">Buka tiket ke semua OPD</h2>
          <button onClick={onBatal} className="text-muted hover:text-ink">
            <Ikon nama="tutup" ukuran={18} />
          </button>
        </div>
        <div className="grid min-h-0 flex-1 grid-cols-[230px_1fr] gap-0 overflow-hidden">
          <div className="overflow-y-auto border-r border-line p-3">
            <div className="mb-1 text-[12px] font-semibold text-muted">Penerima ({dipilih.size})</div>
            {semua.map((x) => (
              <label key={x.id} className="flex cursor-pointer items-start gap-2 py-1 text-[12.5px]">
                <input
                  type="checkbox"
                  disabled={x.wajib}
                  checked={dipilih.has(x.id)}
                  onChange={(e) =>
                    setDipilih((s) => {
                      const n = new Set(s);
                      if (e.target.checked) n.add(x.id);
                      else n.delete(x.id);
                      return n;
                    })
                  }
                  className="mt-0.5"
                />
                <span>
                  <b>{x.nama}</b>
                  <span className="block text-[11px] text-muted">{x.ket}</span>
                </span>
              </label>
            ))}
          </div>
          <div className="flex min-h-0 flex-col p-3">
            <div className="mb-1 text-[12px] font-semibold text-muted">Isi pesan (bisa disunting)</div>
            <textarea className="isian min-h-[220px] flex-1 font-mono text-[12px] leading-snug" value={pesan} onChange={(e) => setPesan(e.target.value)} />
            <div className="mt-2 text-[11px] leading-snug text-muted">
              Di prototipe, pesan tersimpan di Buku Jejak dan muncul di tampilan HP petugas (Mode PD). Di produksi dikirim lewat S.I.A.G.A / WhatsApp gateway ke Satgas PB OPD.
            </div>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-line px-4 py-3">
          <button className="tombol tombol-garis" onClick={onBatal}>
            Batal
          </button>
          <button className="tombol" onClick={() => onKirim([...dipilih], pesan)}>
            Kirim & buka tiket
          </button>
        </div>
      </div>
    </div>
  );
}

// ==================================================================== tiket manual

function FormManual({ indeks, onBatal, onSimpan }: { indeks?: EntriTerindeks[]; onBatal: () => void; onSimpan: (t: Tiket) => void }) {
  const [jenis, setJenis] = useState<JenisKejadian>('GENANGAN');
  const [skala, setSkala] = useState<Skala>('RINGAN');
  const [kanal, setKanal] = useState<KanalTiket>('112');
  const [alamat, setAlamat] = useState('');
  const [deskripsi, setDeskripsi] = useState('');
  const [kandidat, setKandidat] = useState<KandidatLokasi[]>([]);
  const [pilihK, setPilihK] = useState<number>(0);
  const [cari, setCari] = useState(false);

  function cariLokasi() {
    const a = geocodeBerlapis(alamat, indeks);
    setKandidat(a.kandidat);
    setPilihK(0);
    setCari(true);
  }
  function simpan() {
    const k = kandidat[pilihK];
    if (!k) return;
    const lok = lokasiTiket(k.lat, k.lng, k.nama);
    if (!lok) return;
    const waktu = Date.now();
    onSimpan({
      id: nomorTiket(waktu, useKomando.getState().tiket.map((t) => t.id)),
      waktu,
      kanal,
      jenis,
      skala,
      teks_alamat: alamat,
      deskripsi: deskripsi || `${JENIS[jenis].label} dilaporkan warga`,
      lokasi: { ...lok, metode: 'PILIH_KANDIDAT', keyakinan: k.keyakinan, jenis_cocok: k.jenis ?? 'MANUAL' },
      status: 'BARU',
      label_data: 'CONTOH',
    });
  }
  return (
    <div className="fixed inset-0 z-[3000] flex items-center justify-center bg-black/40 p-4" onClick={onBatal}>
      <div className="anim-skala w-[520px] max-w-full rounded-xl bg-white p-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center gap-2">
          <Ikon nama="telepon" ukuran={18} />
          <h2 className="flex-1 text-[15px] font-bold">Tiket manual (pengganti SIPPHONE)</h2>
          <button onClick={onBatal} className="text-muted hover:text-ink">
            <Ikon nama="tutup" ukuran={18} />
          </button>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="label-isian">Jenis</label>
            <select className="isian" value={jenis} onChange={(e) => setJenis(e.target.value as JenisKejadian)}>
              {Object.keys(KEBUTUHAN).map((j) => (
                <option key={j} value={j}>
                  {JENIS[j as JenisKejadian].label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label-isian">Skala</label>
            <select className="isian" value={skala} onChange={(e) => setSkala(e.target.value as Skala)}>
              {URUTAN_SKALA.map((s) => (
                <option key={s} value={s}>
                  {KATA_SKALA[s]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label-isian">Kanal</label>
            <select className="isian" value={kanal} onChange={(e) => setKanal(e.target.value as KanalTiket)}>
              {(Object.keys(KATA_KANAL) as KanalTiket[]).map((k) => (
                <option key={k} value={k}>
                  {KATA_KANAL[k]}
                </option>
              ))}
            </select>
          </div>
        </div>
        <label className="label-isian mt-2">Alamat dari pelapor</label>
        <div className="flex gap-2">
          <input className="isian" value={alamat} onChange={(e) => setAlamat(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && alamat.trim() && cariLokasi()} placeholder="mis. depan Pasar Pucang Anom" />
          <button className="tombol tombol-garis" disabled={!alamat.trim()} onClick={cariLokasi}>
            Cari
          </button>
        </div>
        {cari && (
          <div className="mt-2 space-y-1">
            {kandidat.length === 0 && <div className="text-[12px] text-accent">Lokasi tidak ditemukan. Tulis nama jalan, tempat, atau kelurahan.</div>}
            {kandidat.map((k, i) => (
              <label key={i} className={`flex cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-[12.5px] ring-1 ${i === pilihK ? 'ring-ink' : 'ring-line'}`}>
                <input type="radio" checked={i === pilihK} onChange={() => setPilihK(i)} />
                <span className="flex-1">
                  <b>{k.nama}</b> <span className="text-muted">· {k.kelurahan_nama}, {k.kecamatan_nama}</span>
                </span>
                <span className="tabular text-muted">{Math.round(k.keyakinan * 100)}%</span>
              </label>
            ))}
          </div>
        )}
        <label className="label-isian mt-2">Keterangan</label>
        <input className="isian" value={deskripsi} onChange={(e) => setDeskripsi(e.target.value)} placeholder="mis. air setinggi lutut, lansia minta evakuasi" />
        <div className="mt-3 flex justify-end gap-2">
          <button className="tombol tombol-garis" onClick={onBatal}>
            Batal
          </button>
          <button className="tombol" disabled={!kandidat[pilihK]} onClick={simpan}>
            Masukkan ke antrean
          </button>
        </div>
      </div>
    </div>
  );
}
