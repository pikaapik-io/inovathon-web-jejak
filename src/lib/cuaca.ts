// Prakiraan cuaca untuk peringatan dini prabencana.
//   BMKG langsung: API publik prakiraan cuaca BMKG per kelurahan (kode wilayah adm4 = kode Kemendagri di
//   wilayah.json), 3 hari ke depan per 3 jam. Satu kelurahan wakil per kecamatan (31 permintaan) supaya
//   ramah batas akses BMKG (60 permintaan/menit/IP). Sumber wajib dicantumkan: BMKG.
//   Skenario: hujan buatan (DATA CONTOH) untuk latihan/peragaan saat cuaca sedang cerah.

import { WILAYAH } from '../data';

export interface SlotCuaca {
  waktu: number; // ms (UTC)
  tp: number; // curah hujan mm per 3 jam
  kode: number; // kode cuaca BMKG
  ket: string; // "Hujan Ringan"
  ws: number; // kecepatan angin km/jam
  wd: string; // arah angin
  hu: number; // kelembapan %
  t: number; // suhu °C
}

export type SumberCuaca = 'BMKG' | 'SKENARIO';
export interface PrakiraanKota {
  sumber: SumberCuaca;
  diambil: number;
  /** per kode kecamatan (35.78.xx) */
  perKecamatan: Map<string, SlotCuaca[]>;
  /** waktu slot bersama (ms), urut */
  waktu: number[];
  catatan: string[];
}

export const URL_BMKG = (adm4: string) => `https://www.bmkg.go.id/publik/cuaca/${adm4}`;
export const ATRIBUSI_BMKG = 'Sumber: BMKG (Badan Meteorologi, Klimatologi, dan Geofisika), prakiraan cuaca per kelurahan';

/** Kelurahan wakil tiap kecamatan (kelurahan pertama menurut kode). */
export const WAKIL_KECAMATAN: { kecamatan: string; nama: string; adm4: string }[] = WILAYAH.kecamatan.map((k) => {
  const kel = WILAYAH.kelurahan.filter((x) => x.kecamatan_kode === k.kode).sort((a, b) => a.kode.localeCompare(b.kode))[0];
  return { kecamatan: k.kode, nama: k.nama, adm4: kel.kode };
});

interface ResponBMKG {
  data?: { cuaca?: { datetime: string; tp: number; weather: number; weather_desc: string; ws: number; wd: string; hu: number; t: number }[][] }[];
}

const KUNCI_CACHE = 'jejak-bmkg-';
const UMUR_CACHE_MS = 60 * 60_000;

async function ambilSatu(adm4: string, sinyal?: AbortSignal): Promise<SlotCuaca[]> {
  const ck = KUNCI_CACHE + adm4;
  try {
    const c = sessionStorage.getItem(ck);
    if (c) {
      const { t, slot } = JSON.parse(c) as { t: number; slot: SlotCuaca[] };
      if (Date.now() - t < UMUR_CACHE_MS) return slot;
    }
  } catch {
    /* cache rusak: abaikan */
  }
  const r = await fetch(URL_BMKG(adm4), { signal: sinyal });
  if (!r.ok) throw new Error(`BMKG ${r.status}`);
  const j = (await r.json()) as ResponBMKG;
  const slot: SlotCuaca[] = (j.data?.[0]?.cuaca ?? []).flat().map((c) => ({
    waktu: Date.parse(c.datetime),
    tp: Number(c.tp) || 0,
    kode: Number(c.weather) || 0,
    ket: c.weather_desc ?? '',
    ws: Number(c.ws) || 0,
    wd: c.wd ?? '',
    hu: Number(c.hu) || 0,
    t: Number(c.t) || 0,
  }));
  try {
    sessionStorage.setItem(ck, JSON.stringify({ t: Date.now(), slot }));
  } catch {
    /* penyimpanan penuh: abaikan */
  }
  return slot;
}

/** Ambil prakiraan BMKG untuk 31 kecamatan (4 permintaan bersamaan). */
export async function muatBMKG(onKemajuan?: (selesai: number, total: number) => void, sinyal?: AbortSignal): Promise<PrakiraanKota> {
  const per = new Map<string, SlotCuaca[]>();
  const gagal: string[] = [];
  let selesai = 0;
  const antre = [...WAKIL_KECAMATAN];
  async function pekerja() {
    for (;;) {
      const w = antre.shift();
      if (!w) return;
      try {
        per.set(w.kecamatan, await ambilSatu(w.adm4, sinyal));
      } catch {
        gagal.push(w.nama);
      }
      onKemajuan?.(++selesai, WAKIL_KECAMATAN.length);
    }
  }
  await Promise.all([pekerja(), pekerja(), pekerja(), pekerja()]);
  if (per.size === 0) throw new Error('Prakiraan BMKG tidak dapat diambil');
  // kecamatan yang gagal memakai kecamatan terdekat dalam urutan kode (cukup untuk tampilan kota)
  const ada = [...per.entries()];
  for (const w of WAKIL_KECAMATAN) if (!per.has(w.kecamatan)) per.set(w.kecamatan, ada[0][1]);
  const waktu = [...new Set(ada.flatMap(([, s]) => s.map((x) => x.waktu)))].sort((a, b) => a - b);
  return {
    sumber: 'BMKG',
    diambil: Date.now(),
    perKecamatan: per,
    waktu,
    catatan: gagal.length ? [`${gagal.length} kecamatan gagal diambil (${gagal.join(', ')}), diisi kecamatan lain.`] : [],
  };
}

