// Peta Pusat Komando (MapLibre GL, WebGL): peta dasar gelap / satelit / jalan, gedung 3D, lalu lintas langsung,
// overlay peta risiko BPBD, rumah pompa, posko, patahan, peringatan per kelurahan, riwayat genangan (heatmap),
// unit bergerak, rute, dan cakupan pos pantau. Komponen ini hanya menggambar; keputusan ada di panel.

import { svgIkon } from './ikon';
import maplibregl, { type GeoJSONSource, type LngLatLike, type Map as PetaML, type Marker } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef } from 'react';
import type { Feature, FeatureCollection, LineString, Point, Polygon } from 'geojson';
import batasJson from '../data/batas_wilayah.json';
import { PARAMS } from '../config/params';
import { BATAS_RASTER, INFO_UNIT, PATAHAN, POSKO, RIWAYAT_GENANGAN, RUMAH_POMPA, type Unit } from './data';
import { TOMTOM_KEY } from './rute';
import type { StatusUnit } from './useKomando';

export type PetaDasar = 'terang' | 'gelap' | 'satelit' | 'jalan';
export type Tema = 'terang' | 'gelap';

export interface Lapisan {
  risiko: string | null;
  risikoOpasitas: number;
  lalin: boolean;
  gedung3d: boolean;
  rumahPompa: boolean;
  posko: boolean;
  patahan: boolean;
  riwayat: boolean;
  peringatan: boolean;
  unitDiMarkas: boolean;
}

export interface TitikKejadian {
  id: string;
  lat: number;
  lng: number;
  warna: string;
  label: string;
  jenis: string;
  kritis: boolean;
  info?: {
    judul: string;
    lokasi: string;
    status: string;
    dilapor: number;
    unit: string[];
    catatan?: string;
  };
}

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function umurTeks(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60000));
  return m < 60 ? `${m} menit lalu` : `${Math.floor(m / 60)} jam ${m % 60} menit lalu`;
}

/** Isi keterangan melayang saat kursor di atas pin kejadian. */
function htmlKeterangan(k: TitikKejadian): string {
  const i = k.info;
  if (!i) return `<b>${esc(k.label)}</b>`;
  const unit = i.unit.length
    ? `<div class="tip-baris"><span>Unit</span><b>${i.unit.map(esc).join('<br/>')}</b></div>`
    : `<div class="tip-baris"><span>Unit</span><b class="tip-kosong">Belum ada unit</b></div>`;
  return `<div class="tip-kejadian" style="--warna:${k.warna}">
    <div class="tip-kepala"><span class="tip-ikon">${svgIkon(k.jenis, 18)}</span><div><div class="tip-judul">${esc(i.judul)}</div><div class="tip-id">${esc(k.id)}</div></div></div>
    <div class="tip-status"><span class="tip-titik"></span>${esc(i.status)}, dilaporkan ${umurTeks(Date.now() - i.dilapor)}</div>
    <div class="tip-baris"><span>Lokasi</span><b>${esc(i.lokasi)}</b></div>
    ${unit}
    ${i.catatan ? `<div class="tip-catatan">${esc(i.catatan)}</div>` : ''}
    <div class="tip-aksi">Klik pin untuk membuka tiket</div>
  </div>`;
}

export interface TitikUnit {
  unit: Unit;
  lat: number;
  lng: number;
  status: StatusUnit;
}

export interface GarisRute {
  id: string;
  garis: [number, number][];
  warna: string;
  usulan?: boolean;
}

export interface PosPantauPeta {
  pos: { id: string; nama: string; lat: number; lng: number; baru?: boolean }[];
  radiusM: number;
  pindah: { dari: [number, number]; ke: [number, number] }[];
}

interface Props {
  tema: Tema;
  dasar: PetaDasar;
  lapisan: Lapisan;
  kejadian: TitikKejadian[];
  unit: TitikUnit[];
  rute: GarisRute[];
  /** Warna per kode kelurahan (peringatan / kerawanan). */
  warnaKel: Record<string, string>;
  posPantau: PosPantauPeta | null;
  terpilih: string | null;
  terbang: { lat: number; lng: number; zoom?: number; t: number } | null;
  onPilihKejadian: (id: string) => void;
  onPilihUnit: (id: string) => void;
}

