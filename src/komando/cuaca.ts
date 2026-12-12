// Prakiraan hujan per kecamatan + peringatan genangan.
// Sumber: 1) BMKG Data Terbuka (api.bmkg.go.id/publik/prakiraan-cuaca, per kelurahan/adm4, interval 3 jam)
//         2) Open-Meteo (cadangan bila BMKG tidak bisa diakses dari browser)
//         3) Simulasi (tombol demo "hujan lebat dalam 90 menit").
// Wajib mencantumkan BMKG sebagai sumber data bila memakai data BMKG.

import { KECAMATAN, KELURAHAN, KERAWANAN, type Kel } from './data';

export type LevelHujan = 'TIDAK' | 'RINGAN' | 'SEDANG' | 'LEBAT';
export const PERINGKAT_HUJAN: Record<LevelHujan, number> = { TIDAK: 0, RINGAN: 1, SEDANG: 2, LEBAT: 3 };
export const LABEL_HUJAN: Record<LevelHujan, string> = { TIDAK: 'Tidak hujan', RINGAN: 'Hujan ringan', SEDANG: 'Hujan sedang', LEBAT: 'Hujan lebat / petir' };

export interface Prakiraan {
  waktu: number; // awal jendela 3 jam (ms)
  mm: number; // curah hujan dalam jendela 3 jam
  level: LevelHujan;
  teks: string;
  suhu?: number;
}

export type SumberCuaca = 'BMKG' | 'OPEN_METEO' | 'SIMULASI' | 'TIDAK_ADA';

export interface DataCuaca {
  sumber: SumberCuaca;
  diambil: number;
  perKecamatan: Record<string, Prakiraan[]>;
}

function levelDari(mm: number, teks: string, kode?: number): LevelHujan {
  const t = teks.toLowerCase();
  if (t.includes('lebat') || t.includes('petir') || (kode !== undefined && [63, 65, 95, 97, 65, 82, 96, 99].includes(kode)) || mm >= 10) return 'LEBAT';
  if (t.includes('sedang') || (kode !== undefined && [61, 81].includes(kode)) || mm >= 5) return 'SEDANG';
  if (t.includes('ringan') || t.includes('gerimis') || (kode !== undefined && [51, 53, 55, 60, 80].includes(kode)) || mm >= 1) return 'RINGAN';
  return 'TIDAK';
}

/** Satu kelurahan wakil per kecamatan (kode adm4 untuk BMKG). */
const WAKIL: { kec: string; kel: Kel }[] = KECAMATAN.map((k) => ({ kec: k.kode, kel: KELURAHAN.find((x) => x.kecamatan_kode === k.kode)! })).filter((x) => x.kel);

async function ambilBMKG(): Promise<Record<string, Prakiraan[]>> {
  const hasil: Record<string, Prakiraan[]> = {};
  // uji satu dulu: bila diblokir (CORS / batas akses) langsung pindah ke cadangan
  const ambil = async (kec: string, adm4: string) => {
    // lewat proksi Vercel (api/bmkg.js) karena BMKG menolak akses langsung dari browser (CORS)
    const res = await fetch(`/api/bmkg?adm4=${adm4}`);
    if (!res.ok) throw new Error(`BMKG ${res.status}`);
    const j = await res.json();
    const daftar = (j.data?.[0]?.cuaca ?? []).flat() as { local_datetime: string; tp?: number; weather?: number; weather_desc?: string; t?: number }[];
    hasil[kec] = daftar.map((c) => {
      const waktu = new Date(c.local_datetime.replace(' ', 'T') + '+07:00').getTime();
      const mm = Number(c.tp ?? 0);
      return { waktu, mm, level: levelDari(mm, c.weather_desc ?? '', c.weather), teks: c.weather_desc ?? '', suhu: c.t };
    });
  };
  await ambil(WAKIL[0].kec, WAKIL[0].kel.kode);
  const sisa = WAKIL.slice(1);
  // BMKG membatasi ±60 permintaan/menit per IP: 3 sekaligus, cukup untuk 31 kecamatan
  for (let i = 0; i < sisa.length; i += 3) {
    await Promise.all(sisa.slice(i, i + 3).map((w) => ambil(w.kec, w.kel.kode).catch(() => undefined)));
  }
  return hasil;
}

