// Peta 3D untuk layar CC112 dan HP petugas: MapLibre GL + peta dasar OpenFreeMap (tanpa API key),
// gedung 3D dari data OpenStreetMap, warna lalu lintas per jam (perkiraan pola jam, lihat lib/lalin.ts),
// posko, kejadian, rute, garis "mencari bantuan", semua sarana (damkar, faskes, rumah pompa, pos pantau),
// warna per kelurahan (siaga cuaca / risiko banjir), dan garis patahan aktif.
// Kejadian = pin MERAH. Fasilitas = ikon KOTAK berwarna netral, supaya tidak tertukar.
// Tidak ada GPS armada: peta tidak menggambar kendaraan bergerak. Status unit datang dari laporan petugas.

import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import urlWorker from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import type { Feature, FeatureCollection } from 'geojson';
import { useEffect, useMemo, useRef, useState } from 'react';
import { batasKelurahan } from '../data';
import { PATAHAN } from '../data/bpbd';
import { FASILITAS, INFO_FASILITAS, type JenisFasilitas } from '../lib/fasilitas';
import { OPD } from '../lib/unit';
import { geojsonLalin, WARNA_LALIN } from '../lib/lalin';
import type { Graf } from '../lib/rute';
import type { Skala } from '../config/kebutuhan';
import { svgIkon, type NamaIkon } from './Ikon';

maplibregl.setWorkerUrl(urlWorker);

export const GAYA_PETA = 'https://tiles.openfreemap.org/styles/positron';
const PUSAT_KOTA: [number, number] = [112.7421, -7.2735];
type LatLng = [number, number];

export interface PenandaPosko {
  id: string;
  lat: number;
  lng: number;
  nama: string;
  /** personel siap; '+' untuk posko usulan baru */
  siap: number | string;
  total: number;
  keadaan: 'biasa' | 'dipindai' | 'terpilih' | 'redup';
  warna?: string;
}
export interface PenandaKejadian {
  id: string;
  lat: number;
  lng: number;
  ikon: NamaIkon;
  skala: Skala;
  judul: string;
  /** teks pendek di atas pin saat terpilih */
  label: string;
  berdenyut: boolean;
  aktif?: boolean;
  /** kejadian lain sedang dibuka */
  redup?: boolean;
  /** status yang tertulis di bawah pin, mis. "Menuju, 4 mnt" */
  status?: { teks: string; warna: string; berkedip?: boolean };
}
export interface PenandaMitra {
  id: string;
  lat: number;
  lng: number;
  jenis: 'damkar' | 'faskes' | 'pompa';
  nama: string;
}
/** Alat EWS di rumah pompa: angka muka air, merah berdenyut saat alarm. */
export interface PenandaEWS {
  id: string;
  lat: number;
  lng: number;
  judul: string;
  teks: string;
  warna: string;
  alarm: boolean;
}
export interface GarisRute {
  id: string;
  titik: LatLng[];
  warna: string;
  tebal: number;
  /** jeda sebelum mulai digambar (ms) */
  tunda?: number;
  redup?: boolean;
  /** geser ke samping (px) agar rute dua OPD di jalan yang sama tetap terlihat */
  geser?: number;
  /** GERAK = unit sedang menuju lokasi (garis mengalir + panah), RENCANA = belum berangkat (putus-putus) */
  gaya?: 'GERAK' | 'RENCANA';
}
/** Lencana status satu unit di titik asalnya (posko, pos damkar, RS). Dari tombol petugas, bukan GPS. */
export interface PenandaLacak {
  id: string;
  lat: number;
  lng: number;
  teks: string;
  warna: string;
  /** langkah selesai dari total langkah */
  maju: number;
  total: number;
  berkedip: boolean;
  /** letak lencana terhadap titiknya: menjauh dari lokasi kejadian supaya tidak bertumpuk */
  sisi: 'atas' | 'bawah' | 'kiri' | 'kanan';
}
export interface WarnaWilayah {
  /** berubah bila isinya berubah */
  kunci: string;
  /** kode kelurahan → warna, kepekatan, dan keterangan saat diklik */
  nilai: Map<string, { warna: string; pekat: number; teks: string }>;
}
export interface GarisPindai {
  id: string;
  dari: LatLng;
  ke: LatLng;
  tunda: number;
}
export interface Kamera {
  /** kamera bergerak setiap kunci berubah */
  kunci: string;
  pusat?: LatLng;
  zoom?: number;
  batas?: LatLng[];
  pitch?: number;
  bearing?: number;
  padding?: number | { top: number; bottom: number; left: number; right: number };
}