type Cincin = [number, number][];
const BATAS = batasJson as unknown as { kota: Cincin[]; kelurahan: Record<string, { luar: Cincin[]; dalam: Cincin[] }> };
const keLngLat = (c: Cincin) => c.map(([lat, lng]) => [lng, lat]);

const GEO_KEL: FeatureCollection<Polygon> = {
  type: 'FeatureCollection',
  features: Object.entries(BATAS.kelurahan).flatMap(([kode, p]) =>
    p.luar.map((c) => ({ type: 'Feature' as const, properties: { kode }, geometry: { type: 'Polygon' as const, coordinates: [keLngLat(c), ...p.dalam.map(keLngLat)] } })),
  ),
};
const GEO_KOTA: FeatureCollection<LineString> = {
  type: 'FeatureCollection',
  features: BATAS.kota.map((c) => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: keLngLat(c) } })),
};
const titik = <T extends object>(xs: T[], f: (x: T) => [number, number], p: (x: T) => Record<string, unknown>): FeatureCollection<Point> => ({
  type: 'FeatureCollection',
  features: xs.map((x) => ({ type: 'Feature', properties: p(x), geometry: { type: 'Point', coordinates: f(x) } })),
});

function lingkaran(lng: number, lat: number, m: number, n = 48): number[][] {
  const out: number[][] = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * 2 * Math.PI;
    out.push([lng + (m / (111320 * Math.cos((lat * Math.PI) / 180))) * Math.cos(a), lat + (m / 110540) * Math.sin(a)]);
  }
  return out;
}

/** Peta jalan asli yang diredam ke nuansa sage (tema terang). */
const TERANG = { 'raster-saturation': -0.6, 'raster-brightness-min': 0.12, 'raster-contrast': -0.08, 'raster-hue-rotate': 15 };

const tomtomRaster = (gaya: 'night' | 'main') => `https://api.tomtom.com/map/1/tile/basic/${gaya}/{z}/{x}/{y}.png?key=${TOMTOM_KEY}&tileSize=256`;

