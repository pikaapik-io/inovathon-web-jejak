// Rekap bulanan untuk laporan ke pimpinan: pilih bulan, lihat ringkasannya, unduh Excel atau PDF.

import { useMemo, useState } from 'react';
import Ikon from '../components/Ikon';
import Kepala from '../components/cc112/Kepala';
import { LabelData } from '../components/cc112/umum';
import { ENTRI_KELURAHAN } from '../data';
import { CC112 } from '../data/bpbd';
import { useSekarang } from '../hooks/useSekarang';
import { buatContohBulan, bulanKunci, geserBulan, KATA_SUMBER, namaBulan, ringkas, useArsip } from '../lib/arsip';
import { cetakPDF, unduhExcel, waktuWIB } from '../lib/rekapEkspor';
import { KELOMPOK } from '../lib/triase';
import { KATA_STATUS } from '../store/useCC112';

const persen = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const koma = (x: number | null) => (x === null ? '–' : x.toFixed(1).replace('.', ','));

function Kartu({ label, nilai, ekor, ket, warna }: { label: string; nilai: string | number; ekor?: string; ket?: string; warna?: string }) {
  return (
    <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
      <div className="text-[13px] font-semibold text-slate-600">{label}</div>
      <div className="mt-1 flex items-baseline gap-1.5">
        <span className="text-[30px] font-extrabold leading-none tabular" style={{ color: warna ?? '#0f172a' }}>
          {nilai}
        </span>
        {ekor && <span className="text-[14px] font-semibold text-slate-500">{ekor}</span>}
      </div>
      {ket && <div className="mt-1.5 text-[12px] text-slate-500">{ket}</div>}
    </div>
  );
}

