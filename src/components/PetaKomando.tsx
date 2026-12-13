// Peta Pusat Keputusan: titik kejadian dengan radar "mencari bantuan", garis pindai ke 10 posko terpadu,
// rute tiap opsi yang tergambar bertahap, dan unit yang bergerak di rute setelah tiket dibuka.

import L from 'leaflet';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, Marker, Polygon, Polyline, TileLayer, Tooltip, useMap, useMapEvents, ZoomControl } from 'react-leaflet';
import { PARAMS } from '../config/params';
import { GARIS_KOTA, batasKelurahan } from '../data';
import { DAMKAR, FASKES, PATAHAN, POSKO, RUMAH_POMPA } from '../data/bpbd';
import type { HasilRekomendasi } from '../lib/rekomendasi';
import type { Penugasan } from '../store/useKomando';
import { svgIkon, type NamaIkon } from './Ikon';

export type FaseAnalisis = 'DIAM' | 'LOKASI' | 'KEBUTUHAN' | 'POSKO' | 'RUTE' | 'SARANA' | 'OPSI';
export const URUTAN_FASE: FaseAnalisis[] = ['DIAM', 'LOKASI', 'KEBUTUHAN', 'POSKO', 'RUTE', 'SARANA', 'OPSI'];
export const faseSudah = (f: FaseAnalisis, target: FaseAnalisis) => URUTAN_FASE.indexOf(f) >= URUTAN_FASE.indexOf(target);

/** Warna rute per opsi (A, B, C). */
export const WARNA_OPSI: Record<string, string> = { A: '#C8102E', B: '#1D4ED8', C: '#0F766E', D: '#7C3AED' };

const ikonCache = new Map<string, L.DivIcon>();
function ikon(kunci: string, html: string, w: number, h: number, ax = w / 2, ay = h / 2): L.DivIcon {
  let i = ikonCache.get(kunci);
  if (!i) {
    i = L.divIcon({ className: 'ikon-aset', html, iconSize: [w, h], iconAnchor: [ax, ay] });
    ikonCache.set(kunci, i);
  }
  return i;
}

const ikonRadar = (ikonJenis: NamaIkon, diam: boolean) =>
  ikon(`radar-${ikonJenis}-${diam}`, `<div class="radar ${diam ? 'diam' : ''}"><span class="r"></span><span class="r"></span><span class="r"></span><span class="inti">${svgIkon(ikonJenis, 13, '#fff', 2.5)}</span></div>`, 44, 44);

function ikonPosko(nama: string, siap: number, total: number, kelas: string) {
  const pendek = nama.replace('Posko Terpadu ', '').replace('Surabaya ', 'Sby ');
  return ikon(
    `posko-${nama}-${siap}-${kelas}`,
    `<div class="posko ${kelas}">${svgIkon('perisai', 12, '#fff', 2.4)}<span>${pendek}</span><span class="n">${siap}/${total}</span></div>`,
    150, 24, 10, 12,
  );
}

const ikonMitra = (warna: string, nama: NamaIkon, pindai: boolean) =>
  ikon(`mitra-${warna}-${nama}-${pindai}`, `<div class="titik-mitra ${pindai ? 'pindai' : ''}" style="background:${warna}">${svgIkon(nama, 10, '#fff', 2.6)}</div>`, 18, 18);

const ikonUnit = (warna: string, nama: NamaIkon) =>
  ikon(`unit-${warna}-${nama}`, `<div class="unit jalan" style="border-color:${warna}">${svgIkon(nama, 13, warna, 2.6)}</div>`, 26, 26);

