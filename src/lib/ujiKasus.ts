// Uji kasus JEJAK (Bimtek Innovathon: "uji dua jenis kasus").
// Setiap kasus menjalankan fungsi asli aplikasi, bukan angka tulisan tangan:
// masukan → proses → keluaran, lalu dibandingkan dengan harapan. Hasilnya tampil di halaman Validasi
// dan diuji ulang oleh vitest (ujiKasus.test.ts), jadi klaim di pitching bisa dibuktikan.

import Papa from 'papaparse';
import { infoJenis, infoLangkah } from '../config/jenis';
import { NAMA_PD } from '../config/params';
import { kataKanal } from '../config/peran';
import { asetPerId } from '../data';
import { CONTOH_LAPORAN } from '../data/contohLaporan';
import type { JenisKejadian, Kanal, Kejadian, KodePD, Langkah, LangkahJejak } from '../types';
import { buatContohSintetis } from './contohDataset';
import { cariDuplikat } from './dedup';
import { nilaiDataset } from './dqs';
import { geocode, hasilDariKandidat, hasilManual } from './geocode';
import { buatEventId } from './keys';
import {
  bandingkanKritis, hitungSLA, langkahBerikutnyaPD, langkahTidakUrut, peringatanSLA, ringkasSLA, statusDariLangkah,
} from './sla';
import { isoWIB } from './waktu';
import { periksaWebhook } from './webhook';

export type JenisUji = 'BIASA' | 'SULIT';

export interface BarisProses {
  teks: string;
  /** false = langkah ini menunjukkan masalah yang sengaja dipancing (bukan gagal uji). */
  baik?: boolean;
}

export interface KasusUji {
  id: string;
  jenis: JenisUji;
  judul: string;
  /** Kapan kasus ini terjadi di lapangan, dalam bahasa awam. */
  situasi: string;
  masukan: string[];
  proses: BarisProses[];
  keluaran: string[];
  harapan: string;
  lulus: boolean;
  /** Halaman untuk mencoba kasus ini sendiri. */
  coba?: { ke: string; label: string };
}

const MENIT = 60_000;
const persen = (x: number) => `${Math.round(x * 100)}%`;
const bulat = (x: number | null) => (x == null ? '-' : String(Math.round(x)));

function catat(event_id: string, l: Langkah, menit: number, pd: KodePD, t0: number, kanal: Kanal = 'FORMULIR'): LangkahJejak {
  return {
    id: `${event_id}-${l}-${pd}-${menit}`,
    event_id,
    langkah: l,
    pd,
    waktu: new Date(t0 + menit * MENIT).toISOString(),
    petugas: 'uji',
    kanal,
    label_data: 'CONTOH',
  };
}

function kejadianDari(event_id: string, jenis: JenisKejadian, titik: { lat: number; lng: number; h3_cell: string; kelurahan_code: string }, t0: number): Kejadian {
  return {
    event_id,
    jenis,
    status: 'AKTIF',
    h3_cell: titik.h3_cell,
    lat: titik.lat,
    lng: titik.lng,
    kelurahan_code: titik.kelurahan_code,
    waktu_lapor: new Date(t0).toISOString(),
    laporan_ids: [],
    aset_terdekat: [],
    label_data: 'CONTOH',
  };
}

function barisSLA(L: LangkahJejak[], sekarang: number, jenis: JenisKejadian): BarisProses[] {
  return hitungSLA(L, sekarang, jenis).map((s) => ({
    teks: `${s.label}: ${bulat(s.durasi_menit)} menit dari batas ${s.target_menit} menit → ${s.status === 'NORMAL' ? 'tepat waktu' : s.status}`,
    baik: s.status !== 'MERAH',
  }));
}

// ------------------------------------------------------------------ kasus biasa

