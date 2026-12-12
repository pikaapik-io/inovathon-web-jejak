// Rute dan waktu tempuh unit → lokasi kejadian.
// Urutan sumber: 1) TomTom Routing (lalu lintas langsung, bisa menghindari titik genangan lain),
//                2) OSRM publik (jarak jalan, tanpa lalu lintas) × faktor macet per jam,
//                3) perkiraan garis lurus × faktor jalan × faktor macet.
// Hasil disimpan sementara (cache) agar kuota API hemat.

import { jarakM, type Titik } from '../lib/geo';

export const TOMTOM_KEY = (import.meta.env.VITE_TOMTOM_KEY ?? '').trim();

export type SumberRute = 'TOMTOM' | 'OSRM' | 'PERKIRAAN';

export interface HasilRute {
  /** Waktu tempuh dengan lalu lintas saat ini (detik). */
  detik: number;
  /** Waktu tempuh bila jalan lengang (detik). */
  detikLengang: number;
  /** Tambahan waktu karena macet (detik). */
  tundaMacet: number;
  meter: number;
  /** Garis rute [lng, lat]. */
  garis: [number, number][];
  sumber: SumberRute;
  /** Jumlah titik genangan aktif yang dihindari. */
  hindari: number;
}

export type Moda = 'car' | 'motorcycle' | 'truck';

/** Faktor kemacetan Surabaya per jam (ASUMSI; 1 = lengang). Dipakai bila tidak ada data lalu lintas langsung. */
export const FAKTOR_MACET_JAM = [1, 1, 1, 1, 1, 1.05, 1.35, 1.6, 1.5, 1.3, 1.2, 1.2, 1.25, 1.2, 1.2, 1.3, 1.55, 1.7, 1.6, 1.4, 1.25, 1.15, 1.05, 1];
export const KECEPATAN_KMJ: Record<Moda, number> = { motorcycle: 34, car: 28, truck: 24 };
/** Kendaraan darurat (sirene) hanya terkena sebagian kemacetan (ASUMSI). */
export const PORSI_MACET_DARURAT: Record<Moda, number> = { motorcycle: 0.35, car: 0.6, truck: 0.7 };
const FAKTOR_JALAN = 1.35;

const jamWIB = (t = Date.now()) => new Date(t + 7 * 3600_000).getUTCHours();

function perkiraan(a: Titik, b: Titik, moda: Moda): HasilRute {
  const meter = jarakM(a, b) * FAKTOR_JALAN;
  const lengang = meter / ((KECEPATAN_KMJ[moda] * 1000) / 3600);
  const f = FAKTOR_MACET_JAM[jamWIB()];
  const tunda = lengang * (f - 1) * PORSI_MACET_DARURAT[moda];
  return { detik: lengang + tunda, detikLengang: lengang, tundaMacet: tunda, meter, garis: [[a.lng, a.lat], [b.lng, b.lat]], sumber: 'PERKIRAAN', hindari: 0 };
}

async function tomtom(a: Titik, b: Titik, moda: Moda, hindari: Titik[], sinyal?: AbortSignal): Promise<HasilRute> {
  const url =
    `https://api.tomtom.com/routing/1/calculateRoute/${a.lat},${a.lng}:${b.lat},${b.lng}/json` +
    `?key=${TOMTOM_KEY}&traffic=true&travelMode=${moda}&routeType=fastest&computeTravelTimeFor=all&routeRepresentation=polyline`;
  // kotak ±150 m di sekitar genangan lain (jangan lewat jalan yang sedang tergenang)
  const d = 0.00135;
  const body = hindari.length
    ? JSON.stringify({
        avoidAreas: {
          rectangles: hindari.slice(0, 10).map((h) => ({
            southWestCorner: { latitude: h.lat - d, longitude: h.lng - d },
            northEastCorner: { latitude: h.lat + d, longitude: h.lng + d },
          })),
        },
      })
    : undefined;
  const res = await fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body,
    signal: sinyal,
  });
  if (!res.ok) throw new Error(`TomTom ${res.status}`);
  const j = await res.json();
  const r = j.routes?.[0];
  if (!r) throw new Error('TomTom: tidak ada rute');
  const s = r.summary;
  const garis: [number, number][] = r.legs.flatMap((l: { points: { latitude: number; longitude: number }[] }) =>
    l.points.map((p) => [p.longitude, p.latitude] as [number, number]),
  );
  const tundaLalin = s.trafficDelayInSeconds ?? Math.max(0, s.travelTimeInSeconds - (s.noTrafficTravelTimeInSeconds ?? s.travelTimeInSeconds));
  const lengang = s.noTrafficTravelTimeInSeconds ?? s.travelTimeInSeconds - tundaLalin;
  // TomTom memberi waktu untuk kendaraan biasa; kendaraan darurat hanya terkena sebagian macet.
  const tunda = tundaLalin * PORSI_MACET_DARURAT[moda];
  return { detik: lengang + tunda, detikLengang: lengang, tundaMacet: tunda, meter: s.lengthInMeters, garis, sumber: 'TOMTOM', hindari: hindari.length };
}