function gayaAwal(): maplibregl.StyleSpecification {
  const [[lngW, latN], [lngE, latS]] = BATAS_RASTER;
  return {
    version: 8,
    sources: {
      osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 19, attribution: '© OpenStreetMap' },
      ...(TOMTOM_KEY
        ? {
            tt_gelap: { type: 'raster', tiles: [tomtomRaster('night')], tileSize: 256, maxzoom: 20, attribution: '© TomTom' },
            tt_jalan: { type: 'raster', tiles: [tomtomRaster('main')], tileSize: 256, maxzoom: 20, attribution: '© TomTom' },
            tt_lalin: {
              type: 'raster',
              tiles: [`https://api.tomtom.com/traffic/map/4/tile/flow/relative0-dark/{z}/{x}/{y}.png?key=${TOMTOM_KEY}&tileSize=256`],
              tileSize: 256,
              maxzoom: 20,
              attribution: 'Lalu lintas © TomTom',
            },
          }
        : {}),
      esri: {
        type: 'raster',
        tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
        tileSize: 256,
        maxzoom: 19,
        attribution: 'Citra © Esri, Maxar, Earthstar Geographics',
      },
      esri_label: {
        type: 'raster',
        tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}'],
        tileSize: 256,
        maxzoom: 19,
      },
      risiko: { type: 'image', url: '/risiko/risiko-banjir.png', coordinates: [[lngW, latN], [lngE, latN], [lngE, latS], [lngW, latS]] },
      kel: { type: 'geojson', data: GEO_KEL },
      kota: { type: 'geojson', data: GEO_KOTA },
      patahan: { type: 'geojson', data: PATAHAN },
      pompa: { type: 'geojson', data: titik(RUMAH_POMPA, (r) => [r.lng, r.lat], (r) => ({ nama: r.nama, alamat: r.alamat })) },
      riwayat: { type: 'geojson', data: titik(RIWAYAT_GENANGAN, (r) => [r.lng, r.lat], (r) => ({ cm: r.tinggi_cm })) },
      cakupan: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
      pindah: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
      rute: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
    },
    layers: [
      { id: 'latar', type: 'background', paint: { 'background-color': '#05080f' } },
      {
        id: 'dasar-osm-gelap',
        type: 'raster',
        source: 'osm',
        layout: { visibility: TOMTOM_KEY ? 'none' : 'visible' },
        paint: { 'raster-saturation': -1, 'raster-brightness-max': 0.42, 'raster-brightness-min': 0.02, 'raster-contrast': 0.25, 'raster-hue-rotate': 200 },
      },
      ...(TOMTOM_KEY
        ? ([
            { id: 'dasar-tt-gelap', type: 'raster', source: 'tt_gelap', paint: { 'raster-brightness-max': 0.9, 'raster-saturation': -0.3 } },
            { id: 'dasar-tt-jalan', type: 'raster', source: 'tt_jalan', layout: { visibility: 'none' } },
            { id: 'dasar-tt-terang', type: 'raster', source: 'tt_jalan', layout: { visibility: 'none' }, paint: TERANG },
          ] as maplibregl.LayerSpecification[])
        : ([
            { id: 'dasar-osm-jalan', type: 'raster', source: 'osm', layout: { visibility: 'none' } },
            { id: 'dasar-osm-terang', type: 'raster', source: 'osm', layout: { visibility: 'none' }, paint: TERANG },
          ] as maplibregl.LayerSpecification[])),
      { id: 'dasar-satelit', type: 'raster', source: 'esri', layout: { visibility: 'none' } },
      { id: 'dasar-satelit-label', type: 'raster', source: 'esri_label', layout: { visibility: 'none' } },
      { id: 'risiko', type: 'raster', source: 'risiko', layout: { visibility: 'none' }, paint: { 'raster-opacity': 0.55, 'raster-fade-duration': 0, 'raster-resampling': 'linear' } },
      { id: 'kel-isi', type: 'fill', source: 'kel', paint: { 'fill-color': ['coalesce', ['get', 'warna'], 'rgba(0,0,0,0)'], 'fill-opacity': 0.42 } },
      { id: 'kel-garis', type: 'line', source: 'kel', paint: { 'line-color': '#7dd3fc', 'line-opacity': 0.14, 'line-width': 0.6 } },
      ...(TOMTOM_KEY ? ([{ id: 'lalin', type: 'raster', source: 'tt_lalin', layout: { visibility: 'none' }, paint: { 'raster-opacity': 0.95 } }] as maplibregl.LayerSpecification[]) : []),
      {
        id: 'riwayat',
        type: 'heatmap',
        source: 'riwayat',
        layout: { visibility: 'none' },
        paint: {
          'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 10, 8, 15, 30],
          'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 10, 0.5, 15, 1.4],
          'heatmap-opacity': 0.75,
          'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(0,0,0,0)', 0.2, '#0e7490', 0.45, '#22d3ee', 0.7, '#facc15', 1, '#f43f5e'],
        },
      },
      { id: 'kota-glow', type: 'line', source: 'kota', paint: { 'line-color': '#22d3ee', 'line-width': 6, 'line-blur': 6, 'line-opacity': 0.35 } },
      { id: 'kota', type: 'line', source: 'kota', paint: { 'line-color': '#67e8f9', 'line-width': 1.2, 'line-opacity': 0.8 } },
      { id: 'patahan', type: 'line', source: 'patahan', layout: { visibility: 'none' }, paint: { 'line-color': '#e879f9', 'line-width': 2.5, 'line-dasharray': [2, 1.5] } },
      { id: 'cakupan-isi', type: 'fill', source: 'cakupan', paint: { 'fill-color': ['get', 'warna'], 'fill-opacity': 0.12 } },
      { id: 'cakupan-garis', type: 'line', source: 'cakupan', paint: { 'line-color': ['get', 'warna'], 'line-width': 1.2, 'line-opacity': 0.7 } },
      { id: 'pindah', type: 'line', source: 'pindah', paint: { 'line-color': '#4ade80', 'line-width': 2, 'line-dasharray': [1, 1.2] } },
      {
        id: 'pompa',
        type: 'circle',
        source: 'pompa',
        layout: { visibility: 'none' },
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 2.5, 16, 6],
          'circle-color': '#22d3ee',
          'circle-stroke-color': '#083344',
          'circle-stroke-width': 1,
        },
      },
      {
        id: 'rute-glow',
        type: 'line',
        source: 'rute',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': ['get', 'warna'], 'line-width': ['case', ['get', 'usulan'], 12, 8], 'line-blur': 6, 'line-opacity': 0.45 },
      },
      {
        id: 'rute',
        type: 'line',
        source: 'rute',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': ['get', 'warna'], 'line-width': ['case', ['get', 'usulan'], 4, 2.5], 'line-opacity': 0.95 },
      },
    ],
  };
}