function genanganAlamatJelas(t0: number): KasusUji {
  const teks = CONTOH_LAPORAN[0].teks;
  const a = geocode(teks);
  const id = buatEventId(t0, []);
  const ganda = a.hasil ? cariDuplikat(a.hasil, t0, []) : [];
  const L = [
    catat(id, 'LAPOR', 0, 'CC112', t0),
    catat(id, 'BERANGKAT', 7, 'DPKP', t0),
    catat(id, 'TIBA', 19, 'DPKP', t0),
    catat(id, 'SEDOT', 22, 'DPKP', t0),
    catat(id, 'SURUT', 95, 'DSDABM', t0),
    catat(id, 'SELESAI', 130, 'BPBD', t0),
  ];
  const akhir = t0 + 130 * MENIT;
  const sla = hitungSLA(L, akhir, 'GENANGAN');
  const tepat = sla.every((s) => s.selesai && s.status !== 'MERAH');
  const status = statusDariLangkah(L);
  const lulus = a.pita === 'TINGGI' && !!a.hasil && ganda.length === 0 && tepat && langkahTidakUrut(L).size === 0 && status === 'SELESAI';
  return {
    id: 'B1',
    jenis: 'BIASA',
    judul: 'Genangan dengan alamat jelas',
    situasi: 'Warga menelepon 112 dan menyebut patokan yang jelas. Damkar menyedot air, DSDABM memastikan air surut, BPBD menutup kasus.',
    masukan: [`Teks laporan: "${teks}"`, 'Sumber: Command Center 112', 'Jenis: genangan'],
    proses: [
      a.hasil
        ? { teks: `Alamat dibaca: cocok dengan "${a.hasil.cocok_dengan}", keyakinan ${persen(a.keyakinan)} → pita ${a.pita}`, baik: true }
        : { teks: 'Alamat tidak terbaca', baik: false },
      { teks: a.hasil ? `Titik ditetapkan otomatis: Kel. ${a.hasil.kelurahan_nama}, Kec. ${a.hasil.kecamatan_nama}` : '-', baik: !!a.hasil },
      { teks: `Cek laporan ganda (sel sekitar, 60 menit terakhir): ${ganda.length ? `${ganda.length} ditemukan` : 'tidak ada'}`, baik: ganda.length === 0 },
      { teks: `Nomor kejadian terbit: ${id}`, baik: true },
      { teks: `${L.length} langkah dicatat oleh ${new Set(L.map((l) => l.pd)).size} instansi (112, Damkar, DSDABM, BPBD)`, baik: true },
      ...barisSLA(L, akhir, 'GENANGAN'),
    ],
    keluaran: [`Satu nomor kejadian: ${id}`, `Status akhir: ${status}`, tepat ? 'Semua batas waktu terpenuhi' : 'Ada batas waktu terlewat'],
    harapan: 'Titik terisi otomatis, satu nomor kejadian, semua batas waktu terpenuhi, kasus SELESAI.',
    lulus,
    coba: { ke: '/lapor', label: 'Coba catat laporan' },
  };
}

function daruratMedis(t0: number): KasusUji {
  const teks = CONTOH_LAPORAN[1].teks.replace('Genangan', 'Warga pingsan').replace(', mobil mogok', '');
  const a = geocode(teks);
  const id = buatEventId(t0, []);
  const L: LangkahJejak[] = [catat(id, 'LAPOR', 0, 'CC112', t0)];
  const tombol: string[] = [];
  const jadwal: [Langkah, number][] = [['BERANGKAT', 3], ['TIBA', 11], ['SEDOT', 12], ['SURUT', 38]];
  for (const [l, m] of jadwal) {
    const berikut = langkahBerikutnyaPD(L, 'BPBD', 'DARURAT_MEDIS');
    tombol.push(`${infoJenis('DARURAT_MEDIS').langkah[berikut ?? l]?.pendek ?? l} (menit ${m})`);
    L.push(catat(id, berikut ?? l, m, 'BPBD', t0));
  }
  L.push(catat(id, 'SELESAI', 50, 'BPBD', t0));
  const akhir = t0 + 50 * MENIT;
  const sla = hitungSLA(L, akhir, 'DARURAT_MEDIS');
  const tepat = sla.every((s) => s.selesai && s.status !== 'MERAH');
  const urutTombol = L.slice(1, 5).map((l) => l.langkah).join(',') === 'BERANGKAT,TIBA,SEDOT,SURUT';
  const lulus = !!a.hasil && tepat && urutTombol && langkahTidakUrut(L).size === 0;
  return {
    id: 'B2',
    jenis: 'BIASA',
    judul: 'Darurat medis ditangani TRC BPBD',
    situasi: `Jenis kejadian paling sering di data BPBD 2026 (${infoJenis('DARURAT_MEDIS').data2026.toLocaleString('id-ID')} kejadian Jan–Okt). Satu tim yang bergerak, batas waktunya paling ketat.`,
    masukan: [`Teks laporan: "${teks}"`, 'Jenis: darurat medis', 'Petugas: TRC BPBD, memakai tampilan HP'],
    proses: [
      a.hasil ? { teks: `Titik: ${a.hasil.cocok_dengan} (pita ${a.pita})`, baik: true } : { teks: 'Alamat tidak terbaca', baik: false },
      { teks: `Tombol yang muncul di HP TRC, berurutan: ${tombol.join(' → ')}`, baik: urutTombol },
      ...barisSLA(L, akhir, 'DARURAT_MEDIS'),
    ],
    keluaran: [`Kronologi ${id}: ${L.length} langkah`, tepat ? 'Batas 5 / 15 / 60 menit terpenuhi' : 'Ada batas waktu terlewat'],
    harapan: 'HP TRC hanya menampilkan satu tombol berikutnya; batas waktu darurat medis dipakai, bukan batas genangan.',
    lulus,
    coba: { ke: '/pd/trc', label: 'Buka tampilan HP TRC' },
  };
}

