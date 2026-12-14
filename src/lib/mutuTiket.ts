// Gerbang Mutu untuk tiket CC112 (akar masalah 3: mutu data rendah).
// Setiap tiket dinilai otomatis dengan 5 dimensi yang sama dengan penilaian dataset JEJAK:
//   Kelengkapan, Ketepatan lokasi, Ketepatan waktu, Konsistensi, Keunikan.
// Bobot dan ambang = ASUMSI tim, perlu disetel bersama BPBD dan Diskominfo.

import { WILAYAH } from '../data';
import type { Kejadian } from '../store/useCC112';
import { tibaPertama } from './unit';

export type DimensiMutu = 'LENGKAP' | 'LOKASI' | 'WAKTU' | 'KONSISTEN' | 'UNIK';
export const URUT_DIMENSI: DimensiMutu[] = ['LENGKAP', 'LOKASI', 'WAKTU', 'KONSISTEN', 'UNIK'];
export const DIMENSI: Record<DimensiMutu, { nama: string; bobot: number; ket: string }> = {
  LENGKAP: { nama: 'Kelengkapan', bobot: 25, ket: 'Data pelapor, alamat, jawaban pertanyaan, dan tugas tiap OPD terisi' },
  LOKASI: { nama: 'Ketepatan lokasi', bobot: 25, ket: 'Titik tepat (jalan/gedung/klik peta) dan kode kelurahan Kemendagri sah' },
  WAKTU: { nama: 'Ketepatan waktu', bobot: 20, ket: 'Tiket cepat dikirim dan status unit diperbarui tepat waktu' },
  KONSISTEN: { nama: 'Konsistensi', bobot: 15, ket: 'Urutan status masuk akal; perubahan tingkat/pilihan disertai alasan' },
  UNIK: { nama: 'Keunikan', bobot: 15, ket: 'Tidak ada laporan ganda untuk kejadian yang sama' },
};

export const PARAMS_MUTU = {
  /** tiket sebaiknya terkirim dalam (detik) sejak telepon diangkat */
  KIRIM_DETIK: 180,
  /** unit belum menerima tiket setelah (menit) dianggap terlambat */
  TERIMA_MENIT: 5,
  /** status "menuju lokasi" yang belum jadi "tiba" setelah perkiraan + (menit) */
  TIBA_LEWAT_MENIT: 15,
  /** laporan ganda: jenis sama, jarak (m) dan selisih waktu (menit) */
  GANDA_M: 300,
  GANDA_MENIT: 90,
  LABEL: 'ASUMSI' as const,
};

export interface TemuanMutu {
  dimensi: DimensiMutu;
  pesan: string;
  /** poin yang dikurangi dari dimensi (0..1 dari bobot dimensi) */
  kurang: number;
}

export interface MutuTiket {
  skor: number;
  dimensi: Record<DimensiMutu, number>;
  temuan: TemuanMutu[];
  /** id tiket lain yang mungkin laporan ganda */
  ganda: string[];
}

const kodeSah = new Set(WILAYAH.kelurahan.map((k) => k.kode));
const jarakM = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) =>
  Math.hypot((a.lat - b.lat) * 110_574, (a.lng - b.lng) * 111_320 * Math.cos((a.lat * Math.PI) / 180));

export const kataSkor = (s: number) => (s >= 85 ? 'Baik' : s >= 70 ? 'Cukup' : 'Perlu diperbaiki');
export const warnaSkor = (s: number) => (s >= 85 ? '#16A34A' : s >= 70 ? '#D97706' : '#DC2626');

