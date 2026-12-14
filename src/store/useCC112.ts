// Penyimpanan kejadian yang ditangani operator CC112 dan status tiap unit OPD di lapangan.
// Disimpan di localStorage browser (demo tanpa server). Tab lain di browser yang sama (tampilan HP petugas)
// ikut berubah lewat event `storage`. Semua isi = DATA CONTOH.
//
// Tiga akar masalah tercermin di sini:
//   1. Kunci bersama: setiap kejadian punya satu event_id; nomor tiket 112 dan nomor di sistem tiap OPD
//      (unit.nomor_lokal) dipadankan ke event_id itu.
//   2. Data jadi keputusan: status per unit + waktu tiap langkah dipakai dasbor (waktu tiba, beban posko).
//   3. Mutu data: setiap tiket dinilai otomatis (lib/mutuTiket.ts).

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Skala } from '../config/kebutuhan';
import type { TiketEWS } from '../lib/ews';
import type { Penanganan } from '../lib/tiket112';
import type { KelompokJenis } from '../lib/triase';
import { awalanLokal, majukanUnit, statusGabungan, URUT_STATUS_UNIT, type StatusUnit, type UnitTugas } from '../lib/unit';
import { tanggalKunci } from '../lib/waktu';
import type { HasilGeocode, JenisKejadian } from '../types';

export const KUNCI_CC112 = 'jejak-cc112-v2';

export type StatusKejadian = StatusUnit;
export const URUT_STATUS = URUT_STATUS_UNIT;
export const KATA_STATUS: Record<StatusKejadian, string> = {
  DIKIRIM: 'Menunggu diterima',
  DITERIMA: 'Tim bersiap',
  BERANGKAT: 'Tim menuju lokasi',
  TIBA: 'Tim di lokasi',
  SELESAI: 'Selesai',
};

export interface Kejadian {
  /** No Laporan CC112: D + YYMMDD + 10 digit (lib/tiket112.ts) */
  id: string;
  /** kunci bersama lintas OPD: SBY-20261213-0001 */
  event_id: string;
  /** telepon masuk, atau awal alarm untuk tiket dari EWS */
  waktu_masuk: number;
  /** open ticket: tiket dibuat dan dikirim ke OPD; awal hitungan respon time */
  waktu_kirim: number;
  durasi_detik: number;
  /** peran = hubungan pelapor dengan kejadian, mis. "RT" atau "keluarga" */
  pelapor: { nama: string; telepon: string; peran?: string };
  /** 'Sensor EWS' = sebutan buatan tim; contoh dari CC112 baru memuat 'Telepon' */
  channel: 'Telepon' | 'Sensor EWS';
  /** alarm yang menjadi asal tiket */
  ews?: TiketEWS;
  /** petugas penerima telepon, format CC112: Nama_OPD */
  call_taker: string;
  /** isian "Kejadian" di tiket: keadaan yang diceritakan pelapor; operator boleh menulis ulang */
  uraian: string;
  alamat: string;
  /** isian "Catatan Lokasi" di tiket */
  patokan: string;
  lokasi: HasilGeocode;
  kelompok: KelompokJenis;
  jenis: JenisKejadian;
  jawaban: Record<string, string>;
  jumlah_pertanyaan: number;
  /** kalimat penelepon (telepon simulasi), untuk ditampilkan di rincian */
  ucapan?: string;
  /** tingkat dari perhitungan jawaban */
  skala_hitung: Skala;
  /** tingkat yang dipakai (operator boleh mengubah dengan alasan) */
  skala: Skala;
  alasan_skala: string[];
  alasan_ubah: string;
  nyawa: boolean;
  opsi: { id: string; judul: string; sesuai_saran: boolean; alasan_pilih: string };
  /** semua unit OPD yang dikerahkan; status kejadian = gabungan status unit */
  unit: UnitTugas[];
  alat: { posko_id: string; alat_id: string; jumlah: number }[];
  bawa: string[];
  /** perkiraan unit lapangan pertama tiba (menit sejak berangkat) */
  perkiraan_menit: number;
  jam_lalin: number;
  status: StatusKejadian;
  /** operator sudah menghapusnya dari peta; catatannya tetap ada di daftar Selesai */
  lepas_peta?: boolean;
  waktu_status: Partial<Record<StatusKejadian, number>>;
  /** laporan petugas setelah di lokasi */
  penanganan?: Penanganan;
  sumber: 'SIMULASI' | 'MANUAL' | 'CONTOH_AWAL';
  label_data: 'CONTOH';
}