async function ambilOpenMeteo(): Promise<Record<string, Prakiraan[]>> {
  const lat = WAKIL.map((w) => w.kel.lat.toFixed(4)).join(',');
  const lng = WAKIL.map((w) => w.kel.lng.toFixed(4)).join(',');
  const res = await fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&hourly=precipitation,weather_code,temperature_2m&forecast_hours=24&timezone=Asia%2FJakarta`,
  );
  if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
  const j = await res.json();
  const daftar = Array.isArray(j) ? j : [j];
  const hasil: Record<string, Prakiraan[]> = {};
  daftar.forEach((d: { hourly: { time: string[]; precipitation: number[]; weather_code: number[]; temperature_2m: number[] } }, i: number) => {
    const h = d.hourly;
    const out: Prakiraan[] = [];
    for (let k = 0; k < h.time.length; k += 3) {
      const mm = h.precipitation.slice(k, k + 3).reduce((a, b) => a + (b ?? 0), 0);
      const kode = Math.max(...h.weather_code.slice(k, k + 3));
      out.push({ waktu: new Date(h.time[k] + ':00+07:00').getTime(), mm: Math.round(mm * 10) / 10, level: levelDari(mm, '', kode), teks: `kode WMO ${kode}`, suhu: h.temperature_2m[k] });
    }
    hasil[WAKIL[i].kec] = out;
  });
  return hasil;
}

const KUNCI_CACHE = 'jejak-cuaca-v1';
const UMUR_CACHE_MS = 45 * 60_000;

export async function muatCuaca(paksa = false): Promise<DataCuaca> {
  if (!paksa) {
    try {
      const c = JSON.parse(localStorage.getItem(KUNCI_CACHE) ?? 'null') as DataCuaca | null;
      if (c && Date.now() - c.diambil < UMUR_CACHE_MS) return c;
    } catch {
      /* abaikan */
    }
  }
  let data: DataCuaca | null = null;
  try {
    data = { sumber: 'BMKG', diambil: Date.now(), perKecamatan: await ambilBMKG() };
  } catch {
    try {
      data = { sumber: 'OPEN_METEO', diambil: Date.now(), perKecamatan: await ambilOpenMeteo() };
    } catch {
      data = { sumber: 'TIDAK_ADA', diambil: Date.now(), perKecamatan: {} };
    }
  }
  if (data.sumber !== 'TIDAK_ADA') localStorage.setItem(KUNCI_CACHE, JSON.stringify(data));
  return data;
}

/** Skenario demo: hujan lebat mulai `menitLagi` menit lagi di kecamatan terpilih (atau seluruh kota). */
export function simulasiHujan(dasar: DataCuaca | null, kecamatan: string[] | 'SEMUA', menitLagi = 90): DataCuaca {
  const mulai = Date.now() + menitLagi * 60_000;
  const per: Record<string, Prakiraan[]> = { ...(dasar?.perKecamatan ?? {}) };
  for (const k of KECAMATAN) {
    if (kecamatan !== 'SEMUA' && !kecamatan.includes(k.kode)) continue;
    const lama = (per[k.kode] ?? []).filter((p) => p.waktu < mulai - 3 * 3600_000 || p.waktu > mulai + 6 * 3600_000);
    const tambah: Prakiraan[] = [
      { waktu: mulai - 3 * 3600_000 + 60_000, mm: 2, level: 'RINGAN', teks: 'Berawan, hujan ringan (simulasi)' },
      { waktu: mulai, mm: 24, level: 'LEBAT', teks: 'Hujan lebat disertai petir (simulasi)' },
      { waktu: mulai + 3 * 3600_000, mm: 8, level: 'SEDANG', teks: 'Hujan sedang (simulasi)' },
    ];
    per[k.kode] = [...lama, ...tambah].sort((a, b) => a.waktu - b.waktu);
  }
  return { sumber: 'SIMULASI', diambil: Date.now(), perKecamatan: per };
}

export interface RingkasHujan {
  level: LevelHujan;
  mulai: number | null; // awal jendela hujan terberat
  mm: number;
  teks: string;
}

/** Hujan terberat dalam `jam` ke depan untuk satu kecamatan. */
export function hujanKedepan(data: DataCuaca | null, kec: string, sekarang: number, jam = 6): RingkasHujan {
  const daftar = (data?.perKecamatan[kec] ?? []).filter((p) => p.waktu + 3 * 3600_000 > sekarang && p.waktu < sekarang + jam * 3600_000);
  let best: RingkasHujan = { level: 'TIDAK', mulai: null, mm: 0, teks: '' };
  for (const p of daftar)
    if (PERINGKAT_HUJAN[p.level] > PERINGKAT_HUJAN[best.level] || (p.level === best.level && p.mm > best.mm))
      best = { level: p.level, mulai: Math.max(p.waktu, sekarang), mm: p.mm, teks: p.teks };
  return best;
}

export type StatusSiaga = 'SIAGA' | 'WASPADA' | 'NORMAL';

export interface PeringatanKel {
  kel: Kel;
  status: StatusSiaga;
  kerawanan: number;
  hujan: RingkasHujan;
  alasan: string;
}

/** Gabungkan prakiraan hujan dan kerawanan genangan (riwayat + peta risiko) per kelurahan. */
export function hitungPeringatan(data: DataCuaca | null, sekarang: number): PeringatanKel[] {
  const perKec = new Map<string, RingkasHujan>();
  return KELURAHAN.map((kel) => {
    if (!perKec.has(kel.kecamatan_kode)) perKec.set(kel.kecamatan_kode, hujanKedepan(data, kel.kecamatan_kode, sekarang));
    const hujan = perKec.get(kel.kecamatan_kode)!;
    const kerawanan = KERAWANAN.get(kel.kode) ?? 0;
    let status: StatusSiaga = 'NORMAL';
    if (hujan.level === 'LEBAT' && kerawanan >= 0.45) status = 'SIAGA';
    else if ((hujan.level === 'LEBAT' && kerawanan >= 0.25) || (hujan.level === 'SEDANG' && kerawanan >= 0.55)) status = 'WASPADA';
    const alasan =
      status === 'NORMAL'
        ? ''
        : `${LABEL_HUJAN[hujan.level]} diprakirakan · kerawanan genangan ${Math.round(kerawanan * 100)}/100 (riwayat musim hujan + peta risiko BPBD)`;
    return { kel, status, kerawanan, hujan, alasan };
  }).sort((a, b) => (a.status === b.status ? b.kerawanan - a.kerawanan : a.status === 'SIAGA' ? -1 : b.status === 'SIAGA' ? 1 : a.status === 'WASPADA' ? -1 : 1));
}

export const NAMA_SUMBER_CUACA: Record<SumberCuaca, string> = {
  BMKG: "BMKG (Data Terbuka, prakiraan per 3 jam)",
  OPEN_METEO: 'Open-Meteo (cadangan; BMKG tidak terjangkau)',
  SIMULASI: 'Simulasi demo (bukan prakiraan asli)',
  TIDAK_ADA: 'Tidak ada data cuaca (offline)',
};
