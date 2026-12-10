import L from 'leaflet';
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { CircleMarker, MapContainer, Marker, Polygon, Polyline, Popup, TileLayer, Tooltip, useMap, useMapEvents, ZoomControl } from 'react-leaflet';
import { NAMA_PD, PARAMS } from '../config/params';
import { batasSel, pusatSel } from '../lib/geo';
import { WARNA_NADA, type Nada } from '../lib/kalimat';
import type { Aset, LabelTampil } from '../types';
import { svgIkon as svgGaris, type NamaIkon } from './Ikon';
import { LencanaLabel } from './ui';

export interface SelPeta {
  h3: string;
  jenis: 'AKTIF' | 'RIWAYAT' | 'SOROT';
  tingkat?: number; // 1..5 untuk RIWAYAT
  popup?: ReactNode;
  judul?: ReactNode;
  // tambahan (dasbor dispatch)
  nada?: Nada; // warna status
  ikon?: NamaIkon; // ikon jenis kejadian di dalam penanda
  /** Lencana proses kecil di pojok penanda; berkedip bila unit belum tiba (tanpa GPS). */
  fase?: { ikon: NamaIkon; kedip: boolean };
  dipilih?: boolean;
  baru?: boolean;
  onKlik?: () => void;
  onSorot?: (masuk: boolean) => void;
}

const cacheIkon = new Map<string, L.DivIcon>();
function ikonKejadian(s: SelPeta): L.DivIcon {
  const nada = s.nada ?? 'MERAH';
  const kunci = `${nada}|${!!s.dipilih}|${!!s.baru}|${s.ikon}|${s.fase?.ikon}|${s.fase?.kedip}`;
  let ikon = cacheIkon.get(kunci);
  if (!ikon) {
    const tenang = nada === 'NORMAL' || nada === 'SELESAI';
    const lencana = s.fase
      ? `<span class="lencana ${s.fase.kedip ? 'kedip' : ''}">${svgGaris(s.fase.ikon, 10, '#111', 2.6)}</span>`
      : '';
    ikon = L.divIcon({
      className: 'ikon-aset',
      iconSize: [34, 34],
      iconAnchor: [17, 17],
      html: `<div class="penanda-kejadian v2 ${tenang ? 'tenang' : ''} ${s.dipilih ? 'dipilih' : ''}" style="--w:${WARNA_NADA[nada]}">${
        nada === 'SELESAI' ? '' : '<span class="cincin"></span>'
      }${s.baru ? '<span class="gelombang"></span>' : ''}<span class="inti">${s.ikon ? svgGaris(s.ikon, 14, '#fff', 2.4) : ''}</span>${lencana}</div>`,
    });
    cacheIkon.set(kunci, ikon);
  }
  return ikon;
}

