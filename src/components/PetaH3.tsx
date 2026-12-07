import L from 'leaflet';
import { useEffect, useMemo, type ReactNode } from 'react';
import { CircleMarker, MapContainer, Marker, Polygon, Popup, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import { PARAMS } from '../config/params';
import { batasSel, pusatSel } from '../lib/geo';
import type { Aset, LabelTampil } from '../types';
import { LencanaLabel } from './ui';

export interface SelPeta {
  h3: string;
  jenis: 'AKTIF' | 'RIWAYAT' | 'SOROT';
  tingkat?: number; // 1..5 untuk RIWAYAT
  popup?: ReactNode;
  judul?: string;
}

export interface TitikPeta {
  lat: number;
  lng: number;
  jenis: 'hasil' | 'kandidat';
  nomor?: number;
  judul?: string;
  onKlik?: () => void;
}

const ABU = ['#F0F0F0', '#CFCFCF', '#A6A6A6', '#7A7A7A', '#4A4A4A'];

const svgIkon = (svg: string, ukuran = 14) =>
  L.divIcon({ html: svg, className: 'ikon-aset', iconSize: [ukuran, ukuran], iconAnchor: [ukuran / 2, ukuran / 2] });

const IKON = {
  POS_PANTAU: svgIkon('<svg width="14" height="14" viewBox="0 0 14 14"><path d="M7 1.2 13.3 12.6H.7z" fill="#111" stroke="#fff" stroke-width="1.2"/></svg>'),
  RUMAH_POMPA_SIAP: svgIkon('<svg width="12" height="12" viewBox="0 0 12 12"><rect x="1" y="1" width="10" height="10" fill="#111" stroke="#fff" stroke-width="1.2"/></svg>', 12),
  RUMAH_POMPA_DIPAKAI: svgIkon('<svg width="12" height="12" viewBox="0 0 12 12"><rect x="1" y="1" width="10" height="10" fill="#D99A00" stroke="#111" stroke-width="1.4"/></svg>', 12),
  RUMAH_POMPA_RUSAK: svgIkon('<svg width="12" height="12" viewBox="0 0 12 12"><rect x="1.2" y="1.2" width="9.6" height="9.6" fill="#fff" stroke="#C8102E" stroke-width="2"/></svg>', 12),
  ARMADA: svgIkon('<svg width="12" height="12" viewBox="0 0 12 12"><circle cx="6" cy="6" r="4.6" fill="#111" stroke="#fff" stroke-width="1.2"/></svg>', 12),
};

const ikonNomor = (n: number, aktif: boolean) =>
  L.divIcon({
    className: 'ikon-aset',
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    html: `<div style="width:24px;height:24px;border-radius:12px;background:${aktif ? '#C8102E' : '#111'};color:#fff;font:700 12px/24px Inter,sans-serif;text-align:center;border:2px solid #fff;box-shadow:0 1px 3px rgba(0,0,0,.3)">${n}</div>`,
  });

function ikonAset(a: Aset) {
  if (a.jenis === 'POS_PANTAU') return IKON.POS_PANTAU;
  if (a.jenis === 'ARMADA') return IKON.ARMADA;
  return a.status === 'RUSAK' ? IKON.RUMAH_POMPA_RUSAK : a.status === 'DIPAKAI' ? IKON.RUMAH_POMPA_DIPAKAI : IKON.RUMAH_POMPA_SIAP;
}

function PindahPandang({ pusat, zoom }: { pusat?: [number, number]; zoom?: number }) {
  const map = useMap();
  useEffect(() => {
    const t = setTimeout(() => map.invalidateSize(), 120);
    return () => clearTimeout(t);
  }, [map]);
  // Pindah ke titik baru; tanpa titik (mis. pita RENDAH tanpa kandidat) kembali ke tampilan kota.
  useEffect(() => {
    if (pusat) map.flyTo(pusat, zoom ?? map.getZoom(), { duration: 0.6 });
    else if (zoom !== undefined) map.flyTo(PARAMS.MAP_CENTER, zoom, { duration: 0.6 });
  }, [map, pusat?.[0], pusat?.[1], zoom]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

function PenangkapKlik({ onKlik }: { onKlik: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onKlik(e.latlng.lat, e.latlng.lng) });
  return null;
}

export default function PetaH3({
  sel = [],
  aset = [],
  titik = [],
  pusat,
  zoom,
  tinggi = 420,
  onKlikPeta,
  label = 'CONTOH',
  legenda = true,
  kursorSilang = false,
}: {
  sel?: SelPeta[];
  aset?: Aset[];
  titik?: TitikPeta[];
  pusat?: [number, number];
  zoom?: number;
  tinggi?: number | string;
  onKlikPeta?: (lat: number, lng: number) => void;
  label?: LabelTampil;
  legenda?: boolean;
  kursorSilang?: boolean;
}) {
  const urutSel = useMemo(() => {
    const rank = { RIWAYAT: 0, AKTIF: 1, SOROT: 2 };
    return [...sel].sort((a, b) => rank[a.jenis] - rank[b.jenis]);
  }, [sel]);

  return (
    <div className={`relative overflow-hidden rounded-b-lg ${kursorSilang ? '[&_.leaflet-container]:cursor-crosshair' : ''}`} style={{ height: tinggi }}>
      <MapContainer
        center={pusat ?? PARAMS.MAP_CENTER}
        zoom={zoom ?? PARAMS.MAP_ZOOM_KOTA}
        minZoom={10}
        style={{ height: '100%', width: '100%' }}
        scrollWheelZoom
      >
        <TileLayer url={PARAMS.BASEMAP.url} maxZoom={19} crossOrigin className="peta-dasar" attribution={PARAMS.BASEMAP.atribusi} />
        <PindahPandang pusat={pusat} zoom={zoom} />
        {onKlikPeta && <PenangkapKlik onKlik={onKlikPeta} />}

        {urutSel.map((s) => (
          <Polygon
            key={`${s.jenis}-${s.h3}`}
            positions={batasSel(s.h3)}
            pathOptions={
              s.jenis === 'AKTIF'
                ? { color: '#C8102E', weight: 2, fillColor: '#C8102E', fillOpacity: 0.55 }
                : s.jenis === 'SOROT'
                  ? { color: '#111', weight: 2.5, dashArray: '5 4', fillColor: '#111', fillOpacity: 0.06 }
                  : { stroke: false, fillColor: ABU[Math.max(0, (s.tingkat ?? 1) - 1)], fillOpacity: 0.9 }
            }
          >
            {s.judul && <Tooltip sticky>{s.judul}</Tooltip>}
            {s.popup && <Popup>{s.popup}</Popup>}
          </Polygon>
        ))}

        {/* titik penanda kejadian aktif agar tetap terlihat pada zoom kota */}
        {urutSel
          .filter((s) => s.jenis === 'AKTIF')
          .map((s) => {
            const p = pusatSel(s.h3);
            return (
              <CircleMarker key={`dot-${s.h3}`} center={[p.lat, p.lng]} radius={6} pathOptions={{ color: '#fff', weight: 2, fillColor: '#C8102E', fillOpacity: 1 }}>
                {s.judul && <Tooltip direction="top" offset={[0, -6]}>{s.judul}</Tooltip>}
                {s.popup && <Popup>{s.popup}</Popup>}
              </CircleMarker>
            );
          })}

        {aset.map((a) => (
          <Marker key={a.asset_id} position={[a.lat, a.lng]} icon={ikonAset(a)}>
            <Tooltip direction="top" offset={[0, -6]}>
              <b>{a.nama}</b>
              <br />
              {a.asset_id} · {a.status} · {a.pd_pemilik}
            </Tooltip>
          </Marker>
        ))}

        {titik.map((t, i) =>
          t.jenis === 'kandidat' ? (
            <Marker
              key={`k-${i}`}
              position={[t.lat, t.lng]}
              icon={ikonNomor(t.nomor ?? i + 1, false)}
              eventHandlers={t.onKlik ? { click: t.onKlik } : undefined}
            >
              {t.judul && <Tooltip direction="top" offset={[0, -10]}>{t.judul}</Tooltip>}
            </Marker>
          ) : (
            <CircleMarker key={`h-${i}`} center={[t.lat, t.lng]} radius={7} pathOptions={{ color: '#fff', weight: 2, fillColor: '#C8102E', fillOpacity: 1 }}>
              {t.judul && <Tooltip direction="top" offset={[0, -8]} permanent>{t.judul}</Tooltip>}
            </CircleMarker>
          ),
        )}
      </MapContainer>

      <div className="pointer-events-none absolute right-2 top-2 z-[500]">
        <LencanaLabel label={label} />
      </div>
      {legenda && (
        <div className="pointer-events-none absolute bottom-2 left-2 z-[500] flex flex-wrap items-center gap-x-3 gap-y-1 rounded bg-white/90 px-2 py-1 text-[11px] text-ink shadow-sm">
          <span className="flex items-center gap-1">
            <i className="inline-block h-2.5 w-2.5 bg-accent" /> aktif
          </span>
          <span className="flex items-center gap-1">
            <i className="inline-block h-2.5 w-6 bg-gradient-to-r from-g1 via-g3 to-g5" /> sering tergenang (90 hari)
          </span>
          <span>▲ pos pantau</span>
          <span>■ rumah pompa</span>
          <span>● armada</span>
        </div>
      )}
    </div>
  );
}
