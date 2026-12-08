// Halaman pembuka: pilih peran. Setiap kartu menjelaskan apa yang dikerjakan peran itu dan apa yang TIDAK perlu.

import { Link, useNavigate } from 'react-router-dom';
import Ikon from '../components/Ikon';
import { INFO_PERAN, URUTAN_PERAN } from '../config/peran';
import { useJejak } from '../store/useJejak';
import type { Peran } from '../types';

export const KUNCI_PERAN_DIPILIH = 'jejak-peran-dipilih';

export default function Masuk() {
  const setPeran = useJejak((s) => s.setPeran);
  const peranSekarang = useJejak((s) => s.peran);
  const navigasi = useNavigate();

  function masuk(p: Peran) {
    setPeran(p);
    localStorage.setItem(KUNCI_PERAN_DIPILIH, '1');
    navigasi(INFO_PERAN[p].beranda);
  }

  return (
    <div className="min-h-screen bg-paper">
      <div className="mx-auto max-w-[1080px] px-6 py-10">
        <header className="anim-masuk">
          <div className="text-[13px] font-semibold uppercase tracking-[0.2em] text-accent">Surabaya · Penanganan kejadian bencana lintas dinas</div>
          <h1 className="mt-2 text-[40px] font-extrabold leading-tight tracking-tight">
            JEJAK <span className="font-semibold text-muted">— satu kejadian, satu jejak</span>
          </h1>
          <p className="mt-3 max-w-[720px] text-[16px] leading-relaxed text-g5">
            Setiap dinas <b className="text-ink">tetap memakai aplikasinya sendiri</b>. JEJAK hanya menempelkan satu nomor kejadian dan satu titik lokasi yang
            sama, sehingga semua dinas melihat kejadian yang sama, di peta yang sama, pada saat yang sama.
          </p>
        </header>

        {[
          { judul: 'Di kantor · layar laptop', ket: 'Memantau, memutuskan, dan menjaga mutu data.', peran: URUTAN_PERAN.filter((p) => !INFO_PERAN[p].hp), kolom: 'lg:grid-cols-3', mulai: 0 },
          { judul: 'Di lapangan · tampilan HP', ket: 'Satu warna per dinas. Cukup ketuk tombol besar saat berangkat, tiba, dan selesai.', peran: URUTAN_PERAN.filter((p) => INFO_PERAN[p].hp), kolom: 'lg:grid-cols-4', mulai: 3 },
        ].map((grup) => (
          <section key={grup.judul} className="mt-9">
            <h2 className="anim-masuk flex items-baseline gap-3" style={{ animationDelay: `${80 + grup.mulai * 60}ms` }}>
              <span className="text-[13px] font-semibold uppercase tracking-wider text-muted">{grup.judul}</span>
              <span className="text-[13px] text-muted">{grup.ket}</span>
            </h2>
            <div className={`mt-3 grid grid-cols-1 gap-4 md:grid-cols-2 ${grup.kolom}`}>
              {grup.peran.map((p, j) => {
                const info = INFO_PERAN[p];
                const aktif = p === peranSekarang;
                return (
                  <button
                    key={p}
                    onClick={() => masuk(p)}
                    className={`group anim-masuk flex flex-col overflow-hidden rounded-2xl bg-white p-5 text-left shadow-sm ring-1 transition duration-300 hover:-translate-y-1 hover:shadow-xl ${
                      aktif ? '' : 'ring-line hover:ring-g3'
                    }`}
                    style={{ animationDelay: `${120 + (grup.mulai + j) * 60}ms`, borderTop: `4px solid ${info.warna}`, ...(aktif ? { boxShadow: `0 0 0 2px ${info.warna}` } : {}) }}
                  >
                    <div className="flex items-start justify-between">
                      <span className="flex h-12 w-12 items-center justify-center rounded-xl text-white transition group-hover:rotate-[-6deg] group-hover:scale-110" style={{ background: info.warna }}>
                        <Ikon nama={info.ikon} ukuran={22} />
                      </span>
                      <span className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ background: `${info.warna}14`, color: info.warna }}>
                        <Ikon nama={info.hp ? 'hp' : 'monitor'} ukuran={11} /> {aktif ? 'peran Anda' : info.hp ? 'HP' : 'laptop'}
                      </span>
                    </div>
                    <div className="mt-4 text-[18px] font-bold leading-tight">{info.judul}</div>
                    <div className="text-[13px] text-muted">{info.instansi}</div>
                    <p className="mt-3 text-[14px] leading-snug">{info.tugas}</p>
                    <p className="mt-2 flex gap-1.5 text-[13px] leading-snug text-[#1F6B3E]">
                      <Ikon nama="selesai" ukuran={15} className="mt-[1px] shrink-0" />
                      {info.tidakPerlu}
                    </p>
                    <span className="mt-auto flex items-center gap-1 pt-4 text-[13px] font-semibold opacity-70 transition group-hover:gap-2 group-hover:opacity-100" style={{ color: info.warna }}>
                      {info.hp ? 'Buka tampilan HP' : 'Masuk'} <Ikon nama="panah" ukuran={14} />
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}

        <Link
          to="/cara-kerja"
          className="anim-masuk mt-8 flex items-center justify-between rounded-2xl bg-ink px-6 py-5 text-white transition hover:brightness-125"
          style={{ animationDelay: '520ms' }}
        >
          <span>
            <span className="block text-[17px] font-bold">Apakah tiap dinas harus melapor di JEJAK?</span>
            <span className="text-[14px] text-white/70">Tidak. Lihat bagaimana data dari sistem tiap dinas masuk sendiri.</span>
          </span>
          <Ikon nama="panah" ukuran={22} />
        </Link>
        <p className="mt-6 text-center text-[12px] text-muted">Prototipe Surabaya Innovathon 2026 · data berlabel CONTOH adalah simulasi, bukan kondisi sebenarnya.</p>
      </div>
    </div>
  );
}