// ------------------------------------------------------------------ skenario latihan (DATA CONTOH)
export type JenisSkenario = 'HUJAN_SEDANG' | 'HUJAN_LEBAT' | 'HUJAN_EKSTREM' | 'ANGIN_KENCANG';
export const SKENARIO_CUACA: Record<JenisSkenario, { label: string; ket: string; puncak_mm: number; angin: number }> = {
  HUJAN_SEDANG: { label: 'Hujan sedang', ket: '±20 mm per 3 jam di pusat sel hujan', puncak_mm: 20, angin: 18 },
  HUJAN_LEBAT: { label: 'Hujan lebat', ket: '±45 mm per 3 jam, sel hujan bergerak dari barat daya', puncak_mm: 45, angin: 28 },
  HUJAN_EKSTREM: { label: 'Hujan sangat lebat + angin', ket: '±75 mm per 3 jam, angin 45 km/jam', puncak_mm: 75, angin: 45 },
  ANGIN_KENCANG: { label: 'Angin kencang', ket: 'hujan ringan, angin 50 km/jam (potensi pohon tumbang)', puncak_mm: 8, angin: 50 },
};

/** Titik pusat kecamatan (rata-rata titik kelurahan gazetteer) dipakai untuk menggeser sel hujan. */
function pusatKecamatan(kodeKec: string, pusatKel: Map<string, { lat: number; lng: number }>): { lat: number; lng: number } {
  const kel = WILAYAH.kelurahan.filter((k) => k.kecamatan_kode === kodeKec).map((k) => pusatKel.get(k.kode)).filter(Boolean) as { lat: number; lng: number }[];
  if (!kel.length) return { lat: -7.27, lng: 112.73 };
  return { lat: kel.reduce((a, b) => a + b.lat, 0) / kel.length, lng: kel.reduce((a, b) => a + b.lng, 0) / kel.length };
}

/**
 * Hujan buatan: satu sel hujan bergerak dari barat daya ke timur laut kota, puncak ±9 jam dari sekarang.
 * Deterministik untuk jenis skenario yang sama (mudah diulang saat latihan).
 */
export function buatSkenario(jenis: JenisSkenario, mulai: number, pusatKel: Map<string, { lat: number; lng: number }>): PrakiraanKota {
  const s = SKENARIO_CUACA[jenis];
  const awal = Math.floor(mulai / (3 * 3600_000)) * 3 * 3600_000;
  const waktu = Array.from({ length: 24 }, (_, i) => awal + i * 3 * 3600_000);
  const per = new Map<string, SlotCuaca[]>();
  const iPuncak = 3;
  for (const w of WAKIL_KECAMATAN) {
    const p = pusatKecamatan(w.kecamatan, pusatKel);
    const slot: SlotCuaca[] = waktu.map((t, i) => {
      // posisi sel hujan: bergerak 0.03° per 3 jam ke timur laut, berpusat di kota saat puncak
      const g = (i - iPuncak) * 0.03;
      const pusatLat = -7.3 + g * 0.6;
      const pusatLng = 112.68 + g;
      const d = Math.hypot(p.lat - pusatLat, (p.lng - pusatLng) * 0.9);
      const ruang = Math.exp(-(d * d) / (2 * 0.045 * 0.045));
      const waktuFaktor = Math.exp(-((i - iPuncak) ** 2) / (2 * 1.6 ** 2));
      const tp = Math.round(s.puncak_mm * Math.max(ruang * waktuFaktor, 0.06 * waktuFaktor) * 10) / 10;
      const ws = Math.round(8 + (s.angin - 8) * Math.max(waktuFaktor * (0.6 + 0.4 * ruang), 0));
      const kode = tp >= 30 ? 97 : tp >= 10 ? 63 : tp >= 3 ? 61 : tp > 0 ? 60 : 3;
      const ket = kode === 97 ? 'Hujan Petir' : kode === 63 ? 'Hujan Lebat' : kode === 61 ? 'Hujan Sedang' : kode === 60 ? 'Hujan Ringan' : 'Berawan';
      return { waktu: t, tp, kode, ket, ws, wd: 'SW', hu: 80 + Math.round(15 * waktuFaktor), t: 30 - Math.round(4 * waktuFaktor) };
    });
    per.set(w.kecamatan, slot);
  }
  return { sumber: 'SKENARIO', diambil: Date.now(), perKecamatan: per, waktu, catatan: [`Skenario latihan: ${s.label} (${s.ket}). DATA CONTOH, bukan prakiraan.`] };
}

/** Kode cuaca BMKG yang menandakan badai petir. */
export const KODE_PETIR = new Set([95, 97]);
