// Halaman "Mutu Data" (akar masalah 3): hasil audit tim, mutu tiket CC112 hari ini, temuan berkas BPBD,
// dan pemeriksa CSV yang berjalan sepenuhnya di browser.

import { useMemo, useRef, useState } from 'react';
import Ikon from '../components/Ikon';
import Kepala from '../components/cc112/Kepala';
import { LabelData } from '../components/cc112/umum';
import { MUTU_SUMBER } from '../data/bpbd';
import { useSekarang } from '../hooks/useSekarang';
import { DIMENSI, kataSkor, nilaiMutuTiket, URUT_DIMENSI, warnaSkor } from '../lib/mutuTiket';
import { CSV_CONTOH, periksaCsv, type HasilPeriksa } from '../lib/periksaCsv';
import { KELOMPOK } from '../lib/triase';
import { tanggalKunci } from '../lib/waktu';
import { useCC112 } from '../store/useCC112';

const persen = (n: number, d: number) => `${((n / Math.max(1, d)) * 100).toFixed(1).replace('.', ',')}%`;
const MAKS_MB = 15;

function Batang({ porsi, warna }: { porsi: number; warna: string }) {
  return (
    <span className="block h-2 overflow-hidden rounded-full bg-slate-200">
      <span className="block h-full rounded-full transition-[width] duration-700" style={{ width: `${Math.min(100, porsi * 100)}%`, background: warna }} />
    </span>
  );
}