export function nilaiMutuTiket(k: Kejadian, semua: Kejadian[], sekarang: number): MutuTiket {
  const temuan: TemuanMutu[] = [];
  const t = (dimensi: DimensiMutu, kurang: number, pesan: string) => temuan.push({ dimensi, kurang, pesan });

  // ---- Kelengkapan
  if (!k.pelapor.nama || /tanpa nama/i.test(k.pelapor.nama)) t('LENGKAP', 0.2, 'Nama pelapor kosong');
  // tiket dari alat EWS memang tidak punya nomor pelapor
  if (!k.ews && (!k.pelapor.telepon || k.pelapor.telepon === '-')) t('LENGKAP', 0.25, 'Nomor telepon pelapor kosong (tidak bisa dihubungi balik)');
  if (!k.alamat.trim()) t('LENGKAP', 0.2, 'Alamat kejadian kosong');
  if (!k.patokan.trim() && k.lokasi.jenis_cocok !== 'LANDMARK') t('LENGKAP', 0.1, 'Tanpa patokan lokasi');
  const terjawab = Object.keys(k.jawaban).length;
  if (k.jumlah_pertanyaan && terjawab < k.jumlah_pertanyaan) t('LENGKAP', 0.25 * (1 - terjawab / k.jumlah_pertanyaan), `${k.jumlah_pertanyaan - terjawab} pertanyaan tingkat bahaya dilewati`);

  // ---- Ketepatan lokasi
  if (!kodeSah.has(k.lokasi.kelurahan_code)) t('LOKASI', 0.6, `Kode kelurahan ${k.lokasi.kelurahan_code} tidak ada di daftar Kemendagri`);
  if (k.lokasi.jenis_cocok === 'KELURAHAN') t('LOKASI', 0.5, 'Lokasi hanya sampai kelurahan (titik tengah kelurahan, bukan titik kejadian)');
  else if (k.lokasi.keyakinan < 0.6) t('LOKASI', 0.3, `Keyakinan lokasi rendah (${Math.round(k.lokasi.keyakinan * 100)}%)`);

  // ---- Ketepatan waktu
  if (k.durasi_detik > PARAMS_MUTU.KIRIM_DETIK) t('WAKTU', 0.25, `Tiket baru terkirim ${Math.round(k.durasi_detik / 60)} menit setelah ${k.ews ? 'alarm EWS mulai' : 'telepon diangkat'}`);
  for (const u of k.unit) {
    if (u.opd === 'MITRA') continue;
    if (u.status === 'DIKIRIM' && sekarang - k.waktu_kirim > PARAMS_MUTU.TERIMA_MENIT * 60_000) t('WAKTU', 0.2, `${u.nama} belum menerima tiket > ${PARAMS_MUTU.TERIMA_MENIT} menit`);
    if (u.status === 'BERANGKAT' && u.jenis === 'LAPANGAN' && u.menit !== undefined && u.waktu_status.BERANGKAT && sekarang - u.waktu_status.BERANGKAT > (u.menit + PARAMS_MUTU.TIBA_LEWAT_MENIT) * 60_000)
      t('WAKTU', 0.25, `${u.nama} belum melapor tiba, lewat ${PARAMS_MUTU.TIBA_LEWAT_MENIT} menit dari perkiraan`);
  }

  // ---- Konsistensi
  if (k.skala !== k.skala_hitung && k.alasan_ubah.trim().length < 4) t('KONSISTEN', 0.4, 'Tingkat bahaya diubah tanpa alasan');
  if (!k.opsi.sesuai_saran && k.opsi.alasan_pilih.trim().length < 4) t('KONSISTEN', 0.3, 'Memilih selain saran sistem tanpa alasan');
  for (const u of k.unit) {
    if (u.jenis === 'LAPANGAN' && u.status === 'SELESAI' && !u.waktu_status.TIBA) t('KONSISTEN', 0.3, `${u.nama} selesai tanpa catatan tiba`);
    const w = u.waktu_status;
    if (w.TIBA && w.BERANGKAT && w.TIBA < w.BERANGKAT) t('KONSISTEN', 0.4, `${u.nama}: waktu tiba lebih awal dari berangkat`);
  }
  const pertama = tibaPertama(k.unit);
  if (pertama && pertama.menit !== undefined && k.waktu_status.TIBA && k.waktu_status.BERANGKAT) {
    const nyata = (k.waktu_status.TIBA - k.waktu_status.BERANGKAT) / 60000;
    if (nyata < pertama.menit * 0.25 && pertama.menit > 4) t('KONSISTEN', 0.2, `Tiba ${nyata.toFixed(1)} menit, jauh lebih cepat dari perkiraan ${Math.round(pertama.menit)} menit (status mungkin ditekan terlambat/terlalu awal)`);
  }

  // ---- Keunikan
  const ganda = semua
    .filter(
      (x) =>
        x.id !== k.id &&
        x.kelompok === k.kelompok &&
        Math.abs(x.waktu_kirim - k.waktu_kirim) < PARAMS_MUTU.GANDA_MENIT * 60_000 &&
        jarakM(x.lokasi, k.lokasi) < PARAMS_MUTU.GANDA_M,
    )
    .map((x) => x.id);
  if (ganda.length) t('UNIK', 0.7, `Kemungkinan laporan ganda dengan ${ganda.join(', ')} (jenis sama, < ${PARAMS_MUTU.GANDA_M} m)`);

  const dimensi = {} as Record<DimensiMutu, number>;
  for (const d of URUT_DIMENSI) dimensi[d] = Math.max(0, 1 - temuan.filter((x) => x.dimensi === d).reduce((a, x) => a + x.kurang, 0));
  const skor = Math.round(URUT_DIMENSI.reduce((a, d) => a + dimensi[d] * DIMENSI[d].bobot, 0));
  return { skor, dimensi, temuan, ganda };
}