function PindahPandang({ batas, kunci }: { batas: L.LatLngBoundsExpression | null; kunci: string }) {
  const map = useMap();
  useEffect(() => {
    if (!batas) return;
    map.flyToBounds(batas, { padding: [40, 40], duration: 0.9, maxZoom: 15 });
  }, [kunci]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

function UkuranUlang() {
  const map = useMap();
  useEffect(() => {
    const t = setTimeout(() => map.invalidateSize(), 150);
    return () => clearTimeout(t);
  }, [map]);
  return null;
}

function Klik({ onKlik }: { onKlik: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onKlik(e.latlng.lat, e.latlng.lng) });
  return null;
}

/** Nilai 0..1 yang naik selama `durasi` ms setiap kali `kunci` berubah. */
export function useProgres(durasi: number, kunci: string, aktif = true): number {
  const [p, setP] = useState(aktif ? 0 : 1);
  useEffect(() => {
    if (!aktif) {
      setP(1);
      return;
    }
    let raf = 0;
    const mulai = performance.now();
    const langkah = (t: number) => {
      const x = Math.min(1, (t - mulai) / durasi);
      setP(x);
      if (x < 1) raf = requestAnimationFrame(langkah);
    };
    setP(0);
    raf = requestAnimationFrame(langkah);
    return () => cancelAnimationFrame(raf);
  }, [kunci, aktif, durasi]);
  return p;
}

/** Potong garis sepanjang porsi p (berdasar jumlah titik, cukup halus untuk animasi). */
function potong(g: [number, number][], p: number): [number, number][] {
  if (p >= 1) return g;
  const n = Math.max(2, Math.ceil(g.length * p));
  return g.slice(0, n);
}

/** Bagian garis dari awal sampai porsi jarak f (0..1). */
function potongJarak(g: [number, number][], f: number): [number, number][] {
  if (f >= 1 || g.length < 2) return g;
  const pj: number[] = [0];
  for (let i = 1; i < g.length; i++) pj.push(pj[i - 1] + Math.hypot(g[i][0] - g[i - 1][0], g[i][1] - g[i - 1][1]));
  const target = Math.max(0, f) * pj[pj.length - 1];
  const hasil: [number, number][] = [g[0]];
  for (let i = 1; i < g.length && pj[i] <= target; i++) hasil.push(g[i]);
  hasil.push(titikDiGaris(g, f));
  return hasil;
}

/** Titik pada garis di porsi jarak f (0..1). */
export function titikDiGaris(g: [number, number][], f: number): [number, number] {
  if (g.length === 0) return [0, 0];
  if (f <= 0) return g[0];
  const pj: number[] = [0];
  for (let i = 1; i < g.length; i++) pj.push(pj[i - 1] + Math.hypot(g[i][0] - g[i - 1][0], g[i][1] - g[i - 1][1]));
  const target = Math.min(1, f) * pj[pj.length - 1];
  for (let i = 1; i < g.length; i++) {
    if (pj[i] >= target) {
      const t = (target - pj[i - 1]) / Math.max(1e-12, pj[i] - pj[i - 1]);
      return [g[i - 1][0] + (g[i][0] - g[i - 1][0]) * t, g[i - 1][1] + (g[i][1] - g[i - 1][1]) * t];
    }
  }
  return g[g.length - 1];
}

export interface LapisanKomando {
  pompa: boolean;
  damkar: boolean;
  faskes: boolean;
  patahan: boolean;
}

export default function PetaKomando({
  titik,
  ikonJenis,
  fase,
  hasil,
  opsiAktif,
  opsiSorot,
  lapisan,
  penugasan,
  sekarang,
  personelSiap,
  poskoSiaga,
  onKlikPeta,
  kunciAnimasi,
  animasi = true,
  garisFokus,
}: {
  titik: { lat: number; lng: number; kelurahan_code: string } | null;
  ikonJenis: NamaIkon;
  fase: FaseAnalisis;
  hasil: HasilRekomendasi | null;
  opsiAktif: string | null;
  opsiSorot: string | null;
  lapisan: LapisanKomando;
  penugasan: Penugasan[];
  sekarang: number;
  personelSiap: Map<string, number>;
  poskoSiaga: Set<string>;
  onKlikPeta?: (lat: number, lng: number) => void;
  kunciAnimasi: string;
  animasi?: boolean;
  /** Setelah diputuskan: pandang seluruh rute unit yang berangkat. */
  garisFokus?: [number, number][];
}) {
  const pPindai = useProgres(1300, `${kunciAnimasi}-pindai`, animasi && fase === 'POSKO');
  const pRute = useProgres(1500, `${kunciAnimasi}-rute`, animasi && fase === 'RUTE');
  const sudahPosko = faseSudah(fase, 'POSKO');
  const sudahRute = faseSudah(fase, 'RUTE');
  const porsiPindai = fase === 'POSKO' ? pPindai : sudahPosko ? 1 : 0;
  const porsiRute = fase === 'RUTE' ? pRute : sudahRute ? 1 : 0;

  // posko diurutkan dari waktu tempuh tercepat (untuk animasi pindai berurutan)
  const urutPosko = useMemo(() => hasil?.kandidat ?? [], [hasil]);
  const terdekat = urutPosko[0]?.posko.id;
  const poskoOpsi = useMemo(() => {
    const m = new Map<string, string>();
    for (const o of hasil?.opsi ?? []) for (const t of o.tim) if (!m.has(t.posko.id)) m.set(t.posko.id, o.id);
    return m;
  }, [hasil]);
  const opsiTerpakai = hasil?.opsi.find((o) => o.id === (opsiSorot ?? opsiAktif)) ?? null;

  const batasPandang = useMemo<L.LatLngBoundsExpression | null>(() => {
    if (!titik) return null;
    if (garisFokus?.length) return L.latLngBounds([[titik.lat, titik.lng], ...garisFokus]);
    if (!sudahPosko || !hasil) return L.latLng(titik.lat, titik.lng).toBounds(1400);
    const pts: [number, number][] = [[titik.lat, titik.lng]];
    for (const o of hasil.opsi) for (const t of o.tim) if (t.peran !== 'KIRIM_ALAT') pts.push(...t.rute.koordinat.filter((_, i) => i % 8 === 0));
    if (pts.length < 2) for (const k of urutPosko.slice(0, 3)) pts.push([k.posko.lat, k.posko.lng]);
    return L.latLngBounds(pts);
  }, [titik, hasil, sudahPosko, urutPosko, garisFokus]);
  const kunciPandang = `${titik?.lat}-${titik?.lng}-${garisFokus?.length ? 'tugas' : sudahPosko && hasil ? 'luas' : 'dekat'}`;

  const kel = titik ? batasKelurahan(titik.kelurahan_code) : [];
  const mitraPindai = fase === 'SARANA';

  return (
    <div className="relative h-full w-full">
      <MapContainer center={PARAMS.MAP_CENTER} zoom={12} minZoom={10} zoomControl={false} style={{ height: '100%', width: '100%' }} scrollWheelZoom>
        <ZoomControl position="bottomright" />
        <TileLayer url={PARAMS.BASEMAP.url} maxZoom={19} crossOrigin className="peta-dasar" attribution={PARAMS.BASEMAP.atribusi} />
        <UkuranUlang />
        <PindahPandang batas={batasPandang} kunci={kunciPandang} />
        {onKlikPeta && <Klik onKlik={onKlikPeta} />}
        <Polyline positions={GARIS_KOTA} interactive={false} pathOptions={{ color: '#111', weight: 1.6, opacity: 0.55, dashArray: '6 5' }} />

        {lapisan.patahan &&
          PATAHAN.map((p) => (
            <Polyline key={p.id} positions={p.garis} pathOptions={{ color: '#7C2D12', weight: 3, opacity: 0.75, dashArray: '10 6' }}>
              <Tooltip sticky>
                <b>{p.nama}</b> · segmen {p.segmen}
                <br />
                {(p.panjang_m / 1000).toFixed(1)} km · M maks {p.mmax}
              </Tooltip>
            </Polyline>
          ))}

        {kel.length > 0 && fase !== 'DIAM' && (
          <Polygon positions={kel} interactive={false} pathOptions={{ color: '#111', weight: 2, dashArray: '4 4', fillColor: '#111', fillOpacity: 0.05 }} />
        )}

        {lapisan.pompa &&
          RUMAH_POMPA.map((rp) => {
            const dekat = !!hasil?.pompa.some((x) => x.rp.asset_id === rp.asset_id);
            return (
              <Marker key={rp.asset_id} position={[rp.lat, rp.lng]} icon={ikonMitra(dekat ? '#1D4ED8' : '#6b7280', 'pompa', dekat && mitraPindai)} zIndexOffset={dekat ? 300 : 0}>
                <Tooltip direction="top" offset={[0, -8]}>
                  <b>{rp.nama}</b> · {rp.asset_id}
                  <br />
                  {rp.alamat}
                </Tooltip>
              </Marker>
            );
          })}
        {lapisan.damkar &&
          DAMKAR.map((d) => {
            const dekat = !!hasil?.damkar.some((x) => x.pos.id === d.id);
            return (
              <Marker key={d.id} position={[d.lat, d.lng]} icon={ikonMitra(dekat ? '#C2410C' : '#9a3412aa', 'api', dekat && mitraPindai)} zIndexOffset={dekat ? 300 : 0}>
                <Tooltip direction="top" offset={[0, -8]}>
                  <b>{d.nama}</b>
                  <br />
                  Pos damkar (OSM, belum dicek DPKP)
                </Tooltip>
              </Marker>
            );
          })}
        {lapisan.faskes &&
          FASKES.filter((f) => f.buka_24jam).map((f) => {
            const dekat = !!hasil?.faskes.some((x) => x.faskes.id === f.id);
            return (
              <Marker key={f.id} position={[f.lat, f.lng]} icon={ikonMitra(dekat ? '#0F766E' : '#0f766e88', 'medis', dekat && mitraPindai)} zIndexOffset={dekat ? 300 : 0}>
                <Tooltip direction="top" offset={[0, -8]}>
                  <b>{f.nama}</b>
                  <br />
                  {f.jenis === 'PUSKESMAS' ? 'Puskesmas rawat inap 24 jam' : 'Rumah sakit'}
                </Tooltip>
              </Marker>
            );
          })}

        {/* garis pindai kejadian → posko */}
        {titik &&
          sudahPosko &&
          !sudahRute &&
          urutPosko.map((k, i) => {
            const mulai = i / urutPosko.length;
            const f = Math.max(0, Math.min(1, (porsiPindai - mulai) * urutPosko.length));
            if (f <= 0) return null;
            const ujung: [number, number] = [titik.lat + (k.posko.lat - titik.lat) * f, titik.lng + (k.posko.lng - titik.lng) * f];
            return (
              <Polyline
                key={`pindai-${k.posko.id}`}
                positions={[[titik.lat, titik.lng], ujung]}
                interactive={false}
                pathOptions={{ color: k.posko.id === terdekat ? '#C8102E' : '#111', weight: k.posko.id === terdekat ? 2.5 : 1.2, opacity: 0.6, dashArray: '4 6', className: 'garis-alir' }}
              />
            );
          })}

        {/* rute opsi */}
        {hasil &&
          sudahRute &&
          [...hasil.opsi].reverse().flatMap((o) => {
            const aktif = o.id === (opsiSorot ?? opsiAktif);
            const warna = WARNA_OPSI[o.id] ?? '#111';
            return o.tim
              .filter((t) => t.peran !== 'KIRIM_ALAT')
              .map((t, ti) => {
                const g = potong(t.rute.koordinat, porsiRute);
                return (
                  <Polyline
                    key={`rute-${o.id}-${ti}-${aktif}`}
                    positions={g}
                    interactive={false}
                    pathOptions={{
                      color: warna,
                      weight: aktif ? (t.peran === 'UTAMA' ? 6 : 4) : 3,
                      opacity: aktif ? 0.92 : opsiAktif || opsiSorot ? 0.25 : 0.55,
                      dashArray: t.peran === 'UTAMA' ? undefined : '8 6',
                      lineCap: 'round',
                    }}
                  />
                );
              });
          })}

        {/* rute penugasan yang sedang berjalan + unit bergerak */}
        {penugasan
          .filter((p) => p.status === 'BERANGKAT')
          .map((p) => {
            const utama = p.tim.find((t) => t.peran === 'UTAMA');
            if (!utama) return null;
            const f = Math.min(1, (sekarang - p.waktu_putus) / (p.perkiraan_menit * 60_000));
            const pos = titikDiGaris(utama.garis, f);
            return (
              <span key={`tgs-${p.id}`}>
                <Polyline positions={utama.garis} interactive={false} pathOptions={{ color: '#111', weight: 4, opacity: 0.55, dashArray: '1 8', lineCap: 'round' }} />
                <Polyline positions={potongJarak(utama.garis, f)} interactive={false} pathOptions={{ color: '#111', weight: 5, opacity: 0.9, lineCap: 'round' }} />
                <Marker position={pos} icon={ikonUnit('#111', 'truk')} zIndexOffset={800}>
                  <Tooltip direction="top" offset={[0, -12]}>
                    <b>{p.event_id}</b> · menuju lokasi
                    <br />
                    {Math.round(f * 100)}% perjalanan · perkiraan {Math.round(p.perkiraan_menit)} menit
                  </Tooltip>
                </Marker>
              </span>
            );
          })}

        {/* pratinjau unit pada opsi yang disorot */}
        {opsiTerpakai && sudahRute && porsiRute >= 1 && <UnitPratinjau garis={opsiTerpakai.tim[0].rute.koordinat} warna={WARNA_OPSI[opsiTerpakai.id]} />}

        {/* posko */}
        {POSKO.map((p) => {
          const siap = personelSiap.get(p.id) ?? p.personel;
          const idx = urutPosko.findIndex((k) => k.posko.id === p.id);
          const dipindai = fase === 'POSKO' && idx >= 0 && porsiPindai >= (idx + 1) / Math.max(1, urutPosko.length);
          const dipakai = opsiTerpakai?.tim.some((t) => t.posko.id === p.id && t.peran !== 'KIRIM_ALAT');
          const kelas = [dipakai ? 'terpilih' : '', siap === 0 ? 'redup' : '', dipindai ? 'dipindai' : '', poskoSiaga.has(p.id) ? 'siaga' : ''].join(' ');
          const k = idx >= 0 ? urutPosko[idx] : null;
          const tampilEta = k && sudahPosko && (fase !== 'POSKO' || dipindai);
          return (
            <Marker key={`${p.id}-${tampilEta ? 'e' : ''}`} position={[p.lat, p.lng]} icon={ikonPosko(p.nama, siap, p.personel, kelas)} zIndexOffset={dipakai ? 900 : 500}>
              {tampilEta && k?.cepat && (
                <Tooltip permanent direction="bottom" offset={[38, 12]} className="tt-bersih">
                  <span className={`label-eta ${p.id === terdekat ? 'terbaik' : ''}`}>
                    {Math.round(k.cepat.menit)} mnt{poskoOpsi.has(p.id) ? ` · opsi ${poskoOpsi.get(p.id)}` : ''}
                  </span>
                </Tooltip>
              )}
              {!tampilEta && (
                <Tooltip direction="top" offset={[50, -12]}>
                  <b>{p.nama}</b> · {p.id}
                  <br />
                  {p.alamat}
                  <br />
                  Personel siap {siap} dari {p.personel} (paparan CC112)
                </Tooltip>
              )}
            </Marker>
          );
        })}

        {titik && <Marker position={[titik.lat, titik.lng]} icon={ikonRadar(ikonJenis, fase === 'OPSI' || fase === 'DIAM')} zIndexOffset={1200} />}
      </MapContainer>
    </div>
  );
}

function UnitPratinjau({ garis, warna }: { garis: [number, number][]; warna: string }) {
  const [f, setF] = useState(0);
  const ref = useRef(0);
  useEffect(() => {
    let raf = 0;
    const mulai = performance.now();
    const jalan = (t: number) => {
      ref.current = ((t - mulai) / 6000) % 1;
      setF(ref.current);
      raf = requestAnimationFrame(jalan);
    };
    raf = requestAnimationFrame(jalan);
    return () => cancelAnimationFrame(raf);
  }, [garis]);
  return <Marker position={titikDiGaris(garis, f)} icon={ikonUnit(warna, 'truk')} zIndexOffset={1000} interactive={false} />;
}
