// Halaman "Kunci Bersama" (akar masalah 1): satu ID kejadian menghubungkan nomor tiket semua OPD.
// Cari nomor apa pun untuk menemukan kejadiannya, dan daftar kode aset serta wilayah yang dipakai bersama.

import { useMemo, useState } from 'react';
import Ikon from '../components/Ikon';
import Kepala from '../components/cc112/Kepala';
import { LabelData } from '../components/cc112/umum';
import { WILAYAH } from '../data';
import { ALAT, POSKO, RUMAH_POMPA } from '../data/bpbd';
import { useSekarang } from '../hooks/useSekarang';
import { KELOMPOK } from '../lib/triase';
import { OPD, type KodeOPD, type UnitTugas } from '../lib/unit';
import { KATA_STATUS, useCC112, type Kejadian } from '../store/useCC112';

const SISTEM: { opd: KodeOPD; contoh: string }[] = [
  { opd: 'BPBD', contoh: 'BPBD/PT03/1213/001' },
  { opd: 'DPKP', contoh: 'DPKP/LKB/1213/001' },
  { opd: 'DINKES', contoh: 'PSC119/1213/001' },
  { opd: 'DSDABM', contoh: 'SDA/ADU/1213/001' },
  { opd: 'DINSOS', contoh: 'DINSOS/BNS/1213/001' },
];

const punyaNomor = (k: Kejadian) => k.unit.filter((u) => u.opd !== 'MITRA');
const rapat = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const cocok = (k: Kejadian, q: string) => !q || [k.event_id, k.id, k.lokasi.kelurahan_code, k.lokasi.kelurahan_nama, ...k.unit.map((u) => u.nomor_lokal ?? '')].some((x) => rapat(x).includes(q));

function Nomor({ u, q }: { u: UnitTugas; q: string }) {
  const kena = q && u.nomor_lokal && rapat(u.nomor_lokal).includes(q);
  return (
    <li className="flex items-center gap-2 text-[13px]">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-white" style={{ background: OPD[u.opd].warna }} title={OPD[u.opd].nama}>
        <Ikon nama={OPD[u.opd].ikon} ukuran={13} />
      </span>
      <span className="w-[62px] shrink-0 text-slate-600">{OPD[u.opd].singkat}</span>
      {u.nomor_lokal ? <span className={`font-semibold text-slate-900 tabular ${kena ? 'rounded bg-yellow-200 px-1' : ''}`}>{u.nomor_lokal}</span> : <span className="text-slate-500">menunggu diterima</span>}
    </li>
  );
}

