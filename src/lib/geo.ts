import { cellToBoundary, cellToLatLng, gridDisk, latLngToCell } from 'h3-js';
import { PARAMS } from '../config/params';
import type { Aset, JenisAset } from '../types';

export interface Titik {
  lat: number;
  lng: number;
}

/** Jarak haversine dalam meter. */
export function jarakM(a: Titik, b: Titik): number {
  const R = 6371000;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export const selH3 = (lat: number, lng: number) => latLngToCell(lat, lng, PARAMS.H3_RES);

export function dalamBBOX(lat: number, lng: number): boolean {
  const b = PARAMS.BBOX;
  return lat >= b.latMin && lat <= b.latMax && lng >= b.lngMin && lng <= b.lngMax;
}

/** Batas sel sebagai [lat, lng][] (format Leaflet). */
export const batasSel = (h3: string) => cellToBoundary(h3) as [number, number][];

export function pusatSel(h3: string): Titik {
  const [lat, lng] = cellToLatLng(h3);
  return { lat, lng };
}

export const sekitarSel = (h3: string, k: number) => gridDisk(h3, k);

export function formatJarak(m: number): string {
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`;
}

export interface AsetBerjarak {
  aset: Aset;
  jarak_m: number;
}

/** Aset terdekat dari jenis tertentu, diurutkan dari yang paling dekat. */
export function asetTerdekat(
  titik: Titik,
  daftar: Aset[],
  jenis: JenisAset[],
  opsi: { radius_m?: number; maks?: number } = {},
): AsetBerjarak[] {
  const { radius_m = Infinity, maks = Infinity } = opsi;
  return daftar
    .filter((a) => jenis.includes(a.jenis))
    .map((a) => ({ aset: a, jarak_m: jarakM(titik, a) }))
    .filter((x) => x.jarak_m <= radius_m)
    .sort((a, b) => a.jarak_m - b.jarak_m)
    .slice(0, maks);
}