interface Props {
  graf: Graf | null;
  jamLalin: number;
  lalin: boolean;
  tigaD: boolean;
  posko: PenandaPosko[];
  kejadian?: PenandaKejadian[];
  /** lokasi panggilan yang sedang ditangani */
  titik?: { lat: number; lng: number; ikon: NamaIkon } | null;
  kelurahan?: string | null;
  mitra?: PenandaMitra[];
  rute?: GarisRute[];
  pindai?: GarisPindai[];
  lacak?: PenandaLacak[];
  ews?: PenandaEWS[];
  onPilihEWS?: (id: string) => void;
  kamera?: Kamera | null;
  onKlik?: (lat: number, lng: number) => void;
  onPilihKejadian?: (id: string) => void;
  /** sarana yang ditampilkan sebagai ikon kotak kecil (posko lewat prop `posko`) */
  sarana?: Exclude<JenisFasilitas, 'posko'>[];
  wilayah?: WarnaWilayah | null;
  patahan?: boolean;
  /** isi jendela kecil saat fasilitas diklik */
  isiPopup?: (id: string) => string;
  /** terbang ke fasilitas ini dan buka jendela kecilnya setiap `kunci` berubah */
  sorot?: { kunci: string; id: string } | null;
  /** ruang yang tertutup panel (px), agar titik tujuan jatuh di bagian peta yang terlihat */
  ruang?: { top: number; bottom: number; left: number; right: number };
  kontrol?: boolean;
  className?: string;
}

/** Warna usulan titik pos baru (halaman Analitik). */
export const WARNA_USULAN = '#15803D';

const SARANA: Exclude<JenisFasilitas, 'posko'>[] = ['pantau', 'pompa', 'faskes', 'damkar'];

/** Pola putus-putus berurutan: bila diputar, garis tampak mengalir dari pos ke lokasi. */
const LANGKAH_ALIR: number[][] = [
  [0, 4, 3], [0.5, 4, 2.5], [1, 4, 2], [1.5, 4, 1.5], [2, 4, 1], [2.5, 4, 0.5], [3, 4, 0],
  [0, 0.5, 3, 3.5], [0, 1, 3, 3], [0, 1.5, 3, 2.5], [0, 2, 3, 2], [0, 2.5, 3, 1.5], [0, 3, 3, 1], [0, 3.5, 3, 0.5],
];

const kosong = (): FeatureCollection => ({ type: 'FeatureCollection', features: [] });
const keLngLat = (p: LatLng): [number, number] => [p[1], p[0]];

/** Potong garis sampai porsi panjang tertentu (0..1), untuk animasi menggambar rute. */
function potong(titik: LatLng[], porsi: number): LatLng[] {
  if (porsi >= 1 || titik.length < 2) return titik;
  const seg: number[] = [];
  let total = 0;
  for (let i = 1; i < titik.length; i++) {
    const d = Math.hypot(titik[i][0] - titik[i - 1][0], (titik[i][1] - titik[i - 1][1]) * 0.99);
    seg.push(d);
    total += d;
  }
  let sisa = total * Math.max(0, porsi);
  const hasil: LatLng[] = [titik[0]];
  for (let i = 1; i < titik.length; i++) {
    if (sisa >= seg[i - 1]) {
      hasil.push(titik[i]);
      sisa -= seg[i - 1];
    } else {
      const f = seg[i - 1] ? sisa / seg[i - 1] : 0;
      hasil.push([titik[i - 1][0] + (titik[i][0] - titik[i - 1][0]) * f, titik[i - 1][1] + (titik[i][1] - titik[i - 1][1]) * f]);
      break;
    }
  }
  return hasil;
}

type Simpanan = Map<string, { m: maplibregl.Marker; el: HTMLElement; tanda: string }>;

/**
 * Samakan penanda HTML di peta dengan daftar terbaru (tambah, ubah, hapus) tanpa membuat ulang semuanya.
 * `isi` hanya boleh mengubah isi elemen (innerHTML/title): kelas elemen luar milik MapLibre
 * (.maplibregl-marker, position: absolute); menimpanya membuat penanda bergeser dari titiknya.
 */
function sinkron<T extends { id: string; lat: number; lng: number }>(
  peta: maplibregl.Map,
  simpan: Simpanan,
  daftar: T[],
  tanda: (x: T) => string,
  isi: (el: HTMLElement, x: T) => void,
  klik?: (x: T) => void,
  anchor: 'center' | 'bottom' = 'center',
) {
  const ada = new Set<string>();
  for (const x of daftar) {
    ada.add(x.id);
    const t = tanda(x);
    const lama = simpan.get(x.id);
    if (lama) {
      lama.m.setLngLat([x.lng, x.lat]);
      if (lama.tanda !== t) {
        isi(lama.el, x);
        lama.tanda = t;
      }
      continue;
    }
    const el = document.createElement('div');
    isi(el, x);
    if (klik) {
      el.style.cursor = 'pointer';
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        klik(x);
      });
    }
    const m = new maplibregl.Marker({ element: el, anchor }).setLngLat([x.lng, x.lat]).addTo(peta);
    simpan.set(x.id, { m, el, tanda: t });
  }
  for (const [id, v] of simpan) {
    if (!ada.has(id)) {
      v.m.remove();
      simpan.delete(id);
    }
  }
}

