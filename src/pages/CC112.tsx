// Layar operator Command Center 112, format peta dispatch: peta 3D memenuhi layar, panel melayang di atasnya.
//   Atas   kalimat situasi dan angka penting
//   Kiri   kejadian berjalan + aktivitas semua dinas; saat telepon masuk berganti menjadi alur 5 langkah:
//          Lokasi → Kejadian → Tingkat bahaya (dihitung DULU) → Bantuan (unit tiap OPD) → Pesan
//   Kanan  rincian kejadian terpilih per OPD, atau tab Prediksi / Kinerja / Pos & sarana
//   Bawah  lalu lintas per jam dan lapisan peta

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import LogoJejak from '../components/LogoJejak';
import Ikon, { type NamaIkon } from '../components/Ikon';
import Peta3D, { type GarisPindai, type GarisRute, type Kamera, type PenandaEWS, type PenandaKejadian, type PenandaLacak, type PenandaMitra, type PenandaPosko, type WarnaWilayah } from '../components/Peta3D';
import Dering from '../components/cc112/Dering';
import Kepala, { TombolIkon } from '../components/cc112/Kepala';
import LangkahBantuan, { JEDA_FASE, URUT_FASE, type FaseCari } from '../components/cc112/LangkahBantuan';
import LangkahKejadian from '../components/cc112/LangkahKejadian';
import LangkahLokasi from '../components/cc112/LangkahLokasi';
import LangkahPesan from '../components/cc112/LangkahPesan';
import LangkahTingkat from '../components/cc112/LangkahTingkat';
import PanelAnalitik from '../components/cc112/PanelAnalitik';
import PanelEWS from '../components/cc112/PanelEWS';
import PanelKejadian from '../components/cc112/PanelKejadian';
import PanelKiri from '../components/cc112/PanelKiri';
import PanelPrediksi, { sebab } from '../components/cc112/PanelPrediksi';
import PanelSarana from '../components/cc112/PanelSarana';
import { LabelData, Toast } from '../components/cc112/umum';
import type { Skala } from '../config/kebutuhan';
import { GAZETTEER, infoKelurahan, KODE_KELURAHAN_BERBATAS } from '../data';
import { CC112, indeksRisiko, kelasRisiko, POSKO } from '../data/bpbd';
import { muatGazetteerLuas } from '../data/gazetteerLuas';
import { useEWS, type BarisEWS } from '../hooks/useEWS';
import { usePrediksi } from '../hooks/usePrediksi';
import { durasi, jamWIB, pad2, useSekarang } from '../hooks/useSekarang';
import { eventIdTerpakai } from '../lib/arsip';
import { contohSudahBasi, isiContohAwal } from '../lib/contohAwal';
import { KATA_EWS, kalimatEWS, WARNA_EWS, type TiketEWS } from '../lib/ews';
import { FASILITAS, fasilitasPerId, INFO_FASILITAS, isiPopupFasilitas, URUT_FASILITAS, type JenisFasilitas } from '../lib/fasilitas';
import { hasilManual, indeksSeluruhKota, type EntriTerindeks } from '../lib/geocode';
import { buatEventId, buatKejadian } from '../lib/kirim';
import { KATA_LALIN, ringkasLalin, WARNA_LALIN } from '../lib/lalin';
import { kataSkor, nilaiMutuTiket, warnaSkor } from '../lib/mutuTiket';
import { KATA_NADA, kalimatStatus, nadaKejadian, urutMendesak, WARNA_NADA, type Nada } from '../lib/nada';
import { buatPanggilanContoh, samarkanNomor, type PanggilanContoh } from '../lib/panggilan';
import { hitungRekomendasi, type HasilRekomendasi } from '../lib/rekomendasi';
import { muatGraf, type Graf } from '../lib/rute';
import { KATA_TINGKAT, WARNA_TINGKAT } from '../lib/siaga';
import { nomorLaporan, uraianOtomatis } from '../lib/tiket112';
import { LABEL_SINGKAT, KELOMPOK, nilaiTriase, URUT_KELOMPOK, type KelompokJenis } from '../lib/triase';
import { lencanaUnit, OPD, susunUnit, type UnitTugas } from '../lib/unit';
import { tanggalKunci } from '../lib/waktu';
import { hitungSibuk, menitTiba, sisaMenitTiba, sisaMenitUnit, tampilDiPeta, useCC112, type CatatanPanggilan, type Kejadian } from '../store/useCC112';
import { useToast } from '../store/useToast';
import type { EntriGazetteer, HasilGeocode } from '../types';

type Langkah = 0 | 1 | 2 | 3 | 4;
const NAMA_LANGKAH = ['Lokasi', 'Kejadian', 'Tingkat', 'Bantuan', 'Pesan'];

interface Telepon {
  mulai: number;
  angkat: number;
  nomor: string;
  nama: string;
  /** hubungan dengan kejadian, mis. RT, keluarga, saksi */
  peran: string;
  sapaan: string;
  sim: PanggilanContoh | null;
  /** tiket berawal dari alarm alat, bukan dari penelepon */
  ews?: TiketEWS;
}

const KAMERA_KOTA: Kamera = { kunci: 'kota', pusat: [-7.2735, 112.7321], zoom: 11.05, pitch: 42, bearing: -10 };

type Tab = 'PREDIKSI' | 'EWS' | 'ANALITIK' | 'SARANA';
const TAB: [Tab, string][] = [
  ['PREDIKSI', 'Prediksi'],
  ['EWS', 'EWS'],
  ['ANALITIK', 'Kinerja'],
  ['SARANA', 'Pos & sarana'],
];
type Warnai = 'SIAGA' | 'BANJIR' | null;
const IKON_TAB: Record<Tab, NamaIkon> = { PREDIKSI: 'gelombang', EWS: 'air', ANALITIK: 'grafik', SARANA: 'rumah' };
const LABEL_LAPIS: Record<JenisFasilitas, string> = { posko: 'Posko', damkar: 'Damkar', faskes: 'RS', pompa: 'Pompa', pantau: 'Pos pantau' };
const WARNA_RISIKO = { RENDAH: '#93C5FD', SEDANG: '#3B82F6', TINGGI: '#1E3A8A' } as const;

/** Bagian peta yang tertutup panel (px). */
const RUANG_TELEPON = { top: 10, bottom: 10, left: 480, right: 10 };
/** Lebar rel tab di tepi kiri/kanan dan panel yang dibuka darinya (px). */
const REL = 76;
const JARAK = 8;
const PANEL_KIRI = 336;
const PANEL_KANAN = 360;

const jumlahOPD = (unit: UnitTugas[]) => new Set(unit.map((u) => (u.opd === 'MITRA' ? u.id : u.opd))).size;

/** Rute unit lapangan berwarna OPD-nya; yang berdekatan digeser sedikit agar semua terlihat. */
const ruteUnit = (awalan: string, unit: UnitTugas[], tebal: number, redup = false): GarisRute[] =>
  unit
    .filter((u) => u.jenis === 'LAPANGAN' && (u.garis?.length ?? 0) > 1)
    .map((u, i) => ({ id: `${awalan}:${u.id}`, titik: u.garis!, warna: OPD[u.opd].warna, tebal: u.pimpin ? tebal : tebal * 0.75, tunda: i * 260, geser: i === 0 ? 0 : i % 2 ? 4 : -4, redup }))
    .reverse();

/** Rute unit kejadian yang sedang ditangani: mengalir saat menuju lokasi, putus-putus sebelum berangkat, abu-abu bila selesai. */
const ruteStatus = (awalan: string, unit: UnitTugas[], tebal: number, redup = false): GarisRute[] => {
  const perId = new Map(unit.map((u) => [`${awalan}:${u.id}`, u.status]));
  return ruteUnit(awalan, unit, tebal, redup).map((r) => {
    const s = perId.get(r.id);
    if (s === 'BERANGKAT') return { ...r, gaya: 'GERAK' };
    if (s === 'SELESAI') return { ...r, warna: '#94A3B8', tebal: r.tebal * 0.7 };
    return s === 'TIBA' ? r : { ...r, gaya: 'RENCANA' };
  });
};

/** Status yang tertulis di bawah pin kejadian. */
function statusPin(k: Kejadian, sekarang: number): PenandaKejadian['status'] {
  if (k.status === 'SELESAI') return { teks: 'Selesai', warna: '#475569' };
  if (k.status === 'TIBA') return { teks: 'Tim di lokasi', warna: '#15803D' };
  if (k.status === 'BERANGKAT') {
    const s = sisaMenitTiba(k, sekarang);
    if (s !== null && s < 0) return { teks: `Lewat ${Math.ceil(-s)} mnt`, warna: '#DC2626', berkedip: true };
    return { teks: `Menuju, ±${Math.max(1, Math.ceil(s ?? 1))} mnt`, warna: '#1D4ED8', berkedip: true };
  }
  return { teks: k.status === 'DITERIMA' ? 'Tim bersiap' : 'Menunggu diterima', warna: '#B45309', berkedip: true };
}
/** Lencana unit diletakkan menjauh dari lokasi kejadian. */
function sisiLencana(a: { lat: number; lng: number }, ke: { lat: number; lng: number }): PenandaLacak['sisi'] {
  const dx = a.lng - ke.lng;
  const dy = a.lat - ke.lat;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'kanan' : 'kiri';
  return dy > 0 ? 'atas' : 'bawah';
}
/** Tempat asal unit (pos damkar, RS, rumah pompa) sebagai ikon kotak yang lebih besar. */
const asalUnit = (unit: UnitTugas[]): PenandaMitra[] =>
  unit.flatMap((u) => {
    if (!u.asal || u.opd === 'BPBD') return [];
    const f = FASILITAS.find((x) => x.lat === u.asal!.lat && x.lng === u.asal!.lng);
    return f && f.jenis !== 'posko' && f.jenis !== 'pantau' ? [{ id: f.id, lat: f.lat, lng: f.lng, jenis: f.jenis, nama: f.nama }] : [];
  });

