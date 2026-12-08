// Halaman Validasi BPBD-01: semua yang diminta Bimtek Innovathon 2026 dalam satu tempat.
// 1. Lembar satu halaman (identitas, masalah, alur inti, bagian ditunda, lima pertanyaan, tindak lanjut) — bisa dicetak.
// 2. Asumsi dan lima pertanyaan: tiap butir bisa dikonfirmasi PIC (FAKTA) atau dikoreksi, lengkap dengan tanggal.
// 3. Kebutuhan data dan sistem tiap dinas (dari sumber publik, berstatus ASUMSI sampai dipastikan).
// 4. Uji kasus biasa dan sulit yang dijalankan dengan fungsi asli aplikasi.

import { useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Ikon, { type NamaIkon } from '../components/Ikon';
import {
  ALUR_INTI, ASUMSI, DITUNDA, IDENTITAS, JADWAL, KEBUTUHAN_DATA, MASALAH, PERTANYAAN, RUBRIK, SISTEM_PD,
  type Asumsi, type KebutuhanData, type Sumber,
} from '../config/validasi';
import { jalankanUjiKasus, type KasusUji } from '../lib/ujiKasus';
import { useToast } from '../store/useJejak';
import { NAMA_KATEGORI, useValidasi, type KategoriMasukan, type Konfirmasi } from '../store/useValidasi';

type Bagian = 'lembar' | 'asumsi' | 'data' | 'uji';
const BAGIAN: { id: Bagian; label: string; ket: string; ikon: NamaIkon }[] = [
  { id: 'lembar', label: 'Lembar satu halaman', ket: 'dibawa ke validasi', ikon: 'dokumen' },
  { id: 'asumsi', label: 'Asumsi & 5 pertanyaan', ket: 'dikonfirmasi PIC', ikon: 'tanya' },
  { id: 'data', label: 'Data & sistem dinas', ket: 'apa yang dibutuhkan', ikon: 'data' },
  { id: 'uji', label: 'Uji kasus', ket: 'biasa dan sulit', ikon: 'selesai' },
];

type StatusTampil = 'FAKTA' | 'ASUMSI' | 'DATA_CONTOH' | 'DIKOREKSI' | 'BELUM_ADA';

const hariIniWIB = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const tanggalPendek = (iso: string) =>
  iso ? new Date(`${iso}T00:00:00+07:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' }) : '';

function statusAsumsi(a: Asumsi, k: Record<string, Konfirmasi>): StatusTampil {
  const c = k[a.id];
  if (c) return c.hasil === 'SESUAI' ? 'FAKTA' : 'DIKOREKSI';
  return a.awal;
}

// ------------------------------------------------------------------ halaman

export default function Validasi() {
  const [param, setParam] = useSearchParams();
  const bagian = (BAGIAN.find((b) => b.id === param.get('bagian'))?.id ?? 'lembar') as Bagian;
  const konfirmasi = useValidasi((s) => s.konfirmasi);
  const [putaran, setPutaran] = useState(0);
  const uji = useMemo(() => jalankanUjiKasus(), [putaran]); // eslint-disable-line react-hooks/exhaustive-deps

  const asumsiTerjawab = ASUMSI.filter((a) => a.awal === 'ASUMSI' && konfirmasi[a.id]).length;
  const asumsiTotal = ASUMSI.filter((a) => a.awal === 'ASUMSI').length;
  const pertanyaanTerjawab = PERTANYAAN.filter((p) => konfirmasi[`P${p.no}`]).length;
  const lulus = uji.filter((k) => k.lulus).length;
  const hariIni = hariIniWIB();

  return (
    <div className="mx-auto max-w-[1200px] space-y-4">
      <section className="anim-masuk rounded-xl bg-ink px-5 py-4 text-white print:hidden">
        <div className="flex flex-wrap items-start gap-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-ink">
            <Ikon nama="perisai" ukuran={22} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[12px] font-semibold uppercase tracking-wider text-white/60">Surabaya Innovathon 2026 · {IDENTITAS.kode}</div>
            <h1 className="text-[20px] font-bold leading-tight">Validasi bersama BPBD: apa yang kami anggap benar, dan apa yang perlu dipastikan</h1>
            <p className="mt-1 text-[13px] text-white/70">{IDENTITAS.validasi}</p>
          </div>
          <div className="flex gap-2">
            <Kemajuan label="Asumsi dikonfirmasi" nilai={asumsiTerjawab} dari={asumsiTotal} />
            <Kemajuan label="Pertanyaan terjawab" nilai={pertanyaanTerjawab} dari={5} />
            <Kemajuan label="Uji kasus lulus" nilai={lulus} dari={uji.length} baik />
          </div>
        </div>
        <ol className="mt-4 grid grid-cols-5 gap-1.5">
          {JADWAL.map((j, i) => {
            const berikut = JADWAL[i + 1]?.tanggalISO ?? '9999';
            const kini = hariIni >= j.tanggalISO && hariIni < berikut;
            const lewat = hariIni >= berikut;
            return (
              <li key={j.tgl} className={`rounded-lg px-2.5 py-1.5 text-[12px] leading-snug ${kini ? 'bg-white text-ink' : lewat ? 'bg-white/5 text-white/45' : 'bg-white/10 text-white/80'}`}>
                <div className="flex items-center gap-1.5 font-bold">
                  {kini && <span className="anim-kedip h-1.5 w-1.5 rounded-full bg-accent" />}
                  {j.tgl}
                  {kini && <span className="text-[10px] font-semibold uppercase text-accent">sekarang</span>}
                </div>
                <div>{j.isi}</div>
              </li>
            );
          })}
        </ol>
      </section>

      <nav className="flex flex-wrap items-center gap-2 print:hidden">
        {BAGIAN.map((b) => (
          <button
            key={b.id}
            onClick={() => setParam({ bagian: b.id }, { replace: true })}
            className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-left transition ${bagian === b.id ? 'bg-ink text-white shadow' : 'bg-white ring-1 ring-line hover:bg-g1'}`}
          >
            <Ikon nama={b.ikon} ukuran={16} />
            <span>
              <span className="block text-[13px] font-semibold leading-tight">{b.label}</span>
              <span className={`block text-[11px] ${bagian === b.id ? 'text-white/60' : 'text-muted'}`}>{b.ket}</span>
            </span>
          </button>
        ))}
        <span className="flex-1" />
        <button className="tombol tombol-garis" onClick={() => window.print()}>
          <Ikon nama="dokumen" ukuran={15} /> Cetak bagian ini
        </button>
      </nav>

      <div key={bagian} className="anim-masuk">
        {bagian === 'lembar' && <Lembar uji={uji} />}
        {bagian === 'asumsi' && <BagianAsumsi />}
        {bagian === 'data' && <BagianData />}
        {bagian === 'uji' && <BagianUji uji={uji} putaran={putaran} ulang={() => setPutaran((p) => p + 1)} />}
      </div>
    </div>
  );
}