export default function Peta3D(p: Props) {
  const wadah = useRef<HTMLDivElement>(null);
  const petaRef = useRef<maplibregl.Map | null>(null);
  // naik setiap gaya peta selesai dimuat (juga setelah konteks WebGL pulih): efek di bawah menggambar ulang
  const [gaya, setGaya] = useState(0);
  const siap = gaya > 0;
  const [galat, setGalat] = useState<string | null>(null);
  const klikRef = useRef(p.onKlik);
  klikRef.current = p.onKlik;
  const pilihRef = useRef(p.onPilihKejadian);
  pilihRef.current = p.onPilihKejadian;
  const pilihEwsRef = useRef(p.onPilihEWS);
  pilihEwsRef.current = p.onPilihEWS;
  const popupRef = useRef(p.isiPopup);
  popupRef.current = p.isiPopup;
  const wilayahRef = useRef(p.wilayah);
  wilayahRef.current = p.wilayah;
  const popup = useRef<maplibregl.Popup | null>(null);
  const ruangRef = useRef(p.ruang);
  ruangRef.current = p.ruang;
  const bukaPopup = (lat: number, lng: number, html: string, geser = true) => {
    const peta = petaRef.current;
    if (!peta) return;
    popup.current?.remove();
    popup.current = new maplibregl.Popup({ anchor: 'bottom', offset: 16, maxWidth: '280px', closeButton: true }).setLngLat([lng, lat]).setHTML(html).addTo(peta);
    if (!geser) return;
    // popup tidak boleh tertutup panel di tepi peta: geser peta secukupnya
    const r = ruangRef.current ?? { top: 0, bottom: 0, left: 0, right: 0 };
    const k = popup.current.getElement().getBoundingClientRect();
    const w = peta.getContainer().getBoundingClientRect();
    const dx = Math.min(0, k.left - w.left - r.left - 8) || Math.max(0, k.right - w.right + r.right + 8);
    const dy = Math.min(0, k.top - w.top - r.top - 8) || Math.max(0, k.bottom - w.bottom + r.bottom + 8);
    if (dx || dy) peta.panBy([dx, dy], { duration: 450 });
  };
  const bukaFasilitas = (id: string, geser = true) => {
    const f = FASILITAS.find((x) => x.id === id);
    if (f && popupRef.current) bukaPopup(f.lat, f.lng, popupRef.current(id), geser);
  };
  const penanda = useRef({ posko: new Map(), kejadian: new Map(), mitra: new Map(), titik: new Map(), lacak: new Map(), ews: new Map() } as Record<string, Simpanan>);

  // ------------------------------------------------------------ buat peta sekali
  useEffect(() => {
    if (!wadah.current) return;
    setGaya(0);
    let peta: maplibregl.Map;
    try {
      peta = new maplibregl.Map({
        container: wadah.current,
        style: GAYA_PETA,
        center: PUSAT_KOTA,
        zoom: 11.4,
        pitch: p.tigaD ? 48 : 0,
        bearing: p.tigaD ? -14 : 0,
        maxPitch: 70,
        minZoom: 9.5,
        maxBounds: [
          [111.9, -7.9],
          [113.6, -6.6],
        ],
        attributionControl: { compact: true },
      });
    } catch {
      setGalat('Peta tidak dapat ditampilkan di browser ini (WebGL tidak aktif). Coba Chrome atau Edge terbaru.');
      return;
    }
    petaRef.current = peta;
    if (p.kontrol !== false) peta.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
    peta.on('style.load', () => {
      if (!peta.getSource('lalin')) siapkanLapisan(peta);
      setGaya((g) => g + 1);
    });
    peta.on('error', (e) => {
      // tile yang gagal dimuat tidak menghentikan peta; cukup dicatat
      if (import.meta.env.DEV) console.warn('peta:', e.error?.message);
    });
    peta.on('click', (e) => {
      // sedang menandai lokasi penelepon: klik selalu berarti "di sini"
      if (klikRef.current) return klikRef.current(e.lngLat.lat, e.lngLat.lng);
      if (!peta.getLayer('sarana')) return;
      const kotak: [maplibregl.PointLike, maplibregl.PointLike] = [
        [e.point.x - 7, e.point.y - 7],
        [e.point.x + 7, e.point.y + 7],
      ];
      const f = peta.queryRenderedFeatures(kotak, { layers: ['sarana'] })[0];
      if (f) return bukaFasilitas(String(f.properties.id));
      const w = wilayahRef.current ? peta.queryRenderedFeatures(e.point, { layers: ['wilayah-isi'] })[0] : undefined;
      const teks = w && wilayahRef.current?.nilai.get(String(w.properties.kode))?.teks;
      if (teks) bukaPopup(e.lngLat.lat, e.lngLat.lng, teks);
    });
    for (const l of ['sarana'] as const) {
      peta.on('mouseenter', l, () => !klikRef.current && (peta.getCanvas().style.cursor = 'pointer'));
      peta.on('mouseleave', l, () => !klikRef.current && (peta.getCanvas().style.cursor = ''));
    }
    const ro = new ResizeObserver(() => peta.resize());
    ro.observe(wadah.current);
    const simpanan = penanda.current;
    return () => {
      ro.disconnect();
      for (const s of Object.values(simpanan)) s.clear();
      peta.remove();
      petaRef.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ------------------------------------------------------------ lalu lintas
  const jam = Math.floor(p.jamLalin);
  const dataLalin = useMemo(() => (p.graf ? geojsonLalin(p.graf, jam) : null), [p.graf, jam]);
  useEffect(() => {
    const peta = petaRef.current;
    if (!siap || !peta) return;
    const src = peta.getSource('lalin') as maplibregl.GeoJSONSource | undefined;
    if (dataLalin) src?.setData(dataLalin as unknown as FeatureCollection);
    peta.setLayoutProperty('lalin', 'visibility', p.lalin ? 'visible' : 'none');
  }, [gaya, dataLalin, p.lalin]);

  // ------------------------------------------------------------ 2D / 3D
  useEffect(() => {
    const peta = petaRef.current;
    if (!siap || !peta) return;
    peta.setLayoutProperty('gedung-3d', 'visibility', p.tigaD ? 'visible' : 'none');
    peta.easeTo({ pitch: p.tigaD ? 50 : 0, bearing: p.tigaD ? peta.getBearing() || -14 : 0, duration: 900 });
  }, [gaya, p.tigaD]);

  // ------------------------------------------------------------ kelurahan yang disorot
  useEffect(() => {
    const peta = petaRef.current;
    if (!siap || !peta) return;
    const cincin = p.kelurahan ? batasKelurahan(p.kelurahan) : [];
    (peta.getSource('kelurahan') as maplibregl.GeoJSONSource).setData({
      type: 'FeatureCollection',
      features: cincin.map((c) => ({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [c.map(keLngLat)] } })),
    });
  }, [gaya, p.kelurahan]);

  // ------------------------------------------------------------ penanda posko
  useEffect(() => {
    const peta = petaRef.current;
    if (!peta) return;
    sinkron(
      peta,
      penanda.current.posko,
      p.posko,
      (x) => `${x.keadaan}|${x.siap}|${x.warna ?? ''}`,
      (el, x) => {
        el.title = x.total ? `${x.nama}: ${x.siap} dari ${x.total} personel siap` : x.nama;
        el.innerHTML = `<div class="pk-posko ${x.keadaan}" style="--w:${x.warna ?? '#1E3A8A'}"><div class="pk-posko-bulat">${svgIkon('perisai', 15, '#fff', 2.3)}<span class="pk-posko-angka">${x.siap}</span></div><div class="pk-posko-nama">${x.nama.replace('Posko Terpadu ', '')}</div></div>`;
      },
      (x) => {
        // saat menandai lokasi penelepon, posko tidak membuka jendela
        if (!klikRef.current) bukaFasilitas(x.id);
      },
    );
  }, [p.posko, gaya]);

  // ------------------------------------------------------------ penanda kejadian berjalan
  useEffect(() => {
    const peta = petaRef.current;
    if (!peta) return;
    sinkron(
      peta,
      penanda.current.kejadian,
      p.kejadian ?? [],
      (x) => `${x.skala}|${x.ikon}|${x.berdenyut}|${x.aktif}|${x.label}|${x.redup}|${x.status?.teks}|${x.status?.warna}`,
      (el, x) => {
        el.title = x.judul;
        el.style.zIndex = x.aktif ? '6' : '4';
        el.innerHTML = `<div class="pk-pin ${x.skala}${x.berdenyut ? ' denyut' : ''}${x.aktif ? ' aktif' : ''}${x.redup ? ' redup' : ''}"><span class="pk-pin-riak"></span><div class="pk-pin-tetes"><span>${svgIkon(x.ikon, 15, '#fff', 2.4)}</span></div><div class="pk-pin-label">${x.label.replace(/[&<>]/g, '')}</div>${x.status ? `<div class="pk-pin-status${x.status.berkedip ? ' kedip' : ''}" style="--w:${x.status.warna}">${x.status.teks}</div>` : ''}</div>`;
      },
      (x) => pilihRef.current?.(x.id),
      'bottom',
    );
  }, [p.kejadian, gaya]);

  // ------------------------------------------------------------ lencana status unit di titik asalnya
  useEffect(() => {
    const peta = petaRef.current;
    if (!peta) return;
    sinkron(
      peta,
      penanda.current.lacak,
      p.lacak ?? [],
      (x) => `${x.teks}|${x.warna}|${x.maju}|${x.berkedip}|${x.sisi}`,
      (el, x) => {
        el.style.zIndex = '5';
        el.style.pointerEvents = 'none';
        const batang = Array.from({ length: x.total }, (_, i) => `<i class="${i < x.maju ? 'sudah' : ''}${x.berkedip && i === x.maju - 1 ? ' kedip' : ''}"></i>`).join('');
        el.innerHTML = `<div class="pk-lacak-letak ${x.sisi}"><div class="pk-lacak" style="--w:${x.warna}"><b>${x.teks}</b><span>${batang}</span></div></div>`;
      },
    );
  }, [p.lacak, gaya]);

  // ------------------------------------------------------------ alat EWS banjir
  useEffect(() => {
    const peta = petaRef.current;
    if (!peta) return;
    sinkron(
      peta,
      penanda.current.ews,
      p.ews ?? [],
      (x) => `${x.teks}|${x.warna}|${x.alarm}`,
      (el, x) => {
        el.title = x.judul;
        el.style.zIndex = x.alarm ? '5' : '2';
        // kelas alarm dipasang pada elemen yang sama agar denyutnya tidak mulai ulang tiap angka berubah
        const isi = `${svgIkon('air', 13, '#fff', 2.5)}<b>${x.teks}</b>`;
        const pil = (el.firstElementChild as HTMLElement | null) ?? el.appendChild(document.createElement('div'));
        pil.className = `pk-ews${x.alarm ? ' alarm' : ''}`;
        pil.style.setProperty('--w', x.warna);
        pil.innerHTML = isi;
      },
      (x) => pilihEwsRef.current?.(x.id),
      'bottom',
    );
  }, [p.ews, gaya]);

  // ------------------------------------------------------------ titik panggilan berjalan
  useEffect(() => {
    const peta = petaRef.current;
    if (!peta) return;
    const t = p.titik ? [{ id: 'titik', ...p.titik }] : [];
    sinkron(
      peta,
      penanda.current.titik,
      t,
      (x) => String(x.ikon),
      (el, x) => {
        el.style.zIndex = '7';
        el.innerHTML = `<div class="pk-pin besar"><span class="pk-radar"></span><span class="pk-radar r2"></span><div class="pk-pin-tetes"><span>${svgIkon(x.ikon, 21, '#fff', 2.3)}</span></div></div>`;
      },
      undefined,
      'bottom',
    );
  }, [p.titik, gaya]);

  // ------------------------------------------------------------ semua sarana (ikon kotak kecil)
  const kunciSarana = (p.sarana ?? []).join(',');
  useEffect(() => {
    const peta = petaRef.current;
    if (!siap || !peta) return;
    const tampil = kunciSarana ? kunciSarana.split(',') : [];
    peta.setFilter('sarana', ['in', ['get', 'jenis'], ['literal', tampil]]);
    peta.setFilter('sarana-nama', ['in', ['get', 'jenis'], ['literal', tampil]]);
  }, [gaya, kunciSarana]);

  // ------------------------------------------------------------ warna per kelurahan
  const kunciWilayah = p.wilayah?.kunci ?? '';
  useEffect(() => {
    const peta = petaRef.current;
    if (!siap || !peta) return;
    const fitur: Feature[] = [];
    for (const [kode, v] of wilayahRef.current?.nilai ?? [])
      for (const c of batasKelurahan(kode)) fitur.push({ type: 'Feature', properties: { kode, w: v.warna, o: v.pekat }, geometry: { type: 'Polygon', coordinates: [c.map(keLngLat)] } });
    (peta.getSource('wilayah') as maplibregl.GeoJSONSource).setData({ type: 'FeatureCollection', features: fitur });
  }, [gaya, kunciWilayah]);

  // ------------------------------------------------------------ patahan aktif
  useEffect(() => {
    const peta = petaRef.current;
    if (!siap || !peta) return;
    for (const l of ['patahan-tepi', 'patahan', 'patahan-nama']) peta.setLayoutProperty(l, 'visibility', p.patahan ? 'visible' : 'none');
  }, [gaya, p.patahan]);

  // ------------------------------------------------------------ sorot satu fasilitas dari daftar
  const kunciSorot = p.sorot?.kunci;
  useEffect(() => {
    const peta = petaRef.current;
    const f = p.sorot && FASILITAS.find((x) => x.id === p.sorot!.id);
    if (!siap || !peta || !f) return;
    bukaFasilitas(f.id, false);
    // titiknya diletakkan lebih ke bawah agar popup di atasnya muat di antara panel
    const [x, y] = geserPusat(p.ruang);
    const tinggi = popup.current?.getElement().offsetHeight ?? 0;
    peta.flyTo({ center: [f.lng, f.lat], zoom: Math.max(15, peta.getZoom()), duration: 1500, offset: [x, y + tinggi / 2 + 8], essential: true });
  }, [gaya, kunciSorot]); // eslint-disable-line react-hooks/exhaustive-deps

  // ------------------------------------------------------------ mitra (damkar, faskes, rumah pompa)
  useEffect(() => {
    const peta = petaRef.current;
    if (!peta) return;
    sinkron(
      peta,
      penanda.current.mitra,
      p.mitra ?? [],
      (x) => x.jenis,
      (el, x) => {
        const i = INFO_FASILITAS[x.jenis];
        el.title = `${i.satu}: ${x.nama}`;
        el.innerHTML = `<div class="pk-mitra" style="--w:${i.warna}"><div class="pk-mitra-kotak">${svgIkon(i.ikon, 14, '#fff', 2.4)}</div></div>`;
      },
      (x) => {
        if (!klikRef.current) bukaFasilitas(x.id);
      },
    );
  }, [p.mitra, gaya]);

  // ------------------------------------------------------------ rute & garis pindai (digambar bertahap)
  const ruteRef = useRef<GarisRute[]>([]);
  ruteRef.current = p.rute ?? [];
  const pindaiRef = useRef<GarisPindai[]>([]);
  pindaiRef.current = p.pindai ?? [];
  const kunciRute = (p.rute ?? []).map((r) => `${r.id}:${r.warna}:${r.tebal}:${r.redup ? 1 : 0}:${r.gaya ?? ''}:${r.titik.length}`).join('|');
  const kunciPindai = (p.pindai ?? []).map((r) => r.id).join('|');
  const sudahDigambar = useRef(new Set<string>());
  useEffect(() => {
    const peta = petaRef.current;
    if (!siap || !peta) return;
    const mulai = performance.now();
    const baru = new Set(ruteRef.current.filter((r) => !sudahDigambar.current.has(r.id)).map((r) => r.id));
    const pindaiBaru = new Set(pindaiRef.current.filter((r) => !sudahDigambar.current.has('p:' + r.id)).map((r) => r.id));
    let id = 0;
    const gambar = () => {
      const kini = performance.now() - mulai;
      let jalan = false;
      const fitur: Feature[] = [];
      for (const r of ruteRef.current) {
        let porsi = 1;
        if (baru.has(r.id)) {
          porsi = Math.min(1, Math.max(0, (kini - (r.tunda ?? 0)) / 1100));
          porsi = 1 - Math.pow(1 - porsi, 3);
          if (porsi < 1) jalan = true;
        }
        const g = potong(r.titik, porsi);
        if (g.length < 2) continue;
        fitur.push({ type: 'Feature', properties: { w: r.warna, t: r.tebal, o: r.redup ? 0.3 : r.gaya === 'RENCANA' ? 0.6 : 0.95, g: r.geser ?? 0, s: r.redup ? '' : r.gaya ?? '' }, geometry: { type: 'LineString', coordinates: g.map(keLngLat) } });
      }
      (peta.getSource('rute') as maplibregl.GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: fitur });

      const fp: Feature[] = [];
      for (const r of pindaiRef.current) {
        let porsi = 1;
        if (pindaiBaru.has(r.id)) {
          porsi = Math.min(1, Math.max(0, (kini - r.tunda) / 450));
          if (porsi < 1) jalan = true;
        }
        if (porsi <= 0) continue;
        const ke: LatLng = [r.dari[0] + (r.ke[0] - r.dari[0]) * porsi, r.dari[1] + (r.ke[1] - r.dari[1]) * porsi];
        fp.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [keLngLat(r.dari), keLngLat(ke)] } });
      }
      (peta.getSource('pindai') as maplibregl.GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: fp });

      if (jalan) id = requestAnimationFrame(gambar);
      else {
        for (const r of ruteRef.current) sudahDigambar.current.add(r.id);
        for (const r of pindaiRef.current) sudahDigambar.current.add('p:' + r.id);
      }
    };
    gambar();
    // rute yang tidak lagi ditampilkan boleh dianimasikan lagi bila muncul kembali
    const kini = new Set([...ruteRef.current.map((r) => r.id), ...pindaiRef.current.map((r) => 'p:' + r.id)]);
    for (const x of [...sudahDigambar.current]) if (!kini.has(x)) sudahDigambar.current.delete(x);
    return () => cancelAnimationFrame(id);
  }, [gaya, kunciRute, kunciPindai]);

  // garis unit yang sedang menuju lokasi mengalir ke arah tujuan (bukan posisi kendaraan)
  const adaGerak = (p.rute ?? []).some((r) => r.gaya === 'GERAK' && !r.redup);
  useEffect(() => {
    const peta = petaRef.current;
    if (!siap || !peta || !adaGerak || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let i = 0;
    const id = window.setInterval(() => {
      if (document.hidden || !peta.getLayer('rute-gerak')) return;
      i = (i + 1) % LANGKAH_ALIR.length;
      peta.setPaintProperty('rute-gerak', 'line-dasharray', LANGKAH_ALIR[i]);
    }, 70);
    return () => window.clearInterval(id);
  }, [gaya, adaGerak]);

  // ------------------------------------------------------------ kamera
  const kunciKamera = p.kamera?.kunci;
  useEffect(() => {
    const peta = petaRef.current;
    const k = p.kamera;
    if (!siap || !peta || !k) return;
    const pitch = p.tigaD ? k.pitch ?? 50 : 0;
    const bearing = p.tigaD ? k.bearing ?? peta.getBearing() : 0;
    if (k.batas && k.batas.length > 1) {
      const b = new maplibregl.LngLatBounds();
      for (const t of k.batas) b.extend(keLngLat(t));
      const r = p.ruang;
      const tepi = r ? { top: r.top + 50, bottom: r.bottom + 30, left: r.left + 40, right: r.right + 40 } : 70;
      peta.fitBounds(b, { padding: k.padding ?? tepi, pitch, bearing, duration: 1600, maxZoom: k.zoom ?? 16 });
    } else if (k.pusat) {
      peta.flyTo({ center: keLngLat(k.pusat), zoom: k.zoom ?? 15.5, pitch, bearing, duration: 2000, offset: geserPusat(p.ruang), essential: true });
    }
  }, [gaya, kunciKamera]); // eslint-disable-line react-hooks/exhaustive-deps

  // ------------------------------------------------------------ kursor saat memilih titik
  useEffect(() => {
    const peta = petaRef.current;
    if (!peta) return;
    peta.getCanvas().style.cursor = p.onKlik ? 'crosshair' : '';
  }, [p.onKlik, gaya]);

  return (
    <div className={`overflow-hidden ${p.className ?? 'relative'}`}>
      {/* gaya inline: CSS MapLibre memaksa .maplibregl-map { position: relative } */}
      <div ref={wadah} style={{ position: 'absolute', inset: 0 }} />
      {!siap && !galat && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#eef1f4] text-[14px] text-muted">
          <span className="memuat-titik">Memuat peta</span>
        </div>
      )}
      {galat && <div className="absolute inset-0 flex items-center justify-center bg-[#eef1f4] p-6 text-center text-[14px] text-muted">{galat}</div>}
    </div>
  );
}