export default function MutuData() {
  const sekarang = useSekarang(1000);
  const menit = Math.floor(sekarang / 10_000);
  const kejadian = useCC112((s) => s.kejadian);
  const hariIni = tanggalKunci(sekarang);
  const tiket = useMemo(
    () => kejadian.filter((k) => tanggalKunci(k.waktu_kirim) === hariIni).map((k) => ({ k, m: nilaiMutuTiket(k, kejadian, menit * 10_000) })),
    [kejadian, hariIni, menit],
  );
  const rata = tiket.length ? Math.round(tiket.reduce((a, t) => a + t.m.skor, 0) / tiket.length) : null;

  return (
    <div className="flex h-full flex-col bg-[#F3F5F8]">
      <Kepala sekarang={sekarang} />
      <main className="min-h-0 flex-1 overflow-y-auto">
        <section className="bg-slate-900 text-white">
          <div className="mx-auto grid max-w-[1120px] gap-x-12 gap-y-6 px-5 py-9 md:grid-cols-[1.15fr_1fr] md:items-center">
            <div>
              <h1 className="text-[30px] font-extrabold leading-[1.15] [text-wrap:balance] md:text-[36px]">Data yang salah membuat bantuan salah alamat</h1>
              <p className="mt-3 max-w-[52ch] text-[15px] leading-relaxed text-slate-300">Karena itu setiap tiket di layar 112 dinilai otomatis begitu dikirim. Yang kurang langsung disebutkan, supaya bisa dilengkapi selagi kejadiannya masih berjalan.</p>
            </div>
            <div>
              <dl className="grid grid-cols-2 gap-5">
                <div>
                  <dd className="text-[44px] font-extrabold leading-none tabular">12,8%</dd>
                  <dt className="mt-2 text-[14px] leading-snug text-slate-300">baris data kejadian cacat</dt>
                </div>
                <div>
                  <dd className="text-[44px] font-extrabold leading-none tabular">28,8%</dd>
                  <dt className="mt-2 text-[14px] leading-snug text-slate-300">sel kosong tanpa penjelasan</dt>
                </div>
              </dl>
              <p className="mt-4 flex items-start gap-2 text-[12px] leading-snug text-slate-400">
                <LabelData jenis="FAKTA" /> Audit Tangguh Nusa atas data terbuka kebencanaan Surabaya.
              </p>
            </div>
          </div>
        </section>

        <div className="mx-auto max-w-[1120px] space-y-10 px-5 py-9">
          <section>
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <h2 className="text-[20px] font-extrabold text-slate-900">Mutu tiket 112 hari ini</h2>
              <LabelData jenis="CONTOH" />
            </div>
            {rata === null ? (
              <p className="rounded-2xl bg-white p-6 text-[15px] text-slate-600 ring-1 ring-slate-200">Belum ada tiket hari ini. Terima satu telepon di Layar 112, lalu nilainya muncul di sini.</p>
            ) : (
              <div className="grid items-start gap-5 lg:grid-cols-[320px_1fr]">
                <div className="rounded-2xl bg-white p-5 ring-1 ring-slate-200">
                  <div className="flex items-end gap-3">
                    <div className="text-[54px] font-extrabold leading-none tabular" style={{ color: warnaSkor(rata) }}>
                      {rata}
                    </div>
                    <div className="pb-1 text-[14px] leading-snug text-slate-600">
                      <b className="text-slate-900">{kataSkor(rata)}</b>
                      <br />
                      rata-rata {tiket.length} tiket
                    </div>
                  </div>
                  <ul className="mt-5 space-y-3">
                    {URUT_DIMENSI.map((d) => {
                      const n = tiket.reduce((a, t) => a + t.m.dimensi[d], 0) / tiket.length;
                      return (
                        <li key={d}>
                          <div className="mb-1 flex justify-between text-[14px]">
                            <span className="font-semibold text-slate-800">{DIMENSI[d].nama}</span>
                            <span className="font-bold tabular">{Math.round(n * 100)}</span>
                          </div>
                          <Batang porsi={n} warna={warnaSkor(n * 100)} />
                          <div className="mt-1 text-[12px] leading-snug text-slate-500">{DIMENSI[d].ket}</div>
                        </li>
                      );
                    })}
                  </ul>
                  <p className="mt-4 flex items-start gap-2 border-t border-slate-200 pt-3 text-[12px] leading-snug text-slate-600">
                    <LabelData jenis="ASUMSI" /> Bobot dan batas nilai disusun tim, perlu disepakati dengan BPBD dan Diskominfo.
                  </p>
                </div>
                <ul className="space-y-2.5">
                  {[...tiket]
                    .sort((a, b) => a.m.skor - b.m.skor)
                    .map(({ k, m }) => (
                      <li key={k.id} className="flex items-start gap-4 rounded-2xl bg-white p-4 ring-1 ring-slate-200">
                        <div className="w-11 shrink-0 text-center text-[24px] font-extrabold leading-tight tabular" style={{ color: warnaSkor(m.skor) }}>
                          {m.skor}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[15px] font-bold text-slate-900">
                            {KELOMPOK[k.kelompok].label}, Kel. {k.lokasi.kelurahan_nama}
                          </div>
                          <div className="text-[12px] text-slate-500 tabular">{k.event_id}</div>
                          {m.temuan.length === 0 ? (
                            <div className="mt-1.5 flex items-center gap-1.5 text-[14px] text-green-800">
                              <Ikon nama="centang" ukuran={15} tebal={2.6} /> Lengkap, tidak ada yang perlu diperbaiki
                            </div>
                          ) : (
                            <ul className="mt-1.5 space-y-1 text-[14px] leading-snug text-slate-700">
                              {m.temuan.map((t) => (
                                <li key={t.pesan} className="flex gap-2">
                                  <Ikon nama="awas" ukuran={15} className="mt-0.5 text-amber-700" /> {t.pesan}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </li>
                    ))}
                </ul>
              </div>
            )}
          </section>

          <PeriksaBerkas />

          <section>
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <h2 className="text-[20px] font-extrabold text-slate-900">Temuan di berkas BPBD</h2>
              <LabelData jenis="FAKTA" />
            </div>
            <div className="grid gap-5 md:grid-cols-2">
              {Object.values(MUTU_SUMBER).map((s) => (
                <div key={s.nama} className="rounded-2xl bg-white p-5 ring-1 ring-slate-200">
                  <h3 className="text-[16px] font-bold text-slate-900">{s.nama}</h3>
                  <div className="text-[13px] text-slate-500">{s.baris.toLocaleString('id-ID')} baris diperiksa</div>
                  <ul className="mt-3 divide-y divide-slate-100">
                    {s.temuan
                      .filter((t) => t.jumlah > 0)
                      .sort((a, b) => b.jumlah - a.jumlah)
                      .map((t) => (
                        <li key={t.pesan} className="grid grid-cols-[52px_1fr] gap-3 py-2.5 text-[14px] leading-snug">
                          <b className="text-right text-[17px] tabular">{t.jumlah}</b>
                          <span className="text-slate-700">{t.pesan}</span>
                        </li>
                      ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

function PeriksaBerkas() {
  const [hasil, setHasil] = useState<{ nama: string; h: HasilPeriksa } | null>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const [seret, setSeret] = useState(false);
  const masukan = useRef<HTMLInputElement>(null);

  const proses = (nama: string, teks: string) => {
    const h = periksaCsv(teks);
    if ('galat' in h) {
      setGalat(h.galat);
      setHasil(null);
    } else {
      setGalat(null);
      setHasil({ nama, h });
    }
  };
  const baca = async (f: File | undefined) => {
    if (!f) return;
    if (!/\.(csv|txt|tsv)$/i.test(f.name)) return setGalat('Berkas harus CSV. Di Excel: File, Simpan Sebagai, lalu pilih CSV.');
    if (f.size > MAKS_MB * 1024 * 1024) return setGalat(`Berkas lebih dari ${MAKS_MB} MB. Bagi dulu menjadi beberapa berkas.`);
    try {
      proses(f.name, await f.text());
    } catch {
      setGalat('Berkas tidak bisa dibaca. Coba simpan ulang lalu pilih lagi.');
    }
  };

  return (
    <section>
      <h2 className="text-[20px] font-extrabold text-slate-900">Periksa berkas CSV Anda</h2>
      <p className="mb-4 mt-1 max-w-[70ch] text-[15px] leading-relaxed text-slate-600">
        Berkas dibaca di komputer ini saja, <b className="text-slate-900">tidak dikirim ke mana pun</b> dan tidak disimpan.
      </p>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setSeret(true);
        }}
        onDragLeave={() => setSeret(false)}
        onDrop={(e) => {
          e.preventDefault();
          setSeret(false);
          void baca(e.dataTransfer.files[0]);
        }}
        className={`flex flex-wrap items-center gap-3 rounded-2xl border-2 border-dashed p-5 transition ${seret ? 'border-blue-600 bg-blue-50' : 'border-slate-300 bg-white'}`}
      >
        <input
          ref={masukan}
          type="file"
          accept=".csv,.txt,.tsv"
          className="hidden"
          onChange={(e) => {
            void baca(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <button className="tbl tbl-biru" onClick={() => masukan.current?.click()}>
          <Ikon nama="dokumen" ukuran={17} /> Pilih berkas CSV
        </button>
        <button className="tbl tbl-putih" onClick={() => proses('contoh-kejadian.csv (contoh buatan)', CSV_CONTOH)}>
          Coba dengan contoh
        </button>
        <span className="text-[14px] text-slate-500">atau seret berkas ke kotak ini</span>
      </div>
      {galat && (
        <p role="alert" className="muncul mt-3 rounded-xl bg-red-50 px-4 py-3 text-[14px] text-red-800 ring-1 ring-red-200">
          {galat}
        </p>
      )}
      {hasil && <HasilBerkas key={hasil.nama + hasil.h.baris} nama={hasil.nama} h={hasil.h} />}
    </section>
  );
}

function HasilBerkas({ nama, h }: { nama: string; h: HasilPeriksa }) {
  return (
    <div className="muncul mt-4 rounded-2xl bg-white p-5 ring-1 ring-slate-200">
      <div className="text-[14px] font-semibold text-slate-600">{nama}</div>
      <p className="mt-1 text-[20px] font-extrabold leading-snug text-slate-900">
        {h.baris_cacat === 0 ? `Semua ${h.baris.toLocaleString('id-ID')} baris lolos pemeriksaan` : `${h.baris_cacat.toLocaleString('id-ID')} dari ${h.baris.toLocaleString('id-ID')} baris cacat (${persen(h.baris_cacat, h.baris)})`}
        <span className="text-slate-600">, {persen(h.sel_kosong, h.sel)} sel kosong</span>
      </p>
      <div className="mt-5 grid gap-7 md:grid-cols-2">
        <div>
          <h3 className="mb-2 text-[14px] font-bold text-slate-900">Yang perlu diperbaiki</h3>
          {h.temuan.length === 0 ? (
            <p className="text-[14px] text-slate-600">Tidak ada.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {h.temuan.map((t) => (
                <li key={t.aturan} className="grid grid-cols-[44px_1fr] gap-3 py-2 text-[14px] leading-snug">
                  <b className="text-right text-[16px] tabular">{t.jumlah}</b>
                  <span className="text-slate-700">
                    {t.aturan}
                    <span className="block text-[12px] text-slate-500">
                      baris {t.contoh.join(', ')}
                      {t.jumlah > t.contoh.length && ', …'}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <h3 className="mb-2 text-[14px] font-bold text-slate-900">Sel kosong per kolom</h3>
          <ul className="space-y-2">
            {[...h.kolom]
              .sort((a, b) => b.kosong - a.kosong)
              .slice(0, 12)
              .map((k, i) => (
                <li key={k.nama + i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_56px] items-center gap-3 text-[13px]">
                  <span className="truncate text-slate-700" title={k.nama}>
                    {k.nama}
                  </span>
                  <Batang porsi={k.kosong / h.baris} warna="#1D4ED8" />
                  <span className="text-right font-semibold tabular">{persen(k.kosong, h.baris)}</span>
                </li>
              ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
