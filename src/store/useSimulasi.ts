// Simulasi demo ±30 detik: satu laporan 112 masuk lalu ditangani lintas PD, langkah demi langkah.
// Semua langkah ditulis lewat aksi store yang sama dengan pemakaian nyata (catatLangkah, terbitkanKejadian),
// jadi dasbor, Buku Jejak, dan tampilan HP ikut bergerak. Data berlabel CONTOH.

import { create } from 'zustand';
import type { NamaIkon } from '../components/Ikon';
import { ASET } from '../data';
import { geocode, hasilDariKandidat } from '../lib/geocode';
import { asetTerdekat } from '../lib/geo';
import { isoWIB } from '../lib/waktu';
import type { HasilGeocode, JenisKejadian, Kanal, KodePD, Langkah } from '../types';
import { useJejak, useToast } from './useJejak';

export interface Adegan {
  pada: number; // ms sejak mulai
  ikon: NamaIkon;
  narasi: string;
  langkah?: { langkah: Langkah; pd: KodePD; petugas: string; kanal: Kanal; catatan?: string; aset?: 'TRUK_DPKP' | 'UNIT_BPBD' };
}

interface Skenario {
  jenis: JenisKejadian;
  judul: string;
  ikon: NamaIkon;
  lokasi: string[]; // teks laporan; dipilih yang lokasinya belum punya kejadian aktif
  adegan: Adegan[];
}

const TELEPON = (apa: string): Adegan => ({
  pada: 0,
  ikon: 'telepon',
  narasi: `Warga menelepon 112: ${apa}. JEJAK mengubah alamat teks menjadi titik di peta dan memberi satu nomor kejadian.`,
});