export default function KunciBersama() {
  const sekarang = useSekarang(1000);
  const kejadian = useCC112((s) => s.kejadian);
  const [cari, setCari] = useState('');
  const q = rapat(cari);
  const hasil = kejadian.filter((k) => cocok(k, q));

  return (
    <div className="flex h-full flex-col bg-[#F3F5F8]">
      <Kepala sekarang={sekarang} />
      <main className="min-h-0 flex-1 overflow-y-auto">
        <section className="bg-slate-900 text-white">
          <div className="mx-auto grid max-w-[1120px] gap-x-12 gap-y-8 px-5 py-9 lg:grid-cols-[1fr_1.1fr] lg:items-center">
            <div>
              <h1 className="text-[30px] font-extrabold leading-[1.15] [text-wrap:balance] md:text-[36px]">Satu kejadian, satu nomor untuk semua dinas</h1>
              <p className="mt-3 max-w-[52ch] text-[15px] leading-relaxed text-slate-300">
                Tiap dinas tetap memakai aplikasi dan nomor tiketnya sendiri. JEJAK mencatat bahwa nomor-nomor itu membahas kejadian yang sama, sehingga laporannya bisa disatukan tanpa mengetik ulang.
              </p>
            </div>
            <Diagram />
          </div>
        </section>

        <div className="mx-auto max-w-[1120px] space-y-10 px-5 py-9">
          <section>
            <div className="mb-3 flex flex-wrap items-center gap-3">
              <h2 className="text-[20px] font-extrabold text-slate-900">Cari kejadian dari nomor dinas mana pun</h2>
              <LabelData jenis="CONTOH" />
            </div>
            <label className="flex items-center gap-3 rounded-2xl border border-slate-300 bg-white px-4 py-3 focus-within:border-blue-600 focus-within:ring-4 focus-within:ring-blue-100">
              <Ikon nama="cari" ukuran={19} className="text-slate-500" />
              <input className="min-w-0 flex-1 bg-transparent text-[16px] outline-none" placeholder="Contoh: DPKP/LKB/1213/001, SBY-…, D261213…, atau nama kelurahan" value={cari} onChange={(e) => setCari(e.target.value)} aria-label="Cari nomor kejadian" />
              {cari && (
                <button onClick={() => setCari('')} aria-label="Hapus pencarian" className="rounded-full p-1 text-slate-500 hover:bg-slate-100">
                  <Ikon nama="tutup" ukuran={17} />
                </button>
              )}
            </label>
            <ul className="mt-4 space-y-3">
              {hasil.length === 0 && (
                <li className="rounded-2xl bg-white p-6 text-[15px] text-slate-600 ring-1 ring-slate-200">
                  {kejadian.length ? `Tidak ada kejadian dengan nomor “${cari}”. Periksa lagi angkanya.` : 'Belum ada kejadian. Terima satu telepon di Layar 112 untuk membuatnya.'}
                </li>
              )}
              {hasil.map((k) => {
                const n = punyaNomor(k);
                const sambung = n.filter((u) => u.nomor_lokal).length;
                return (
                  <li key={k.id} className="grid gap-x-8 gap-y-3 rounded-2xl bg-white p-4 ring-1 ring-slate-200 md:grid-cols-[300px_1fr_150px] md:items-center">
                    <div>
                      <div className="text-[18px] font-extrabold text-slate-900 tabular">{k.event_id}</div>
                      <div className="text-[14px] text-slate-700">
                        {KELOMPOK[k.kelompok].label}, Kel. {k.lokasi.kelurahan_nama}
                      </div>
                      <div className="text-[12px] text-slate-500">
                        {KATA_STATUS[k.status]} · kode kelurahan <span className="tabular">{k.lokasi.kelurahan_code}</span>
                      </div>
                    </div>
                    <ul className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
                      <li className="flex items-center gap-2 text-[13px]">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#C8102E] text-white">
                          <Ikon nama="telepon" ukuran={13} />
                        </span>
                        <span className="w-[62px] shrink-0 text-slate-600">CC112</span>
                        <span className="font-semibold text-slate-900 tabular">{k.id}</span>
                      </li>
                      {n.map((u) => (
                        <Nomor key={u.id} u={u} q={q} />
                      ))}
                    </ul>
                    <div className="md:text-right">
                      <div className={`text-[14px] font-bold ${sambung === n.length ? 'text-green-800' : 'text-slate-900'}`}>
                        {sambung} dari {n.length} unit terhubung
                      </div>
                      <div className="mt-1.5 flex gap-1 md:justify-end">
                        {n.map((u) => (
                          <span key={u.id} className="h-1.5 w-6 rounded-full" style={{ background: u.nomor_lokal ? OPD[u.opd].warna : '#E2E8F0' }} />
                        ))}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
          <DaftarKode />
        </div>
      </main>
    </div>
  );
}

/** Enam sistem berbeda terhubung ke satu ID kejadian. */
function Diagram() {
  const baris = [{ nama: 'Tiket CC112', contoh: 'D2612135046000000', warna: '#C8102E', ikon: 'telepon' as const }, ...SISTEM.map((s) => ({ nama: OPD[s.opd].singkat, contoh: s.contoh, warna: OPD[s.opd].warna, ikon: OPD[s.opd].ikon }))];
  const T = 46; // tinggi satu baris
  const tinggi = baris.length * T;
  return (
    <div className="mx-auto w-full max-w-[480px] items-center gap-x-2 sm:grid sm:grid-cols-[auto_minmax(24px,1fr)_auto]" aria-label="Diagram: nomor tiket enam sistem terhubung ke satu ID kejadian">
      <ul>
        {baris.map((b) => (
          <li key={b.nama} className="flex items-center gap-2.5" style={{ height: T }}>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg" style={{ background: b.warna }}>
              <Ikon nama={b.ikon} ukuran={16} />
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block text-[13px] font-bold">{b.nama}</span>
              <span className="block truncate text-[12px] text-slate-400 tabular">{b.contoh}</span>
            </span>
          </li>
        ))}
      </ul>
      <svg className="hidden w-full sm:block" height={tinggi} viewBox={`0 0 64 ${tinggi}`} preserveAspectRatio="none" fill="none" aria-hidden>
        {baris.map((b, i) => {
          const y = i * T + T / 2;
          return <path key={b.nama} className="alir" d={`M0 ${y} C 36 ${y}, 28 ${tinggi / 2}, 64 ${tinggi / 2}`} stroke="#94A3B8" strokeWidth="1.8" strokeDasharray="4 5" />;
        })}
      </svg>
      <div className="mt-4 rounded-2xl bg-white px-4 py-4 sm:mt-0 text-center text-slate-900">
        <div className="text-[12px] font-semibold text-slate-600">ID kejadian bersama</div>
        <div className="mt-1 whitespace-nowrap text-[17px] font-extrabold leading-tight tabular">
          SBY-20261213-0001
        </div>
        <div className="mx-auto mt-2 max-w-[170px] text-[12px] leading-snug text-slate-600">lokasi, waktu, dan mutu datanya sama di semua dinas</div>
      </div>
    </div>
  );
}

type TabKode = 'POSKO' | 'POMPA' | 'ALAT' | 'WILAYAH';

function DaftarKode() {
  const [tab, setTab] = useState<TabKode>('POSKO');
  const [cari, setCari] = useState('');
  const daftar = useMemo<Record<TabKode, { label: string; ket: string; baris: [string, string, string][] }>>(() => {
    const kec = new Map(WILAYAH.kecamatan.map((k) => [k.kode, k.nama]));
    return {
      POSKO: { label: 'Posko', ket: 'Lokasi dan personel dari data BPBD. Kode PT dibuat JEJAK.', baris: POSKO.map((p) => [p.id, p.nama, p.alamat]) },
      POMPA: { label: 'Rumah pompa', ket: 'Data Rumah Pompa 2025. Berkas asli belum punya kode, jadi kode RP dibuat JEJAK.', baris: RUMAH_POMPA.map((r) => [r.asset_id, r.nama, r.alamat]) },
      ALAT: { label: 'Peralatan', ket: 'Daftar Peralatan BPBD. Berkas asli belum punya kode aset, jadi kode ALT dibuat JEJAK.', baris: ALAT.map((a) => [a.id, [a.nama, a.merk].filter((x) => x && x !== '-').join(' '), `${a.kategori}, ${a.jumlah_teks} ${a.satuan.toLowerCase()}`]) },
      WILAYAH: { label: 'Kelurahan', ket: 'Kode wilayah resmi Kemendagri (Kepmendagri 300.2.2-2138 Tahun 2025).', baris: WILAYAH.kelurahan.map((k) => [k.kode, k.nama, `Kec. ${kec.get(k.kecamatan_kode) ?? ''}`]) },
    };
  }, []);
  const q = cari.trim().toLowerCase();
  const { ket, baris } = daftar[tab];
  const tampil = baris.filter((b) => !q || b.join(' ').toLowerCase().includes(q));
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <h2 className="text-[20px] font-extrabold text-slate-900">Daftar kode yang dipakai bersama</h2>
        <LabelData jenis="FAKTA" />
      </div>
      <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200">
        <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 p-2.5">
          {(Object.keys(daftar) as TabKode[]).map((t) => (
            <button key={t} onClick={() => setTab(t)} aria-pressed={tab === t} className={`rounded-xl px-3 py-2 text-[14px] font-bold ${tab === t ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
              {daftar[t].label} <span className={tab === t ? 'text-slate-300' : 'text-slate-500'}>{daftar[t].baris.length}</span>
            </button>
          ))}
          <input className="ml-auto w-full rounded-xl border border-slate-300 px-3 py-2 text-[14px] outline-none focus:border-blue-600 sm:w-[240px]" placeholder="Cari kode atau nama" value={cari} onChange={(e) => setCari(e.target.value)} aria-label="Cari di daftar kode" />
        </div>
        <p className="px-4 pt-3 text-[13px] text-slate-600">{ket}</p>
        <div className="max-h-[420px] overflow-y-auto px-4 pb-3">
          <table className="w-full text-left text-[14px]">
            <thead className="sticky top-0 bg-white text-[13px] text-slate-500">
              <tr>
                <th className="w-[150px] py-2 font-semibold">Kode</th>
                <th className="py-2 font-semibold">Nama</th>
                <th className="hidden py-2 font-semibold sm:table-cell">Keterangan</th>
              </tr>
            </thead>
            <tbody>
              {tampil.map((b) => (
                <tr key={b[0]} className="border-t border-slate-100">
                  <td className="py-2 pr-3 font-semibold tabular">{b[0]}</td>
                  <td className="py-2 pr-3 text-slate-900">{b[1]}</td>
                  <td className="hidden py-2 text-slate-600 sm:table-cell">{b[2]}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {tampil.length === 0 && <p className="py-6 text-center text-[14px] text-slate-500">Tidak ada yang cocok dengan “{cari}”.</p>}
        </div>
      </div>
    </section>
  );
}