// ------------------------------------------------------------------ kasus sulit

function alamatKurangPasti(): KasusUji {
  const teks = CONTOH_LAPORAN[2].teks;
  const a = geocode(teks);
  const pilih = a.kandidat[0]?.entri_id ? hasilDariKandidat(a, a.kandidat[0].entri_id) : null;
  const lulus = a.pita !== 'TINGGI' && a.hasil === null && a.kandidat.length >= 2 && pilih?.metode === 'PILIH_KANDIDAT';
  return {
    id: 'S1',
    jenis: 'SULIT',
    judul: 'Alamat kurang pasti',
    situasi: 'Pelapor hanya menyebut nama jalan panjang. Jl. Ahmad Yani punya beberapa ruas yang berjauhan.',
    masukan: [`Teks laporan: "${teks}"`],
    proses: [
      { teks: `Cocok dengan ${a.kandidat.length} ruas berbeda: ${a.kandidat.map((k) => k.nama).join('; ')}`, baik: false },
      { teks: `Keyakinan ${persen(a.keyakinan)} → pita ${a.pita}: JEJAK tidak menetapkan titik sendiri`, baik: true },
      { teks: pilih ? `Operator memilih "${pilih.cocok_dengan}" (paling dekat dengan "royal")` : 'Operator belum memilih', baik: !!pilih },
    ],
    keluaran: [pilih ? `Titik ditetapkan, tercatat "dipilih operator" untuk jejak audit` : 'Titik belum ditetapkan'],
    harapan: 'Sistem tidak menebak. Operator memilih dari maksimal 3 kandidat, dan pilihannya tercatat.',
    lulus,
    coba: { ke: '/lapor', label: 'Coba di Catat Laporan' },
  };
}

function alamatSangatSamar(): KasusUji {
  const teks = CONTOH_LAPORAN[3].teks;
  const a = geocode(teks);
  const m = hasilManual(-7.2655, 112.7461);
  const ok = !('galat' in m);
  const lulus = a.pita === 'RENDAH' && a.hasil === null && a.kandidat.length === 0 && ok && m.jenis_cocok === 'MANUAL';
  return {
    id: 'S2',
    jenis: 'SULIT',
    judul: 'Alamat sangat samar',
    situasi: 'Pesan WhatsApp warga tanpa nama jalan atau kelurahan: "gang belakang masjid dekat pasar".',
    masukan: [`Teks laporan: "${teks}"`, 'Sumber: WhatsApp warga'],
    proses: [
      { teks: `Tidak ada nama tempat yang bisa dipastikan → pita ${a.pita}, ${a.kandidat.length} kandidat`, baik: false },
      { teks: 'JEJAK meminta operator menelepon balik pelapor atau mengeklik titik di peta', baik: true },
      { teks: ok ? `Operator mengeklik peta → Kel. ${m.kelurahan_nama} (${m.kelurahan_code})` : 'Klik di luar Surabaya ditolak', baik: ok },
    ],
    keluaran: ['Titik manual, tercatat "klik peta" dengan nama operator'],
    harapan: 'Laporan tidak hilang walau alamatnya samar; titik ditetapkan manusia, bukan ditebak.',
    lulus,
    coba: { ke: '/lapor', label: 'Coba di Catat Laporan' },
  };
}

