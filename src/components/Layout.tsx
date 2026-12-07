import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useRingkasanKejadian, useSekarang } from '../hooks/useData';
import { jamDetikWIB, tanggalWIB } from '../lib/waktu';
import { NAMA_PERAN, useJejak, useToast } from '../store/useJejak';
import type { Peran } from '../types';

const MENU = [
  { ke: '/', label: 'Dasbor Komando' },
  { ke: '/lapor', label: 'Lapor Kejadian' },
  { ke: '/jejak', label: 'Buku Jejak' },
  { ke: '/mutu', label: 'Gerbang Mutu' },
  { ke: '/registri', label: 'Registri Kunci' },
  { ke: '/analisis', label: 'Analisis' },
];

const JUDUL: [RegExp, string][] = [
  [/^\/$/, 'Dasbor Komando · Pusdalops BPBD'],
  [/^\/lapor/, 'Lapor Kejadian · Penerjemah Lokasi'],
  [/^\/jejak\/.+/, 'Buku Jejak Kejadian'],
  [/^\/jejak/, 'Buku Jejak · Semua Kejadian'],
  [/^\/mutu/, 'Gerbang Mutu Data Kebencanaan'],
  [/^\/registri/, 'Registri Kunci Bersama'],
  [/^\/analisis/, 'Analisis · Peta Risiko dan Pos Pantau'],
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
  const setPeran = useJejak((s) => s.setPeran);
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

  function reset() {
    if (!window.confirm('Kembalikan semua data ke seed demo? Laporan, langkah, padanan, dan dataset yang dibuat akan dihapus.')) return;
    resetDemo();
    tampilkan('Data demo dikembalikan ke seed (waktu dihitung ulang dari sekarang).');
    navigasi('/');
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-[1100] flex h-14 shrink-0 items-center gap-4 bg-ink px-5 text-white">
        <NavLink to="/" className="text-[20px] font-extrabold tracking-wide">
          JEJAK
        </NavLink>
        <span className="min-w-0 flex-1 truncate text-[14px] text-white/75">{judul}</span>
        <label className="flex items-center gap-2 text-[12px] text-white/70">
          Peran
          <select
            value={peran}
            onChange={(e) => setPeran(e.target.value as Peran)}
            className="rounded border border-white/30 bg-ink px-2 py-1 text-[13px] text-white"
          >
            {(Object.keys(NAMA_PERAN) as Peran[]).map((p) => (
              <option key={p} value={p}>
                {NAMA_PERAN[p]}
              </option>
            ))}
          </select>
        </label>
        <span className="tabular text-[13px] text-white/90">
          {tanggalWIB(sekarang)} · {jamDetikWIB(sekarang)} WIB
        </span>
        <button onClick={reset} className="rounded border border-white/40 px-2.5 py-1 text-[12px] font-semibold hover:bg-white/10">
          Reset data demo
        </button>
      </header>

      <div className="flex min-h-0 flex-1">
        <nav className="sticky top-14 flex h-[calc(100vh-56px)] w-[220px] shrink-0 flex-col border-r border-line bg-card">
          <ul className="py-3">
            {MENU.map((m) => (
              <li key={m.ke}>
                <NavLink
                  to={m.ke}
                  end={m.ke === '/'}
                  className={({ isActive }) =>
                    `relative flex items-center justify-between px-5 py-2.5 text-[14px] ${
                      isActive ? 'bg-paper font-semibold before:absolute before:inset-y-0 before:left-0 before:w-1 before:bg-accent' : 'hover:bg-paper'
                    }`
                  }
                >
                  {m.label}
                  {m.ke === '/' && jumlahSLA > 0 && (
                    <span className="rounded-full bg-accent px-1.5 text-[11px] font-bold text-white tabular">{jumlahSLA}</span>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>

          <div className="mt-auto space-y-3 border-t border-line p-4 text-[12px]">
            <div className="space-y-1">
              <div className={jumlahSLA ? 'font-semibold text-accent' : 'text-muted'}>{jumlahSLA} kejadian lewat SLA</div>
              <div className={jumlahKuning ? 'font-semibold text-[#8a6200]' : 'text-muted'}>{jumlahKuning} kejadian mendekati batas</div>
              <div className={karantina ? 'font-semibold text-accent' : 'text-muted'}>{karantina} dataset dikarantina</div>
            </div>
            <div>
              <div className="mb-1 font-semibold text-muted">Mode PD (tampilan HP)</div>
              <div className="flex gap-1">
                {[
                  ['dpkp', 'DPKP'],
                  ['dsdabm', 'DSDABM'],
                  ['dinsos', 'Dinsos'],
                ].map(([kode, nama]) => (
                  <button key={kode} onClick={() => bukaModePD(kode)} className="tombol tombol-garis tombol-kecil" title="Buka jendela seukuran HP">
                    {nama}
                  </button>
                ))}
              </div>
            </div>
            <p className="leading-snug text-muted">Prototipe Surabaya Innovathon 2026 · BPBD-01. Data lokasi sementara dari OpenStreetMap.</p>
          </div>
        </nav>

        <main className="min-w-0 flex-1 p-5">
          <Outlet />
        </main>
      </div>
      <Toasts />
    </div>
  );
}

export function Toasts() {
  const pesan = useToast((s) => s.pesan);
  return (
    <div className="pointer-events-none fixed bottom-4 left-1/2 z-[2000] flex -translate-x-1/2 flex-col items-center gap-2">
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