export interface CatatanPanggilan {
  waktu: number;
  durasi_detik: number;
  hasil: 'DIKIRIM' | 'BUKAN_DARURAT' | 'ISENG' | 'TERPUTUS';
  kejadian_id?: string;
}

interface DataCC112 {
  kejadian: Kejadian[];
  panggilan: CatatanPanggilan[];
  sudah_isi_awal: boolean;
}

interface AksiCC112 {
  tambahKejadian: (k: Kejadian) => void;
  catatPanggilan: (c: CatatanPanggilan) => void;
  /** ubah status satu unit (HP petugas atau laporan HT ke operator) */
  ubahStatusUnit: (kejadianId: string, unitId: string, status: StatusUnit, waktu?: number) => void;
  /** tandai semua unit selesai sekaligus (laporan HT ke operator) */
  selesaikanSemua: (kejadianId: string, waktu?: number) => void;
  /** hapus kejadian SELESAI dari peta, atau tampilkan lagi; kejadian yang masih berjalan tidak tersentuh */
  aturDiPeta: (ids: string[], tampil: boolean) => void;
  simpanPenanganan: (kejadianId: string, p: Penanganan) => void;
  tandaiDibaca: (kejadianId: string, unitId: string) => void;
  tandaiSudahIsi: () => void;
  reset: () => void;
}

const awal = (): DataCC112 => ({ kejadian: [], panggilan: [], sudah_isi_awal: false });

/** Kejadian yang baru selesai tetap tampil di peta selama ini, kecuali operator menghapusnya lebih dulu. */
const SELESAI_TAMPIL_MS = 15 * 60_000;
export const tampilDiPeta = (k: Kejadian, sekarang: number) =>
  k.status !== 'SELESAI' || (k.lepas_peta === undefined ? sekarang - (k.waktu_status.SELESAI ?? 0) < SELESAI_TAMPIL_MS : !k.lepas_peta);

/** Hitung ulang status gabungan dan waktu tiap langkah kejadian dari unit-unitnya. */
export function rapikanKejadian(k: Kejadian): Kejadian {
  const status = statusGabungan(k.unit);
  const ws = { ...k.waktu_status };
  const lap = k.unit.filter((u) => u.jenis === 'LAPANGAN');
  const pertama = (s: StatusUnit, daftar: UnitTugas[]) => {
    const t = daftar.map((u) => u.waktu_status[s]).filter((x): x is number => x !== undefined);
    return t.length ? Math.min(...t) : undefined;
  };
  ws.DIKIRIM ??= k.waktu_kirim;
  ws.DITERIMA = pertama('DITERIMA', k.unit) ?? ws.DITERIMA;
  ws.BERANGKAT = pertama('BERANGKAT', lap) ?? ws.BERANGKAT;
  ws.TIBA = pertama('TIBA', lap) ?? ws.TIBA;
  if (status === 'SELESAI') ws.SELESAI = Math.max(...k.unit.map((u) => u.waktu_status.SELESAI ?? 0));
  else delete ws.SELESAI;
  return { ...k, status, waktu_status: ws };
}

/** Nomor urut berikutnya untuk awalan nomor lokal OPD pada hari itu. */
function nomorLokalBerikut(semua: Kejadian[], awalan: string, waktu: number): string {
  const tgl = tanggalKunci(waktu).slice(4); // MMDD
  const kepala = `${awalan}/${tgl}/`;
  let maks = 0;
  for (const k of semua)
    for (const u of k.unit) {
      if (!u.nomor_lokal?.startsWith(kepala)) continue;
      maks = Math.max(maks, Number.parseInt(u.nomor_lokal.slice(kepala.length), 10) || 0);
    }
  return kepala + String(maks + 1).padStart(3, '0');
}