function laporanGanda(t0: number): KasusUji {
  const a1 = geocode(CONTOH_LAPORAN[1].teks);
  const a2 = geocode(CONTOH_LAPORAN[4].teks);
  const id = buatEventId(t0, []);
  const k1 = a1.hasil ? kejadianDari(id, 'GENANGAN', a1.hasil, t0) : null;
  const ganda = k1 && a2.hasil ? cariDuplikat(a2.hasil, t0 + 20 * MENIT, [k1]) : [];
  const lulus = ganda.length === 1 && ganda[0].kejadian.event_id === id;
  return {
    id: 'S3',
    jenis: 'SULIT',
    judul: 'Laporan ganda',
    situasi: 'Dua warga melaporkan genangan yang sama dengan kata-kata berbeda, selang 20 menit.',
    masukan: [`Laporan 1: "${CONTOH_LAPORAN[1].teks}"`, `Laporan 2 (20 menit kemudian): "${CONTOH_LAPORAN[4].teks}"`],
    proses: [
      { teks: `Laporan 1 → nomor ${id}`, baik: true },
      {
        teks: ganda.length
          ? `Laporan 2 jatuh di titik berjarak ${Math.round(ganda[0].jarak_m)} m dari ${id}, selisih ${Math.round(ganda[0].selisih_menit)} menit`
          : 'Tidak terdeteksi sebagai laporan ganda',
        baik: ganda.length > 0,
      },
      { teks: 'Operator ditawari "gabungkan ke kejadian yang sama"', baik: true },
    ],
    keluaran: [lulus ? `Tetap satu kejadian (${id}) dengan 2 laporan` : 'Terbit dua kejadian'],
    harapan: 'Tidak terbit dua nomor untuk satu genangan, sehingga dinas tidak berangkat dua kali dan rekap tidak dobel.',
    lulus,
    coba: { ke: '/lapor', label: 'Coba di Catat Laporan' },
  };
}

function dinasBelumBerangkat(t0: number): KasusUji {
  const id = buatEventId(t0, []);
  const L = [catat(id, 'LAPOR', 0, 'CC112', t0)];
  const cek = t0 + 20 * MENIT;
  const sla = hitungSLA(L, cek, 'GENANGAN');
  const r = ringkasSLA(sla);
  const k: Kejadian = { ...kejadianDari(id, 'GENANGAN', { lat: 0, lng: 0, h3_cell: '', kelurahan_code: '' }, t0) };
  const p = peringatanSLA(k, sla);
  const lulus = r.status === 'MERAH' && r.kritis?.kode === 'RESPONS' && !!p[0]?.pesan.includes('20 menit');
  return {
    id: 'S4',
    jenis: 'SULIT',
    judul: 'Belum ada yang berangkat',
    situasi: 'Laporan sudah masuk, tetapi 20 menit kemudian belum ada dinas yang mencatat berangkat.',
    masukan: ['Genangan, laporan masuk menit 0', 'Tidak ada langkah lain sampai menit 20'],
    proses: [
      { teks: `Batas respons genangan ${sla[0].target_menit} menit, sudah berjalan ${bulat(sla[0].durasi_menit)} menit`, baik: false },
      { teks: `Status kejadian: ${r.status}`, baik: false },
      { teks: p[0] ? `Peringatan di peta: "${p[0].pesan}"` : 'Tidak ada peringatan', baik: !!p[0] },
    ],
    keluaran: ['Kejadian menyala merah dan naik ke urutan teratas daftar Pusdalops'],
    harapan: 'Keterlambatan terlihat tanpa harus menunggu warga mengeluh atau menelepon dinas satu per satu.',
    lulus,
    coba: { ke: '/', label: 'Lihat di Peta Dispatch' },
  };
}