function Kemajuan({ label, nilai, dari, baik }: { label: string; nilai: number; dari: number; baik?: boolean }) {
  const penuh = nilai === dari;
  return (
    <div className="w-[118px] rounded-lg bg-white/10 px-3 py-2">
      <div className="tabular text-[20px] font-bold leading-none">
        <span className={penuh && baik ? 'text-[#6ee7b7]' : ''}>{nilai}</span>
        <span className="text-[13px] text-white/50"> / {dari}</span>
      </div>
      <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/15">
        <div className={`h-full rounded-full transition-all duration-700 ${baik ? 'bg-[#6ee7b7]' : 'bg-white'}`} style={{ width: `${(nilai / Math.max(1, dari)) * 100}%` }} />
      </div>
      <div className="mt-1 text-[11px] leading-tight text-white/60">{label}</div>
    </div>
  );
}

// ------------------------------------------------------------------ komponen kecil

const GAYA_STATUS: Record<StatusTampil, { teks: string; kelas: string; ket: string }> = {
  FAKTA: { teks: 'FAKTA', kelas: 'border-ink bg-ink text-white', ket: 'Sudah dikonfirmasi problem owner, atau dicek langsung dari data resmi' },
  ASUMSI: { teks: 'ASUMSI', kelas: 'border-ink bg-white text-ink', ket: 'Belum terjawab' },
  DATA_CONTOH: { teks: 'DATA CONTOH', kelas: 'border-dashed border-muted bg-white text-muted', ket: 'Data dummy' },
  DIKOREKSI: { teks: 'DIKOREKSI', kelas: 'border-accent bg-accent-soft text-accent', ket: 'Jawaban PIC berbeda dari asumsi; jawaban PIC yang dipakai' },
  BELUM_ADA: { teks: 'BELUM ADA', kelas: 'border-dashed border-accent bg-white text-accent', ket: 'Data belum dimiliki tim' },
};

function ChipStatus({ status }: { status: StatusTampil }) {
  const g = GAYA_STATUS[status];
  return (
    <span title={g.ket} className={`inline-flex shrink-0 items-center rounded-[3px] border px-1.5 text-[10.5px] font-bold uppercase leading-[18px] tracking-wide ${g.kelas}`}>
      {g.teks}
    </span>
  );
}

function TautanSumber({ s }: { s?: Sumber }) {
  if (!s) return null;
  if (!s.url) return <span className="text-[11px] text-muted">Sumber: {s.judul}</span>;
  return (
    <a href={s.url} target="_blank" rel="noreferrer noopener" className="text-[11px] text-muted underline decoration-dotted underline-offset-2 hover:text-ink print:no-underline">
      Sumber: {s.judul} ↗
    </a>
  );
}

