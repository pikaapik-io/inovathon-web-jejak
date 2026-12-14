// Laporan penanganan yang diisi petugas di HP setelah tiba: identitas pasien (kejadian medis dan kecelakaan),
// kronologi, catatan, dan petugas lain yang hadir. Waktu, lokasi, dan respon time diambil dari tiket.

import { Fragment, useState } from 'react';
import { pasienKosong, perluPasien, teksPenanganan, type Pasien, type Penanganan } from '../../lib/tiket112';
import { useCC112, type Kejadian } from '../../store/useCC112';
import Ikon from '../Ikon';
import TeksLaporan from './TeksLaporan';

const KOTAK = 'mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-[15px] outline-none focus:border-blue-500';
const ISIAN: { id: Exclude<keyof Pasien, 'jenis_kelamin'>; label: string; lebar?: boolean; angka?: boolean }[] = [
  { id: 'nama', label: 'Nama', lebar: true },
  { id: 'usia', label: 'Usia (tahun)', angka: true },
  { id: 'alamat', label: 'Alamat', lebar: true },
  { id: 'kelurahan', label: 'Kelurahan' },
  { id: 'kecamatan', label: 'Kecamatan' },
  { id: 'kota', label: 'Kota/Kab.', lebar: true },
  { id: 'kondisi', label: 'Kondisi', lebar: true },
  { id: 'riwayat', label: 'Riwayat sakit', lebar: true },
];

function Area({ label, bantu, nilai, onUbah }: { label: string; bantu: string; nilai: string; onUbah: (x: string) => void }) {
  return (
    <label className="mt-3 block text-[13px] font-semibold text-slate-700">
      {label}
      <textarea className={`${KOTAK} font-normal leading-snug`} rows={3} placeholder={bantu} value={nilai} onChange={(e) => onUbah(e.target.value)} />
    </label>
  );
}

export default function FormPenanganan({ k, oleh }: { k: Kejadian; oleh: string }) {
  const medis = perluPasien(k.kelompok);
  const [isi, setIsi] = useState<Omit<Penanganan, 'oleh' | 'waktu'>>(() => k.penanganan ?? { pasien: medis ? [pasienKosong()] : [], kronologi: '', catatan: '', petugas_lain: '' });
  const [ubah, setUbah] = useState(!k.penanganan);
  const ganti = (x: Partial<typeof isi>) => setIsi((s) => ({ ...s, ...x }));
  const gantiPasien = (i: number, x: Partial<Pasien>) => ganti({ pasien: isi.pasien.map((p, n) => (n === i ? { ...p, ...x } : p)) });

  return (
    <section className="mt-2.5 rounded-2xl bg-white p-3.5 ring-1 ring-slate-200">
      <div className="flex items-center justify-between">
        <h2 className="text-[15px] font-extrabold text-slate-900">Laporan penanganan</h2>
        {!ubah && (
          <button
            className="text-[13px] font-semibold text-blue-700"
            onClick={() => {
              if (k.penanganan) setIsi(k.penanganan);
              setUbah(true);
            }}
          >
            Ubah
          </button>
        )}
      </div>
      {ubah ? (
        <>
          {isi.pasien.map((p, i) => (
            <fieldset key={i} className="mt-2 rounded-xl bg-slate-50 p-3">
              <legend className="sr-only">Pasien {i + 1}</legend>
              <div className="flex items-center justify-between text-[13px] font-bold text-slate-900">
                Pasien {isi.pasien.length > 1 ? i + 1 : ''}
                {isi.pasien.length > 1 && (
                  <button className="font-semibold text-red-700" onClick={() => ganti({ pasien: isi.pasien.filter((_, n) => n !== i) })}>
                    Hapus
                  </button>
                )}
              </div>
              <div className="mt-1 grid grid-cols-2 gap-2">
                {ISIAN.map((f) => (
                  <Fragment key={f.id}>
                    <label className={`text-[12px] font-semibold text-slate-700 ${f.lebar ? 'col-span-2' : ''}`}>
                      {f.label}
                      <input className={`${KOTAK} font-normal`} inputMode={f.angka ? 'numeric' : undefined} value={p[f.id]} onChange={(e) => gantiPasien(i, { [f.id]: e.target.value })} />
                    </label>
                    {f.id === 'usia' && (
                      <label className="text-[12px] font-semibold text-slate-700">
                        Jenis kelamin
                        <select className={`${KOTAK} font-normal`} value={p.jenis_kelamin} onChange={(e) => gantiPasien(i, { jenis_kelamin: e.target.value as Pasien['jenis_kelamin'] })}>
                          <option value="">Belum diisi</option>
                          <option>Laki-laki</option>
                          <option>Perempuan</option>
                        </select>
                      </label>
                    )}
                  </Fragment>
                ))}
              </div>
            </fieldset>
          ))}
          {medis && (
            <button className="tbl mt-2 w-full text-slate-800 ring-1 ring-slate-300" onClick={() => ganti({ pasien: [...isi.pasien, pasienKosong()] })}>
              <Ikon nama="tambah" ukuran={16} /> Tambah pasien
            </button>
          )}
          <Area label="Kronologi" bantu="Keadaan saat petugas tiba" nilai={isi.kronologi} onUbah={(x) => ganti({ kronologi: x })} />
          <Area label="Catatan" bantu="Satu catatan per baris: tindakan, rujukan, ambulans yang dipakai" nilai={isi.catatan} onUbah={(x) => ganti({ catatan: x })} />
          <Area label="Petugas lain di lokasi" bantu="Satu per baris, contoh: TGC Timur" nilai={isi.petugas_lain} onUbah={(x) => ganti({ petugas_lain: x })} />
          <button
            className="tbl tbl-biru mt-3 w-full"
            disabled={!isi.kronologi.trim()}
            onClick={() => {
              useCC112.getState().simpanPenanganan(k.id, { ...isi, oleh, waktu: Date.now() });
              setUbah(false);
            }}
          >
            Simpan laporan
          </button>
          {!isi.kronologi.trim() && <p className="mt-1.5 text-center text-[12px] text-slate-600">Isi kronologi dulu untuk menyimpan.</p>}
        </>
      ) : (
        <div className="mt-2">
          <p className="mb-2 text-[13px] text-slate-700">Tersimpan dan sudah terlihat di Layar 112.</p>
          <TeksLaporan judul="Teks laporan penanganan" buat={(samar) => teksPenanganan(k, samar)} />
        </div>
      )}
    </section>
  );
}