export const SKENARIO: Skenario[] = [
  {
    jenis: 'GENANGAN',
    judul: 'Genangan',
    ikon: 'gelombang',
    lokasi: ['Banjir depan SD Negeri Kertajaya, air setinggi lutut', 'Genangan depan Royal Plaza, mobil tidak bisa lewat', 'Banjir di Jl Raya Darmo depan RS Darmo'],
    adegan: [
      TELEPON('jalan tergenang setinggi lutut'),
      { pada: 4500, ikon: 'truk', narasi: 'Aplikasi armada DPKP mengirim status BERANGKAT secara otomatis. Lencana truk di peta berkedip: unit sedang menuju lokasi.', langkah: { langkah: 'BERANGKAT', pd: 'DPKP', petugas: 'Regu 2', kanal: 'WEBHOOK', aset: 'TRUK_DPKP' } },
      { pada: 10000, ikon: 'pin', narasi: 'Truk tiba. Lencana berhenti berkedip. BPBD, DSDABM, dan Dinsos melihat perubahan yang sama tanpa saling menelepon.', langkah: { langkah: 'TIBA', pd: 'DPKP', petugas: 'Regu 2', kanal: 'WEBHOOK', aset: 'TRUK_DPKP' } },
      { pada: 14000, ikon: 'pompa', narasi: 'Penyedotan dimulai. Rumah pompa terdekat ikut disorot di peta sejak laporan masuk.', langkah: { langkah: 'SEDOT', pd: 'DPKP', petugas: 'Regu 2', kanal: 'WEBHOOK', aset: 'TRUK_DPKP' } },
      { pada: 19000, ikon: 'air', narasi: 'Sistem DSDABM melaporkan air surut. Lama penanganan tercatat otomatis.', langkah: { langkah: 'SURUT', pd: 'DSDABM', petugas: 'Sistem rumah pompa', kanal: 'WEBHOOK' } },
      { pada: 23500, ikon: 'warga', narasi: 'Petugas Dinsos belum punya aplikasi tersambung, jadi cukup satu ketukan "Bantuan" di HP.', langkah: { langkah: 'BANTUAN', pd: 'DINSOS', petugas: 'Tim Dinsos', kanal: 'FORMULIR', catatan: 'Makanan siap saji untuk 12 KK' } },
      { pada: 28000, ikon: 'dokumen', narasi: 'BPBD menutup kejadian. Kronologi lengkap dan rekap sudah jadi, tanpa rapat koordinasi.', langkah: { langkah: 'SELESAI', pd: 'BPBD', petugas: 'Operator Pusdalops', kanal: 'FORMULIR' } },
    ],
  },
  {
    jenis: 'KEBAKARAN',
    judul: 'Kebakaran',
    ikon: 'api',
    lokasi: ['Kebakaran rumah dekat Pasar Atom, api membesar', 'Rumah terbakar di dekat Pasar Turi', 'Kebakaran dekat Pasar Genteng Baru'],
    adegan: [
      TELEPON('rumah terbakar, api membesar'),
      { pada: 4000, ikon: 'truk', narasi: 'Aplikasi DPKP mengirim BERANGKAT. Batas tiba kebakaran 15 menit, dan hitungan mundurnya terlihat di panel kanan.', langkah: { langkah: 'BERANGKAT', pd: 'DPKP', petugas: 'Regu Damkar Pos Pasar Turi', kanal: 'WEBHOOK' } },
      { pada: 9500, ikon: 'pin', narasi: 'Damkar tiba di lokasi. Status berubah serentak di layar semua dinas.', langkah: { langkah: 'TIBA', pd: 'DPKP', petugas: 'Regu Damkar Pos Pasar Turi', kanal: 'WEBHOOK' } },
      { pada: 13500, ikon: 'api', narasi: 'Pemadaman berlangsung. Lencana di peta berganti menjadi ikon api.', langkah: { langkah: 'SEDOT', pd: 'DPKP', petugas: 'Regu Damkar Pos Pasar Turi', kanal: 'WEBHOOK' } },
      { pada: 18500, ikon: 'selesai', narasi: 'Api padam. Waktu tanggap dan lama pemadaman tercatat otomatis untuk laporan SPM.', langkah: { langkah: 'SURUT', pd: 'DPKP', petugas: 'Regu Damkar Pos Pasar Turi', kanal: 'WEBHOOK' } },
      { pada: 23000, ikon: 'warga', narasi: 'Dinsos mencatat bantuan untuk keluarga korban dengan satu ketukan di HP.', langkah: { langkah: 'BANTUAN', pd: 'DINSOS', petugas: 'Tim Dinsos', kanal: 'FORMULIR', catatan: 'Paket sandang dan dapur umum untuk 3 KK' } },
      { pada: 27500, ikon: 'dokumen', narasi: 'BPBD menutup kejadian. Satu nomor kejadian menyatukan catatan DPKP, Dinsos, dan BPBD.', langkah: { langkah: 'SELESAI', pd: 'BPBD', petugas: 'Operator Pusdalops', kanal: 'FORMULIR' } },
    ],
  },
  {
    jenis: 'KECELAKAAN',
    judul: 'Kecelakaan',
    ikon: 'mobil',
    lokasi: ['Kecelakaan motor di Jl Raya Darmo dekat Taman Bungkul, satu korban luka', 'Tabrakan di Jl Raya Gubeng dekat Stasiun Gubeng', 'Kecelakaan dekat Tugu Pahlawan'],
    adegan: [
      TELEPON('kecelakaan, satu korban luka'),
      { pada: 3500, ikon: 'truk', narasi: 'Ambulans BPBD berangkat. Batas berangkat kedaruratan hanya 5 menit, jadi warna penanda cepat berubah bila terlambat.', langkah: { langkah: 'BERANGKAT', pd: 'BPBD', petugas: 'Ambulans BPBD 01', kanal: 'FORMULIR', aset: 'UNIT_BPBD' } },
      { pada: 9000, ikon: 'pin', narasi: 'Ambulans tiba di lokasi.', langkah: { langkah: 'TIBA', pd: 'BPBD', petugas: 'Ambulans BPBD 01', kanal: 'FORMULIR', aset: 'UNIT_BPBD' } },
      { pada: 13000, ikon: 'medis', narasi: 'Pertolongan pertama diberikan.', langkah: { langkah: 'SEDOT', pd: 'BPBD', petugas: 'Ambulans BPBD 01', kanal: 'FORMULIR' } },
      { pada: 17500, ikon: 'selesai', narasi: 'Korban dievakuasi ke rumah sakit. Kecelakaan menyumbang 33% kejadian BPBD 2026, jadi waktu tanggapnya kini terukur.', langkah: { langkah: 'SURUT', pd: 'BPBD', petugas: 'Ambulans BPBD 01', kanal: 'FORMULIR' } },
      { pada: 22000, ikon: 'dokumen', narasi: 'Kejadian ditutup dan langsung masuk rekap bulanan.', langkah: { langkah: 'SELESAI', pd: 'BPBD', petugas: 'Operator Pusdalops', kanal: 'FORMULIR' } },
    ],
  },
];

