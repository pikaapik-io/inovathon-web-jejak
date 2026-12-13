import Papa from 'papaparse';
import { useState, type ChangeEvent } from 'react';
import { ChipStatusTemuan, ChipTingkat, Kartu, Kosong, LencanaLabel } from '../components/ui';
import { PARAMS } from '../config/params';
import { ADA_CSV_BPBD, muatCsvBPBD } from '../data';
import { MUTU_SUMBER } from '../data/bpbd';
import { buatContohSintetis } from '../lib/contohDataset';
import { NAMA_DIMENSI, nilaiDataset, type TabelData } from '../lib/dqs';
import { buatIdAcak } from '../lib/keys';
import { isoWIB, tanggalJamWIB } from '../lib/waktu';
import { NAMA_PERAN, useJejak, useToast } from '../store/useJejak';
import type { Dataset, Dimensi, LabelData, Temuan } from '../types';

function bacaCsv(teks: string): TabelData {
  const p = Papa.parse<string[]>(teks.replace(/^﻿/, ''), { skipEmptyLines: 'greedy' });
  const [kolom = [], ...baris] = p.data;
  return { kolom: kolom.map((k) => k.trim()), baris };
}

async function bacaBerkas(berkas: File): Promise<TabelData> {
  if (/\.xlsx?$/i.test(berkas.name)) {
    const XLSX = await import('xlsx');
    const wb = XLSX.read(await berkas.arrayBuffer());
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json<string[]>(ws, { header: 1, raw: false, defval: '' });
    const [kolom = [], ...baris] = rows.filter((r) => r.some((v) => String(v).trim() !== ''));
    return { kolom: kolom.map((k) => String(k).trim()), baris: baris.map((r) => kolom.map((_, i) => String(r[i] ?? ''))) };
  }
  return bacaCsv(await berkas.text());
}