function duaKejadianBersamaan(t0: number): KasusUji {
  const g = buatEventId(t0, []);
  const m = buatEventId(t0, [g]);
  const Lg = [catat(g, 'LAPOR', -10, 'CC112', t0)];
  const Lm = [catat(m, 'LAPOR', -6, 'CC112', t0)];
  const rg = ringkasSLA(hitungSLA(Lg, t0, 'GENANGAN'));
  const rm = ringkasSLA(hitungSLA(Lm, t0, 'DARURAT_MEDIS'));
  const urut = [
    { id: g, nama: 'Genangan', r: rg },
    { id: m, nama: 'Darurat medis', r: rm },
  ].sort((a, b) => bandingkanKritis(a.r, b.r));
  const lulus = urut[0].id === m && rm.status === 'MERAH' && rg.status === 'NORMAL';
  return {
    id: 'S5',
    jenis: 'SULIT',
    judul: 'Dua kejadian bersamaan',
    situasi: 'Genangan dilaporkan 10 menit lalu dan darurat medis 6 menit lalu. Keduanya belum ada yang berangkat. Mana yang didahulukan?',
    masukan: ['Genangan: laporan 10 menit lalu', 'Darurat medis: laporan 6 menit lalu'],
    proses: [
      { teks: `Genangan: 10 dari batas 15 menit → ${rg.status}`, baik: true },
      { teks: `Darurat medis: 6 dari batas 5 menit → ${rm.status}`, baik: false },
      { teks: `Urutan di daftar Pusdalops: ${urut.map((u) => u.nama).join(' → ')}`, baik: true },
    ],
    keluaran: [`${urut[0].nama} di urutan pertama walau dilaporkan lebih akhir`],
    harapan: 'Urutan memakai sisa waktu terhadap batas per jenis, bukan siapa yang melapor duluan.',
    lulus,
    coba: { ke: '/', label: 'Lihat di Peta Dispatch' },
  };
}

function langkahTidakBerurutan(t0: number): KasusUji {
  const id = buatEventId(t0, []);
  const L = [catat(id, 'LAPOR', 0, 'CC112', t0), catat(id, 'SURUT', 30, 'DSDABM', t0)];
  const tanda = langkahTidakUrut(L);
  const lulus = tanda.has(L[1].id) && L.length === 2;
  return {
    id: 'S6',
    jenis: 'SULIT',
    judul: 'Petugas lupa menekan tombol',
    situasi: 'Petugas DSDABM menekan "air surut", padahal tidak ada yang mencatat tiba di lokasi.',
    masukan: ['Laporan masuk menit 0', 'DSDABM: "air surut" menit 30, tanpa "tiba"'],
    proses: [
      { teks: 'Langkah tetap disimpan (tidak dibuang)', baik: true },
      { teks: tanda.has(L[1].id) ? 'Diberi tanda "tidak urut": langkah sebelumnya belum tercatat' : 'Tidak diberi tanda', baik: tanda.has(L[1].id) },
      { teks: 'Operator menanyakan ke petugas lalu melengkapi langkah yang terlewat', baik: true },
    ],
    keluaran: ['Kronologi lengkap dengan tanda pemeriksaan ulang'],
    harapan: 'Data yang janggal ditandai untuk diperiksa manusia, bukan ditolak diam-diam.',
    lulus,
    coba: { ke: '/jejak', label: 'Lihat di Catatan Kejadian' },
  };
}

function kirimanDinasSalah(t0: number): KasusUji {
  const id = buatEventId(t0, []);
  const kenal = { eventId: (x: string) => x === id, asetId: (x: string) => asetPerId.has(x) };
  const asetDPKP = [...asetPerId.values()].find((a) => a.pd_pemilik === 'DPKP')?.asset_id;
  const kiriman = [
    { judul: 'Nomor kejadian tidak dikenal', d: { event_id: id.replace(/\d{4}$/, '9999'), pd: 'DPKP', langkah: 'BERANGKAT' }, harus: false },
    { judul: 'Langkah di luar daftar baku', d: { event_id: id, pd: 'DPKP', langkah: 'OTW' }, harus: false },
    { judul: 'Kiriman benar', d: { event_id: id, pd: 'DPKP', langkah: 'BERANGKAT', asset_id: asetDPKP, waktu: isoWIB(t0) }, harus: true },
  ].map((k) => ({ ...k, galat: periksaWebhook(k.d, kenal) }));
  const lulus = kiriman.every((k) => (k.galat === null) === k.harus);
  return {
    id: 'S7',
    jenis: 'SULIT',
    judul: 'Kiriman sistem dinas tidak lengkap',
    situasi: 'Aplikasi armada dinas mengirim status otomatis, tetapi nomornya salah atau langkahnya tidak dikenal.',
    masukan: kiriman.map((k) => `${k.judul}: ${JSON.stringify(k.d)}`),
    proses: kiriman.map((k) => ({ teks: `${k.judul} → ${k.galat ? `ditolak: ${k.galat}` : 'diterima dan dicatat'}`, baik: (k.galat === null) === k.harus })),
    keluaran: ['2 kiriman ditolak dengan alasan yang bisa dibaca, 1 diterima'],
    harapan: 'Data salah tidak masuk diam-diam; dinas pengirim tahu apa yang harus diperbaiki.',
    lulus,
    coba: { ke: '/registri', label: 'Coba simulasi kiriman' },
  };
}