async function osrm(a: Titik, b: Titik, moda: Moda, sinyal?: AbortSignal): Promise<HasilRute> {
  const url = `https://router.project-osrm.org/route/v1/driving/${a.lng},${a.lat};${b.lng},${b.lat}?overview=full&geometries=geojson`;
  const res = await fetch(url, { signal: sinyal });
  if (!res.ok) throw new Error(`OSRM ${res.status}`);
  const j = await res.json();
  const r = j.routes?.[0];
  if (!r) throw new Error('OSRM: tidak ada rute');
  const lengang = (r.distance / ((KECEPATAN_KMJ[moda] * 1000) / 3600)) * 0.9;
  const tunda = lengang * (FAKTOR_MACET_JAM[jamWIB()] - 1) * PORSI_MACET_DARURAT[moda];
  return { detik: lengang + tunda, detikLengang: lengang, tundaMacet: tunda, meter: r.distance, garis: r.geometry.coordinates, sumber: 'OSRM', hindari: 0 };
}

const cache = new Map<string, { t: number; h: HasilRute }>();
const UMUR_CACHE_MS = 4 * 60_000;
let tomtomGagal = 0;
let osrmGagal = 0;

/** Rute terbaik yang tersedia. Tidak pernah gagal: paling buruk kembali ke perkiraan garis lurus. */
export async function cariRute(a: Titik, b: Titik, moda: Moda, hindari: Titik[] = [], sinyal?: AbortSignal): Promise<HasilRute> {
  const kunci = [a.lat.toFixed(4), a.lng.toFixed(4), b.lat.toFixed(4), b.lng.toFixed(4), moda, hindari.map((h) => `${h.lat.toFixed(3)},${h.lng.toFixed(3)}`).join('|')].join(':');
  const ada = cache.get(kunci);
  if (ada && Date.now() - ada.t < UMUR_CACHE_MS) return ada.h;
  let h: HasilRute | null = null;
  if (TOMTOM_KEY && tomtomGagal < 3) {
    try {
      h = await tomtom(a, b, moda, hindari, sinyal);
      tomtomGagal = 0;
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e;
      tomtomGagal++;
    }
  }
  if (!h && osrmGagal < 3) {
    try {
      h = await osrm(a, b, moda, sinyal);
      osrmGagal = 0;
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e;
      osrmGagal++;
    }
  }
  h ??= perkiraan(a, b, moda);
  cache.set(kunci, { t: Date.now(), h });
  return h;
}

export const perkiraanCepat = perkiraan;

export const NAMA_SUMBER: Record<SumberRute, string> = {
  TOMTOM: 'TomTom · lalu lintas langsung',
  OSRM: 'OSRM · jarak jalan + pola macet per jam',
  PERKIRAAN: 'perkiraan garis lurus + pola macet',
};

/** Titik pada garis setelah menempuh porsi p (0..1) dari panjangnya. */
export function titikPadaGaris(garis: [number, number][], p: number): [number, number] {
  if (garis.length < 2) return garis[0];
  const seg: number[] = [];
  let total = 0;
  for (let i = 1; i < garis.length; i++) {
    const d = Math.hypot(garis[i][0] - garis[i - 1][0], garis[i][1] - garis[i - 1][1]);
    seg.push(d);
    total += d;
  }
  let sisa = Math.min(1, Math.max(0, p)) * total;
  for (let i = 0; i < seg.length; i++) {
    if (sisa <= seg[i]) {
      const f = seg[i] ? sisa / seg[i] : 0;
      return [garis[i][0] + (garis[i + 1][0] - garis[i][0]) * f, garis[i][1] + (garis[i + 1][1] - garis[i][1]) * f];
    }
    sisa -= seg[i];
  }
  return garis[garis.length - 1];
}

export function formatDurasi(detik: number): string {
  const m = Math.round(detik / 60);
  if (m < 1) return '< 1 mnt';
  if (m < 60) return `${m} mnt`;
  return `${Math.floor(m / 60)} j ${m % 60} mnt`;
}
