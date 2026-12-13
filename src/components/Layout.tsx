import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { INFO_PERAN, PERAN_HP } from '../config/peran';
import { useRingkasanKejadian, useSekarang } from '../hooks/useData';
import { jamDetikWIB, tanggalWIB } from '../lib/waktu';
import { KUNCI_PERAN_DIPILIH } from '../pages/Masuk';
import { useJejak, useToast } from '../store/useJejak';
import { useKomando } from '../store/useKomando';
import Ikon, { type NamaIkon } from './Ikon';

/** inti = bagian dari alur inti yang diperagakan (Bimtek: satu alur yang dapat dicoba); tambahan = sudah ada, bukan inti. */
const MENU: { ke: string; label: string; ket: string; ikon: NamaIkon; bagian?: 'inti' | 'tambahan' }[] = [
  { ke: '/keputusan', label: 'Pusat Keputusan', ket: 'tiket → rekomendasi → OPD', ikon: 'target', bagian: 'inti' },
  { ke: '/siaga', label: 'Siaga Prabencana', ket: 'cuaca BMKG × risiko KRB', ikon: 'awas', bagian: 'inti' },
  { ke: '/', label: 'Peta Dispatch', ket: 'semua kejadian, langsung', ikon: 'monitor', bagian: 'inti' },
  { ke: '/lapor', label: 'Catat Laporan', ket: 'alamat teks → titik peta', ikon: 'telepon', bagian: 'inti' },
  { ke: '/jejak', label: 'Catatan Kejadian', ket: 'kronologi per kejadian', ikon: 'dokumen', bagian: 'inti' },
  { ke: '/mutu', label: 'Gerbang Mutu', ket: 'cek data sebelum terbit', ikon: 'perisai', bagian: 'tambahan' },
  { ke: '/registri', label: 'Registri Kunci', ket: 'padanan nomor antardinas', ikon: 'tautan', bagian: 'tambahan' },
  { ke: '/analisis', label: 'Analisis', ket: 'risiko & pos pantau', ikon: 'grafik', bagian: 'tambahan' },
  { ke: '/cara-kerja', label: 'Cara Kerja JEJAK', ket: 'bagaimana data masuk', ikon: 'tanya' },
  { ke: '/validasi', label: 'Validasi & Uji', ket: 'asumsi, data, uji kasus', ikon: 'target' },
];

const JUDUL: [RegExp, string][] = [
  [/^\/$/, 'Peta Dispatch · Pusdalops BPBD'],
  [/^\/keputusan/, 'Pusat Keputusan · rekomendasi pengerahan bantuan'],
  [/^\/siaga/, 'Siaga Prabencana · peringatan dini per kelurahan'],
  [/^\/cara-kerja/, 'Cara Kerja JEJAK'],
  [/^\/lapor/, 'Lapor Kejadian · Penerjemah Lokasi'],
  [/^\/jejak\/.+/, 'Buku Jejak Kejadian'],
  [/^\/jejak/, 'Buku Jejak · Semua Kejadian'],
  [/^\/mutu/, 'Gerbang Mutu Data Kebencanaan'],
  [/^\/registri/, 'Registri Kunci Bersama'],
  [/^\/analisis/, 'Analisis · Peta Risiko dan Pos Pantau'],
  [/^\/validasi/, 'Validasi BPBD-01 · Asumsi, Data, Uji Kasus'],
];

/** Buka Mode PD sebagai jendela seukuran HP di laptop yang sama (sinkron antar-tab). */
export function bukaModePD(kode: string) {
  window.open(`/pd/${kode}`, `jejak-pd-${kode}`, 'width=410,height=860,menubar=no,toolbar=no');
}