function Batang({ data, warna = '#1E40AF' }: { data: { nama: string; jumlah: number; ket?: string }[]; warna?: string }) {
  const maks = Math.max(1, ...data.map((d) => d.jumlah));
  if (!data.length) return <p className="text-[13px] text-slate-500">Belum ada data.</p>;
  return (
    <ul className="space-y-2">
      {data.map((d) => (
        <li key={d.nama}>
          <div className="flex items-baseline justify-between gap-2 text-[13px]">
            <span className="truncate font-semibold text-slate-800">{d.nama}</span>
            <span className="shrink-0 tabular text-slate-600">
              <b className="text-slate-900">{d.jumlah}</b>
              {d.ket && <span className="ml-2 text-slate-500">{d.ket}</span>}
            </span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-slate-100">
            <div className="h-2 rounded-full" style={{ width: `${(d.jumlah / maks) * 100}%`, background: warna }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function Kotak({ judul, children, label }: { judul: string; children: React.ReactNode; label?: React.ReactNode }) {
  return (
    <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-200">
      <div className="mb-3 flex items-center gap-2">
        <h2 className="text-[16px] font-extrabold text-slate-900">{judul}</h2>
        {label}
      </div>
      {children}
    </section>
  );
}

export default function Rekap() {
  const sekarang = useSekarang(30_000);
  const semua = useArsip((s) => s.baris);
  const [bulan, setBulan] = useState(() => bulanKunci(Date.now()));
  const [lengkap, setLengkap] = useState(false);
  const bulanIni = bulanKunci(sekarang);

  const baris = useMemo(
    () =>
      Object.values(semua)
        .filter((b) => bulanKunci(b.waktu_kirim) === bulan)
        .sort((a, b) => b.waktu_kirim - a.waktu_kirim),
    [semua, bulan],
  );
  const r = useMemo(() => ringkas(baris, bulan), [baris, bulan]);
  const adaContohBulan = baris.some((b) => b.sumber === 'CONTOH_BULAN');
  const adaContoh = baris.some((b) => b.sumber.startsWith('CONTOH'));
  const std = CC112.standar_respons_menit;
  const pctStd = persen(r.sesuaiStandar, r.denganTiba);
  const maksHari = Math.max(1, ...r.perHari);
  const terlihat = lengkap ? baris : baris.slice(0, 15);

  const isiContoh = () => useArsip.getState().simpan(buatContohBulan(bulan, ENTRI_KELURAHAN, Date.now()));

  return (
    <div className="flex h-full flex-col bg-[#F3F5F8]">
      <Kepala sekarang={sekarang} />
      <main className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[1180px] space-y-5 px-5 py-7">
          {/* judul, pilih bulan, unduh */}
          <div className="flex flex-wrap items-center gap-4">
            <div className="mr-auto">
              <h1 className="text-[26px] font-extrabold leading-tight text-slate-900">Rekap bulanan</h1>
              <p className="text-[14px] text-slate-600">Semua tiket yang dikirim dari Layar 112, siap diunduh untuk laporan ke pimpinan.</p>
            </div>
            <div className="flex items-center rounded-xl bg-white p-1 ring-1 ring-slate-200">
              <button className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900" onClick={() => setBulan((b) => geserBulan(b, -1))} aria-label="Bulan sebelumnya">
                <Ikon nama="kiri" ukuran={18} />
              </button>
              <div className="min-w-[150px] text-center text-[15px] font-extrabold text-slate-900">{namaBulan(bulan)}</div>
              <button
                className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30"
                disabled={bulan >= bulanIni}
                onClick={() => setBulan((b) => geserBulan(b, 1))}
                aria-label="Bulan berikutnya"
              >
                <Ikon nama="kanan" ukuran={18} />
              </button>
            </div>
            <button className="tbl tbl-hijau" disabled={!baris.length} onClick={() => unduhExcel(bulan, [...baris].reverse(), r)}>
              <Ikon nama="dokumen" ukuran={17} /> Unduh Excel
            </button>
            <button className="tbl tbl-putih" disabled={!baris.length} onClick={() => cetakPDF(bulan, baris, r)} title="Buka laporan lalu pilih Simpan sebagai PDF">
              <Ikon nama="dokumen" ukuran={17} /> Unduh PDF
            </button>
          </div>

          {adaContoh && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl bg-amber-50 px-4 py-2.5 text-[13px] text-amber-900 ring-1 ring-amber-200">
              <LabelData jenis="CONTOH" />
              <span className="flex-1">Bulan ini berisi data contoh untuk peragaan. Di Excel dan PDF baris tersebut ditandai "Contoh".</span>
              {adaContohBulan && (
                <button className="font-bold underline hover:no-underline" onClick={() => useArsip.getState().hapusContohBulan(bulan)}>
                  Hapus data contoh rekap
                </button>
              )}
            </div>
          )}

          {!baris.length ? (
            <div className="rounded-2xl bg-white px-6 py-14 text-center ring-1 ring-slate-200">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
                <Ikon nama="dokumen" ukuran={24} />
              </div>
              <h2 className="mt-3 text-[18px] font-extrabold text-slate-900">Belum ada tiket di {namaBulan(bulan)}</h2>
              <p className="mx-auto mt-1 max-w-[52ch] text-[14px] text-slate-600">
                Tiket yang dikirim dari Layar 112 otomatis masuk ke rekap ini, termasuk setelah selesai ditangani. Untuk peragaan, isi bulan ini dengan data contoh.
              </p>
              <button className="tbl tbl-putih mt-4" onClick={isiContoh}>
                Isi data contoh {namaBulan(bulan)}
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                <Kartu label="Jumlah kejadian" nilai={r.total} ket={`${r.selesai} selesai, ${r.berjalan} masih berjalan`} />
                <Kartu label="Rata-rata tim tiba" nilai={koma(r.rataTiba)} ekor="menit" ket={`standar ${std} menit`} warna={r.rataTiba !== null && r.rataTiba > std ? '#B45309' : '#15803D'} />
                <Kartu label={`Tiba ≤ ${std} menit`} nilai={`${pctStd}%`} ket={`${r.sesuaiStandar} dari ${r.denganTiba} kejadian`} warna={pctStd >= 80 ? '#15803D' : pctStd >= 50 ? '#B45309' : '#DC2626'} />
                <Kartu label="Terlambat" nilai={r.terlambat} ekor="kejadian" ket={`tiba lebih dari ${std} menit`} warna={r.terlambat ? '#DC2626' : undefined} />
                <Kartu label="Mutu data tiket" nilai={r.rataMutu === null ? '–' : Math.round(r.rataMutu)} ekor="dari 100" ket="kelengkapan, lokasi, waktu" />
              </div>

              <Kotak judul="Kejadian per hari">
                <div className="flex h-[120px] items-end gap-[3px]">
                  {r.perHari.map((n, i) => (
                    <div key={i} className="group flex h-full flex-1 flex-col items-center justify-end" title={`${i + 1} ${namaBulan(bulan)}: ${n} kejadian`}>
                      <div className="w-full rounded-t bg-blue-700/85 group-hover:bg-blue-900" style={{ height: `${(n / maksHari) * 100}%`, minHeight: n ? 2 : 0 }} />
                      <span className="mt-1 text-[10px] text-slate-400 tabular">{(i + 1) % 5 === 1 || i === r.perHari.length - 1 ? i + 1 : ''}</span>
                    </div>
                  ))}
                </div>
              </Kotak>

              <div className="grid gap-4 lg:grid-cols-3">
                <Kotak judul="Per jenis kejadian">
                  <Batang data={r.perJenis.map((j) => ({ nama: j.label, jumlah: j.jumlah, ket: j.rata_tiba === null ? undefined : `±${koma(j.rata_tiba)} mnt` }))} />
                </Kotak>
                <Kotak judul="10 kecamatan terbanyak">
                  <Batang data={r.perKecamatan.slice(0, 10)} warna="#C2410C" />
                </Kotak>
                <Kotak judul="Dinas yang dikerahkan">
                  <Batang data={r.perOPD} warna="#4338CA" />
                  <div className="mt-4 flex gap-2 text-[12px]">
                    {(['RINGAN', 'SEDANG', 'BESAR'] as const).map((s) => (
                      <span key={s} className="rounded-lg bg-slate-100 px-2 py-1 font-semibold text-slate-700">
                        {s[0] + s.slice(1).toLowerCase()} <b className="text-slate-900">{r.perSkala[s]}</b>
                      </span>
                    ))}
                  </div>
                </Kotak>
              </div>

              <Kotak judul={`Daftar tiket (${baris.length})`}>
                <div className="-mx-5 overflow-x-auto">
                  <table className="w-full min-w-[900px] text-left text-[13px]">
                    <thead>
                      <tr className="border-y border-slate-200 bg-slate-50 text-[12px] text-slate-600">
                        {['Waktu', 'No. tiket', 'Jenis', 'Tingkat', 'Lokasi', 'Dinas', 'Tiba', 'Status', 'Sumber'].map((h) => (
                          <th key={h} className="px-3 py-2 font-bold first:pl-5">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {terlihat.map((b) => (
                        <tr key={b.id} className="border-b border-slate-100 hover:bg-slate-50">
                          <td className="whitespace-nowrap px-3 py-2 pl-5 tabular text-slate-600">{waktuWIB(b.waktu_kirim)}</td>
                          <td className="whitespace-nowrap px-3 py-2 font-semibold tabular text-slate-900">{b.id}</td>
                          <td className="px-3 py-2">{KELOMPOK[b.kelompok].label}</td>
                          <td className="px-3 py-2">{b.skala[0] + b.skala.slice(1).toLowerCase()}</td>
                          <td className="px-3 py-2">
                            Kel. {b.kelurahan}
                            <div className="text-[11px] text-slate-500">Kec. {b.kecamatan}</div>
                          </td>
                          <td className="px-3 py-2">{b.opd.join(', ')}</td>
                          <td className={`whitespace-nowrap px-3 py-2 tabular ${b.menit_tiba !== undefined && b.menit_tiba > std ? 'font-bold text-red-600' : ''}`}>
                            {b.menit_tiba === undefined ? '–' : `${koma(b.menit_tiba)} mnt`}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2">{KATA_STATUS[b.status]}</td>
                          <td className="whitespace-nowrap px-3 py-2 text-[12px] text-slate-500">{KATA_SUMBER[b.sumber]}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {baris.length > terlihat.length && (
                  <button className="mt-3 text-[14px] font-semibold text-blue-700 hover:underline" onClick={() => setLengkap(true)}>
                    Tampilkan semua {baris.length} tiket
                  </button>
                )}
              </Kotak>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