export const useCC112 = create<DataCC112 & AksiCC112>()(
  persist(
    (set, get) => ({
      ...awal(),
      tambahKejadian: (k) => set({ kejadian: [rapikanKejadian(k), ...get().kejadian].slice(0, 300) }),
      catatPanggilan: (c) => set({ panggilan: [c, ...get().panggilan].slice(0, 1000) }),
      ubahStatusUnit: (kejadianId, unitId, status, waktu = Date.now()) => {
        const semua = get().kejadian;
        set({
          kejadian: semua.map((k) => {
            if (k.id !== kejadianId) return k;
            const unit = k.unit.map((u) => (u.id === unitId ? majukanUnit(u, status, waktu, () => nomorLokalBerikut(semua, awalanLokal(u), waktu)) : u));
            return rapikanKejadian({ ...k, unit });
          }),
        });
      },
      selesaikanSemua: (kejadianId, waktu = Date.now()) => {
        for (const u of get().kejadian.find((k) => k.id === kejadianId)?.unit ?? []) get().ubahStatusUnit(kejadianId, u.id, 'SELESAI', waktu);
      },
      aturDiPeta: (ids, tampil) =>
        set({ kejadian: get().kejadian.map((k) => (ids.includes(k.id) && k.status === 'SELESAI' ? { ...k, lepas_peta: !tampil } : k)) }),
      simpanPenanganan: (kejadianId, penanganan) => set({ kejadian: get().kejadian.map((k) => (k.id === kejadianId ? { ...k, penanganan } : k)) }),
      tandaiDibaca: (kejadianId, unitId) =>
        set({
          kejadian: get().kejadian.map((k) =>
            k.id === kejadianId && k.unit.some((u) => u.id === unitId && !u.dibaca) ? { ...k, unit: k.unit.map((u) => (u.id === unitId ? { ...u, dibaca: Date.now() } : u)) } : k,
          ),
        }),
      tandaiSudahIsi: () => set({ sudah_isi_awal: true }),
      reset: () => set(awal()),
    }),
    {
      name: KUNCI_CC112,
      version: 3,
      storage: createJSONStorage(() => localStorage),
      // versi 2 belum punya isian open ticket: tiket lama dilengkapi, nomornya tidak diubah
      migrate: (s) => {
        const d = s as DataCC112;
        return { ...d, kejadian: d.kejadian.map((k) => ({ ...k, channel: k.channel ?? 'Telepon', call_taker: k.call_taker ?? '', uraian: k.uraian ?? k.ucapan ?? '' })) } as DataCC112 & AksiCC112;
      },
    },
  ),
);

export function aktifkanSinkronCC112() {
  if (typeof window === 'undefined') return;
  // data versi lama (bentuk berbeda) dibuang agar demo tidak rusak
  try {
    localStorage.removeItem('jejak-cc112-v1');
  } catch {
    /* abaikan */
  }
  window.addEventListener('storage', (e) => {
    if (e.key === KUNCI_CC112) void useCC112.persist.rehydrate();
  });
}

/** Personel dan alat posko yang sedang dipakai unit yang belum selesai (untuk menghitung yang masih siap). */
export function hitungSibuk(kejadian: Kejadian[]) {
  const personel = new Map<string, number>();
  const alat = new Map<string, Map<string, number>>();
  for (const k of kejadian) {
    if (k.status === 'SELESAI') continue;
    const posko = new Set<string>();
    for (const u of k.unit) {
      if (!u.posko_id || u.status === 'SELESAI') continue;
      posko.add(u.posko_id);
      personel.set(u.posko_id, (personel.get(u.posko_id) ?? 0) + (u.personel ?? 0));
    }
    for (const a of k.alat) {
      if (!posko.has(a.posko_id)) continue;
      const m = alat.get(a.posko_id) ?? new Map<string, number>();
      m.set(a.alat_id, (m.get(a.alat_id) ?? 0) + a.jumlah);
      alat.set(a.posko_id, m);
    }
  }
  return { personel, alat };
}

/** Sisa menit sampai perkiraan tiba satu unit (negatif = lewat perkiraan). Null bila belum berangkat atau sudah tiba. */
export function sisaMenitUnit(u: UnitTugas, sekarang: number): number | null {
  if (u.status !== 'BERANGKAT' || u.jenis !== 'LAPANGAN' || u.menit === undefined) return null;
  const t0 = u.waktu_status.BERANGKAT ?? sekarang;
  return u.menit - (sekarang - t0) / 60000;
}

/** Sisa menit unit lapangan tercepat yang sedang menuju lokasi. */
export function sisaMenitTiba(k: Kejadian, sekarang: number): number | null {
  const s = k.unit.map((u) => sisaMenitUnit(u, sekarang)).filter((x): x is number => x !== null);
  return s.length ? Math.min(...s) : null;
}

/** Menit dari tiket dikirim sampai unit lapangan pertama tiba. */
export const menitTiba = (k: Kejadian) => (k.waktu_status.TIBA ? (k.waktu_status.TIBA - k.waktu_kirim) / 60000 : null);