function dinasTanpaSistem(t0: number): KasusUji {
  const id = buatEventId(t0, []);
  const L = [
    catat(id, 'LAPOR', 0, 'CC112', t0),
    catat(id, 'BERANGKAT', 6, 'DPKP', t0, 'WEBHOOK'),
    catat(id, 'TIBA', 18, 'DPKP', t0, 'WEBHOOK'),
    catat(id, 'SURUT', 80, 'DSDABM', t0, 'FORMULIR'),
    catat(id, 'BANTUAN', 95, 'DINSOS', t0, 'FORMULIR'),
  ];
  const kanal = L.slice(1).map((l) => `${infoLangkah('GENANGAN', l.langkah).label} (${NAMA_PD[l.pd]}): ${kataKanal(l.kanal, l.pd).teks}`);
  const satuNomor = new Set(L.map((l) => l.event_id)).size === 1;
  const lulus = satuNomor && langkahTidakUrut(L).size === 0 && statusDariLangkah(L) === 'SURUT';
  return {
    id: 'S8',
    jenis: 'SULIT',
    judul: 'Sebagian dinas belum punya sistem',
    situasi: 'Damkar sudah tersambung otomatis, sedangkan DSDABM dan Dinsos belum punya aplikasi yang bisa mengirim status.',
    masukan: ['Damkar: kiriman otomatis', 'DSDABM dan Dinsos: ketukan di HP petugas'],
    proses: kanal.map((t) => ({ teks: t, baik: true })),
    keluaran: [satuNomor ? `Semua langkah tercatat di satu nomor (${id})` : 'Langkah tersebar di beberapa nomor', `Status: ${statusDariLangkah(L)}`],
    harapan: 'Dinas yang belum punya sistem tetap bisa ikut hari ini; operator melihat satu kronologi.',
    lulus,
    coba: { ke: '/pd/dsdabm', label: 'Buka tampilan HP DSDABM' },
  };
}

function datasetCacat(t0: number): KasusUji {
  const contoh = buatContohSintetis(t0);
  const p = Papa.parse<string[]>(contoh.csv, { skipEmptyLines: 'greedy' });
  const [kolom, ...baris] = p.data;
  const h = nilaiDataset({ kolom, baris }, t0);
  const perAturan = new Map<string, number>();
  for (const t of h.temuan) perAturan.set(t.aturan, (perAturan.get(t.aturan) ?? 0) + 1);
  const lulus = h.status === 'KARANTINA' && h.temuan.length > 0;
  return {
    id: 'S9',
    jenis: 'SULIT',
    judul: 'Data rekap bulanan berisi kesalahan',
    situasi: 'Dataset kejadian akan diterbitkan di Satu Data, tetapi ada bulan bernilai nol, kode wilayah salah, dan baris ganda.',
    masukan: [`${contoh.nama}: ${baris.length} baris, ${kolom.length} kolom (DATA CONTOH)`],
    proses: [
      { teks: `Skor mutu ${Math.round(h.skor.total)} dari 100`, baik: h.skor.total >= 80 },
      { teks: `${h.temuan.length} temuan dari ${perAturan.size} aturan pemeriksaan`, baik: false },
      { teks: `Keputusan: ${h.status} (${h.alasan})`, baik: true },
    ],
    keluaran: ['Dataset ditahan sebelum terbit; Wali Data mengonfirmasi atau membantah tiap temuan'],
    harapan: 'Data cacat tidak terbit ke publik tanpa diperiksa.',
    lulus,
    coba: { ke: '/mutu', label: 'Buka Gerbang Mutu' },
  };
}

/** Jalankan semua uji kasus. t0 = waktu laporan pertama (default sekarang). */
export function jalankanUjiKasus(t0: number = Date.now()): KasusUji[] {
  return [
    genanganAlamatJelas(t0),
    daruratMedis(t0),
    alamatKurangPasti(),
    alamatSangatSamar(),
    laporanGanda(t0),
    dinasBelumBerangkat(t0),
    duaKejadianBersamaan(t0),
    langkahTidakBerurutan(t0),
    kirimanDinasSalah(t0),
    dinasTanpaSistem(t0),
    datasetCacat(t0),
  ];
}