function setTampil(peta: PetaML, id: string, tampil: boolean) {
  if (peta.getLayer(id)) peta.setLayoutProperty(id, 'visibility', tampil ? 'visible' : 'none');
}

function elKejadian(k: TitikKejadian, terpilih: boolean, onKlik: () => void, onSorot?: (masuk: boolean) => void): HTMLElement {
  const el = document.createElement('button');
  el.className = `mk-kejadian ${k.kritis ? 'mk-kritis' : ''} ${terpilih ? 'mk-terpilih' : ''}`;
  el.style.setProperty('--warna', k.warna);
  el.setAttribute('aria-label', k.label);
  if (onSorot) {
    el.addEventListener('mouseenter', () => onSorot(true));
    el.addEventListener('mouseleave', () => onSorot(false));
    el.addEventListener('focus', () => onSorot(true));
    el.addEventListener('blur', () => onSorot(false));
  }
  el.innerHTML = `<span class="mk-denyut"></span><span class="mk-inti">${svgIkon(k.jenis, 18)}</span>`;
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    onKlik();
  });
  return el;
}

function elUnit(t: TitikUnit, onKlik: () => void): HTMLElement {
  const el = document.createElement('button');
  const info = INFO_UNIT[t.unit.jenis];
  el.className = `mk-unit mk-status-${t.status.toLowerCase()}`;
  el.style.setProperty('--warna', info.warna);
  el.title = `${t.unit.nama}, ${t.status.toLowerCase().replace('_', ' ')}`;
  el.setAttribute('aria-label', el.title);
  el.innerHTML = svgIkon(t.unit.jenis, t.status === 'MENUJU' ? 18 : t.status === 'SIAP' ? 13 : 15);
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    onKlik();
  });
  return el;
}