interface StateSimulasi {
  berjalan: boolean;
  eventId: string | null;
  adegan: number; // indeks adegan terakhir yang sudah terjadi
  daftar: Adegan[];
  durasi: number;
  mulaiPada: number;
  mulai: (jenis?: JenisKejadian) => void;
  hentikan: () => void;
}

let pewaktu: number[] = [];

function pilihLokasi(daftar: string[]): { teks: string; hasil: HasilGeocode } | null {
  const aktif = new Set(useJejak.getState().kejadian.filter((k) => k.status !== 'SELESAI').map((k) => k.h3_cell));
  let cadangan: { teks: string; hasil: HasilGeocode } | null = null;
  for (const teks of daftar) {
    const a = geocode(teks);
    const hasil = a.hasil ?? (a.kandidat[0]?.entri_id ? hasilDariKandidat(a, a.kandidat[0].entri_id) : null);
    if (!hasil) continue;
    if (!aktif.has(hasil.h3_cell)) return { teks, hasil };
    cadangan ??= { teks, hasil };
  }
  return cadangan;
}

export const useSimulasi = create<StateSimulasi>()((set, get) => ({
  berjalan: false,
  eventId: null,
  adegan: -1,
  daftar: SKENARIO[0].adegan,
  durasi: 0,
  mulaiPada: 0,

  mulai: (jenis = 'GENANGAN') => {
    get().hentikan();
    const sk = SKENARIO.find((s) => s.jenis === jenis) ?? SKENARIO[0];
    const lokasi = pilihLokasi(sk.lokasi);
    if (!lokasi) {
      useToast.getState().tampilkan('Simulasi gagal: lokasi contoh tidak ditemukan di gazetteer.', 'galat');
      return;
    }
    const sekarang = Date.now();
    const eventId = useJejak.getState().terbitkanKejadian(
      { sumber: 'CC112', teks_alamat: lokasi.teks, deskripsi: 'Simulasi demo', waktu_lapor: sekarang, jenis: sk.jenis },
      lokasi.hasil,
    );
    const unit = (jenisAset: 'TRUK_DPKP' | 'UNIT_BPBD') =>
      asetTerdekat(lokasi.hasil, ASET.filter((a) => a.pd_pemilik === (jenisAset === 'TRUK_DPKP' ? 'DPKP' : 'BPBD')), ['ARMADA'], { maks: 1 })[0]?.aset;
    const durasi = sk.adegan[sk.adegan.length - 1].pada + 5000;
    set({ berjalan: true, eventId, adegan: 0, daftar: sk.adegan, durasi, mulaiPada: sekarang });

    sk.adegan.forEach((a, i) => {
      if (!a.langkah) return;
      const spek = a.langkah;
      pewaktu.push(
        window.setTimeout(() => {
          useJejak.getState().catatLangkah({
            event_id: eventId,
            langkah: spek.langkah,
            pd: spek.pd,
            waktu: isoWIB(Date.now()),
            petugas: spek.petugas,
            asset_id: spek.aset ? unit(spek.aset)?.asset_id : undefined,
            catatan: spek.catatan ?? 'Simulasi demo',
            kanal: spek.kanal,
          });
          set({ adegan: i });
        }, a.pada),
      );
    });
    pewaktu.push(window.setTimeout(() => set({ berjalan: false }), durasi));
  },

  hentikan: () => {
    pewaktu.forEach((t) => clearTimeout(t));
    pewaktu = [];
    set({ berjalan: false });
  },
}));