export default function LayarCC112() {
  const sekarang = useSekarang(1000);
  const kejadian = useCC112((s) => s.kejadian);
  const catatan = useCC112((s) => s.panggilan);
  const sudahIsi = useCC112((s) => s.sudah_isi_awal);
  const tampilkan = useToast((s) => s.tampilkan);
  const pesanToast = useToast((s) => s.pesan);

  const [graf, setGraf] = useState<Graf | null>(null);
  const [grafGagal, setGrafGagal] = useState(false);
  const [tempat, setTempat] = useState<EntriGazetteer[]>(GAZETTEER);
  const [indeksLuas, setIndeksLuas] = useState<EntriTerindeks[]>();
  const [tigaD, setTigaD] = useState(true);
  const [lalin, setLalin] = useState(true);
  const [jamGeser, setJamGeser] = useState<number | null>(null);
  const [suara, setSuara] = useState(() => localStorage.getItem('jejak-suara') !== '0');
  const [fokus, setFokus] = useState<string | null>(null);
  /** satu unit yang difokuskan di peta, hanya berlaku untuk kejadian yang sedang dibuka */
  const [unitPilih, setUnitPilih] = useState<{ kejadian: string; unit: string } | null>(null);
  const [kecil, setKecil] = useState(() => localStorage.getItem('jejak-lapisan-kecil') === '1');
  const [tab, setTab] = useState<Tab>('PREDIKSI');
  // panel kiri/kanan bisa ditutup agar peta lega; pilihan diingat di peramban
  const [kiriBuka, setKiriBuka] = useState(() => localStorage.getItem('jejak-panel-kiri') !== '0');
  const [kananBuka, setKananBuka] = useState(() => localStorage.getItem('jejak-panel-kanan') === '1');
  const [saring, setSaring] = useState<KelompokJenis | null>(null);
  const [warnai, setWarnai] = useState<Warnai>('SIAGA');
  const [patahan, setPatahan] = useState(true);
  const [sarana, setSarana] = useState<Record<JenisFasilitas, boolean>>({ posko: true, damkar: true, faskes: true, pompa: true, pantau: true });
  const [sorot, setSorot] = useState<{ kunci: string; id: string } | null>(null);
  const prediksi = usePrediksi();
  const [lapisEws, setLapisEws] = useState(true);
  const [ewsPilih, setEwsPilih] = useState<string | null>(null);
  const ews = useEWS((b) => tampilkan(`Alarm EWS: ${b.alat.rp.nama} ${b.cm} cm, batas aman ${b.alat.aman.maks} cm`, 'galat'));

  // ------------------------------------------------------------ telepon berjalan
  const [dering, setDering] = useState<{ sim: PanggilanContoh; mulai: number } | null>(null);
  const [tel, setTel] = useState<Telepon | null>(null);
  const [langkah, setLangkah] = useState<Langkah>(0);
  const [lokasi, setLokasi] = useState<HasilGeocode | null>(null);
  const [alamat, setAlamat] = useState('');
  const [patokan, setPatokan] = useState('');
  const [kelompok, setKelompok] = useState<KelompokJenis | null>(null);
  const [jawaban, setJawaban] = useState<Record<string, string>>({});
  const [ubah, setUbah] = useState<{ skala: Skala; alasan: string } | null>(null);
  /** null = uraian disusun otomatis dari jawaban; teks = ditulis ulang operator */
  const [uraianTulis, setUraianTulis] = useState<string | null>(null);
  const [callTaker, setCallTaker] = useState(() => localStorage.getItem('jejak-call-taker') ?? '');
  const [hasil, setHasil] = useState<HasilRekomendasi | null>(null);
  const [fase, setFase] = useState<FaseCari>('KEBUTUHAN');
  const [galatCari, setGalatCari] = useState<string | null>(null);
  const [cariKe, setCariKe] = useState(0);
  const [opsiPilih, setOpsiPilih] = useState<string | null>(null);
  /** centang operator yang berbeda dari bawaan: id unit → ikut / tidak */
  const [centang, setCentang] = useState<Record<string, boolean>>({});
  const [alasanPilih, setAlasanPilih] = useState('');
  const [terkirim, setTerkirim] = useState<Kejadian | null>(null);
  const [tanyaAkhiri, setTanyaAkhiri] = useState(false);

  const jamSekarang = jamWIB(sekarang);
  const jamLalin = jamGeser ?? jamSekarang;
  const triase = kelompok ? nilaiTriase(kelompok, jawaban, lokasi?.kelurahan_code) : null;
  const skala: Skala | null = triase ? ubah?.skala ?? triase.skala : null;
  const uraian = uraianTulis ?? (triase ? uraianOtomatis(triase, tel?.ews ? kalimatEWS(tel.ews) : tel?.sim?.kelompok === triase.kelompok ? tel.sim.ucapan.kejadian : undefined) : '');

  // ------------------------------------------------------------ muat data jalan dan daftar tempat
  useEffect(() => {
    let hidup = true;
    muatGraf()
      .then((g) => hidup && setGraf(g))
      .catch(() => hidup && setGrafGagal(true));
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

  // ------------------------------------------------------------ kejadian contoh awal agar layar tidak kosong
  useEffect(() => {
    if (!graf) return;
    const st = useCC112.getState();
    if (sudahIsi) {
      // contoh kemarin dibuang; efek ini berjalan lagi dan mengisi contoh baru
      if (contohSudahBasi(Date.now())) st.reset();
      return;
    }
    st.tandaiSudahIsi();
    if (st.kejadian.length === 0) isiContohAwal(graf);
  }, [graf, sudahIsi]);

  // ------------------------------------------------------------ mulai & akhiri telepon
  const kosongkanTelepon = () => {
    setLangkah(0);
    setLokasi(null);
    setAlamat('');
    setPatokan('');
    setKelompok(null);
    setJawaban({});
    setUbah(null);
    setUraianTulis(null);
    setHasil(null);
    setGalatCari(null);
    setOpsiPilih(null);
    setCentang({});
    setAlasanPilih('');
    setTerkirim(null);
    setTanyaAkhiri(false);
  };

  function teleponMasuk() {
    const p = buatPanggilanContoh(tempat, Math.random);
    if (!p) return tampilkan('Gagal membuat telepon simulasi', 'galat');
    setFokus(null);
    setDering({ sim: p, mulai: Date.now() });
  }

  const deringRef = useRef(dering);
  deringRef.current = dering;
  const angkat = useCallback(() => {
    const d = deringRef.current;
    if (!d) return;
    const p = d.sim;
    kosongkanTelepon();
    setTel({ mulai: d.mulai, angkat: Date.now(), nomor: samarkanNomor(p.telepon), nama: `${p.sapaan} ${p.nama}`, peran: '', sapaan: `${p.sapaan} ${p.nama}`, sim: p });
    setDering(null);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function teleponManual() {
    kosongkanTelepon();
    setFokus(null);
    const t = Date.now();
    setTel({ mulai: t, angkat: t, nomor: '', nama: '', peran: '', sapaan: 'Bapak/Ibu', sim: null });
  }

  /** Alarm EWS: lokasi dan jenis sudah diketahui dari alat, operator tinggal memastikan keadaannya. */
  function tiketDariEWS({ alat, catatan: c }: BarisEWS) {
    const akhir = c?.riwayat[c.riwayat.length - 1];
    if (tel || !akhir) return;
    const h = hasilManual(alat.rp.lat, alat.rp.lng);
    if ('galat' in h) return tampilkan(h.galat, 'galat');
    kosongkanTelepon();
    setFokus(null);
    setTel({
      mulai: c?.alarm_sejak ?? akhir.waktu,
      angkat: Date.now(),
      nomor: '-',
      nama: `Alat ${alat.id}`,
      peran: 'sensor muka air',
      sapaan: '',
      sim: null,
      ews: { id: alat.id, cm: akhir.cm, batas: alat.aman.maks, waktu: akhir.waktu },
    });
    setLokasi({ ...h, cocok_dengan: `Titik alat ${alat.id}` });
    setAlamat(alat.rp.alamat || alat.rp.nama);
    setPatokan(`Rumah pompa ${alat.rp.nama} (${alat.rp.asset_id})`);
    setKelompok('BANJIR');
    setLangkah(2);
  }

  function batalkanEWS() {
    setTel(null);
    kosongkanTelepon();
  }

  function selesaiTelepon(hasilPanggilan: CatatanPanggilan['hasil']) {
    if (!tel) return;
    if (!tel.ews) useCC112.getState().catatPanggilan({ waktu: tel.mulai, durasi_detik: Math.round((Date.now() - tel.angkat) / 1000), hasil: hasilPanggilan, kejadian_id: terkirim?.id });
    if (terkirim) setFokus(terkirim.id);
    setTel(null);
    kosongkanTelepon();
  }

  // ------------------------------------------------------------ cari bantuan (setelah tingkat bahaya jelas)
  useEffect(() => {
    if (langkah !== 3 || !graf || !lokasi || !triase || !skala) return;
    setHasil(null);
    setFase('KEBUTUHAN');
    setGalatCari(null);
    setOpsiPilih(null);
    setCentang({});
    setAlasanPilih('');
    const jeda: number[] = [];
    const id0 = window.setTimeout(() => {
      try {
        const kini = Date.now();
        const h = hitungRekomendasi(graf, {
          jenis: triase.jenis,
          skala,
          lat: lokasi.lat,
          lng: lokasi.lng,
          kelurahan_code: lokasi.kelurahan_code,
          waktu: kini + (jamLalin - jamWIB(kini)) * 3600_000,
          sibuk: hitungSibuk(useCC112.getState().kejadian),
        });
        if (!h.opsi.length) {
          setGalatCari('Tidak ada posko yang bisa menjangkau lokasi ini. Hubungi TRC atau koordinator lapangan lewat HT.');
          return;
        }
        setHasil(h);
        setOpsiPilih((h.opsi.find((o) => o.disarankan) ?? h.opsi[0]).id);
        for (const f of URUT_FASE.slice(1)) jeda.push(window.setTimeout(() => setFase(f), JEDA_FASE[f]));
      } catch (e) {
        setGalatCari(`Rute gagal dihitung (${e instanceof Error ? e.message : 'galat'}). Pilih posko lewat HT.`);
      }
    }, 120);
    return () => {
      clearTimeout(id0);
      jeda.forEach(clearTimeout);
    };
  }, [langkah, graf, cariKe]); // eslint-disable-line react-hooks/exhaustive-deps

  const opsiAktif = hasil?.opsi.find((o) => o.id === opsiPilih) ?? null;
  const unitSemua = useMemo(() => (hasil && opsiAktif && triase && skala ? susunUnit(hasil, opsiAktif, triase, skala) : []), [hasil, opsiAktif]); // eslint-disable-line react-hooks/exhaustive-deps
  const unitAktif = useMemo(() => unitSemua.filter((u) => u.wajib || (centang[u.id] ?? u.bawaan)), [unitSemua, centang]);

  function kirim() {
    const o = opsiAktif;
    if (!tel || !lokasi || !triase || !skala || !hasil || !o || !unitAktif.length) return;
    const kini = Date.now();
    const ada = useCC112.getState().kejadian;
    const k = buatKejadian({
      id: nomorLaporan(kini, ada.map((x) => x.id)),
      event_id: buatEventId(kini, eventIdTerpakai()),
      waktu_masuk: tel.mulai,
      waktu_kirim: kini,
      pelapor: { nama: tel.nama.trim() || 'Tanpa nama', telepon: tel.nomor.trim() || '-', peran: tel.peran.trim() || undefined },
      call_taker: callTaker.trim(),
      uraian: uraian.trim(),
      alamat,
      patokan,
      lokasi,
      triase,
      jawaban,
      skala,
      alasan_ubah: ubah?.alasan ?? '',
      hasil,
      opsi: o,
      alasan_pilih: alasanPilih,
      unit: unitAktif,
      ucapan: tel.sim?.kelompok === triase.kelompok ? tel.sim.ucapan.kejadian : undefined,
      ews: tel.ews,
      sumber: tel.sim || tel.ews ? 'SIMULASI' : 'MANUAL',
    });
    useCC112.getState().tambahKejadian(k);
    setTerkirim(k);
    setLangkah(4);
    tampilkan(`Tiket ${k.id} (${k.event_id}) terkirim ke ${jumlahOPD(k.unit)} OPD`);
  }

  // ------------------------------------------------------------ angka ringkas bilah atas
  const hariIni = tanggalKunci(sekarang);
  // tiket yang terkirim tapi panggilannya belum diakhiri (mis. halaman dimuat ulang) tetap dihitung
  const sudahTercatat = new Set(catatan.map((c) => c.kejadian_id));
  const panggilanHariIni =
    catatan.filter((c) => tanggalKunci(c.waktu) === hariIni).length +
    kejadian.filter((k) => !k.ews && !sudahTercatat.has(k.id) && tanggalKunci(k.waktu_kirim) === hariIni).length;
  const berjalan = useMemo(() => kejadian.filter((k) => k.status !== 'SELESAI'), [kejadian]);
  const sibuk = useMemo(() => hitungSibuk(kejadian), [kejadian]);
  const totalPersonel = POSKO.reduce((a, p) => a + p.personel, 0);
  const personelSiap = POSKO.reduce((a, p) => a + Math.max(0, p.personel - (sibuk.personel.get(p.id) ?? 0)), 0);
  const tiketHariIni = useMemo(() => kejadian.filter((k) => tanggalKunci(k.waktu_kirim) === hariIni), [kejadian, hariIni]);
  const lamaTiba = tiketHariIni.map(menitTiba).filter((x): x is number => x !== null);
  const rataTiba = lamaTiba.length ? lamaTiba.reduce((a, b) => a + b, 0) / lamaTiba.length : null;
  const puluhDetik = Math.floor(sekarang / 10_000);
  const rataMutu = useMemo(() => {
    if (!tiketHariIni.length) return null;
    return Math.round(tiketHariIni.reduce((a, k) => a + nilaiMutuTiket(k, kejadian, puluhDetik * 10_000).skor, 0) / tiketHariIni.length);
  }, [tiketHariIni, kejadian, puluhDetik]);
  const mendesak = urutMendesak(berjalan, sekarang);
  const terlihat = saring ? mendesak.filter((k) => k.kelompok === saring) : mendesak;
  const nada: Record<Nada, number> = { MERAH: 0, KUNING: 0, HIJAU: 0 };
  for (const k of mendesak) nada[nadaKejadian(k, sekarang)]++;
  const porsiLalin = useMemo(() => (graf ? ringkasLalin(graf, Math.floor(jamLalin)) : null), [graf, Math.floor(jamLalin)]); // eslint-disable-line react-hooks/exhaustive-deps

  // ------------------------------------------------------------ isi peta
  const iFase = URUT_FASE.indexOf(fase);
  const kejadianFokus = !tel ? kejadian.find((k) => k.id === fokus) ?? null : null;

  const unitFokus = unitPilih && kejadianFokus?.id === unitPilih.kejadian ? kejadianFokus.unit.find((u) => u.id === unitPilih.unit) ?? null : null;

  const peta = useMemo(() => {
    const kini = puluhDetik * 10_000;
    let lacak: PenandaLacak[] = [];
    const posko: PenandaPosko[] = POSKO.map((p) => ({
      id: p.id,
      lat: p.lat,
      lng: p.lng,
      nama: p.nama,
      siap: Math.max(0, p.personel - (sibuk.personel.get(p.id) ?? 0)),
      total: p.personel,
      keadaan: 'biasa',
    }));
    let rute: GarisRute[] = [];
    let pindai: GarisPindai[] = [];
    let mitra: PenandaMitra[] = [];
    let kej: PenandaKejadian[] = [];
    let kamera: Kamera | null = KAMERA_KOTA;
    let titik: { lat: number; lng: number; ikon: NamaIkon } | null = null;

    if (tel) {
      if (lokasi) {
        titik = { lat: lokasi.lat, lng: lokasi.lng, ikon: kelompok ? KELOMPOK[kelompok].ikon : 'pin' };
        kamera = { kunci: `lok:${lokasi.lat.toFixed(5)},${lokasi.lng.toFixed(5)}`, pusat: [lokasi.lat, lokasi.lng], zoom: 16, pitch: 55, bearing: -20 };
      } else {
        kamera = { kunci: 'telepon-kota', pusat: [-7.2735, 112.7421], zoom: 11.6, pitch: 40, bearing: -10 };
      }
      if (lokasi && (langkah === 3 || langkah === 4) && hasil) {
        const pusat: [number, number] = [lokasi.lat, lokasi.lng];
        const urutJarak = [...POSKO].sort((a, b) => Math.hypot(a.lat - pusat[0], a.lng - pusat[1]) - Math.hypot(b.lat - pusat[0], b.lng - pusat[1]));
        if (langkah === 3 && iFase >= 1 && iFase < 2) {
          pindai = urutJarak.map((p, i) => ({ id: `${cariKe}:${p.id}`, dari: pusat, ke: [p.lat, p.lng], tunda: i * 110 }));
          for (const p of posko) p.keadaan = 'dipindai';
        }
        // saat menghubungi posko dan mencari jalan: kamera mundur agar seluruh posko terlihat
        if (langkah === 3 && iFase >= 1 && iFase < 4) {
          kamera = { kunci: `pindai:${cariKe}`, batas: [pusat, ...POSKO.map((p) => [p.lat, p.lng] as [number, number])], pitch: 38, bearing: -8 };
        }
        if (iFase >= 2 || langkah === 4) {
          const lain = langkah === 3 ? hasil.opsi.filter((o) => o.id !== opsiPilih) : [];
          rute = [
            ...lain.flatMap((o, i) =>
              o.tim
                .filter((t) => t.rute.koordinat.length > 1)
                .map((t) => ({ id: `${cariKe}:${o.id}:${t.posko.id}`, titik: t.rute.koordinat, warna: '#64748B', tebal: 3, redup: true, tunda: i * 260 })),
            ),
            ...ruteUnit(`${cariKe}:${opsiPilih}`, unitAktif, 6),
          ];
          const timPilih = new Set(opsiAktif?.tim.map((t) => t.posko.id) ?? []);
          const timLain = new Set(hasil.opsi.flatMap((o) => o.tim.map((t) => t.posko.id)));
          for (const p of posko) {
            p.keadaan = timPilih.has(p.id) ? 'terpilih' : timLain.has(p.id) && langkah === 3 ? 'biasa' : 'redup';
            if (timPilih.has(p.id)) p.warna = OPD.BPBD.warna;
          }
        }
        if (iFase >= 3 || langkah === 4) {
          mitra = [
            ...hasil.damkar.slice(0, 2).map((d) => ({ id: d.pos.id, lat: d.pos.lat, lng: d.pos.lng, jenis: 'damkar' as const, nama: d.pos.nama })),
            ...hasil.faskes.slice(0, 2).map((f) => ({ id: f.faskes.id, lat: f.faskes.lat, lng: f.faskes.lng, jenis: 'faskes' as const, nama: f.faskes.nama })),
            ...hasil.pompa.map((r) => ({ id: r.rp.asset_id, lat: r.rp.lat, lng: r.rp.lng, jenis: 'pompa' as const, nama: r.rp.nama })),
          ];
        }
        if ((langkah === 3 && iFase >= 4) || langkah === 4) {
          const garis = unitAktif.flatMap((u) => u.garis ?? []);
          kamera = { kunci: `rute:${cariKe}:${opsiPilih}:${langkah}:${garis.length}`, batas: [pusat, ...garis], pitch: 48, bearing: -12, zoom: 16 };
        }
      }
    } else {
      let diPeta = kejadian.filter((k) => tampilDiPeta(k, kini) && (!saring || k.kelompok === saring));
      if (kejadianFokus && !diPeta.includes(kejadianFokus)) diPeta.push(kejadianFokus);
      if (kejadianFokus && unitFokus) diPeta = [kejadianFokus];
      kej = diPeta.map((k) => ({
        id: k.id,
        lat: k.lokasi.lat,
        lng: k.lokasi.lng,
        ikon: KELOMPOK[k.kelompok].ikon,
        skala: k.skala,
        label: LABEL_SINGKAT[k.kelompok],
        judul: `${KELOMPOK[k.kelompok].label} · ${k.alamat}`,
        berdenyut: k.status === 'DIKIRIM' || k.status === 'DITERIMA',
        aktif: k.id === fokus,
        redup: !!fokus && k.id !== fokus,
        status: fokus && k.id !== fokus ? undefined : statusPin(k, kini),
      }));
      rute = diPeta
        .filter((k) => k.id !== fokus)
        .flatMap((k) => ruteStatus(`jalan:${k.id}`, k.unit.filter((u) => u.status === 'BERANGKAT'), 4, !!fokus));
      if (kejadianFokus) {
        const titikFokus: [number, number] = [kejadianFokus.lokasi.lat, kejadianFokus.lokasi.lng];
        const unit = unitFokus ? [unitFokus] : kejadianFokus.unit;
        const garis: [number, number][] = unit.flatMap((u) => (u.garis?.length ? u.garis : unitFokus && u.asal ? [[u.asal.lat, u.asal.lng] as [number, number]] : []));
        rute.push(...ruteStatus(`jalan:${kejadianFokus.id}`, unit, 6));
        mitra = asalUnit(unit);
        lacak = unit.flatMap((u) => (u.asal && (unitFokus || u.jenis === 'LAPANGAN') ? [{ id: u.id, lat: u.asal.lat, lng: u.asal.lng, sisi: sisiLencana(u.asal, kejadianFokus.lokasi), ...lencanaUnit(u, sisaMenitUnit(u, kini)) }] : []));
        for (const p of posko) {
          if (unit.some((u) => u.posko_id === p.id)) {
            p.keadaan = 'terpilih';
            p.warna = OPD.BPBD.warna;
          } else if (unitFokus) p.keadaan = 'redup';
        }
        kamera = { kunci: `fokus:${kejadianFokus.id}:${unitFokus?.id ?? ''}`, batas: garis.length ? [titikFokus, ...garis] : undefined, pusat: titikFokus, pitch: 48, bearing: -12, zoom: 16 };
      }
    }
    // selama telepon berlangsung posko selalu tampil: operator perlu melihat siapa yang terdekat
    if (!tel && !sarana.posko) return { posko: posko.filter((p) => p.keadaan === 'terpilih'), rute, pindai, mitra, lacak, kej, kamera, titik };
    return { posko, rute, pindai, mitra, lacak, kej, kamera, titik };
  }, [tel, lokasi, kelompok, langkah, hasil, iFase, opsiPilih, opsiAktif, unitAktif, cariKe, kejadian, fokus, kejadianFokus, unitFokus, sibuk, saring, sarana.posko, puluhDetik]);

  // ------------------------------------------------------------ warna kelurahan: siaga cuaca atau risiko banjir
  const kelSiaga = prediksi.hitung?.kelurahan;
  const wilayah = useMemo((): WarnaWilayah | null => {
    if (tel || !warnai) return null;
    const nilai: WarnaWilayah['nilai'] = new Map();
    const popup = (nama: string, warna: string, judul: string, isi: string) =>
      `<div class="pp"><div class="pp-jenis" style="color:${warna}">${judul}</div><div class="pp-nama">Kel. ${nama}</div><div>${isi}</div></div>`;
    if (warnai === 'SIAGA') {
      for (const s of kelSiaga ?? []) {
        if (s.tingkat === 'NORMAL') continue;
        nilai.set(s.kode, { warna: WARNA_TINGKAT[s.tingkat], pekat: 0.38, teks: popup(s.nama, WARNA_TINGKAT[s.tingkat], `Cuaca: ${KATA_TINGKAT[s.tingkat]}`, `Perkiraan ${sebab(s)}.`) });
      }
      return { kunci: `siaga:${prediksi.sumber}:${prediksi.waktu}:${prediksi.prakiraan?.diambil}:${nilai.size}`, nilai };
    }
    for (const kode of KODE_KELURAHAN_BERBATAS) {
      const i = indeksRisiko(kode, 'BANJIR');
      const kelas = kelasRisiko(i);
      nilai.set(kode, { warna: WARNA_RISIKO[kelas], pekat: 0.34, teks: popup(infoKelurahan(kode).kelurahan, '#1E3A8A', `Risiko banjir ${kelas.toLowerCase()}`, `Indeks ${i.toFixed(2).replace('.', ',')} dari 1 (peta risiko BPBD).`) });
    }
    return { kunci: 'banjir', nilai };
  }, [!!tel, warnai, kelSiaga]); // eslint-disable-line react-hooks/exhaustive-deps

  // ------------------------------------------------------------ alat EWS
  const ewsBahaya = ews.baris.filter((b) => b.bahaya);
  const tiketEws = useMemo(() => new Map(berjalan.flatMap((k) => (k.ews ? [[k.ews.id, k] as const] : []))), [berjalan]);
  const ewsBelumTiket = ewsBahaya.filter((b) => !tiketEws.has(b.alat.id));
  const penandaEws = useMemo(
    (): PenandaEWS[] =>
      (lapisEws ? ews.baris : []).map((b) => ({
        id: b.alat.id,
        lat: b.alat.rp.lat,
        lng: b.alat.rp.lng,
        judul: `${b.alat.id} di ${b.alat.rp.nama}: ${KATA_EWS[b.status]}`,
        teks: b.cm === null ? '…' : `${b.cm} cm`,
        warna: b.bahaya ? WARNA_EWS.ALARM : WARNA_EWS[b.status],
        alarm: b.bahaya,
      })),
    [ews.baris, lapisEws],
  );
  const bukaEWS = (id: string) => {
    setFokus(null);
    if (tab !== 'EWS') pilihTab('EWS');
    setEwsPilih(id);
    aturKanan(true);
  };

  const pilihTab = (t: Tab) => {
    setTab(t);
    // tab Prediksi otomatis menyalakan lapisan siaga dan patahan; tab lain mengembalikan peta yang bersih
    setWarnai(t === 'PREDIKSI' ? 'SIAGA' : null);
    setPatahan(t === 'PREDIKSI');
  };
  /** kejadian selesai yang pinnya masih ada di peta */
  const selesaiDiPeta = kejadian.filter((k) => k.status === 'SELESAI' && tampilDiPeta(k, sekarang)).map((k) => k.id);
  const hapusDariPeta = (ids: string[]) => {
    useCC112.getState().aturDiPeta(ids, false);
    if (fokus && ids.includes(fokus)) setFokus(null);
    useToast.getState().tampilkan(`${ids.length} kejadian selesai dihapus dari peta. Catatannya tetap ada di daftar Selesai.`);
  };
  const aturKecil = (x: boolean) => {
    localStorage.setItem('jejak-lapisan-kecil', x ? '1' : '0');
    setKecil(x);
  };
  const sorotFasilitas = useCallback((id: string) => {
    const f = fasilitasPerId.get(id);
    if (f) setSarana((x) => ({ ...x, [f.jenis]: true }));
    setSorot({ id, kunci: `${id}:${Date.now()}` });
  }, []);
  const isiPopup = (id: string) => {
    const f = fasilitasPerId.get(id);
    if (!f) return '';
    const p = POSKO.find((x) => x.id === id);
    return isiPopupFasilitas(f, p ? { personel: Math.max(0, p.personel - (sibuk.personel.get(id) ?? 0)), total: p.personel } : null, sibuk.alat);
  };
  const saranaPeta = useMemo(() => {
    const semua = (['damkar', 'faskes', 'pompa', 'pantau'] as const).filter((j) => sarana[j]);
    // selama telepon pos pantau disembunyikan: tidak mengirim bantuan
    return tel ? semua.filter((j) => j !== 'pantau') : semua;
  }, [sarana, !!tel]); // eslint-disable-line react-hooks/exhaustive-deps
  const aturKiri = (x: boolean) => {
    localStorage.setItem('jejak-panel-kiri', x ? '1' : '0');
    setKiriBuka(x);
  };
  const aturKanan = (x: boolean) => {
    localStorage.setItem('jejak-panel-kanan', x ? '1' : '0');
    setKananBuka(x);
  };
  /** tab kanan: klik tab yang sedang terbuka menutup panel, tab lain membukanya */
  const klikTabKanan = (t: Tab) => {
    if (kananBuka && tab === t && !kejadianFokus) return aturKanan(false);
    setFokus(null);
    if (tab !== t) pilihTab(t);
    aturKanan(true);
  };
  // rincian kejadian terpilih selalu tampil di kanan; ditutup kembali ke keadaan semula
  const kananTampil = !!kejadianFokus || kananBuka;
  const lebarKiri = 12 + REL + (kiriBuka ? JARAK + PANEL_KIRI : 0);
  const lebarKanan = 12 + REL + (kananTampil ? JARAK + PANEL_KANAN : 0);
  const ruang = useMemo(
    () => (tel ? RUANG_TELEPON : { top: 134, bottom: kecil ? 60 : 150, left: lebarKiri + 14, right: lebarKanan + 20 }),
    [!!tel, kecil, lebarKiri, lebarKanan], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const klikPeta = useCallback(
    (lat: number, lng: number) => {
      const h = hasilManual(lat, lng);
      if ('galat' in h) return tampilkan(h.galat, 'galat');
      setLokasi(h);
      setAlamat(`Titik di peta, dekat ${h.kelurahan_nama}`);
    },
    [tampilkan],
  );

  // ------------------------------------------------------------ tampilan
  const paling = mendesak[0];
  const nadaSituasi: Nada = nada.MERAH ? 'MERAH' : nada.KUNING ? 'KUNING' : 'HIJAU';
  const judulSituasi = nada.MERAH
    ? `${nada.MERAH} kejadian terlambat ditangani`
    : nada.KUNING
      ? `${nada.KUNING} kejadian hampir lewat batas waktu`
      : mendesak.length
        ? 'Semua ditangani sesuai waktu'
        : 'Tidak ada kejadian aktif';

  return (
    <div className="flex h-full min-h-[640px] flex-col bg-[#F3F5F8] lg:min-w-[1180px]">
      <LayarKecil />
      <Kepala
        sekarang={sekarang}
        tengah={
          tel ? (
            <div className="ml-2 flex min-w-0 items-center gap-3 rounded-full bg-red-50 py-1.5 pl-2 pr-1.5 ring-1 ring-red-200">
              <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-red-600 text-white">
                <span className="absolute inset-0 animate-ping rounded-full bg-red-500 opacity-40" />
                <Ikon nama={tel.ews ? 'air' : 'telepon'} ukuran={15} />
              </span>
              <div className="min-w-0 leading-tight">
                <div className="text-[13px] font-bold text-red-700">{tel.ews ? 'Memeriksa alarm EWS' : 'Sedang menerima telepon'}</div>
                <div className="truncate text-[12px] text-slate-600">{tel.ews ? `${tel.ews.id}, muka air ${tel.ews.cm} cm` : tel.sim ? `${tel.nama} · ${tel.nomor}` : 'Telepon sungguhan (dicatat manual)'}</div>
              </div>
              <span className="text-[20px] font-extrabold text-slate-900 tabular">{durasi(Math.max(0, Math.floor((sekarang - tel.angkat) / 1000)))}</span>
              {langkah < 4 && (
                <button className="tbl tbl-kecil bg-white text-red-700 ring-1 ring-red-200 hover:bg-red-100" onClick={() => (tel.ews ? batalkanEWS() : setTanyaAkhiri(true))}>
                  <Ikon nama={tel.ews ? 'tutup' : 'tutupTelepon'} ukuran={14} /> {tel.ews ? 'Batalkan' : 'Akhiri'}
                </button>
              )}
            </div>
          ) : undefined
        }
        kanan={
          <>
            <TombolIkon
              judul={suara ? 'Nada dering: nyala' : 'Nada dering: mati'}
              ikon={suara ? 'suara' : 'bisu'}
              onKlik={() => {
                localStorage.setItem('jejak-suara', suara ? '0' : '1');
                setSuara(!suara);
              }}
            />
            <TombolIkon
              judul="Mulai ulang demo (hapus semua kejadian)"
              ikon="ulang"
              onKlik={() => {
                if (!window.confirm('Hapus semua kejadian dan catatan panggilan di browser ini, lalu mulai ulang demo?')) return;
                setTel(null);
                setDering(null);
                setFokus(null);
                kosongkanTelepon();
                useCC112.getState().reset();
              }}
            />
          </>
        }
      />

      <main className="peta-utama relative min-h-0 flex-1 overflow-hidden" style={{ '--panel-kanan': tel ? '0px' : `${lebarKanan + 4}px` } as CSSProperties}>
        <Peta3D
          className="absolute inset-0"
          graf={graf}
          jamLalin={jamLalin}
          lalin={lalin}
          tigaD={tigaD}
          posko={peta.posko}
          kejadian={peta.kej}
          titik={peta.titik}
          kelurahan={tel ? lokasi?.kelurahan_code ?? null : kejadianFokus?.lokasi.kelurahan_code ?? null}
          mitra={peta.mitra}
          rute={peta.rute}
          pindai={peta.pindai}
          lacak={peta.lacak}
          ews={tel ? undefined : penandaEws}
          onPilihEWS={bukaEWS}
          kamera={peta.kamera}
          sarana={saranaPeta}
          wilayah={wilayah}
          patahan={patahan && !tel}
          isiPopup={isiPopup}
          sorot={sorot}
          ruang={ruang}
          onKlik={tel && langkah === 0 ? klikPeta : undefined}
          onPilihKejadian={(id) => setFokus((f) => (f === id ? null : id))}
        />

        {tel ? (
          /* ------------------------------------------------ telepon berlangsung: alur 5 langkah */
          <>
            <aside className="muncul absolute bottom-3 left-3 top-3 z-10 flex w-[460px] flex-col overflow-hidden rounded-2xl bg-[#F3F5F8] shadow-2xl ring-1 ring-black/10">
              <div className="border-b border-slate-200 bg-white px-4 pb-3 pt-3">
                <Penelepon tel={tel} onUbah={(t) => setTel(t)} />
                {langkah < 4 && (
                  <label className="mt-2 flex items-center gap-2 text-[12px] text-slate-600">
                    <span className="shrink-0 font-semibold">Call taker</span>
                    <input
                      className="min-w-0 flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-[13px] text-slate-900 outline-none focus:border-blue-500"
                      placeholder="Nama Anda_OPD, contoh: Rina_BPBD"
                      value={callTaker}
                      onChange={(e) => {
                        localStorage.setItem('jejak-call-taker', e.target.value);
                        setCallTaker(e.target.value);
                      }}
                    />
                  </label>
                )}
                <Stepper
                  langkah={langkah}
                  bisaKe={(i) => langkah < 4 && i < langkah}
                  onKe={(i) => {
                    if (i < 3) setHasil(null);
                    setLangkah(i as Langkah);
                  }}
                />
              </div>
              <div key={langkah} className="muncul min-h-0 flex-1 overflow-y-auto px-4 py-4">
                {langkah === 0 && (
                  <LangkahLokasi
                    sim={tel.sim}
                    indeksLuas={indeksLuas}
                    lokasi={lokasi}
                    alamat={alamat}
                    patokan={patokan}
                    onLokasi={(h, a) => {
                      setLokasi(h);
                      setAlamat(a);
                    }}
                    onPatokan={setPatokan}
                    onLanjut={() => setLangkah(1)}
                  />
                )}
                {langkah === 1 && (
                  <LangkahKejadian
                    sim={tel.sim}
                    kelompok={kelompok}
                    onPilih={(k) => {
                      if (k !== kelompok) {
                        setJawaban({});
                        setUbah(null);
                        setUraianTulis(null);
                      }
                      setKelompok(k);
                      setLangkah(2);
                    }}
                  />
                )}
                {langkah === 2 && tel.ews && (
                  <p className="mb-3 rounded-xl bg-amber-50 p-3 text-[13px] leading-snug text-amber-900 ring-1 ring-amber-200">
                    Alarm datang dari alat, belum ada penelepon. Tanyakan keadaan di sekitar lokasi ke petugas lewat HT. Angka sensor adalah muka air di saluran, bukan tinggi genangan di jalan.
                  </p>
                )}
                {langkah === 2 && kelompok && triase && (
                  <LangkahTingkat
                    sim={tel.sim?.kelompok === kelompok ? tel.sim : null}
                    kelompok={kelompok}
                    jawaban={jawaban}
                    triase={triase}
                    ubah={ubah}
                    uraian={uraian}
                    onUraian={setUraianTulis}
                    onJawab={(q, p) => setJawaban((j) => ({ ...j, [q]: p }))}
                    onHapus={(q) =>
                      setJawaban((j) => {
                        const b = { ...j };
                        delete b[q];
                        return b;
                      })
                    }
                    onUbah={setUbah}
                    onLanjut={() => {
                      setCariKe((x) => x + 1);
                      setLangkah(3);
                    }}
                  />
                )}
                {langkah === 3 && (
                  <LangkahBantuan
                    hasil={hasil}
                    fase={graf ? fase : 'KEBUTUHAN'}
                    jam={jamLalin}
                    opsiPilih={opsiPilih}
                    onOpsi={(id) => {
                      setOpsiPilih(id);
                      setCentang({});
                    }}
                    unit={unitSemua}
                    aktif={new Set(unitAktif.map((u) => u.id))}
                    onCentang={(id) => setCentang((c) => ({ ...c, [id]: !unitAktif.some((u) => u.id === id) }))}
                    alasan={alasanPilih}
                    onAlasan={setAlasanPilih}
                    onKirim={kirim}
                    galat={grafGagal ? 'Data jalan gagal dimuat. Muat ulang halaman.' : galatCari}
                  />
                )}
                {langkah === 4 && terkirim && <LangkahPesan k={terkirim} sapaan={tel.sapaan} onAkhiri={() => selesaiTelepon('DIKIRIM')} />}
              </div>
            </aside>

            {langkah === 0 && (
              <div className="pointer-events-none absolute left-[calc(50%+236px)] top-4 z-10 -translate-x-1/2 rounded-full bg-slate-900/85 px-4 py-2 text-[14px] font-semibold text-white shadow-lg">
                Klik di peta untuk menandai lokasi
              </div>
            )}
            {(langkah === 3 || langkah === 4) && hasil && iFase >= 2 && (
              <div className="kartu-peta muncul absolute right-3 top-3 z-10 space-y-1.5 px-3 py-2.5 text-[12px] font-semibold text-slate-800">
                {unitAktif
                  .filter((u) => u.jenis === 'LAPANGAN')
                  .map((u) => (
                    <div key={u.id} className="flex items-center gap-2">
                      <span className="h-1.5 w-6 rounded-full" style={{ background: OPD[u.opd].warna }} /> {u.nama}
                    </div>
                  ))}
                {langkah === 3 && hasil.opsi.length > 1 && (
                  <div className="flex items-center gap-2 text-slate-500">
                    <span className="h-1 w-6 rounded-full bg-slate-400" /> Pilihan posko lain
                  </div>
                )}
              </div>
            )}
          </>
        ) : (
          /* ------------------------------------------------ siaga: format peta dispatch */
          <>
            <section className="kartu-peta absolute inset-x-3 top-3 z-10 flex h-[68px] items-center gap-4 pl-4 pr-2.5">
              <span className="denyut-lembut h-3 w-3 shrink-0 rounded-full" style={{ background: WARNA_NADA[nadaSituasi] }} />
              <div className="min-w-0 flex-1">
                <h1 key={judulSituasi} className="muncul truncate text-[18px] font-extrabold leading-tight" style={{ color: nadaSituasi === 'HIJAU' ? '#0f172a' : WARNA_NADA[nadaSituasi] }}>
                  {judulSituasi}
                </h1>
                <div className="truncate text-[13px] text-slate-600">
                  {paling ? (
                    <>
                      Paling mendesak:{' '}
                      <button className="font-bold text-slate-900 hover:underline" onClick={() => setFokus(paling.id)}>
                        {LABEL_SINGKAT[paling.kelompok]} di {paling.lokasi.kelurahan_nama}
                      </button>
                      . {kalimatStatus(paling, sekarang)}
                    </>
                  ) : (
                    'Telepon baru akan langsung muncul di layar ini.'
                  )}
                </div>
              </div>
              <div className="flex shrink-0 items-center divide-x divide-slate-200">
                <Angka label="Ditangani">
                  {mendesak.length}
                  <span className="ml-2 inline-flex gap-1 align-middle">
                    {(['MERAH', 'KUNING', 'HIJAU'] as Nada[]).map((n) => (
                      <span key={n} title={KATA_NADA[n]} className="inline-flex h-[19px] min-w-[19px] items-center justify-center rounded-full px-1 text-[11px] font-bold text-white" style={{ background: WARNA_NADA[n] }}>
                        {nada[n]}
                      </span>
                    ))}
                  </span>
                </Angka>
                <Angka label={`Rata-rata tiba, standar ${CC112.standar_respons_menit}`} ekor={rataTiba === null ? '' : 'menit'}>
                  {rataTiba === null ? '–' : Math.round(rataTiba)}
                </Angka>
                <Angka label="Personel posko siap" ekor={`dari ${totalPersonel}`}>
                  {personelSiap}
                </Angka>
                <Angka label="Mutu data tiket" ekor={rataMutu === null ? '' : kataSkor(rataMutu)} warna={rataMutu === null ? undefined : warnaSkor(rataMutu)}>
                  {rataMutu ?? '–'}
                </Angka>
              </div>
              <div className="flex shrink-0 flex-col items-center gap-0.5">
                <button className="tbl tbl-hijau !py-1.5 text-[14px]" disabled={!graf} onClick={teleponMasuk}>
                  <Ikon nama="telepon" ukuran={16} /> {graf ? 'Simulasikan telepon masuk' : grafGagal ? 'Data jalan gagal dimuat' : 'Menyiapkan data jalan…'}
                </button>
                <button className="text-[12px] font-semibold text-slate-600 hover:text-slate-900 hover:underline disabled:opacity-40" disabled={!graf} onClick={teleponManual}>
                  Catat telepon sungguhan
                </button>
              </div>
            </section>

            <aside className="pointer-events-none absolute bottom-3 left-3 top-[84px] z-10 flex gap-2">
              <Rel>
                <TombolRel ikon="awas" label="Kejadian" aktif={kiriBuka} jumlah={mendesak.length} merah={nada.MERAH > 0} onKlik={() => aturKiri(!kiriBuka)} />
              </Rel>
              {kiriBuka && (
                <div className="muncul pointer-events-auto relative flex min-h-0 flex-col gap-2.5" style={{ width: PANEL_KIRI }}>
                  <PanelKiri berjalan={terlihat} semua={kejadian} sekarang={sekarang} fokus={fokus} onFokus={setFokus} judul={saring ? LABEL_SINGKAT[saring] : 'Berjalan'} />
                  <TombolTutup onKlik={() => aturKiri(false)} label="Tutup panel kejadian" />
                </div>
              )}
            </aside>

            {/* saring jenis kejadian */}
            <div className="pointer-events-none absolute top-[84px] z-10 flex flex-col items-center gap-2 transition-[left,right] duration-300" style={{ left: lebarKiri + 10, right: lebarKanan + 10 }}>
              <div className="kartu-peta pointer-events-auto flex flex-wrap justify-center gap-0.5 p-1">
                <Chip aktif={!saring} onKlik={() => setSaring(null)} jumlah={mendesak.length} label="Semua" />
                {/* hanya jenis yang sedang terjadi, supaya baris tetap pendek */}
                {URUT_KELOMPOK.filter((j) => saring === j || mendesak.some((k) => k.kelompok === j)).map((j) => (
                  <Chip key={j} aktif={saring === j} onKlik={() => setSaring(saring === j ? null : j)} ikon={KELOMPOK[j].ikon} label={LABEL_SINGKAT[j]} jumlah={mendesak.filter((k) => k.kelompok === j).length} />
                ))}
                {selesaiDiPeta.length > 0 && (
                  <button
                    className="muncul flex items-center gap-1.5 rounded-xl bg-slate-100 px-2.5 py-1.5 text-[13px] font-bold text-slate-700 hover:bg-slate-200"
                    title="Catatan kejadian tetap tersimpan di daftar Selesai"
                    onClick={() => hapusDariPeta(selesaiDiPeta)}
                  >
                    <Ikon nama="tutup" ukuran={14} /> Hapus {selesaiDiPeta.length} yang selesai
                  </button>
                )}
              </div>
              {/* alarm alat yang belum jadi tiket */}
              {ewsBelumTiket.length > 0 && (
                <button
                  className="muncul pointer-events-auto flex max-w-full items-center gap-2.5 rounded-xl bg-red-700 px-3.5 py-2 text-left text-[13px] font-semibold leading-snug text-white shadow-lg hover:bg-red-800"
                  onClick={() => bukaEWS(ewsBelumTiket[0].alat.id)}
                >
                  <Ikon nama="awas" ukuran={18} />
                  <span className="min-w-0">
                    Alarm EWS: {ewsBelumTiket[0].alat.rp.nama} <span className="tabular">{ewsBelumTiket[0].cm} cm</span>, batas aman {ewsBelumTiket[0].alat.aman.maks} cm
                    {ewsBelumTiket.length > 1 && `, dan ${ewsBelumTiket.length - 1} alat lain`}
                  </span>
                </button>
              )}
            </div>

            <aside className="pointer-events-none absolute bottom-3 right-3 top-[84px] z-10 flex flex-row-reverse gap-2">
              <Rel>
                {TAB.map(([t, l]) => (
                  <TombolRel key={t} ikon={IKON_TAB[t]} label={l} aktif={kananBuka && !kejadianFokus && tab === t} jumlah={t === 'EWS' ? ewsBahaya.length : undefined} merah onKlik={() => klikTabKanan(t)} />
                ))}
              </Rel>
              {kananTampil && (
            <div key={kejadianFokus?.id ?? 'umum'} className="kartu-peta muncul pointer-events-auto flex flex-col overflow-hidden !bg-[#F8FAFC]" style={{ width: PANEL_KANAN }}>
              {kejadianFokus ? (
                <PanelKejadian
                  k={kejadianFokus}
                  semua={kejadian}
                  sekarang={sekarang}
                  onTutup={() => setFokus(null)}
                  onStatus={(unitId, s) => useCC112.getState().ubahStatusUnit(kejadianFokus.id, unitId, s)}
                  onSorot={sorotFasilitas}
                  diPeta={tampilDiPeta(kejadianFokus, sekarang)}
                  onHapusPeta={() => hapusDariPeta([kejadianFokus.id])}
                  onTampilPeta={() => useCC112.getState().aturDiPeta([kejadianFokus.id], true)}
                  onSelesaiSemua={() => useCC112.getState().selesaikanSemua(kejadianFokus.id)}
                  unitPilih={unitFokus?.id ?? null}
                  onPilihUnit={(id) => setUnitPilih(id ? { kejadian: kejadianFokus.id, unit: id } : null)}
                />
              ) : (
                <>
                  <div role="tablist" className="flex shrink-0 border-b border-slate-200 bg-white px-2">
                    {TAB.map(([t, l]) => (
                      <button
                        key={t}
                        role="tab"
                        aria-selected={tab === t}
                        onClick={() => pilihTab(t)}
                        className={`flex-auto whitespace-nowrap border-b-[3px] px-1.5 py-3 text-[13px] font-bold ${tab === t ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
                      >
                        {l}
                      </button>
                    ))}
                    <button className="my-1.5 ml-1 shrink-0 rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900" onClick={() => aturKanan(false)} title="Tutup panel" aria-label="Tutup panel kanan">
                      <Ikon nama="tutup" ukuran={17} />
                    </button>
                  </div>
                  <div key={tab} className="muncul min-h-0 flex-1 overflow-y-auto">
                    {tab === 'PREDIKSI' && <PanelPrediksi p={prediksi} jam={jamSekarang} onSorot={sorotFasilitas} />}
                    {tab === 'EWS' && <PanelEWS ews={ews} pilih={ewsPilih} onPilih={setEwsPilih} tiketAktif={tiketEws} onSorot={sorotFasilitas} onTiket={tiketDariEWS} onLihatTiket={setFokus} />}
                    {tab === 'ANALITIK' && <PanelAnalitik hariIni={tiketHariIni} panggilan={panggilanHariIni} jam={jamSekarang} />}
                    {tab === 'SARANA' && <PanelSarana sibuk={sibuk} onSorot={sorotFasilitas} sorot={sorot?.id ?? null} />}
                  </div>
                </>
              )}
            </div>
              )}
            </aside>

            {/* lalu lintas & lapisan peta */}
            <div className="pointer-events-none absolute bottom-3 z-10 flex justify-center transition-[left,right] duration-300" style={{ left: lebarKiri + 10, right: lebarKanan + 50 }}>
              {kecil ? (
                <button className="kartu-peta muncul pointer-events-auto flex items-center gap-2 px-3.5 py-2 text-[13px] font-bold text-slate-900 hover:bg-white" onClick={() => aturKecil(false)} aria-expanded={false}>
                  <Ikon nama="lapisan" ukuran={16} /> Lalu lintas dan lapisan peta
                  <Ikon nama="bawah" ukuran={15} className="rotate-180 text-slate-500" />
                </button>
              ) : (
              <div className="kartu-peta muncul pointer-events-auto w-full max-w-[640px] px-3 py-2">
                <div className="flex items-center gap-3">
                  <div className="shrink-0 text-[12px] font-bold text-slate-900">Lalu lintas pukul {pad2(jamLalin)}.00</div>
                  <input
                    type="range"
                    min={0}
                    max={23}
                    step={1}
                    value={Math.floor(jamLalin)}
                    onChange={(e) => {
                      const j = Number(e.target.value);
                      setJamGeser(j === Math.floor(jamSekarang) ? null : j);
                    }}
                    className="min-w-0 flex-1 accent-slate-900"
                    aria-label="Geser jam lalu lintas"
                  />
                  {jamGeser !== null ? (
                    <button className="shrink-0 text-[12px] font-semibold text-blue-700 hover:underline" onClick={() => setJamGeser(null)}>
                      Jam sekarang
                    </button>
                  ) : (
                    <LabelData jenis="ASUMSI" />
                  )}
                  <button className="-mr-1 shrink-0 rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900" onClick={() => aturKecil(true)} title="Kecilkan" aria-label="Kecilkan lalu lintas dan lapisan peta" aria-expanded>
                    <Ikon nama="bawah" ukuran={17} />
                  </button>
                </div>
                <div className="mt-1 flex items-center gap-3 text-[11px] text-slate-600">
                  {WARNA_LALIN.map((w, i) => (
                    <span key={w} className="flex items-center gap-1">
                      <i className="h-1.5 w-4 rounded-full" style={{ background: w }} /> {KATA_LALIN[i]} {porsiLalin && <span className="tabular">{Math.round(porsiLalin[i] * 100)}%</span>}
                    </span>
                  ))}
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1 border-t border-slate-200 pt-1.5">
                  <Lapis aktif={lalin} onKlik={() => setLalin((x) => !x)} warna="#1FA65A" label="Lalu lintas" />
                  {URUT_FASILITAS.map((j) => (
                    <Lapis key={j} aktif={sarana[j]} onKlik={() => setSarana((s) => ({ ...s, [j]: !s[j] }))} warna={INFO_FASILITAS[j].warna} label={LABEL_LAPIS[j]} />
                  ))}
                  <Lapis aktif={lapisEws} onKlik={() => setLapisEws((x) => !x)} warna={WARNA_EWS.AMAN} label="EWS" />
                  <Lapis aktif={warnai === 'SIAGA'} onKlik={() => setWarnai((x) => (x === 'SIAGA' ? null : 'SIAGA'))} warna={WARNA_TINGKAT.SIAGA} label="Siaga cuaca" />
                  <Lapis aktif={warnai === 'BANJIR'} onKlik={() => setWarnai((x) => (x === 'BANJIR' ? null : 'BANJIR'))} warna={WARNA_RISIKO.SEDANG} label="Risiko banjir" />
                  <Lapis aktif={patahan} onKlik={() => setPatahan((x) => !x)} warna="#7C2D12" label="Patahan" />
                  <Lapis aktif={tigaD} onKlik={() => setTigaD((x) => !x)} warna="#0f172a" label="3D" />
                </div>
              </div>
              )}
            </div>
          </>
        )}
      </main>

      {dering && <Dering nomor={samarkanNomor(dering.sim.telepon)} suara={suara} onAngkat={angkat} />}

      {tanyaAkhiri && tel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50" onClick={() => setTanyaAkhiri(false)}>
          <div className="muncul-besar w-[380px] rounded-3xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="text-[18px] font-extrabold text-slate-900">Akhiri panggilan?</div>
            <p className="mt-1 text-[14px] text-slate-600">Bantuan belum dikirim. Pilih alasan agar tercatat:</p>
            <div className="mt-4 space-y-2">
              {(
                [
                  ['BUKAN_DARURAT', 'Bukan keadaan darurat', 'pertanyaan / informasi umum'],
                  ['ISENG', 'Telepon iseng / salah sambung', ''],
                  ['TERPUTUS', 'Telepon terputus', 'coba hubungi balik nomor penelepon'],
                ] as const
              ).map(([h, judul, ket]) => (
                <button key={h} className="w-full rounded-xl border border-slate-200 px-4 py-3 text-left hover:border-red-300 hover:bg-red-50" onClick={() => selesaiTelepon(h)}>
                  <div className="text-[15px] font-semibold text-slate-900">{judul}</div>
                  {ket && <div className="text-[12px] text-slate-500">{ket}</div>}
                </button>
              ))}
            </div>
            <button className="tbl tbl-putih mt-3 w-full" onClick={() => setTanyaAkhiri(false)}>
              Kembali ke panggilan
            </button>
          </div>
        </div>
      )}

      <Toast pesan={pesanToast} />
    </div>
  );
}

// ==================================================================== bagian kecil

function Angka({ label, ekor, warna, children }: { label: string; ekor?: string; warna?: string; children: ReactNode }) {
  return (
    <div className="px-3.5 leading-tight">
      <div className="whitespace-nowrap text-[11px] font-semibold text-slate-600">{label}</div>
      <div className="whitespace-nowrap text-[20px] font-extrabold text-slate-900 tabular" style={{ color: warna }}>
        {children}
        {ekor && <span className="ml-1 text-[12px] font-semibold text-slate-500">{ekor}</span>}
      </div>
    </div>
  );
}

function Chip({ aktif, onKlik, ikon, label, jumlah }: { aktif: boolean; onKlik: () => void; ikon?: NamaIkon; label: string; jumlah: number }) {
  return (
    <button
      onClick={onKlik}
      aria-pressed={aktif}
      className={`flex items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1.5 text-[12px] font-bold transition ${aktif ? 'bg-slate-900 text-white' : jumlah ? 'text-slate-900 hover:bg-slate-100' : 'text-slate-500 hover:bg-slate-100'}`}
    >
      {ikon && <Ikon nama={ikon} ukuran={14} />}
      {label}
      {jumlah > 0 && <span className={`rounded-full px-1.5 text-[10px] leading-4 tabular ${aktif ? 'bg-white text-slate-900' : 'bg-slate-200 text-slate-900'}`}>{jumlah}</span>}
    </button>
  );
}

/** Tombol nyala/mati satu lapisan peta. */
/** Rel tab tegak di tepi layar; tiap tombol membuka atau menutup panel di sebelahnya. */
function Rel({ children }: { children: ReactNode }) {
  return <nav className="kartu-peta pointer-events-auto flex shrink-0 flex-col gap-1 self-start p-1.5" style={{ width: REL }}>{children}</nav>;
}

function TombolRel({ ikon, label, aktif, onKlik, jumlah, merah }: { ikon: NamaIkon; label: string; aktif: boolean; onKlik: () => void; jumlah?: number; merah?: boolean }) {
  return (
    <button
      onClick={onKlik}
      aria-pressed={aktif}
      title={aktif ? `Tutup ${label}` : `Buka ${label}`}
      className={`relative flex w-full flex-col items-center gap-1 rounded-xl px-1 py-2 text-[11px] font-bold leading-tight tracking-tight transition ${aktif ? 'bg-slate-900 text-[#fff]' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}
    >
      <Ikon nama={ikon} ukuran={20} />
      <span className="w-full text-center" style={{ fontSize: 11, lineHeight: 1.2 }}>{label}</span>
      {jumlah !== undefined && jumlah > 0 && (
        <span className={`absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-extrabold text-white ${merah ? 'bg-red-600' : 'bg-slate-500'}`}>{jumlah}</span>
      )}
    </button>
  );
}

function TombolTutup({ onKlik, label }: { onKlik: () => void; label: string }) {
  return (
    <button onClick={onKlik} title={label} aria-label={label} className="absolute -right-3 top-1/2 z-10 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-white text-slate-600 shadow-md ring-1 ring-slate-200 hover:text-slate-900">
      <Ikon nama="kiri" ukuran={15} />
    </button>
  );
}

function Lapis({ aktif, onKlik, warna, label }: { aktif: boolean; onKlik: () => void; warna: string; label: string }) {
  return (
    <button
      onClick={onKlik}
      aria-pressed={aktif}
      title={`${aktif ? 'Sembunyikan' : 'Tampilkan'} ${label.toLowerCase()}`}
      className={`flex items-center gap-1.5 whitespace-nowrap rounded-md px-1.5 py-1 text-[11px] font-semibold ring-1 ${aktif ? 'bg-white text-slate-900 ring-slate-300' : 'bg-slate-100 text-slate-500 ring-transparent'}`}
    >
      <span className="h-2.5 w-2.5 rounded-[3px] ring-1 ring-inset ring-black/10" style={{ background: aktif ? warna : '#fff' }} />
      {label}
    </button>
  );
}

/** Di layar HP, layar operator terlalu padat: arahkan ke tampilan HP petugas. */
function LayarKecil() {
  const [tutup, setTutup] = useState(false);
  if (tutup) return null;
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900 p-6 text-center text-white lg:hidden">
      <div className="max-w-[340px]">
        <LogoJejak ukuran={56} className="mx-auto rounded-2xl ring-1 ring-white/20" />
        <h1 className="mt-4 text-[22px] font-extrabold leading-tight">Layar operator dibuat untuk komputer</h1>
        <p className="mt-2 text-[15px] leading-snug text-slate-300">Buka di laptop agar peta dan panelnya muat. Di HP, Anda bisa mencoba tampilan petugas lapangan.</p>
        <a href="/petugas" className="tbl tbl-merah tbl-besar mt-5 w-full">
          Buka tampilan petugas
        </a>
        <button className="mt-3 text-[14px] font-semibold text-slate-300 underline" onClick={() => setTutup(true)}>
          Tetap buka layar operator
        </button>
      </div>
    </div>
  );
}

function Stepper({ langkah, bisaKe, onKe }: { langkah: number; bisaKe: (i: number) => boolean; onKe: (i: number) => void }) {
  return (
    <div className="mt-3 flex items-center gap-1">
      {NAMA_LANGKAH.map((n, i) => {
        const selesai = i < langkah;
        const kini = i === langkah;
        const bisa = bisaKe(i);
        return (
          <button key={n} disabled={!bisa} onClick={() => onKe(i)} className={`group flex min-w-0 flex-1 flex-col items-center gap-1 ${bisa ? 'cursor-pointer' : 'cursor-default'}`}>
            <span className={`h-1.5 w-full rounded-full transition-colors duration-500 ${selesai ? 'bg-emerald-500' : kini ? 'bg-blue-600' : 'bg-slate-200'}`} />
            <span className={`truncate text-[11px] font-semibold ${kini ? 'text-blue-700' : selesai ? 'text-emerald-700 group-hover:underline' : 'text-slate-400'}`}>
              {i + 1}. {n}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function Penelepon({ tel, onUbah }: { tel: Telepon; onUbah: (t: Telepon) => void }) {
  if (tel.ews) {
    return (
      <div className="flex items-center gap-2.5">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-red-100 text-red-700">
          <Ikon nama="air" ukuran={18} />
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <div className="text-[15px] font-bold text-slate-900">Alarm {tel.ews.id}</div>
          <div className="text-[12px] text-slate-600">
            Muka air {tel.ews.cm} cm, batas aman {tel.ews.batas} cm
          </div>
        </div>
        <LabelData jenis="CONTOH" />
      </div>
    );
  }
  if (tel.sim) {
    return (
      <div className="flex items-center gap-2.5">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-600">
          <Ikon nama="warga" ukuran={18} />
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <div className="text-[15px] font-bold text-slate-900">{tel.nama}</div>
          <div className="text-[12px] text-slate-500">{tel.nomor} · telepon simulasi</div>
        </div>
        <LabelData jenis="CONTOH" />
      </div>
    );
  }
  return (
    <div className="grid grid-cols-2 gap-2">
      <input
        className="rounded-xl border border-slate-300 px-3 py-2 text-[14px] outline-none focus:border-blue-500"
        placeholder="Nama penelepon"
        value={tel.nama}
        onChange={(e) => onUbah({ ...tel, nama: e.target.value, sapaan: e.target.value.trim() ? e.target.value.trim() : 'Bapak/Ibu' })}
      />
      <input
        className="rounded-xl border border-slate-300 px-3 py-2 text-[14px] outline-none focus:border-blue-500"
        placeholder="Nomor telepon"
        inputMode="tel"
        value={tel.nomor}
        onChange={(e) => onUbah({ ...tel, nomor: e.target.value })}
      />
      <input
        className="col-span-2 rounded-xl border border-slate-300 px-3 py-2 text-[14px] outline-none focus:border-blue-500"
        placeholder="Hubungan dengan kejadian, contoh: RT, keluarga, saksi"
        value={tel.peran}
        onChange={(e) => onUbah({ ...tel, peran: e.target.value })}
      />
    </div>
  );
}