export default function PetaKomando(p: Props) {
  const wadah = useRef<HTMLDivElement>(null);
  const peta = useRef<PetaML | null>(null);
  const siap = useRef(false);
  const antre = useRef<((m: PetaML) => void)[]>([]);
  const mkKejadian = useRef(new Map<string, { m: Marker; kunci: string }>());
  const mkUnit = useRef(new Map<string, { m: Marker; status: string }>());
  const mkPos = useRef<Marker[]>([]);
  const cb = useRef(p);
  cb.current = p;

  // ------------------------------------------------------------ buat peta sekali
  useEffect(() => {
    if (!wadah.current) return;
    const m = new maplibregl.Map({
      container: wadah.current,
      style: gayaAwal(),
      center: [PARAMS.MAP_CENTER[1], PARAMS.MAP_CENTER[0]],
      zoom: 11.6,
      minZoom: 9.5,
      maxZoom: 19,
      pitch: 0,
      attributionControl: { compact: true },
      maxBounds: [
        [112.4, -7.5],
        [113.05, -7.0],
      ],
    });
    m.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
    m.addControl(new maplibregl.ScaleControl({ maxWidth: 90 }), 'bottom-right');
    const mulai = () => {
      if (siap.current) return;
      siap.current = true;
      // posko (AKTUAL)
      for (const ps of POSKO) {
        const el = document.createElement('div');
        el.className = 'mk-posko';
        el.title = `${ps.nama}, ${ps.alamat} (${ps.personel_bpbd} personel BPBD)`;
        el.innerHTML = `<span>P</span>`;
        new maplibregl.Marker({ element: el }).setLngLat([ps.lng, ps.lat]).addTo(m);
      }
      const daftar = antre.current;
      antre.current = [];
      daftar.forEach((f) => f(m));
    };
    // 'style.load' tidak menunggu tile; 'load' bisa tertahan bila satu sumber tile gagal
    m.on('style.load', mulai);
    m.on('load', mulai);
    const cadangan = setInterval(() => {
      if (siap.current) clearInterval(cadangan);
      else if (m.isStyleLoaded()) mulai();
    }, 500);
    const popup = new maplibregl.Popup({ closeButton: false, closeOnClick: true, className: 'popup-gelap', offset: 8 });
    m.on('click', 'pompa', (e) => {
      const f = e.features?.[0];
      if (!f) return;
      popup
        .setLngLat(e.lngLat)
        .setHTML(`<b>${f.properties?.nama}</b><br/><span>${f.properties?.alamat ?? ''}</span><br/><i>Rumah pompa DSDABM, data 2025</i>`)
        .addTo(m);
    });
    m.on('click', 'patahan', (e) => {
      const f = e.features?.[0];
      if (!f) return;
      const q = f.properties as Record<string, string>;
      popup.setLngLat(e.lngLat).setHTML(`<b>${q.nama}</b>, segmen ${q.segmen}<br/>Magnitudo maks ${q.mmaks}, panjang ${Math.round(Number(q.panjang_m) / 100) / 10} km<br/><span>${q.lokasi}</span>`).addTo(m);
    });
    for (const id of ['pompa', 'patahan']) {
      m.on('mouseenter', id, () => (m.getCanvas().style.cursor = 'pointer'));
      m.on('mouseleave', id, () => (m.getCanvas().style.cursor = ''));
    }
    peta.current = m;
    (window as unknown as { __peta?: PetaML }).__peta = m;
    return () => {
      clearInterval(cadangan);
      siap.current = false;
      m.remove();
      peta.current = null;
      mkKejadian.current.clear();
      mkUnit.current.clear();
    };
  }, []);

  // helper: jalankan setelah peta siap
  const saatSiap = (f: (m: PetaML) => void) => {
    const m = peta.current;
    if (!m) return;
    if (siap.current) f(m);
    else antre.current.push(f);
  };

  // ------------------------------------------------------------ peta dasar & lapisan
  useEffect(() => {
    saatSiap((m) => {
      const gelap = p.dasar === 'gelap';
      const jalan = p.dasar === 'jalan';
      const terang = p.dasar === 'terang';
      setTampil(m, 'dasar-tt-terang', terang);
      setTampil(m, 'dasar-osm-terang', terang);
      setTampil(m, 'dasar-tt-gelap', gelap);
      setTampil(m, 'dasar-osm-gelap', gelap && !TOMTOM_KEY);
      setTampil(m, 'dasar-tt-jalan', jalan);
      setTampil(m, 'dasar-osm-jalan', jalan);
      setTampil(m, 'dasar-satelit', p.dasar === 'satelit');
      setTampil(m, 'dasar-satelit-label', p.dasar === 'satelit');
    });
  }, [p.dasar]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    saatSiap((m) => {
      const t = p.tema === 'terang';
      m.setPaintProperty('latar', 'background-color', t ? '#dfe6e3' : '#05080f');
      m.setPaintProperty('kota', 'line-color', t ? '#24504a' : '#67e8f9');
      m.setPaintProperty('kota-glow', 'line-color', t ? '#2a7a70' : '#22d3ee');
      m.setPaintProperty('kota-glow', 'line-opacity', t ? 0.18 : 0.35);
      m.setPaintProperty('kel-garis', 'line-color', t ? '#24504a' : '#7dd3fc');
      m.setPaintProperty('kel-garis', 'line-opacity', p.dasar === 'satelit' ? 0.35 : t ? 0.22 : 0.14);
      m.setPaintProperty('kel-isi', 'fill-opacity', t ? 0.32 : 0.42);
    });
  }, [p.tema, p.dasar]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    saatSiap((m) => {
      const L = p.lapisan;
      setTampil(m, 'risiko', !!L.risiko);
      if (L.risiko) {
        const src = m.getSource('risiko') as maplibregl.ImageSource | undefined;
        const [[lngW, latN], [lngE, latS]] = BATAS_RASTER;
        src?.updateImage({ url: `/risiko/risiko-${L.risiko}.png`, coordinates: [[lngW, latN], [lngE, latN], [lngE, latS], [lngW, latS]] });
        m.setPaintProperty('risiko', 'raster-opacity', L.risikoOpasitas);
      }
      setTampil(m, 'lalin', L.lalin);
      if (L.gedung3d && !m.getSource('gedung')) {
        m.addSource('gedung', { type: 'vector', url: 'https://tiles.openfreemap.org/planet' });
        m.addLayer(
          {
            id: 'gedung',
            type: 'fill-extrusion',
            source: 'gedung',
            'source-layer': 'building',
            minzoom: 14,
            paint: {
              'fill-extrusion-color': '#1e293b',
              'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 8],
              'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
              'fill-extrusion-opacity': 0.85,
            },
          },
          'cakupan-isi',
        );
      }
      setTampil(m, 'gedung', L.gedung3d);
      setTampil(m, 'pompa', L.rumahPompa);
      setTampil(m, 'patahan', L.patahan);
      setTampil(m, 'riwayat', L.riwayat);
      setTampil(m, 'kel-isi', L.peringatan);
      document.querySelectorAll<HTMLElement>('.mk-posko').forEach((el) => (el.style.display = L.posko ? '' : 'none'));
      if (L.gedung3d && m.getPitch() < 30) m.easeTo({ pitch: 55, duration: 900 });
      if (!L.gedung3d && m.getPitch() > 0) m.easeTo({ pitch: 0, duration: 700 });
    });
  }, [p.lapisan]); // eslint-disable-line react-hooks/exhaustive-deps

  // ------------------------------------------------------------ warna kelurahan
  useEffect(() => {
    saatSiap((m) => {
      const data: FeatureCollection<Polygon> = {
        ...GEO_KEL,
        features: GEO_KEL.features.map((f) => ({ ...f, properties: { ...f.properties, warna: p.warnaKel[(f.properties as { kode: string }).kode] ?? null } })),
      };
      (m.getSource('kel') as GeoJSONSource).setData(data);
    });
  }, [p.warnaKel]); // eslint-disable-line react-hooks/exhaustive-deps

  // ------------------------------------------------------------ rute
  useEffect(() => {
    saatSiap((m) => {
      const fc: FeatureCollection<LineString> = {
        type: 'FeatureCollection',
        features: p.rute
          .filter((r) => r.garis.length > 1)
          .map((r): Feature<LineString> => ({ type: 'Feature', properties: { warna: r.warna, usulan: !!r.usulan }, geometry: { type: 'LineString', coordinates: r.garis } })),
      };
      (m.getSource('rute') as GeoJSONSource).setData(fc);
    });
  }, [p.rute]); // eslint-disable-line react-hooks/exhaustive-deps

  // ------------------------------------------------------------ pos pantau
  useEffect(() => {
    saatSiap((m) => {
      mkPos.current.forEach((x) => x.remove());
      mkPos.current = [];
      const pp = p.posPantau;
      (m.getSource('cakupan') as GeoJSONSource).setData({
        type: 'FeatureCollection',
        features: (pp?.pos ?? []).map((x) => ({
          type: 'Feature',
          properties: { warna: x.baru ? '#4ade80' : '#38bdf8' },
          geometry: { type: 'Polygon', coordinates: [lingkaran(x.lng, x.lat, pp!.radiusM)] },
        })),
      });
      (m.getSource('pindah') as GeoJSONSource).setData({
        type: 'FeatureCollection',
        features: (pp?.pindah ?? []).map((x) => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [x.dari, x.ke] } })),
      });
      for (const x of pp?.pos ?? []) {
        const el = document.createElement('div');
        el.className = `mk-pos ${x.baru ? 'mk-pos-baru' : ''}`;
        el.title = x.nama;
        mkPos.current.push(new maplibregl.Marker({ element: el }).setLngLat([x.lng, x.lat]).addTo(m));
      }
    });
  }, [p.posPantau]); // eslint-disable-line react-hooks/exhaustive-deps

  // ------------------------------------------------------------ penanda kejadian
  const tip = useRef<maplibregl.Popup | null>(null);
  const dataKejadian = useRef(new Map<string, TitikKejadian>());
  dataKejadian.current = new Map(p.kejadian.map((k) => [k.id, k]));
  useEffect(() => {
    saatSiap((m) => {
      const ada = mkKejadian.current;
      const ids = new Set(p.kejadian.map((k) => k.id));
      for (const [id, x] of ada) if (!ids.has(id)) (x.m.remove(), ada.delete(id));
      for (const k of p.kejadian) {
        const kunci = `${k.warna}|${k.kritis}|${p.terpilih === k.id}|${k.jenis}`;
        const lama = ada.get(k.id);
        if (lama && lama.kunci === kunci) continue;
        lama?.m.remove();
        const el = elKejadian(
          k,
          p.terpilih === k.id,
          () => {
            tip.current?.remove();
            cb.current.onPilihKejadian(k.id);
          },
          (masuk) => {
            if (!masuk) return void tip.current?.remove();
            const terbaru = dataKejadian.current.get(k.id) ?? k;
            tip.current ??= new maplibregl.Popup({ closeButton: false, closeOnClick: false, className: 'popup-gelap popup-tip', offset: 18, maxWidth: '300px' });
            tip.current.setLngLat([terbaru.lng, terbaru.lat]).setHTML(htmlKeterangan(terbaru)).addTo(m);
          },
        );
        ada.set(k.id, { m: new maplibregl.Marker({ element: el }).setLngLat([k.lng, k.lat]).addTo(m), kunci });
      }
    });
  }, [p.kejadian, p.terpilih]); // eslint-disable-line react-hooks/exhaustive-deps

  // ------------------------------------------------------------ penanda unit (bergerak tiap detik)
  useEffect(() => {
    saatSiap((m) => {
      const ada = mkUnit.current;
      const tampil = p.unit.filter((u) => p.lapisan.unitDiMarkas || u.status !== 'SIAP');
      const ids = new Set(tampil.map((u) => u.unit.id));
      for (const [id, x] of ada) if (!ids.has(id)) (x.m.remove(), ada.delete(id));
      // unit siap di markas yang sama disebar melingkar supaya tidak bertumpuk
      const perMarkas = new Map<string, number>();
      for (const u of tampil) {
        let pos: LngLatLike = [u.lng, u.lat];
        if (u.status === 'SIAP' || u.status === 'PERAWATAN') {
          const i = perMarkas.get(u.unit.markas) ?? 0;
          perMarkas.set(u.unit.markas, i + 1);
          const a = (i / 6) * 2 * Math.PI + 0.6;
          pos = [u.lng + Math.cos(a) * 0.0011, u.lat + Math.sin(a) * 0.0011];
        }
        const lama = ada.get(u.unit.id);
        if (lama && lama.status === u.status) {
          lama.m.setLngLat(pos);
          continue;
        }
        lama?.m.remove();
        const el = elUnit(u, () => cb.current.onPilihUnit(u.unit.id));
        ada.set(u.unit.id, { m: new maplibregl.Marker({ element: el }).setLngLat(pos).addTo(m), status: u.status });
      }
    });
  }, [p.unit, p.lapisan.unitDiMarkas]); // eslint-disable-line react-hooks/exhaustive-deps

  // ------------------------------------------------------------ terbang ke titik
  useEffect(() => {
    if (!p.terbang) return;
    saatSiap((m) => m.flyTo({ center: [p.terbang!.lng, p.terbang!.lat], zoom: p.terbang!.zoom ?? 15, speed: 1.4, essential: true }));
  }, [p.terbang?.t]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="absolute inset-0">
      <div ref={wadah} className="h-full w-full" />
    </div>
  );
}