function Blok({ judul, ikon, kanan, children, className = '' }: { judul: ReactNode; ikon?: NamaIkon; kanan?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-line bg-white p-4 print:break-inside-avoid print:rounded-none print:border-0 print:border-b print:p-2 ${className}`}>
      <header className="mb-2.5 flex items-center gap-2">
        {ikon && <Ikon nama={ikon} ukuran={16} className="text-g5" />}
        <h2 className="min-w-0 flex-1 text-[14px] font-bold">{judul}</h2>
        {kanan}
      </header>
      {children}
    </section>
  );
}

// ------------------------------------------------------------------ 1. lembar satu halaman

function Lembar({ uji }: { uji: KasusUji[] }) {
  const { namaTim, setNamaTim, konfirmasi, tindakLanjut, setTindakLanjut } = useValidasi();
  const p1 = konfirmasi.P1;
  const biasa = uji.filter((k) => k.jenis === 'BIASA');
  const sulit = uji.filter((k) => k.jenis === 'SULIT');
  const nData = (l: KebutuhanData['label']) => KEBUTUHAN_DATA.filter((d) => d.label === l).length;

  return (
    <div className="space-y-3 print:space-y-1 print:text-[11px]">
      <div className="hidden print:block">
        <div className="text-[16px] font-bold">Lembar validasi {IDENTITAS.kode} · JEJAK</div>
        <div className="text-[11px] text-muted">Dicetak {tanggalPendek(hariIniWIB())}. Label: FAKTA (dikonfirmasi, dengan PIC dan tanggal) · ASUMSI (belum terjawab) · DATA CONTOH (dummy).</div>
      </div>

      <Blok judul="Identitas" ikon="warga">
        <div className="grid grid-cols-[1.2fr_0.6fr_1.4fr_1.4fr] gap-3 max-[900px]:grid-cols-2">
          <label className="block">
            <span className="label-isian">Nama tim</span>
            <input className="isian w-full print:border-0 print:p-0 print:font-bold" placeholder="Isi nama tim" value={namaTim} onChange={(e) => setNamaTim(e.target.value)} />
          </label>
          <Isi label="Kode masalah">{IDENTITAS.kode}</Isi>
          <Isi label="Pengguna utama" status={konfirmasi.A1 ? (konfirmasi.A1.hasil === 'SESUAI' ? 'FAKTA' : 'DIKOREKSI') : 'ASUMSI'}>
            {konfirmasi.A1?.hasil === 'BERBEDA' ? konfirmasi.A1.jawaban : IDENTITAS.pengguna}
          </Isi>
          <Isi label="Yang memeriksa hasil" status="ASUMSI">
            {IDENTITAS.pemeriksa}
          </Isi>
        </div>
      </Blok>

      <Blok judul="Masalah: siapa penggunanya, bagaimana prosesnya, apa akibatnya" ikon="tanya" kanan={<ChipStatus status={p1 ? 'FAKTA' : 'ASUMSI'} />}>
        <div className="grid grid-cols-3 gap-3 text-[13px] leading-snug max-[900px]:grid-cols-1 print:text-[11px]">
          <Kolom judul="Siapa penggunanya">{MASALAH.pengguna}</Kolom>
          <Kolom judul="Bagaimana proses sekarang">
            {MASALAH.proses}
            <div className="mt-2 rounded-lg bg-warn-soft px-2.5 py-1.5 text-[12px]">
              <b>Titik lambat:</b> {MASALAH.titikLambat}
            </div>
          </Kolom>
          <Kolom judul="Apa akibatnya">
            {MASALAH.akibat}
            <div className="mt-2 rounded-lg bg-g1 px-2.5 py-1.5 text-[12px]">
              <b>Diukur dengan:</b> {MASALAH.ukuran}
            </div>
          </Kolom>
        </div>
        {p1 && (
          <p className="mt-2 rounded-lg border border-ink px-3 py-2 text-[12px]">
            <b>Jawaban PIC:</b> {p1.jawaban} <span className="text-muted">· {p1.pic}, {tanggalPendek(p1.tanggal)}</span>
          </p>
        )}
      </Blok>

      <Blok judul="Karya: satu alur inti yang bisa dicoba" ikon="panah" kanan={<span className="text-[12px] text-muted">siapa melakukan apa</span>}>
        <ol className="grid grid-cols-5 gap-2 max-[900px]:grid-cols-1">
          {ALUR_INTI.map((l, i) => (
            <li key={i} className="group relative rounded-lg border border-line bg-paper p-2.5 transition hover:-translate-y-0.5 hover:border-ink hover:shadow-md print:hover:translate-y-0">
              <div className="flex items-center gap-1.5">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-ink text-[11px] font-bold text-white">{i + 1}</span>
                <span className="text-[12px] font-bold uppercase tracking-wide text-g5">{l.siapa}</span>
              </div>
              <div className="mt-1 text-[13px] font-semibold leading-snug">{l.apa}</div>
              <div className="mt-0.5 text-[12px] leading-snug text-muted">{l.hasil}</div>
              <Link to={l.ke} className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-ink underline-offset-2 hover:underline print:hidden">
                Buka {l.halaman} →
              </Link>
              {i < ALUR_INTI.length - 1 && (
                <span className="absolute -right-2 top-1/2 z-10 hidden h-4 w-4 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[11px] text-g4 ring-1 ring-line min-[901px]:flex">›</span>
              )}
            </li>
          ))}
        </ol>
        <div className="mt-3">
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">Bagian tambahan yang ditunda</div>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-1 text-[12.5px] max-[900px]:grid-cols-1 print:text-[10.5px]">
            {DITUNDA.map((d) => (
              <li key={d.apa} className="flex items-start gap-2">
                <span className={`mt-0.5 shrink-0 rounded px-1.5 text-[10px] font-bold uppercase leading-[16px] ${d.ada ? 'bg-g1 text-g5' : 'border border-dashed border-g3 text-g4'}`}>
                  {d.ada ? 'ada, tambahan' : 'ditunda'}
                </span>
                <span>
                  <b>{d.apa}.</b> <span className="text-muted">{d.alasan}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </Blok>

      <Blok judul="Lima pertanyaan untuk problem owner" ikon="tanya">
        <ol className="space-y-1.5">
          {PERTANYAAN.map((p) => {
            const k = konfirmasi[`P${p.no}`];
            return (
              <li key={p.no} className="flex items-start gap-2.5 text-[13px] print:text-[11px]">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-g1 text-[11px] font-bold">{p.no}</span>
                <div className="min-w-0 flex-1">
                  <b>{p.topik}.</b> {p.tanya}
                  {k && (
                    <div className="mt-0.5 text-[12px]">
                      → {k.jawaban} <span className="text-muted">({k.pic}, {tanggalPendek(k.tanggal)})</span>
                    </div>
                  )}
                </div>
                <ChipStatus status={k ? 'FAKTA' : 'ASUMSI'} />
              </li>
            );
          })}
        </ol>
        <Link to="?bagian=asumsi" className="mt-2 inline-block text-[12px] font-semibold underline-offset-2 hover:underline print:hidden">
          Isi jawaban dan konfirmasi asumsi →
        </Link>
      </Blok>

      <div className="grid grid-cols-2 gap-3 max-[900px]:grid-cols-1 print:grid-cols-2">
        <Blok judul="Data dan uji" ikon="data">
          <ul className="space-y-1 text-[13px] print:text-[11px]">
            <li>
              Data: <b>{nData('FAKTA')}</b> FAKTA, <b>{nData('DATA_CONTOH')}</b> DATA CONTOH, <b>{nData('ASUMSI')}</b> ASUMSI, <b>{nData('BELUM_ADA')}</b> belum ada.
            </li>
            <li>
              Uji kasus: <b>{biasa.length}</b> kasus biasa, <b>{sulit.length}</b> kasus sulit,{' '}
              <b className={uji.every((k) => k.lulus) ? '' : 'text-accent'}>
                {uji.filter((k) => k.lulus).length} lulus
              </b>
              .
            </li>
            <li className="text-muted">Kasus sulit: {sulit.map((k) => k.judul.toLowerCase()).join(', ')}.</li>
          </ul>
        </Blok>
        <Blok judul="Tindak lanjut setelah validasi (maks. 3)" ikon="target">
          <div className="space-y-1.5">
            {tindakLanjut.map((t, i) => (
              <div key={i} className="grid grid-cols-[18px_1fr_120px_118px] items-center gap-1.5">
                <span className="text-[12px] font-bold text-muted">{i + 1}</span>
                <input className="isian text-[12px] print:border-0 print:p-0" placeholder="Perbaikan" value={t.apa} onChange={(e) => setTindakLanjut(i, { ...t, apa: e.target.value })} />
                <input className="isian text-[12px] print:border-0 print:p-0" placeholder="PIC" value={t.pic} onChange={(e) => setTindakLanjut(i, { ...t, pic: e.target.value })} />
                <input type="date" className="isian text-[12px] print:border-0 print:p-0" value={t.tenggat} onChange={(e) => setTindakLanjut(i, { ...t, tenggat: e.target.value })} />
              </div>
            ))}
          </div>
        </Blok>
      </div>

      <Blok judul="Kesiapan terhadap rubrik penilaian final" ikon="grafik" className="print:hidden" kanan={<span className="text-[12px] text-muted">total 100</span>}>
        <div className="space-y-2">
          {RUBRIK.map((r) => (
            <div key={r.kriteria} className="grid grid-cols-[220px_1fr_1fr] items-start gap-3 rounded-lg px-2 py-1.5 text-[12.5px] hover:bg-paper max-[900px]:grid-cols-1">
              <div>
                <div className="font-semibold">{r.kriteria}</div>
                <div className="mt-1 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-g1">
                    <div className="h-full rounded-full bg-ink" style={{ width: `${(r.bobot / 30) * 100}%` }} />
                  </div>
                  <span className="tabular text-[11px] font-bold">{r.bobot}</span>
                </div>
              </div>
              <div className="flex gap-1.5">
                <Ikon nama="selesai" ukuran={14} className="mt-0.5 shrink-0 text-[#047857]" />
                <span>{r.sudah}</span>
              </div>
              <div className="flex gap-1.5">
                <Ikon nama="awas" ukuran={14} className="mt-0.5 shrink-0 text-accent" />
                <span>{r.kurang}</span>
              </div>
            </div>
          ))}
        </div>
      </Blok>
    </div>
  );
}

function Isi({ label, status, children }: { label: string; status?: StatusTampil; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="label-isian flex items-center gap-1.5">
        {label} {status && <ChipStatus status={status} />}
      </div>
      <div className="text-[13px] font-semibold leading-snug">{children}</div>
    </div>
  );
}

function Kolom({ judul, children }: { judul: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">{judul}</div>
      <div>{children}</div>
    </div>
  );
}

// ------------------------------------------------------------------ 2. asumsi dan lima pertanyaan

type Saring = 'SEMUA' | 'ASUMSI' | 'FAKTA' | 'DIKOREKSI';

function BagianAsumsi() {
  const konfirmasi = useValidasi((s) => s.konfirmasi);
  const tampilkan = useToast((s) => s.tampilkan);
  const [saring, setSaring] = useState<Saring>('SEMUA');

  const cocok = (a: Asumsi) => {
    const st = statusAsumsi(a, konfirmasi);
    if (saring === 'SEMUA') return true;
    if (saring === 'ASUMSI') return st === 'ASUMSI';
    if (saring === 'FAKTA') return st === 'FAKTA';
    return st === 'DIKOREKSI';
  };
  const hitung = (s: Saring) => ASUMSI.filter((a) => (s === 'SEMUA' ? true : statusAsumsi(a, konfirmasi) === s)).length;

  async function salin() {
    const baris: string[] = [`# Hasil validasi ${IDENTITAS.kode} (${tanggalPendek(hariIniWIB())})`, '', '## Lima pertanyaan'];
    for (const p of PERTANYAAN) {
      const k = konfirmasi[`P${p.no}`];
      baris.push(`${p.no}. ${p.topik}: ${p.tanya}`, k ? `   FAKTA: ${k.jawaban} (PIC ${k.pic}, ${k.tanggal})` : '   ASUMSI: belum terjawab');
    }
    baris.push('', '## Asumsi');
    for (const a of ASUMSI) {
      const k = konfirmasi[a.id];
      const st = statusAsumsi(a, konfirmasi);
      baris.push(
        `- [${st === 'DATA_CONTOH' ? 'DATA CONTOH' : st}] ${a.id} ${a.pernyataan}` +
          (k ? ` → ${k.jawaban || 'sesuai'} (PIC ${k.pic}, ${k.tanggal}${k.kategori ? `, ${NAMA_KATEGORI[k.kategori]}` : ''})` : ''),
      );
    }
    try {
      await navigator.clipboard.writeText(baris.join('\n'));
      tampilkan('Ringkasan validasi disalin. Tempel di catatan tim atau dokumen.');
    } catch {
      tampilkan('Browser menolak menyalin otomatis', 'galat');
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-white px-4 py-3 print:hidden">
        <p className="min-w-0 flex-1 text-[13px] leading-snug">
          Bawa halaman ini ke validasi. Setiap jawaban PIC dicatat bersama <b>nama PIC dan tanggal</b>, lalu statusnya berubah dari ASUMSI menjadi FAKTA, atau DIKOREKSI bila jawabannya
          berbeda. Catatan ini tidak ikut terhapus saat data demo di-reset.
        </p>
        {(['SEMUA', 'ASUMSI', 'FAKTA', 'DIKOREKSI'] as Saring[]).map((s) => (
          <button
            key={s}
            onClick={() => setSaring(s)}
            className={`rounded-full px-3 py-1 text-[12px] font-semibold transition ${saring === s ? 'bg-ink text-white' : 'bg-g1 hover:bg-g2'}`}
          >
            {s === 'SEMUA' ? 'Semua' : s === 'ASUMSI' ? 'Masih asumsi' : s === 'FAKTA' ? 'Sudah fakta' : 'Dikoreksi'} · {hitung(s)}
          </button>
        ))}
        <button className="tombol tombol-garis tombol-kecil" onClick={salin}>
          Salin ringkasan
        </button>
      </div>

      {PERTANYAAN.map((p) => {
        const daftar = ASUMSI.filter((a) => a.pertanyaan === p.no && cocok(a));
        return (
          <section key={p.no} className="overflow-hidden rounded-xl border border-line bg-white print:break-inside-avoid">
            <header className="flex items-start gap-3 bg-paper px-4 py-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink text-[14px] font-bold text-white">{p.no}</span>
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">Pertanyaan {p.no} · {p.topik}</div>
                <div className="text-[15px] font-semibold leading-snug">{p.tanya}</div>
                <ul className="mt-1 list-disc pl-5 text-[12.5px] text-g5">
                  {p.turunan.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </div>
            </header>
            <div className="border-b border-line px-4 py-2.5">
              <Jawaban id={`P${p.no}`} pertanyaan />
            </div>
            <ul className="divide-y divide-line">
              {daftar.map((a) => (
                <BarisAsumsi key={a.id} a={a} />
              ))}
              {!daftar.length && <li className="px-4 py-3 text-[12px] text-muted">Tidak ada asumsi dengan saringan ini.</li>}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function BarisAsumsi({ a }: { a: Asumsi }) {
  const konfirmasi = useValidasi((s) => s.konfirmasi);
  const st = statusAsumsi(a, konfirmasi);
  return (
    <li className="grid grid-cols-[36px_1fr] gap-2 px-4 py-3 transition hover:bg-paper/60">
      <span className="pt-0.5 text-[12px] font-bold text-muted">{a.id}</span>
      <div className="min-w-0 space-y-1.5">
        <div className="flex items-start gap-2">
          <ChipStatus status={st} />
          <p className={`min-w-0 flex-1 text-[13.5px] font-semibold leading-snug ${st === 'DIKOREKSI' ? 'text-g4 line-through decoration-accent/60' : ''}`}>{a.pernyataan}</p>
        </div>
        <div className="grid grid-cols-2 gap-3 text-[12px] leading-snug text-g5 max-[900px]:grid-cols-1">
          <div>
            <span className="font-semibold text-ink">Dasar:</span> {a.dasar} <TautanSumber s={a.sumber} />
          </div>
          {a.jikaSalah !== '-' && (
            <div>
              <span className="font-semibold text-ink">Bila salah:</span> {a.jikaSalah}
            </div>
          )}
        </div>
        {a.awal === 'ASUMSI' && <Jawaban id={a.id} />}
      </div>
    </li>
  );
}

/** Tampilan jawaban tersimpan, atau formulir konfirmasi. */
function Jawaban({ id, pertanyaan }: { id: string; pertanyaan?: boolean }) {
  const k = useValidasi((s) => s.konfirmasi[id]);
  const simpan = useValidasi((s) => s.simpan);
  const hapus = useValidasi((s) => s.hapus);
  const [buka, setBuka] = useState(false);
  const [hasil, setHasil] = useState<Konfirmasi['hasil']>(k?.hasil ?? 'SESUAI');
  const [jawaban, setJawaban] = useState(k?.jawaban ?? '');
  const [pic, setPic] = useState(k?.pic ?? '');
  const [tanggal, setTanggal] = useState(k?.tanggal ?? hariIniWIB());
  const [kategori, setKategori] = useState<KategoriMasukan | ''>(k?.kategori ?? '');

  const perluJawaban = pertanyaan || hasil === 'BERBEDA';
  const bisaSimpan = pic.trim() && tanggal && (!perluJawaban || jawaban.trim());

  if (k && !buka) {
    return (
      <div className="anim-letup flex flex-wrap items-start gap-2 rounded-lg border border-ink bg-white px-3 py-2 text-[12.5px]">
        <Ikon nama="selesai" ukuran={15} className="mt-0.5 text-[#047857]" />
        <div className="min-w-0 flex-1">
          <span className="font-semibold">{pertanyaan ? 'Jawaban PIC' : k.hasil === 'SESUAI' ? 'Dikonfirmasi sesuai' : 'Dikoreksi PIC'}</span>
          {k.jawaban && <>: {k.jawaban}</>}
          <div className="text-[11.5px] text-muted">
            PIC {k.pic} · {tanggalPendek(k.tanggal)}
            {k.kategori && <> · kategori masukan: <b className="text-ink">{NAMA_KATEGORI[k.kategori]}</b></>}
          </div>
        </div>
        <button className="text-[11.5px] font-semibold underline-offset-2 hover:underline print:hidden" onClick={() => setBuka(true)}>
          ubah
        </button>
        <button className="text-[11.5px] font-semibold text-accent underline-offset-2 hover:underline print:hidden" onClick={() => hapus(id)}>
          hapus
        </button>
      </div>
    );
  }

  if (!buka) {
    return (
      <button
        onClick={() => setBuka(true)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-g3 px-2.5 py-1 text-[12px] font-semibold text-g5 transition hover:border-ink hover:text-ink print:hidden"
      >
        <Ikon nama="dokumen" ukuran={13} />
        {pertanyaan ? 'Catat jawaban PIC' : 'Catat konfirmasi PIC'}
      </button>
    );
  }

  return (
    <div className="anim-skala space-y-2 rounded-lg bg-paper p-3 ring-1 ring-line print:hidden">
      {!pertanyaan && (
        <div className="flex gap-1.5">
          {(['SESUAI', 'BERBEDA'] as const).map((h) => (
            <button
              key={h}
              onClick={() => setHasil(h)}
              className={`rounded-full px-3 py-1 text-[12px] font-semibold transition ${hasil === h ? (h === 'SESUAI' ? 'bg-ink text-white' : 'bg-accent text-white') : 'bg-white ring-1 ring-line hover:bg-g1'}`}
            >
              {h === 'SESUAI' ? 'Sesuai, jadi FAKTA' : 'Berbeda, dikoreksi'}
            </button>
          ))}
        </div>
      )}
      <textarea
        className="isian min-h-[56px] w-full text-[13px]"
        placeholder={perluJawaban ? 'Tulis jawaban PIC apa adanya' : 'Catatan tambahan (boleh kosong)'}
        value={jawaban}
        onChange={(e) => setJawaban(e.target.value)}
      />
      <div className="grid grid-cols-[1fr_150px_170px] gap-2 max-[700px]:grid-cols-1">
        <input className="isian text-[13px]" placeholder="Nama dan jabatan PIC" value={pic} onChange={(e) => setPic(e.target.value)} />
        <input type="date" className="isian text-[13px]" value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
        <select className="isian text-[13px]" value={kategori} onChange={(e) => setKategori(e.target.value as KategoriMasukan | '')}>
          <option value="">Kategori masukan…</option>
          {(Object.keys(NAMA_KATEGORI) as KategoriMasukan[]).map((c) => (
            <option key={c} value={c}>
              {NAMA_KATEGORI[c]}
            </option>
          ))}
        </select>
      </div>
      <div className="flex items-center gap-2">
        <button
          className="tombol tombol-kecil"
          disabled={!bisaSimpan}
          onClick={() => {
            simpan(id, { hasil: pertanyaan ? 'SESUAI' : hasil, jawaban: jawaban.trim(), pic: pic.trim(), tanggal, kategori: kategori || undefined });
            setBuka(false);
          }}
        >
          Simpan
        </button>
        <button className="tombol tombol-garis tombol-kecil" onClick={() => setBuka(false)}>
          Batal
        </button>
        {!bisaSimpan && <span className="text-[11.5px] text-muted">Isi nama PIC dan tanggal{perluJawaban ? ', serta jawabannya' : ''}.</span>}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ 3. data dan sistem dinas

function BagianData() {
  const konfirmasi = useValidasi((s) => s.konfirmasi);
  const dikonfirmasiP2 = !!konfirmasi.P2;
  return (
    <div className="space-y-3">
      <Blok judul="Bagaimana data dinas masuk ke JEJAK" ikon="tautan">
        <div className="grid grid-cols-3 gap-3 text-[13px] leading-snug max-[900px]:grid-cols-1">
          <Jalur ikon="otomatis" judul="Otomatis dari sistem dinas" ket="Bila dinas sudah punya aplikasi. Status dikirim dengan nomor kejadian JEJAK, sebaiknya lewat gateway Pemkot (SPLP), bukan sambungan langsung satu per satu." tahap="Nanti" />
          <Jalur ikon="hp" judul="Ketukan di HP petugas" ket="Untuk dinas yang belum punya sistem. Satu tombol per langkah: berangkat, tiba, selesai. Bisa dipakai hari ini." tahap="Hari ini" />
          <Jalur ikon="telepon" judul="Dicatat operator" ket="Laporan warga dari 112 atau WhatsApp diketik operator; JEJAK menerjemahkan alamat dan memberi nomor." tahap="Hari ini" />
        </div>
        <p className="mt-2.5 text-[12px] text-muted">
          JEJAK tidak menggantikan sistem dinas. Yang disimpan hanya nomor kejadian bersama, lokasi (sel peta dan kode kelurahan), langkah penanganan, dan waktunya.
        </p>
      </Blok>

      <Blok judul="Kebutuhan data" ikon="data" kanan={<ChipStatus status={dikonfirmasiP2 ? 'FAKTA' : 'ASUMSI'} />}>
        <div className="overflow-x-auto">
          <table className="tabel text-[12.5px]">
            <thead>
              <tr>
                <th>Data</th>
                <th>Pemilik</th>
                <th>Dipakai untuk</th>
                <th>Yang dipakai sekarang</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {KEBUTUHAN_DATA.map((d) => (
                <tr key={d.data} className="align-top transition hover:bg-paper">
                  <td className="max-w-[300px] font-semibold">
                    {d.data}
                    {d.sensitif && (
                      <div className="mt-0.5 flex items-center gap-1 text-[11px] font-normal text-accent">
                        <Ikon nama="perisai" ukuran={11} /> {d.sensitif}
                      </div>
                    )}
                  </td>
                  <td>{d.pemilik}</td>
                  <td className="max-w-[220px]">{d.untuk}</td>
                  <td className="max-w-[240px] text-g5">{d.sekarang}</td>
                  <td>
                    <ChipStatus status={d.label} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Blok>

      <div className="flex items-center gap-2 px-1">
        <h2 className="text-[15px] font-bold">Sistem tiap dinas dan cara menyambungkannya</h2>
        <ChipStatus status="ASUMSI" />
        <span className="text-[12px] text-muted">dari berita dan portal publik; dipastikan saat validasi</span>
      </div>
      <div className="grid grid-cols-2 gap-3 max-[1000px]:grid-cols-1">
        {SISTEM_PD.map((s, i) => (
          <section key={s.kode} className="anim-masuk flex flex-col rounded-xl border border-line bg-white p-4 transition hover:shadow-md" style={{ animationDelay: `${i * 50}ms` }}>
            <div className="flex items-baseline gap-2">
              <h3 className="text-[15px] font-bold">{s.nama}</h3>
            </div>
            <p className="text-[12.5px] text-muted">{s.peran}</p>
            <div className="mt-2 text-[11px] font-semibold uppercase tracking-wide text-muted">Yang diketahui</div>
            <ul className="mt-0.5 space-y-1 text-[12.5px] leading-snug">
              {s.diketahui.map((d) => (
                <li key={d.teks} className="flex gap-1.5">
                  <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-g4" />
                  <span>
                    {d.teks} <TautanSumber s={d.sumber} />
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-2 text-[11px] font-semibold uppercase tracking-wide text-muted">Belum diketahui, ditanyakan</div>
            <ul className="mt-0.5 space-y-0.5 text-[12.5px] leading-snug text-g5">
              {s.belumTahu.map((b) => (
                <li key={b} className="flex gap-1.5">
                  <span className="font-bold text-accent">?</span> {b}
                </li>
              ))}
            </ul>
            <div className="mt-auto grid grid-cols-2 gap-2 pt-3 text-[12px] leading-snug">
              <div className="rounded-lg bg-g1 p-2">
                <div className="text-[10.5px] font-bold uppercase tracking-wide text-g5">Hari ini</div>
                {s.hariIni}
              </div>
              <div className="rounded-lg border border-dashed border-g3 p-2">
                <div className="text-[10.5px] font-bold uppercase tracking-wide text-g5">Nanti</div>
                {s.nanti}
              </div>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

function Jalur({ ikon, judul, ket, tahap }: { ikon: NamaIkon; judul: string; ket: string; tahap: string }) {
  return (
    <div className="group rounded-lg border border-line p-3 transition hover:border-ink">
      <div className="flex items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-ink text-white transition group-hover:scale-110">
          <Ikon nama={ikon} ukuran={16} />
        </span>
        <span className="flex-1 font-bold">{judul}</span>
        <span className={`rounded px-1.5 text-[10.5px] font-bold uppercase leading-[18px] ${tahap === 'Hari ini' ? 'bg-ink text-white' : 'border border-dashed border-g3 text-g5'}`}>{tahap}</span>
      </div>
      <p className="mt-1.5 text-[12.5px] text-g5">{ket}</p>
    </div>
  );
}

// ------------------------------------------------------------------ 4. uji kasus

function BagianUji({ uji, putaran, ulang }: { uji: KasusUji[]; putaran: number; ulang: () => void }) {
  const [saring, setSaring] = useState<'SEMUA' | 'BIASA' | 'SULIT'>('SEMUA');
  const daftar = uji.filter((k) => saring === 'SEMUA' || k.jenis === saring);
  const lulus = uji.filter((k) => k.lulus).length;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-line bg-white px-4 py-3 print:hidden">
        <div key={putaran} className="anim-letup flex items-baseline gap-1.5">
          <span className={`tabular text-[30px] font-extrabold leading-none ${lulus === uji.length ? 'text-[#047857]' : 'text-accent'}`}>{lulus}</span>
          <span className="text-[14px] text-muted">dari {uji.length} kasus lulus</span>
        </div>
        <p className="min-w-0 flex-1 text-[12.5px] leading-snug text-g5">
          Setiap kasus dijalankan dengan fungsi asli aplikasi (penerjemah alamat, cek laporan ganda, batas waktu, pemeriksa kiriman, Gerbang Mutu), bukan angka yang ditulis tangan.
          Kasus yang sama juga diuji otomatis setiap kali kode berubah (<code>npm test</code>).
        </p>
        {(['SEMUA', 'BIASA', 'SULIT'] as const).map((s) => (
          <button
            key={s}
            onClick={() => setSaring(s)}
            className={`rounded-full px-3 py-1 text-[12px] font-semibold transition ${saring === s ? 'bg-ink text-white' : 'bg-g1 hover:bg-g2'}`}
          >
            {s === 'SEMUA' ? 'Semua' : s === 'BIASA' ? 'Kasus biasa' : 'Kasus sulit'} · {s === 'SEMUA' ? uji.length : uji.filter((k) => k.jenis === s).length}
          </button>
        ))}
        <button className="tombol" onClick={ulang}>
          <Ikon nama="putar" ukuran={15} /> Jalankan ulang
        </button>
      </div>

      {daftar.map((k, i) => (
        <KartuUji key={`${k.id}-${putaran}`} k={k} urutan={i} />
      ))}
    </div>
  );
}

function KartuUji({ k, urutan }: { k: KasusUji; urutan: number }) {
  const jeda = urutan * 90;
  return (
    <section className="anim-masuk overflow-hidden rounded-xl border border-line bg-white print:break-inside-avoid" style={{ animationDelay: `${jeda}ms` }}>
      <header className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
        <span className={`rounded px-1.5 text-[11px] font-bold uppercase leading-[20px] ${k.jenis === 'BIASA' ? 'bg-g1 text-ink' : 'bg-warn-soft text-[#8a6200]'}`}>
          {k.id} · kasus {k.jenis === 'BIASA' ? 'biasa' : 'sulit'}
        </span>
        <h3 className="min-w-0 flex-1 text-[15px] font-bold">{k.judul}</h3>
        {k.coba && (
          <Link to={k.coba.ke} className="text-[12px] font-semibold underline-offset-2 hover:underline print:hidden">
            {k.coba.label} →
          </Link>
        )}
        <span
          className={`anim-letup inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[12px] font-bold text-white ${k.lulus ? 'bg-[#047857]' : 'bg-accent'}`}
          style={{ animationDelay: `${jeda + 500 + k.proses.length * 120}ms` }}
        >
          <Ikon nama={k.lulus ? 'selesai' : 'awas'} ukuran={13} /> {k.lulus ? 'LULUS' : 'GAGAL'}
        </span>
      </header>
      <p className="px-4 pt-2.5 text-[12.5px] text-g5">{k.situasi}</p>
      <div className="grid grid-cols-[1fr_1.5fr_1fr] gap-3 p-4 pt-2.5 max-[1000px]:grid-cols-1">
        <Tahap judul="Masukan" ikon="telepon">
          <ul className="space-y-1">
            {k.masukan.map((m) => (
              <li key={m} className="break-words">{m}</li>
            ))}
          </ul>
        </Tahap>
        <Tahap judul="Proses di JEJAK" ikon="otomatis">
          <ol className="space-y-1">
            {k.proses.map((p, i) => (
              <li key={i} className="anim-masuk flex gap-1.5" style={{ animationDelay: `${jeda + 250 + i * 120}ms` }}>
                <span className={`mt-[3px] flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white ${p.baik === false ? 'bg-warn' : 'bg-ink'}`}>
                  {p.baik === false ? '!' : '✓'}
                </span>
                <span>{p.teks}</span>
              </li>
            ))}
          </ol>
        </Tahap>
        <Tahap judul="Keluaran" ikon="dokumen">
          <ul className="space-y-1 font-semibold">
            {k.keluaran.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
          <div className="mt-2 border-t border-line pt-1.5 text-[11.5px] font-normal text-muted">
            <b className="text-ink">Harapan:</b> {k.harapan}
          </div>
        </Tahap>
      </div>
    </section>
  );
}

function Tahap({ judul, ikon, children }: { judul: string; ikon: NamaIkon; children: ReactNode }) {
  return (
    <div className="rounded-lg bg-paper p-3 text-[12.5px] leading-snug">
      <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-muted">
        <Ikon nama={ikon} ukuran={13} /> {judul}
      </div>
      {children}
    </div>
  );
}

