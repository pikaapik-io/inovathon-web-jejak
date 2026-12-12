// Rekomendasi pengerahan unit: siapa berangkat, lewat mana, berapa lama, bawa apa.
// Langkah:
//   1. Tentukan kebutuhan per jenis kejadian (data.ts: kebutuhanUnit).
//   2. Untuk tiap kebutuhan, ambil unit yang statusnya SIAP / SIAGA (yang sedang bertugas tidak dihitung).
//   3. Saring 4 unit terdekat (garis lurus), lalu hitung rute + waktu tempuh dengan lalu lintas.
//   4. Urutkan menurut skor = waktu tempuh + penalti (unit siaga ditarik, personel kurang).
//   5. Satu unit hanya dipakai untuk satu kebutuhan.

import { jarakM, type Titik } from '../lib/geo';
import type { JenisKejadian } from '../types';
import { INFO_UNIT, UNIT, kebutuhanUnit, type Peran, type Unit } from './data';
import { cariRute, type HasilRute } from './rute';
import { posisiSekarang, statusUnit, tugasAktif, type StatusUnit, type Tugas } from './useKomando';

export interface Kandidat {
  unit: Unit;
  status: StatusUnit;
  dari: Titik;
  rute: HasilRute;
  skor: number;
  alasan: string[];
}

export interface HasilPeran {
  peran: Peran;
  /** Unit yang sudah dikerahkan ke kejadian ini untuk kebutuhan ini. */
  sudah: { unit: Unit; tugas: Tugas }[];
  terpilih: Kandidat[];
  alternatif: Kandidat[];
  /** Jumlah unit sejenis yang sedang sibuk / perawatan. */
  sibuk: number;
}

export interface Konteks {
  tugas: Tugas[];
  perawatan: string[];
  sekarang: number;
  percepat: number;
}

const PENALTI_SIAGA_DETIK = 120;

export async function rekomendasikan(
  tujuan: Titik & { jenis: JenisKejadian; event_id: string },
  tinggiCm: number,
  ktx: Konteks,
  hindari: Titik[],
  sinyal?: AbortSignal,
): Promise<HasilPeran[]> {
  const kebutuhan = kebutuhanUnit(tujuan.jenis, tinggiCm);
  const dipakai = new Set<string>();
  const hasil: HasilPeran[] = [];

  // Unit yang sudah menuju / di lokasi kejadian ini
  const sudahDiKejadian = UNIT.map((u) => ({ unit: u, tugas: tugasAktif(u.id, ktx.tugas) }))
    .filter((x): x is { unit: Unit; tugas: Tugas } => !!x.tugas && x.tugas.event_id === tujuan.event_id && x.tugas.status !== 'KEMBALI');

  for (const peran of kebutuhan) {
    const sudah = sudahDiKejadian.filter((x) => peran.jenis.includes(x.unit.jenis) && !dipakai.has(x.unit.id)).slice(0, peran.jumlah);
    sudah.forEach((x) => dipakai.add(x.unit.id));
    const kurang = peran.jumlah - sudah.length;

    const sejenis = UNIT.filter((u) => peran.jenis.includes(u.jenis));
    const pool = sejenis
      .map((u) => ({ u, s: statusUnit(u, ktx.tugas, ktx.perawatan) }))
      .filter((x) => (x.s === 'SIAP' || x.s === 'SIAGA') && !dipakai.has(x.u.id));
    const sibuk = sejenis.length - pool.length - sudah.length;

    const dekat = pool
      .map((x) => ({ ...x, dari: posisiSekarang(x.u, ktx.tugas, ktx.sekarang, ktx.percepat) }))
      .sort((a, b) => jarakM(a.dari, tujuan) - jarakM(b.dari, tujuan))
      .slice(0, Math.max(4, kurang + 2));

    const kandidat: Kandidat[] = await Promise.all(
      dekat.map(async ({ u, s, dari }) => {
        const rute = await cariRute(dari, tujuan, INFO_UNIT[u.jenis].moda, hindari, sinyal);
        const alasan: string[] = [];
        let skor = rute.detik;
        if (s === 'SIAGA') {
          skor += PENALTI_SIAGA_DETIK;
          alasan.push('sedang siaga di titik rawan (ditarik)');
        }
        if (rute.tundaMacet > 60) alasan.push(`macet +${Math.round(rute.tundaMacet / 60)} mnt`);
        if (rute.hindari) alasan.push(`rute menghindari ${rute.hindari} titik genangan`);
        return { unit: u, status: s, dari, rute, skor, alasan };
      }),
    );
    kandidat.sort((a, b) => a.skor - b.skor);
    const terpilih = kurang > 0 ? kandidat.slice(0, kurang) : [];
    terpilih.forEach((k) => dipakai.add(k.unit.id));
    hasil.push({ peran, sudah, terpilih, alternatif: kandidat.filter((k) => !terpilih.includes(k)).slice(0, 3), sibuk });
  }
  return hasil;
}