/** Titik tujuan digeser ke tengah bagian peta yang tidak tertutup panel. */
const geserPusat = (r?: Props['ruang']): [number, number] => (r ? [(r.left - r.right) / 2, (r.top - r.bottom) / 2] : [0, 0]);

/** Ikon kotak sarana digambar dari SVG lalu didaftarkan ke peta. */
function daftarkanIkon(peta: maplibregl.Map) {
  const tambah = (nama: string, svg: string, lebar: number) => {
    const img = new Image(lebar, lebar);
    img.onload = () => {
      try {
        if (!peta.hasImage(nama)) peta.addImage(nama, img, { pixelRatio: 2 });
      } catch {
        /* peta sudah dibuang sebelum ikon selesai dimuat */
      }
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  };
  for (const w of new Set([...Object.values(OPD).map((o) => o.warna), WARNA_USULAN]))
    tambah(`panah-${w}`, `<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 22 22"><circle cx="11" cy="11" r="9.5" fill="#fff"/><circle cx="11" cy="11" r="8" fill="${w}"/><path d="M9 6.8 13.4 11 9 15.2" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`, 44);
  for (const j of SARANA) {
    const { warna, ikon } = INFO_FASILITAS[j];
    const nama = `sarana-${j}`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="52" height="52" viewBox="0 0 26 26"><rect x="1.5" y="1.5" width="23" height="23" rx="6" fill="${warna}" stroke="#fff" stroke-width="2"/><g transform="translate(6 6)">${svgIkon(ikon, 14, '#fff', 2.4)}</g></svg>`;
    tambah(nama, svg, 52);
  }
}

/** Tambah sumber dan lapisan JEJAK ke gaya peta dasar. */
function siapkanLapisan(peta: maplibregl.Map) {
  const lapisan = peta.getStyle().layers ?? [];
  const simbolPertama = lapisan.find((l) => l.type === 'symbol')?.id;
  const sumberVektor = Object.entries(peta.getStyle().sources ?? {}).find(([, s]) => s.type === 'vector')?.[0];

  // gedung datar diganti gedung 3D saat diperbesar
  if (peta.getLayer('building')) peta.setLayerZoomRange('building', 0, 14);
  if (sumberVektor) {
    peta.addLayer(
      {
        id: 'gedung-3d',
        type: 'fill-extrusion',
        source: sumberVektor,
        'source-layer': 'building',
        minzoom: 13.5,
        paint: {
          'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 4], 0, '#E7E5E0', 25, '#D9D6CF', 80, '#C8C4BB'],
          'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 13.5, 0, 14.6, ['coalesce', ['get', 'render_height'], 4]],
          'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
          'fill-extrusion-opacity': 0.88,
        },
      },
      simbolPertama,
    );
  }

  const bawahGedung = sumberVektor ? 'gedung-3d' : simbolPertama;
  peta.addSource('wilayah', { type: 'geojson', data: kosong() });
  peta.addLayer({ id: 'wilayah-isi', type: 'fill', source: 'wilayah', paint: { 'fill-color': ['get', 'w'], 'fill-opacity': ['get', 'o'] } }, bawahGedung);
  peta.addLayer({ id: 'wilayah-garis', type: 'line', source: 'wilayah', paint: { 'line-color': ['get', 'w'], 'line-width': 1, 'line-opacity': 0.7 } }, bawahGedung);

  peta.addSource('kelurahan', { type: 'geojson', data: kosong() });
  peta.addLayer({ id: 'kelurahan-isi', type: 'fill', source: 'kelurahan', paint: { 'fill-color': '#C8102E', 'fill-opacity': 0.05 } }, bawahGedung);
  peta.addLayer(
    { id: 'kelurahan-garis', type: 'line', source: 'kelurahan', paint: { 'line-color': '#C8102E', 'line-width': 1.6, 'line-opacity': 0.55, 'line-dasharray': [3, 2] } },
    bawahGedung,
  );

  peta.addSource('lalin', { type: 'geojson', data: kosong(), tolerance: 0.6 });
  peta.addLayer(
    {
      id: 'lalin',
      type: 'line',
      source: 'lalin',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['match', ['get', 't'], 0, WARNA_LALIN[0], 1, WARNA_LALIN[1], 2, WARNA_LALIN[2], WARNA_LALIN[3]],
        'line-width': ['interpolate', ['linear'], ['zoom'], 10, ['*', 0.45, ['get', 'k']], 13, ['+', 0.8, ['*', 0.6, ['get', 'k']]], 16, ['+', 2, ['get', 'k']], 18, ['+', 4, ['*', 1.6, ['get', 'k']]]],
        'line-opacity': ['interpolate', ['linear'], ['zoom'], 10, 0.75, 14, 0.9],
      },
    },
    bawahGedung,
  );

  peta.addSource('patahan', {
    type: 'geojson',
    data: {
      type: 'FeatureCollection',
      features: PATAHAN.map((f) => ({ type: 'Feature', properties: { nama: `${f.nama} · ${f.segmen} (maks. M${String(f.mmax).replace('.', ',')})` }, geometry: { type: 'LineString', coordinates: f.garis.map(keLngLat) } })),
    },
  });
  const gayaPatahan = { 'line-cap': 'butt' as const, 'line-join': 'round' as const, visibility: 'none' as const };
  peta.addLayer({ id: 'patahan-tepi', type: 'line', source: 'patahan', layout: gayaPatahan, paint: { 'line-color': '#fff', 'line-width': 6, 'line-opacity': 0.7 } }, simbolPertama);
  peta.addLayer({ id: 'patahan', type: 'line', source: 'patahan', layout: gayaPatahan, paint: { 'line-color': '#7C2D12', 'line-width': 3, 'line-dasharray': [3, 1.6] } }, simbolPertama);

  peta.addSource('pindai', { type: 'geojson', data: kosong() });
  peta.addLayer(
    { id: 'pindai', type: 'line', source: 'pindai', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#334155', 'line-width': 1.6, 'line-opacity': 0.55, 'line-dasharray': [1, 2] } },
    simbolPertama,
  );

  peta.addSource('rute', { type: 'geojson', data: kosong() });
  peta.addLayer(
    {
      id: 'rute-tepi',
      type: 'line',
      source: 'rute',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#ffffff', 'line-width': ['+', ['get', 't'], 4], 'line-offset': ['get', 'g'], 'line-opacity': ['get', 'o'] },
    },
    simbolPertama,
  );
  peta.addLayer(
    {
      id: 'rute',
      type: 'line',
      source: 'rute',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': ['get', 'w'], 'line-width': ['get', 't'], 'line-offset': ['get', 'g'], 'line-opacity': ['get', 'o'] },
    },
    simbolPertama,
  );

  // unit yang sedang menuju lokasi: garis putih mengalir + panah arah di atas warna OPD
  peta.addLayer(
    {
      id: 'rute-gerak',
      type: 'line',
      source: 'rute',
      filter: ['==', ['get', 's'], 'GERAK'],
      layout: { 'line-join': 'round' },
      paint: { 'line-color': '#ffffff', 'line-width': ['*', 0.5, ['get', 't']], 'line-offset': ['get', 'g'], 'line-opacity': 0.9, 'line-dasharray': LANGKAH_ALIR[0] },
    },
    simbolPertama,
  );
  // rute yang belum ditempuh: garis putus-putus
  peta.addLayer(
    {
      id: 'rute-rencana',
      type: 'line',
      source: 'rute',
      filter: ['==', ['get', 's'], 'RENCANA'],
      paint: { 'line-color': '#ffffff', 'line-width': ['+', 0.5, ['get', 't']], 'line-offset': ['get', 'g'], 'line-dasharray': [0.9, 1.3] },
    },
    simbolPertama,
  );

  // sarana: kotak kecil saat kota terlihat utuh, membesar dan bernama saat didekati
  daftarkanIkon(peta);
  peta.addSource('sarana', {
    type: 'geojson',
    data: {
      type: 'FeatureCollection',
      features: FASILITAS.filter((f) => f.jenis !== 'posko').map((f) => ({
        type: 'Feature',
        properties: { id: f.id, jenis: f.jenis, nama: f.nama, u: SARANA.indexOf(f.jenis as (typeof SARANA)[number]) * 2 + (f.buka24 ? 1 : 0), o: f.jenis === 'faskes' && !f.buka24 ? 0.6 : 1 },
        geometry: { type: 'Point', coordinates: [f.lng, f.lat] },
      })),
    },
  });
  peta.addLayer({
    id: 'sarana',
    type: 'symbol',
    source: 'sarana',
    layout: {
      'icon-image': ['concat', 'sarana-', ['get', 'jenis']],
      'icon-size': ['interpolate', ['linear'], ['zoom'], 10, 0.4, 12, 0.56, 14, 0.85, 16, 1.1],
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
      'symbol-sort-key': ['get', 'u'],
    },
    paint: { 'icon-opacity': ['get', 'o'] },
  });
  peta.addLayer({
    id: 'rute-panah',
    type: 'symbol',
    source: 'rute',
    filter: ['==', ['get', 's'], 'GERAK'],
    layout: {
      'symbol-placement': 'line',
      'symbol-spacing': 110,
      'icon-image': ['concat', 'panah-', ['get', 'w']],
      'icon-size': ['interpolate', ['linear'], ['zoom'], 10, 0.6, 14, 0.95],
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
      'icon-rotation-alignment': 'map',
    },
  });
  const huruf = ['Noto Sans Regular'];
  peta.addLayer({
    id: 'sarana-nama',
    type: 'symbol',
    source: 'sarana',
    minzoom: 14.6,
    layout: { 'text-field': ['get', 'nama'], 'text-font': huruf, 'text-size': 11, 'text-anchor': 'top', 'text-offset': [0, 1.3], 'text-max-width': 9, 'text-optional': true },
    paint: { 'text-color': '#0f172a', 'text-halo-color': '#fff', 'text-halo-width': 1.6 },
  });
  peta.addLayer({
    id: 'patahan-nama',
    type: 'symbol',
    source: 'patahan',
    layout: { 'symbol-placement': 'line', 'symbol-spacing': 420, 'text-field': ['get', 'nama'], 'text-font': huruf, 'text-size': 12, 'text-offset': [0, -1], visibility: 'none' },
    paint: { 'text-color': '#7C2D12', 'text-halo-color': '#fff', 'text-halo-width': 2 },
  });
}