export default function Layout() {
  const sekarang = useSekarang(1000);
  const lokasi = useLocation();
  const navigasi = useNavigate();
  const peran = useJejak((s) => s.peran);
  const [menuLainBuka, setMenuLainBuka] = useState(false);
  const resetDemo = useJejak((s) => s.resetDemo);
  const datasets = useJejak((s) => s.datasets);
  const tampilkan = useToast((s) => s.tampilkan);
  const ringkasan = useRingkasanKejadian(sekarang);
  // Dihitung per kejadian (status SLA terburuk), sama dengan kartu "Kejadian aktif" di dasbor.
  const belumSelesai = ringkasan.filter((r) => r.k.status !== 'SELESAI');
  const jumlahSLA = belumSelesai.filter((r) => r.ringkas.status === 'MERAH').length;
  const jumlahKuning = belumSelesai.filter((r) => r.ringkas.status === 'KUNING').length;
  const karantina = datasets.filter((d) => d.status === 'KARANTINA').length;
  const judul = JUDUL.find(([re]) => re.test(lokasi.pathname))?.[1] ?? 'JEJAK';
  const info = INFO_PERAN[peran] ?? INFO_PERAN.OPERATOR;
  const menuUtama = MENU.filter((m) => info.menu.includes(m.ke));
  const menuLain = MENU.filter((m) => !info.menu.includes(m.ke));

  // Kunjungan pertama: mulai dari halaman pilih peran.
  useEffect(() => {
    if (!localStorage.getItem(KUNCI_PERAN_DIPILIH)) navigasi('/masuk', { replace: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function reset() {
    if (!window.confirm('Kembalikan semua data ke seed demo? Laporan, langkah, padanan, dataset, tiket, penugasan, dan peringatan yang dibuat akan dihapus.')) return;
    resetDemo();
    useKomando.getState().resetKomando();
    tampilkan('Data demo dikembalikan ke seed (waktu dihitung ulang dari sekarang).');
    navigasi('/');
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-[1100] flex h-14 shrink-0 items-center gap-4 bg-ink px-5 text-white print:hidden">
        <NavLink to="/" className="text-[20px] font-extrabold tracking-wide">
          JEJAK
        </NavLink>
        <span className="min-w-0 flex-1 truncate text-[14px] text-white/75">{judul}</span>
        <button
          onClick={() => navigasi('/masuk')}
          title="Ganti peran"
          className="flex items-center gap-2 rounded-full bg-white/10 py-1 pl-1 pr-3 text-[13px] transition hover:bg-white/20"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white" style={{ color: info.warna }}>
            <Ikon nama={info.ikon} ukuran={15} />
          </span>
          <span className="text-left leading-tight">
            <span className="block font-semibold">{info.judul}</span>
            <span className="block text-[11px] text-white/60">ganti peran</span>
          </span>
        </button>
        <span className="tabular text-[13px] text-white/90">
          {tanggalWIB(sekarang)} · {jamDetikWIB(sekarang)} WIB
        </span>
        <button onClick={reset} className="rounded border border-white/40 px-2.5 py-1 text-[12px] font-semibold hover:bg-white/10">
          Reset data demo
        </button>
      </header>

      <div className="flex min-h-0 flex-1">
        <nav className="sticky top-14 flex h-[calc(100vh-56px)] w-[220px] shrink-0 flex-col border-r border-line bg-card print:hidden">
          <div className="px-5 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-muted">Untuk {info.judul}</div>
          <ul className="pb-2">
            {menuUtama.map((m) => (
              <ItemMenu key={m.ke} m={m} merah={m.ke === '/' ? jumlahSLA : 0} />
            ))}
          </ul>
          {menuLain.length > 0 && (
            <div className="border-t border-line">
              <button onClick={() => setMenuLainBuka((b) => !b)} className="flex w-full items-center justify-between px-5 py-2.5 text-[12px] font-semibold text-muted hover:text-ink">
                Menu lain ({menuLain.length})
                <span className={`transition-transform ${menuLainBuka ? 'rotate-90' : ''}`}>›</span>
              </button>
              {menuLainBuka && (
                <ul className="anim-masuk pb-2">
                  {menuLain.map((m) => (
                    <ItemMenu key={m.ke} m={m} merah={m.ke === '/' ? jumlahSLA : 0} />
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="mt-auto space-y-3 border-t border-line p-4 text-[12px]">
            <div className="space-y-1">
              <div className={jumlahSLA ? 'font-semibold text-accent' : 'text-muted'}>{jumlahSLA} kejadian lewat SLA</div>
              <div className={jumlahKuning ? 'font-semibold text-[#8a6200]' : 'text-muted'}>{jumlahKuning} kejadian mendekati batas</div>
              <div className={karantina ? 'font-semibold text-accent' : 'text-muted'}>{karantina} dataset dikarantina</div>
            </div>
            <div>
              <div className="font-semibold text-muted">Tampilan HP petugas</div>
              <div className="mb-1 text-[11px] text-muted">cadangan bila sistem dinas belum tersambung</div>
              <div className="grid grid-cols-2 gap-1">
                {PERAN_HP.map((p) => {
                  const i = INFO_PERAN[p];
                  return (
                    <button
                      key={p}
                      onClick={() => bukaModePD(i.hp!.kode)}
                      title={`Buka jendela HP: ${i.judul} (${i.instansi})`}
                      className="group flex items-center gap-1.5 rounded-md px-1.5 py-1 text-left font-semibold ring-1 ring-line transition hover:bg-paper"
                    >
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-white transition group-hover:scale-110" style={{ background: i.warna }}>
                        <Ikon nama={i.ikon} ukuran={11} />
                      </span>
                      <span className="truncate">{p === 'TRC' ? 'TRC BPBD' : p === 'DPKP' ? 'Damkar' : p === 'DSDABM' ? 'DSDABM' : 'Dinsos'}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <NavLink
              to="/validasi"
              className={({ isActive }) =>
                `flex items-center gap-2 rounded-lg px-2 py-1.5 font-semibold ring-1 transition ${isActive ? 'bg-ink text-white ring-ink' : 'ring-line hover:bg-paper'}`
              }
            >
              <Ikon nama="target" ukuran={14} />
              <span className="leading-tight">
                Lembar validasi BPBD-01
                <span className="block text-[10.5px] font-normal opacity-70">asumsi · 5 pertanyaan · uji kasus</span>
              </span>
            </NavLink>
            <p className="leading-snug text-muted">Prototipe Surabaya Innovathon 2026 · BPBD-01. Data lokasi sementara dari OpenStreetMap.</p>
          </div>
        </nav>

        <main className="min-w-0 flex-1 p-5 print:p-0">
          <Outlet />
        </main>
      </div>
      <Toasts />
    </div>
  );
}

function ItemMenu({ m, merah }: { m: (typeof MENU)[number]; merah: number }) {
  return (
    <li>
      <NavLink
        to={m.ke}
        end={m.ke === '/'}
        className={({ isActive }) =>
          `relative mx-2 flex items-center gap-3 rounded-lg px-3 py-2 transition ${isActive ? 'bg-ink text-white' : 'hover:bg-paper'}`
        }
      >
        {({ isActive }) => (
          <>
            <Ikon nama={m.ikon} ukuran={17} className={isActive ? 'text-white' : 'text-g5'} />
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-semibold leading-tight">{m.label}</span>
              <span className={`block truncate text-[11px] ${isActive ? 'text-white/60' : 'text-muted'}`}>{m.ket}</span>
            </span>
            {merah > 0 && <span className="rounded-full bg-accent px-1.5 text-[11px] font-bold text-white tabular">{merah}</span>}
            {m.bagian === 'tambahan' && (
              <span
                title="Tambahan: sudah berjalan, tetapi bukan bagian alur inti yang diperagakan"
                className={`rounded px-1 text-[9.5px] font-bold uppercase leading-[15px] tracking-wide ${isActive ? 'bg-white/15 text-white/80' : 'bg-g1 text-g4'}`}
              >
                tambahan
              </span>
            )}
          </>
        )}
      </NavLink>
    </li>
  );
}

export function Toasts() {
  const pesan = useToast((s) => s.pesan);
  return (
    <div className="pointer-events-none fixed bottom-4 left-1/2 z-[2000] flex -translate-x-1/2 flex-col items-center gap-2 print:hidden">
      {pesan.map((p) => (
        <div
          key={p.id}
          role="status"
          className={`rounded-lg px-4 py-2.5 text-[14px] font-semibold text-white shadow-lg ${p.jenis === 'galat' ? 'bg-accent' : 'bg-ink'}`}
        >
          {p.teks}
        </div>
      ))}
    </div>
  );
}
