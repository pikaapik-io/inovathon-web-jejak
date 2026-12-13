// Semua pos dan sarana yang tampil di peta: 10 posko terpadu, 13 pos damkar, 113 faskes, 83 rumah pompa,
// dan 22 pos pantau. Tiap fasilitas punya satu kode aset bersama (PT-xx, DK-xx, FK-xxx, RP-xxxx, AST-POSxx).

import type { NamaIkon } from '../components/Ikon';
import { ASET, infoKelurahan, kelurahanDariTitik } from '../data';
import { alatPerId, DAMKAR, FASKES, POSKO, RUMAH_POMPA } from '../data/bpbd';
import { stokTersedia, type Terpakai } from './sarana';

export type JenisFasilitas = 'posko' | 'damkar' | 'faskes' | 'pompa' | 'pantau';

export const INFO_FASILITAS: Record<JenisFasilitas, { label: string; satu: string; warna: string; ikon: NamaIkon; asal: 'FAKTA' | 'CONTOH'; sumber: string }> = {
  posko: { label: 'Posko terpadu', satu: 'Posko terpadu BPBD', warna: '#1E3A8A', ikon: 'perisai', asal: 'FAKTA', sumber: 'Data BPBD dan paparan CC112 2026' },
  damkar: { label: 'Damkar', satu: 'Pos pemadam kebakaran', warna: '#A16207', ikon: 'api', asal: 'CONTOH', sumber: 'OpenStreetMap, belum dicek DPKP' },
  faskes: { label: 'RS & puskesmas', satu: 'Rumah sakit / puskesmas', warna: '#0F766E', ikon: 'medis', asal: 'CONTOH', sumber: 'OpenStreetMap, belum dicek Dinkes' },
  pompa: { label: 'Rumah pompa', satu: 'Rumah pompa', warna: '#0369A1', ikon: 'pompa', asal: 'FAKTA', sumber: 'Data Rumah Pompa 2025' },
  pantau: { label: 'Pos pantau', satu: 'Pos pantau', warna: '#475569', ikon: 'target', asal: 'CONTOH', sumber: 'Posisi contoh (pusat kelurahan), bukan lokasi pos sebenarnya' },
};
export const URUT_FASILITAS: JenisFasilitas[] = ['posko', 'damkar', 'faskes', 'pompa', 'pantau'];

export interface Fasilitas {
  id: string;
  jenis: JenisFasilitas;
  nama: string;
  alamat: string;
  lat: number;
  lng: number;
  kelurahan_code: string;
  /** khusus faskes: IGD / layanan 24 jam */
  buka24?: boolean;
}

const kelDari = (lat: number, lng: number) => kelurahanDariTitik(lat, lng)?.kelurahan_code ?? '';

export const FASILITAS: Fasilitas[] = [
  ...POSKO.map((p) => ({ id: p.id, jenis: 'posko' as const, nama: p.nama.replace('Posko Terpadu ', 'Posko '), alamat: p.alamat, lat: p.lat, lng: p.lng, kelurahan_code: p.kelurahan_code ?? kelDari(p.lat, p.lng) })),
  ...DAMKAR.map((d) => ({ id: d.id, jenis: 'damkar' as const, nama: d.nama, alamat: '', lat: d.lat, lng: d.lng, kelurahan_code: d.kelurahan_code })),
  ...FASKES.map((f) => ({ id: f.id, jenis: 'faskes' as const, nama: f.nama, alamat: '', lat: f.lat, lng: f.lng, kelurahan_code: f.kelurahan_code, buka24: f.buka_24jam })),
  ...RUMAH_POMPA.map((r) => ({ id: r.asset_id, jenis: 'pompa' as const, nama: r.nama, alamat: r.alamat, lat: r.lat, lng: r.lng, kelurahan_code: r.kelurahan_code })),
  ...ASET.filter((a) => a.jenis === 'POS_PANTAU').map((a) => ({ id: a.asset_id, jenis: 'pantau' as const, nama: a.nama, alamat: '', lat: a.lat, lng: a.lng, kelurahan_code: kelDari(a.lat, a.lng) })),
];
export const fasilitasPerId = new Map(FASILITAS.map((f) => [f.id, f]));
export const fasilitasJenis = (j: JenisFasilitas) => FASILITAS.filter((f) => f.jenis === j);

/** Alat kunci yang ditampilkan di kartu posko: satu wakil nama, beberapa kode alat setara. */
const ALAT_KUNCI: { label: string; alat: string[] }[] = [
  { label: 'Perahu karet', alat: ['ALT-018', 'ALT-019', 'ALT-020'] },
  { label: 'Pelampung', alat: ['ALT-021'] },
  { label: 'Mesin alkon', alat: ['ALT-044', 'ALT-045', 'ALT-047', 'ALT-049'] },
  { label: 'Chainsaw', alat: ['ALT-077', 'ALT-078', 'ALT-079'] },
  { label: 'Tandu lipat', alat: ['ALT-088'] },
  { label: 'Handy talky', alat: ['ALT-119'] },
];

/** Alat kunci yang masih tersedia di posko (pembagian per posko = CONTOH, lihat lib/sarana.ts). */
export function alatKunciPosko(posko_id: string, terpakai?: Terpakai): { label: string; jumlah: number }[] {
  return ALAT_KUNCI.map((a) => ({ label: a.label, jumlah: a.alat.filter((id) => alatPerId.has(id)).reduce((s, id) => s + stokTersedia(posko_id, id, terpakai), 0) })).filter((a) => a.jumlah > 0);
}

export const jumlahWilayah = (posko_id: string) => {
  const p = POSKO.find((x) => x.id === posko_id);
  return p ? p.wilayah.seluruh.length + p.wilayah.sebagian.length : 0;
};

const amankan = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Isi jendela kecil (popup) saat fasilitas diklik di peta. */
export function isiPopupFasilitas(f: Fasilitas, siap: { personel: number; total: number } | null, terpakai?: Terpakai): string {
  const info = INFO_FASILITAS[f.jenis];
  const w = infoKelurahan(f.kelurahan_code);
  const baris: [string, string][] = [['Kode aset', f.id]];
  if (f.alamat) baris.push(['Alamat', f.alamat]);
  baris.push(['Kelurahan', [w.kelurahan, w.kecamatan].filter(Boolean).join(', ') || 'belum diketahui']);
  if (f.jenis === 'posko' && siap) {
    baris.push(['Personel siap', `${siap.personel} dari ${siap.total} orang`], ['Wilayah', `${jumlahWilayah(f.id)} kelurahan`]);
    const alat = alatKunciPosko(f.id, terpakai);
    if (alat.length) baris.push(['Alat utama (contoh pembagian)', alat.map((a) => `${a.label} ${a.jumlah}`).join(', ')]);
  }
  if (f.jenis === 'faskes') baris.push(['Layanan', f.buka24 ? 'Buka 24 jam' : 'Jam kerja']);
  if (f.jenis === 'pompa') baris.push(['Status pompa', 'Belum ada di data resmi']);
  return `<div class="pp"><div class="pp-jenis" style="color:${info.warna}">${amankan(info.satu)}</div><div class="pp-nama">${amankan(f.nama)}</div><dl>${baris
    .map(([a, b]) => `<div><dt>${amankan(a)}</dt><dd>${amankan(b)}</dd></div>`)
    .join('')}</dl><div class="pp-sumber">${info.asal === 'FAKTA' ? 'Data resmi' : 'Contoh'}: ${amankan(info.sumber)}</div></div>`;
}