const tampakSpasi = (v: string) => (v !== v.trim().replace(/\s+/g, ' ') ? v.replace(/ /g, '␣') : v);
const persen = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1).replace('.', ',')}%` : '—');

function labelJumlah(t: Temuan) {
  if (t.baris_terkait.length) return `${t.baris_terkait.length} baris`;
  if (t.sel_terkait.length) return `${t.sel_terkait.length} sel`;
  return 'Dataset';
}

function ringkasBaris(b: number[]) {
  if (!b.length) return '—';
  const awal = b.slice(0, 6).join(', ');
  return b.length > 6 ? `${awal}… (+${b.length - 6})` : awal;
}

export default function GerbangMutu() {
  const datasets = useJejak((s) => s.datasets);
  const semuaTemuan = useJejak((s) => s.temuan);
  const peran = useJejak((s) => s.peran);
  const simpanDataset = useJejak((s) => s.simpanDataset);
  const hapusDataset = useJejak((s) => s.hapusDataset);
  const putuskan = useJejak((s) => s.putuskanTemuan);
  const tampilkan = useToast((s) => s.tampilkan);

  const [pilih, setPilih] = useState<string | null>(null);
  const [labelUnggah, setLabelUnggah] = useState<LabelData>('AKTUAL');
  const [memuat, setMemuat] = useState(false);
  const [keputusan, setKeputusan] = useState<{ id: string; jenis: 'DIKONFIRMASI' | 'DIBANTAH'; alasan: string } | null>(null);

  const ds = datasets.find((d) => d.id === pilih) ?? datasets[0];
  const temuan = ds ? semuaTemuan.filter((t) => t.dataset_id === ds.id) : [];

  function nilai(nama: string, sumber: string, t: TabelData, label: LabelData) {
    if (!t.kolom.length || !t.baris.length) {
      tampilkan('Berkas kosong atau tidak terbaca', 'galat');
      return;
    }
    const sekarang = Date.now();
    const h = nilaiDataset(t, sekarang);
    const id = buatIdAcak('DS');
    const dataset: Dataset = {
      id,
      nama,
      sumber,
      diunggah: isoWIB(sekarang),
      jumlah_baris: t.baris.length,
      jumlah_kolom: t.kolom.length,
      skor: h.skor,
      status: h.status,
      label_data: label,
      alasan_status: h.alasan,
      ringkasan: h.ringkasan,
      meta_skor: h.meta,
      kolom: t.kolom,
      jenis_kolom: h.jenis_kolom,
      pratinjau: t.baris.slice(0, 20),
      sel_bermasalah: h.sel_bermasalah.filter((k) => Number(k.split(':')[0]) <= 20),
    };
    const daftar: Temuan[] = h.temuan.map((d) => ({ ...d, id: buatIdAcak('TM'), dataset_id: id, status: 'BARU', riwayat: [] }));
    simpanDataset(dataset, daftar);
    setPilih(id);
    tampilkan(`Dinilai: ${nama} → ${h.skor.total} (${h.status})`);
  }

  async function muatBPBD() {
    setMemuat(true);
    try {
      const teks = await muatCsvBPBD();
      if (teks) nilai('Banyaknya kejadian bencana berdasarkan jenisnya (BPBD, 2026)', 'Satu Data Surabaya · BPBD', bacaCsv(teks), 'AKTUAL');
    } finally {
      setMemuat(false);
    }
  }

  function muatContoh() {
    const c = buatContohSintetis(Date.now());
    nilai(c.nama, 'Dibuat JEJAK untuk menguji aturan (sintetis)', bacaCsv(c.csv), 'CONTOH');
  }

  async function unggah(e: ChangeEvent<HTMLInputElement>) {
    const berkas = e.target.files?.[0];
    e.target.value = '';
    if (!berkas) return;
    setMemuat(true);
    try {
      nilai(berkas.name.replace(/\.(csv|xlsx?)$/i, ''), `Unggahan · ${berkas.name}`, await bacaBerkas(berkas), labelUnggah);
    } catch (err) {
      tampilkan(`Gagal membaca berkas: ${(err as Error).message}`, 'galat');
    } finally {
      setMemuat(false);
    }
  }

  function simpanKeputusan() {
    if (!keputusan || !keputusan.alasan.trim()) return;
    putuskan(keputusan.id, keputusan.jenis, keputusan.alasan.trim(), NAMA_PERAN[peran]);
    tampilkan(keputusan.jenis === 'DIBANTAH' ? 'Temuan dibantah; skor dihitung ulang' : 'Temuan dikonfirmasi');
    setKeputusan(null);
  }

  const dimensi = Object.keys(NAMA_DIMENSI) as Dimensi[];
  const terendah = ds ? [...dimensi].sort((a, b) => ds.skor[a] - ds.skor[b])[0] : null;
  const riwayat = temuan.flatMap((t) => t.riwayat.map((r) => ({ ...r, aturan: t.aturan, pesan: t.pesan }))).sort((a, b) => b.waktu.localeCompare(a.waktu));

  return (
    <div className="space-y-3">
      <Kartu judul="Dataset yang dinilai" aksi={memuat && <span className="text-[12px] text-muted">memproses…</span>}>
        <div className="flex flex-wrap items-center gap-2">
          <button className="tombol" onClick={muatBPBD} disabled={!ADA_CSV_BPBD || memuat} title={ADA_CSV_BPBD ? '' : 'Taruh file asli di src/data/bpbd_kejadian_2026.csv'}>
            Muat dataset BPBD 2026 (FAKTA)
          </button>
          <button className="tombol tombol-garis" onClick={muatContoh} disabled={memuat}>
            Muat contoh sintetis (CONTOH)
          </button>
          <span className="mx-1 h-6 w-px bg-line" />
          <label className="tombol tombol-garis cursor-pointer">
            Unggah CSV / XLSX
            <input type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={unggah} />
          </label>
          <label className="flex items-center gap-1 text-[12px] text-muted">
            label
            <select className="isian !w-auto !py-1" value={labelUnggah} onChange={(e) => setLabelUnggah(e.target.value as LabelData)}>
              <option value="AKTUAL">FAKTA (data resmi)</option>
              <option value="CONTOH">CONTOH</option>
            </select>
          </label>
        </div>
        {!ADA_CSV_BPBD && (
          <p className="mt-2 text-[12px] text-muted">
            File asli belum ada: taruh unduhan Satu Data apa adanya di <code>src/data/bpbd_kejadian_2026.csv</code>, lalu tombol FAKTA aktif.
          </p>
        )}
        {datasets.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
            {datasets.map((d) => (
              <button
                key={d.id}
                onClick={() => setPilih(d.id)}
                className={`flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-left text-[12px] ${d.id === ds?.id ? 'border-ink bg-paper' : 'border-line'}`}
              >
                <span className={`tabular text-[14px] font-bold ${d.status === 'KARANTINA' ? 'text-accent' : ''}`}>{d.skor.total}</span>
                <span className="max-w-[260px] truncate">{d.nama}</span>
                <LencanaLabel label={d.label_data} />
              </button>
            ))}
          </div>
        )}
      </Kartu>

      <MutuBerkasBPBD />

      {!ds ? (
        <Kartu>
          <Kosong>Muat atau unggah dataset untuk melihat skor mutu 5 dimensi.</Kosong>
        </Kartu>
      ) : (
        <>
          <section className="rounded-lg border border-line bg-card p-4">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[20px] font-bold">Dataset: {ds.nama}</h1>
              <LencanaLabel label={ds.label_data} />
              <button className="tombol tombol-garis tombol-kecil ml-auto" onClick={() => hapusDataset(ds.id)}>
                Hapus
              </button>
            </div>
            <p className="mt-0.5 text-[12px] text-muted">
              {ds.sumber} · dinilai {tanggalJamWIB(ds.diunggah)} · {ds.jumlah_baris} baris × {ds.jumlah_kolom} kolom
            </p>

            <div className="mt-4 grid grid-cols-[230px_minmax(0,1fr)] gap-6">
              <div className={`flex flex-col items-center justify-center rounded-lg border-2 p-4 text-center ${ds.status === 'KARANTINA' ? 'border-accent bg-accent-soft text-accent' : 'border-ink'}`}>
                <div className="tabular text-[56px] font-extrabold leading-none">{ds.skor.total}</div>
                <div className="mt-1 text-[13px] text-muted">dari 100</div>
                <div className="mt-2 text-[18px] font-bold tracking-wide">{ds.status}</div>
                <div className="mt-1 text-[12px] text-ink">{ds.alasan_status}</div>
              </div>
              <div className="space-y-2.5">
                {dimensi.map((d) => (
                  <div key={d} className="grid grid-cols-[150px_minmax(0,1fr)_40px] items-center gap-3">
                    <span>{NAMA_DIMENSI[d]}</span>
                    <div className="h-4 rounded bg-g1">
                      <div className={`h-full rounded ${d === terendah ? 'bg-accent' : 'bg-g5'}`} style={{ width: `${ds.skor[d]}%` }} />
                    </div>
                    <span className="tabular text-right font-semibold">{ds.skor[d]}</span>
                  </div>
                ))}
                <p className="pt-1 text-[11px] text-muted">
                  Bobot sama rata {PARAMS.BOBOT_DQS.kelengkapan} per dimensi, ambang karantina {PARAMS.AMBANG_KARANTINA}. Angka temuan dari data; bobot dan
                  poin = <LencanaLabel label="ASUMSI" />
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-3">
              <div className="rounded-md border border-line p-3">
                <div className="text-[12px] text-muted">Baris cacat (minimal satu temuan)</div>
                <div className="tabular text-[22px] font-bold">
                  {ds.ringkasan.baris_cacat} dari {ds.ringkasan.total_baris}{' '}
                  <span className="text-[14px] font-semibold text-muted">({persen(ds.ringkasan.baris_cacat, ds.ringkasan.total_baris)})</span>
                </div>
              </div>
              <div className="rounded-md border border-line p-3">
                <div className="text-[12px] text-muted">Sel kosong tanpa keterangan {ds.ringkasan.sel_grid ? `(sel ${ds.ringkasan.label_grid})` : '(sel CSV)'}</div>
                <div className="tabular text-[22px] font-bold">
                  {ds.ringkasan.sel_kosong} dari {ds.ringkasan.total_sel}{' '}
                  <span className="text-[14px] font-semibold text-muted">({persen(ds.ringkasan.sel_kosong, ds.ringkasan.total_sel)})</span>
                </div>
              </div>
              <div className="rounded-md border border-line p-3">
                <div className="text-[12px] text-muted">Kolom lokasi di bawah level kota</div>
                <div className={`text-[22px] font-bold ${ds.ringkasan.ada_lokasi_bawah_kota ? '' : 'text-accent'}`}>
                  {ds.ringkasan.ada_lokasi_bawah_kota ? 'Ada' : 'Tidak ada'}
                </div>
              </div>
            </div>
          </section>

          <Kartu
            judul={`Temuan yang perlu diverifikasi wali data (${temuan.length})`}
            aksi={peran !== 'WALI_DATA' && <span className="text-[11px] text-muted">keputusan dicatat atas nama {NAMA_PERAN[peran]}</span>}
          >
            {temuan.length === 0 ? (
              <Kosong>Tidak ada temuan.</Kosong>
            ) : (
              <ul className="divide-y divide-line">
                {temuan.map((t) => (
                  <li key={t.id} className="py-2.5">
                    <div className="flex items-start gap-3">
                      <span
                        className={`w-[86px] shrink-0 rounded-md py-1 text-center text-[12px] font-bold text-white ${
                          t.tingkat === 'TINGGI' ? 'bg-accent' : t.tingkat === 'SEDANG' ? 'bg-g5' : 'bg-g3'
                        } ${t.status === 'DIBANTAH' ? 'opacity-40' : ''}`}
                      >
                        {labelJumlah(t)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className={t.status === 'DIBANTAH' ? 'text-muted line-through' : ''}>{t.pesan}</p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                          <span className="font-semibold text-ink">{t.aturan}</span>· {NAMA_DIMENSI[t.dimensi]} · <ChipTingkat tingkat={t.tingkat} />{' '}
                          <ChipStatusTemuan status={t.status} />
                        </p>
                        {t.riwayat.map((r, i) => (
                          <p key={i} className="mt-0.5 text-[11px] text-muted">
                            {tanggalJamWIB(r.waktu)} · {r.oleh} · <b>{r.keputusan}</b>: {r.alasan}
                          </p>
                        ))}
                        {keputusan?.id === t.id && (
                          <div className="mt-2 flex gap-2">
                            <input
                              autoFocus
                              className="isian"
                              placeholder={keputusan.jenis === 'DIBANTAH' ? 'Alasan membantah (wajib)…' : 'Catatan konfirmasi (wajib)…'}
                              value={keputusan.alasan}
                              onChange={(e) => setKeputusan({ ...keputusan, alasan: e.target.value })}
                              onKeyDown={(e) => e.key === 'Enter' && simpanKeputusan()}
                            />
                            <button className="tombol tombol-kecil" onClick={simpanKeputusan} disabled={!keputusan.alasan.trim()}>
                              Simpan
                            </button>
                            <button className="tombol tombol-garis tombol-kecil" onClick={() => setKeputusan(null)}>
                              Batal
                            </button>
                          </div>
                        )}
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <button className="tombol tombol-garis tombol-kecil" onClick={() => setKeputusan({ id: t.id, jenis: 'DIKONFIRMASI', alasan: '' })}>
                          Konfirmasi
                        </button>
                        <button className="tombol tombol-garis tombol-kecil" onClick={() => setKeputusan({ id: t.id, jenis: 'DIBANTAH', alasan: '' })}>
                          Bantah
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Kartu>

          <Kartu judul="Tabel temuan (rinci)">
            <div className="overflow-auto">
              <table className="tabel text-[12px]">
                <thead>
                  <tr>
                    <th>Aturan</th>
                    <th>Dimensi</th>
                    <th>Tingkat</th>
                    <th>Baris</th>
                    <th>Kolom</th>
                    <th>Nilai</th>
                    <th>Pesan</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {temuan.map((t) => (
                    <tr key={t.id}>
                      <td className="font-semibold">{t.aturan}</td>
                      <td>{NAMA_DIMENSI[t.dimensi]}</td>
                      <td>
                        <ChipTingkat tingkat={t.tingkat} />
                      </td>
                      <td className="tabular">{ringkasBaris(t.baris_terkait)}</td>
                      <td>{t.kolom ?? '—'}</td>
                      <td className="tabular">{t.nilai != null ? JSON.stringify(t.nilai) : '—'}</td>
                      <td className="min-w-[280px]">{t.pesan}</td>
                      <td>
                        <ChipStatusTemuan status={t.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Kartu>

          <Kartu judul={`Pratinjau ${ds.pratinjau.length} baris pertama · sel bermasalah bergaris merah · spasi berlebih ditandai ␣`} label={ds.label_data}>
            <div className="overflow-auto">
              <table className="tabel text-[12px]">
                <thead>
                  <tr>
                    <th>#</th>
                    {ds.kolom.map((k) => (
                      <th key={k}>
                        {k}
                        <div className="font-normal normal-case text-muted">{ds.jenis_kolom[k]?.join(' · ')}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {ds.pratinjau.map((b, r) => (
                    <tr key={r}>
                      <td className="tabular text-muted">{r + 1}</td>
                      {ds.kolom.map((_, c) => (
                        <td
                          key={c}
                          className={`tabular whitespace-pre ${ds.sel_bermasalah.includes(`${r + 1}:${c}`) ? 'bg-accent-soft outline outline-2 -outline-offset-2 outline-accent' : ''}`}
                        >
                          {tampakSpasi(b[c] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Kartu>

          <Kartu judul="Riwayat keputusan wali data">
            {riwayat.length === 0 ? (
              <p className="text-[13px] text-muted">Belum ada keputusan. Temuan yang dibantah tidak dihitung dan skor dihitung ulang.</p>
            ) : (
              <ul className="space-y-1 text-[13px]">
                {riwayat.map((r, i) => (
                  <li key={i}>
                    <span className="tabular text-muted">{tanggalJamWIB(r.waktu)}</span> · {r.oleh} · <b>{r.keputusan}</b> {r.aturan}: {r.alasan}
                  </li>
                ))}
              </ul>
            )}
          </Kartu>
        </>
      )}
    </div>
  );
}

/** Temuan mutu pada berkas BPBD yang dipakai Pusat Keputusan dan Siaga Prabencana (akar masalah 3). */
function MutuBerkasBPBD() {
  const [buka, setBuka] = useState(true);
  const sumber = [
    ...Object.entries(MUTU_SUMBER).map(([k, v]) => ({ k, ...v })),
    {
      k: 'krb',
      nama: 'Peta Risiko Bencana (KRB) BPBD, 11 bahaya',
      baris: 11,
      temuan: [
        { aturan: 'Keterlacakan', jumlah: 11, pesan: 'peta hanya tersedia sebagai gambar JPG; JEJAK menurunkan indeks per kelurahan dari warna piksel (bukan data atribut resmi)' },
        { aturan: 'Konsistensi', jumlah: 1, pesan: 'legenda kelas risiko (rendah/sedang/tinggi) tidak disertai nilai indeks; dokumen KRB masih memuat bagian templat' },
      ],
    },
  ];
  const total = sumber.reduce((a, s) => a + s.temuan.filter((t) => t.jumlah > 0).length, 0);
  return (
    <Kartu
      judul={`Mutu berkas BPBD yang dipakai rekomendasi (${total} temuan)`}
      label="AKTUAL"
      aksi={
        <button className="text-[12px] font-semibold text-muted underline" onClick={() => setBuka((b) => !b)}>
          {buka ? 'ringkas' : 'rinci'}
        </button>
      }
    >
      <p className="mb-2 text-[12.5px] leading-snug text-muted">
        Rekomendasi Pusat Keputusan dan Siaga Prabencana hanya sebaik data di bawahnya. Temuan ini diperiksa otomatis saat berkas BPBD diolah
        (<code>scripts/build_data_bpbd.py</code>, <code>scripts/build_risiko_krb.py</code>) dan perlu diperbaiki di sumbernya sebelum terbit di Satu Data.
      </p>
      {buka && (
        <div className="grid grid-cols-3 gap-3">
          {sumber.map((s) => (
            <div key={s.k} className="rounded-lg border border-line p-2.5">
              <div className="text-[13px] font-semibold">{s.nama}</div>
              <div className="mb-1.5 text-[11px] text-muted">{s.baris} baris/berkas diperiksa</div>
              <ul className="space-y-1.5">
                {s.temuan
                  .filter((t) => t.jumlah > 0)
                  .map((t, i) => (
                    <li key={i} className="text-[12px] leading-snug">
                      <span className="mr-1 rounded bg-paper px-1 py-px text-[10.5px] font-semibold uppercase tracking-wide">{t.aturan}</span>
                      <b className="tabular">{t.jumlah}</b> {t.pesan}
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </Kartu>
  );
}