function PantauUkuran({ kunci }: { kunci?: string | number | boolean }) {
  const map = useMap();
  useEffect(() => {
    const a = setTimeout(() => map.invalidateSize(), 60);
    const b = setTimeout(() => map.invalidateSize(), 380);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [map, kunci]);
  return null;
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

const divIkon = (html: string, ukuran: number) =>
  L.divIcon({ html, className: 'ikon-aset', iconSize: [ukuran, ukuran], iconAnchor: [ukuran / 2, ukuran / 2] });

const kotak = (latar: string, garis: string, ikon: string, bulat = false, sorot = false) =>
  `<div class="aset ${sorot ? 'aset-sorot' : ''}" style="width:20px;height:20px;border-radius:${bulat ? '10px' : '5px'};background:${latar};border:1.5px solid ${garis};display:flex;align-items:center;justify-content:center;box-shadow:0 1px 3px rgba(0,0,0,.3)">${ikon}</div>`;

const cacheAset = new Map<string, L.DivIcon>();
function ikonAset(a: Aset, sorot: boolean): L.DivIcon {
  const kunci = `${a.jenis}|${a.status}|${sorot}`;
  let i = cacheAset.get(kunci);
  if (i) return i;
  if (a.jenis === 'POS_PANTAU') i = divIkon(kotak('#fff', '#111', svgGaris('target', 11, '#111', 2.4), true, sorot), 20);
  else if (a.jenis === 'ARMADA') i = divIkon(kotak('#111', '#fff', svgGaris('truk', 11), true, sorot), 20);
  else if (a.status === 'RUSAK') i = divIkon(kotak('#fff', '#C8102E', svgGaris('pompa', 11, '#C8102E', 2.4), false, sorot), 20);
  else if (a.status === 'DIPAKAI') i = divIkon(kotak('#D99A00', '#111', svgGaris('pompa', 11, '#111', 2.4), false, sorot), 20);
  else i = divIkon(kotak('#111', '#fff', svgGaris('pompa', 11, '#fff', 2.4), false, sorot), 20);
  cacheAset.set(kunci, i);
  return i;
}

const NAMA_JENIS_ASET: Record<Aset['jenis'], string> = { RUMAH_POMPA: 'Rumah pompa', POMPA: 'Pompa', POS_PANTAU: 'Pos pantau', ARMADA: 'Armada' };
const KATA_STATUS: Record<Aset['status'], string> = { SIAP: 'Siap dipakai', DIPAKAI: 'Sedang dipakai', RUSAK: 'Rusak' };

const ikonNomor = (n: number, aktif: boolean) =>
  L.divIcon({
    className: 'ikon-aset',
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    html: `<div style="width:24px;height:24px;border-radius:12px;background:${aktif ? '#C8102E' : '#111'};color:#fff;font:700 12px/24px Inter,sans-serif;text-align:center;border:2px solid #fff;box-shadow:0 1px 3px rgba(0,0,0,.3)">${n}</div>`,
  });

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
  ukuranKunci,
  posisiZoom = 'topleft',
  sorotH3 = null,
  asetSorot = [],
  garisBatas,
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
  posisiZoom?: 'topleft' | 'topright' | 'bottomright';
  kursorSilang?: boolean;
  ukuranKunci?: string | number | boolean;
  /** Sel yang sedang disorot (mis. kartu di daftar sedang di-hover): penandanya membesar. */
  sorotH3?: string | null;
  /** Aset yang disorot (mis. rumah pompa terdekat kejadian terpilih): diberi cincin berdenyut. */
  asetSorot?: string[];
  /** Garis putus-putus batas wilayah (mis. batas Kota Surabaya), [lat, lng][] per cincin. */
  garisBatas?: [number, number][][];
}) {
  const urutSel = useMemo(() => {
    const rank = { RIWAYAT: 0, AKTIF: 1, SOROT: 2 };
    // Satu sel hanya digambar sekali per jenis lapisan (dua kejadian di sel yang sama → yang pertama dipakai).
    const ada = new Set<string>();
    const unik = sel.filter((s) => {
      const kunci = `${s.jenis}-${s.h3}`;
      if (ada.has(kunci)) return false;
      ada.add(kunci);
      return true;
    });
    return unik.sort((a, b) => rank[a.jenis] - rank[b.jenis]);
  }, [sel]);

  // Sorotan diterapkan lewat kelas CSS pada elemen penanda (ikon tidak dibuat ulang → tidak berkedip).
  const penanda = useRef(new Map<string, L.Marker>());
  useEffect(() => {
    for (const [h3, m] of penanda.current) m.getElement()?.classList.toggle('penanda-disorot', h3 === sorotH3);
  }, [sorotH3, sel]);
  const setAsetSorot = new Set(asetSorot);

  return (
    <div className={`relative overflow-hidden rounded-b-lg ${kursorSilang ? '[&_.leaflet-container]:cursor-crosshair' : ''}`} style={{ height: tinggi }}>
      <MapContainer
        center={pusat ?? PARAMS.MAP_CENTER}
        zoom={zoom ?? PARAMS.MAP_ZOOM_KOTA}
        minZoom={10}
        style={{ height: '100%', width: '100%' }}
        scrollWheelZoom
        zoomControl={false}
      >
        <ZoomControl position={posisiZoom} />
        <TileLayer url={PARAMS.BASEMAP.url} maxZoom={19} crossOrigin className="peta-dasar" attribution={PARAMS.BASEMAP.atribusi} />
        <PindahPandang pusat={pusat} zoom={zoom} />
        {onKlikPeta && <PenangkapKlik onKlik={onKlikPeta} />}
        <PantauUkuran kunci={ukuranKunci} />
        {garisBatas && (
          <Polyline positions={garisBatas} interactive={false} pathOptions={{ color: '#111', weight: 2, opacity: 0.7, dashArray: '6 5' }} />
        )}

        {urutSel.map((s) => (
          <Polygon
            key={`${s.jenis}-${s.h3}`}
            positions={batasSel(s.h3)}
            eventHandlers={{
              ...(s.onKlik ? { click: s.onKlik } : {}),
              // Sel riwayat menebal saat disentuh kursor agar terasa bisa dijelajahi.
              ...(s.jenis === 'RIWAYAT'
                ? {
                    mouseover: (e: L.LeafletMouseEvent) => (e.target as L.Polygon).setStyle({ stroke: true, color: '#111', weight: 2, fillOpacity: 1 }),
                    mouseout: (e: L.LeafletMouseEvent) => (e.target as L.Polygon).setStyle({ stroke: false, fillOpacity: 0.9 }),
                  }
                : {}),
            }}
            pathOptions={
              s.jenis === 'AKTIF'
                ? s.nada
                  ? { color: WARNA_NADA[s.nada], weight: s.dipilih ? 3 : 1.5, fillColor: WARNA_NADA[s.nada], fillOpacity: s.dipilih ? 0.35 : 0.18 }
                  : { color: '#C8102E', weight: 2, fillColor: '#C8102E', fillOpacity: 0.55 }
                : s.jenis === 'SOROT'
                  ? { color: '#111', weight: 2.5, dashArray: '5 4', fillColor: '#111', fillOpacity: 0.06 }
                  : { stroke: false, fillColor: ABU[Math.max(0, (s.tingkat ?? 1) - 1)], fillOpacity: 0.9 }
            }
          >
            {s.judul && s.jenis !== 'AKTIF' && <Tooltip sticky>{s.judul}</Tooltip>}
            {s.popup && <Popup>{s.popup}</Popup>}
          </Polygon>
        ))}

        {aset.map((a) => (
          <Marker key={a.asset_id} position={[a.lat, a.lng]} icon={ikonAset(a, setAsetSorot.has(a.asset_id))} zIndexOffset={setAsetSorot.has(a.asset_id) ? 400 : 0}>
            <Tooltip direction="top" offset={[0, -10]}>
              <b>{a.nama}</b>
              <br />
              {KATA_STATUS[a.status]}
            </Tooltip>
            <Popup>
              <div className="min-w-[180px] space-y-1">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">{NAMA_JENIS_ASET[a.jenis]}</div>
                <div className="text-[14px] font-bold leading-tight">{a.nama}</div>
                <div className="flex items-center gap-1.5">
                  <span
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ background: a.status === 'SIAP' ? '#1F8A4C' : a.status === 'DIPAKAI' ? '#D99A00' : '#C8102E' }}
                  />
                  {KATA_STATUS[a.status]}
                </div>
                <div className="text-muted">
                  Milik {NAMA_PD[a.pd_pemilik]} · {a.asset_id}
                </div>
                <div className="text-[11px] text-muted">Data {a.label_data === 'CONTOH' ? 'contoh' : a.label_data.toLowerCase()}{a.sumber ? ` · ${a.sumber}` : ''}</div>
              </div>
            </Popup>
          </Marker>
        ))}

        {/* penanda kejadian aktif agar tetap terlihat pada zoom kota */}
        {urutSel
          .filter((s) => s.jenis === 'AKTIF')
          .map((s) => {
            const p = pusatSel(s.h3);
            if (s.nada) {
              return (
                <Marker
                  key={`dot-${s.h3}`}
                  ref={(m) => {
                    if (m) penanda.current.set(s.h3, m);
                    else penanda.current.delete(s.h3);
                  }}
                  position={[p.lat, p.lng]}
                  icon={ikonKejadian(s)}
                  zIndexOffset={s.dipilih ? 1000 : s.nada === 'MERAH' ? 500 : 100}
                  eventHandlers={{
                    ...(s.onKlik ? { click: s.onKlik } : {}),
                    ...(s.onSorot ? { mouseover: () => s.onSorot!(true), mouseout: () => s.onSorot!(false) } : {}),
                  }}
                >
                  {s.judul && (
                    <Tooltip direction="top" offset={[0, -18]} className="tooltip-kejadian">
                      {s.judul}
                    </Tooltip>
                  )}
                  {s.popup && <Popup>{s.popup}</Popup>}
                </Marker>
              );
            }
            return (
              <CircleMarker key={`dot-${s.h3}`} center={[p.lat, p.lng]} radius={6} pathOptions={{ color: '#fff', weight: 2, fillColor: '#C8102E', fillOpacity: 1 }}>
                {s.judul && <Tooltip direction="top" offset={[0, -6]}>{s.judul}</Tooltip>}
                {s.popup && <Popup>{s.popup}</Popup>}
              </CircleMarker>
            );
          })}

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
            <i className="inline-block h-2.5 w-6 bg-gradient-to-r from-g1 via-g3 to-g5" /> sering terjadi (90 hari)
          </span>
          <span>◎ pos pantau</span>
          <span>■ rumah pompa</span>
        </div>
      )}
    </div>
  );
}
