// "Cara kerja JEJAK": menjawab pertanyaan paling sering — apakah tiap dinas harus melapor di sini?
// Diagram alir beranimasi: sistem tiap dinas → JEJAK (kunci bersama) → keluaran.

import { Link, useNavigate } from 'react-router-dom';
import Ikon, { type NamaIkon } from '../components/Ikon';
import { LencanaLabel } from '../components/ui';
import { useSimulasi } from '../store/useSimulasi';

interface Kotak {
  judul: string;
  sub: string;
  ikon: NamaIkon;
  otomatis?: boolean;
}

const SUMBER: Kotak[] = [
  { judul: 'Command Center 112', sub: 'laporan warga → otomatis', ikon: 'telepon', otomatis: true },
  { judul: 'Aplikasi armada DPKP', sub: 'berangkat, tiba → otomatis', ikon: 'truk', otomatis: true },
  { judul: 'Sistem rumah pompa DSDABM', sub: 'pompa, air surut → otomatis', ikon: 'air', otomatis: true },
  { judul: 'Petugas Dinsos / lapangan', sub: 'belum ada sistem → 1 ketukan di HP', ikon: 'hp' },
];

const KELUARAN: Kotak[] = [
  { judul: 'Peta dispatch Pusdalops', sub: 'siapa sudah bergerak, di mana', ikon: 'monitor' },
  { judul: 'Catatan per kejadian', sub: 'kronologi lengkap, bisa diaudit', ikon: 'dokumen' },
  { judul: 'Rekap Satu Data', sub: 'terbentuk sendiri, tanpa rekap manual', ikon: 'data' },
  { judul: 'Bahan keputusan pimpinan', sub: 'lokasi pos, titik rawan berulang', ikon: 'grafik' },
];

const Y = [40, 140, 240, 340];
const pathMasuk = (y: number) => `M 300 ${y + 32} C 360 ${y + 32}, 370 220, 420 220`;
const pathKeluar = (y: number) => `M 580 220 C 630 220, 640 ${y + 32}, 700 ${y + 32}`;

export default function CaraKerja() {
  const navigasi = useNavigate();
  const mulaiSimulasi = useSimulasi((s) => s.mulai);

  return (
    <div className="mx-auto max-w-[1120px] pb-10">
      <header className="anim-masuk">
        <div className="text-[13px] font-semibold uppercase tracking-[0.18em] text-accent">Cara kerja JEJAK</div>
        <h1 className="mt-1 text-[30px] font-extrabold leading-tight">Apakah tiap dinas harus melapor di JEJAK?</h1>
        <p className="mt-2 max-w-[780px] text-[16px] leading-relaxed text-g5">
          <b className="text-ink">Tidak.</b> Setiap dinas tetap memakai aplikasinya sendiri. JEJAK hanya{' '}
          <b className="text-ink">menyambungkan</b>: setiap catatan diberi nomor kejadian dan titik lokasi yang sama, lalu dikumpulkan menjadi satu
          gambaran. Bukan sistem ke-N+1, tetapi bahasa bersama antarsistem.
        </p>
      </header>

      {/* ------------------------------------------------ diagram alir */}
      <section className="anim-masuk mt-6 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-line" style={{ animationDelay: '100ms' }}>
        <svg viewBox="0 0 1000 440" className="w-full" role="img" aria-label="Alur data dari sistem tiap dinas ke JEJAK lalu ke keluaran">
          <text x="40" y="22" className="fill-muted text-[13px] font-semibold uppercase tracking-wider">Sistem milik tiap dinas (tetap dipakai)</text>
          <text x="700" y="22" className="fill-muted text-[13px] font-semibold uppercase tracking-wider">Yang dihasilkan</text>

          {SUMBER.map((s, i) => (
            <g key={s.judul}>
              <path d={pathMasuk(Y[i])} fill="none" stroke={s.otomatis ? '#1F8A4C' : '#9a9a9a'} strokeWidth={2.5} className="garis-alir" opacity={0.85} />
              <circle r={5} fill={s.otomatis ? '#1F8A4C' : '#7a7a7a'}>
                <animateMotion dur="2.6s" repeatCount="indefinite" begin={`${i * 0.55}s`} path={pathMasuk(Y[i])} />
              </circle>
            </g>
          ))}
          {KELUARAN.map((k, i) => (
            <g key={k.judul}>
              <path d={pathKeluar(Y[i])} fill="none" stroke="#111" strokeWidth={2.5} className="garis-alir" opacity={0.75} />
              <circle r={5} fill="#111">
                <animateMotion dur="2.6s" repeatCount="indefinite" begin={`${1.3 + i * 0.55}s`} path={pathKeluar(Y[i])} />
              </circle>
            </g>
          ))}

          {SUMBER.map((s, i) => (
            <KotakSvg key={s.judul} x={40} y={Y[i]} k={s} warna={s.otomatis ? '#1F8A4C' : '#7a7a7a'} />
          ))}
          {KELUARAN.map((k, i) => (
            <KotakSvg key={k.judul} x={700} y={Y[i]} k={k} warna="#111" />
          ))}

          {/* pusat JEJAK */}
          <g>
            <circle cx={500} cy={220} r={96} fill="#C8102E" opacity={0.08}>
              <animate attributeName="r" values="84;104;84" dur="3s" repeatCount="indefinite" />
            </circle>
            <rect x={420} y={120} width={160} height={200} rx={20} fill="#111" />
            <text x={500} y={156} textAnchor="middle" className="fill-white text-[22px] font-extrabold tracking-wider">JEJAK</text>
            <text x={500} y={176} textAnchor="middle" className="fill-white/60 text-[11px]">menempelkan 3 hal:</text>
            {['1 nomor kejadian', '1 titik lokasi', '1 skor mutu data'].map((t, i) => (
              <g key={t}>
                <rect x={436} y={190 + i * 38} width={128} height={30} rx={8} fill="#ffffff" opacity={0.12} />
                <text x={500} y={210 + i * 38} textAnchor="middle" className="fill-white text-[13px] font-semibold">{t}</text>
              </g>
            ))}
          </g>
        </svg>
        <div className="mt-1 flex flex-wrap items-center gap-x-5 gap-y-1 px-2 text-[12px] text-muted">
          <span className="flex items-center gap-1.5"><i className="inline-block h-[3px] w-6 rounded bg-[#1F8A4C]" /> masuk otomatis dari sistem dinas (tanpa mengetik ulang)</span>
          <span className="flex items-center gap-1.5"><i className="inline-block h-[3px] w-6 rounded bg-g3" /> dicatat dengan satu ketukan di HP (cadangan)</span>
          <LencanaLabel label="ASUMSI" className="ml-auto" />
          <span>Kemampuan sambungan tiap sistem dikonfirmasi saat uji bersama dinas.</span>
        </div>
      </section>

      {/* ------------------------------------------------ dua dashboard di BPBD */}
      <h2 className="mt-8 text-[18px] font-bold">Di BPBD: dua layar, satu alur</h2>
      <p className="mt-1 max-w-[860px] text-[14px] leading-snug text-g5">
        Dashboard 1 (SIPPHONE, sudah ada) menerima telepon dan membuka tiket. JEJAK menjadi dashboard 2: begitu tiket masuk, sistem mencari
        bantuan dan menyusun opsi pengerahan, operator memilih, lalu tiket dibuka ke semua OPD dengan satu nomor kejadian. Sebelum bencana,
        Siaga Prabencana membaca prakiraan BMKG untuk menyiagakan posko lebih dulu.
      </p>
      <div className="mt-3 grid gap-3 md:grid-cols-4">
        {(
          [
            ['telepon', 'Tiket masuk', 'SIPPHONE / 112: jenis, alamat, uraian. Lokasi dicocokkan ke kode kelurahan.', null],
            ['target', 'Rekomendasi', '10 posko dipindai, rute dihitung di jaringan jalan pada jam itu (ramai vs sepi), personel dan alat dicek. Keluar 2–3 opsi dengan alasan.', '/keputusan'],
            ['tautan', 'Tiket ke semua OPD', 'Satu event_id untuk BPBD, DSDABM, DPKP, Dinsos, faskes. Alasan bila operator memilih opsi lain ikut tercatat.', '/jejak'],
            ['awas', 'Sebelum bencana', 'Prakiraan BMKG × peta risiko KRB → kelurahan Waspada/Siaga/Awas, rumah pompa yang mulai meluap, posko yang perlu disiagakan.', '/siaga'],
          ] satisfies [NamaIkon, string, string, string | null][]
        ).map(([ikon, judul, isi, ke], i) => (
          <div key={judul} className="anim-masuk rounded-2xl bg-white p-4 shadow-sm ring-1 ring-line" style={{ animationDelay: `${150 + i * 80}ms` }}>
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-ink text-white">
                <Ikon nama={ikon} ukuran={16} />
              </span>
              <span className="text-[12px] font-semibold uppercase tracking-wider text-muted">langkah {i + 1}</span>
            </div>
            <h3 className="mt-2 text-[15px] font-bold">{judul}</h3>
            <p className="mt-1 text-[13px] leading-snug text-g5">{isi}</p>
            {ke && (
              <Link to={ke} className="mt-2 inline-flex items-center gap-1 text-[13px] font-semibold text-ink hover:underline">
                Buka <Ikon nama="panah" ukuran={13} />
              </Link>
            )}
          </div>
        ))}
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-3">
        {(
          [
            ['1 · Kunci bersama', 'Setiap keputusan menempelkan event_id, kode kelurahan, dan kode aset (posko PT-xx, rumah pompa RP-xxxx, alat ALT-xxx). Nomor tiket SIPPHONE dipadankan otomatis.', '/registri'],
            ['2 · Analitik untuk keputusan', 'Bukan rekap kejadian: pilihan posko, rute, dan alat dihitung saat itu juga dengan bobot terbuka. Kesesuaian dengan saran dan selisih waktu tiba terekam untuk evaluasi.', '/keputusan'],
            ['3 · Mutu data', 'Setiap angka berlabel FAKTA / ASUMSI / DATA CONTOH. Temuan mutu berkas BPBD (rumah pompa kosong, alat tanpa lokasi, KRB hanya gambar) tampil di Gerbang Mutu.', '/mutu'],
          ] as const
        ).map(([judul, isi, ke]) => (
          <Link key={judul} to={ke} className="rounded-2xl bg-paper p-4 ring-1 ring-line hover:ring-ink">
            <div className="text-[12px] font-semibold uppercase tracking-wider text-muted">akar masalah</div>
            <div className="text-[15px] font-bold">{judul}</div>
            <p className="mt-1 text-[13px] leading-snug text-g5">{isi}</p>
          </Link>
        ))}
      </div>

      {/* ------------------------------------------------ tiga cara data masuk */}
      <h2 className="mt-8 text-[18px] font-bold">Tiga cara catatan masuk, dari yang paling ringan</h2>
      <div className="mt-3 grid gap-4 md:grid-cols-3">
        <CaraMasuk
          no={1}
          ikon="otomatis"
          judul="Otomatis dari sistem dinas"
          isi="Dinas yang sudah punya aplikasi cukup menambah satu sambungan (API/webhook). Saat status berubah di aplikasinya, JEJAK ikut tahu. Petugas tidak mengetik apa pun di JEJAK."
          contoh="Contoh: CC112, armada DPKP, rumah pompa DSDABM"
          aksen
        />
        <CaraMasuk
          no={2}
          ikon="hp"
          judul="Satu ketukan di HP"
          isi="Untuk dinas yang belum punya sistem, atau saat sistemnya gangguan. Petugas membuka tautan, melihat kejadian terdekat, lalu menekan satu tombol besar: Berangkat, Tiba, Surut, atau Bantuan."
          contoh="Contoh: petugas Dinsos di lapangan"
          tautan={{ ke: '/pd/dinsos', label: 'Lihat tampilan HP' }}
        />
        <CaraMasuk
          no={3}
          ikon="telepon"
          judul="Pesan WhatsApp (rencana)"
          isi="Relawan atau petugas kelurahan mengirim pesan ke bot. Bot membalas dengan nomor kejadian, dan pesan berikutnya tercatat ke kejadian yang sama."
          contoh="Tahap pengembangan berikutnya"
        />
      </div>

      {/* ------------------------------------------------ padanan nomor */}
      <section className="mt-8 grid gap-4 md:grid-cols-[1.2fr_1fr]">
        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-line">
          <h2 className="text-[18px] font-bold">Nomor tiap dinas tidak diganti, hanya dipadankan</h2>
          <p className="mt-1 text-[14px] text-g5">Setiap dinas tetap memakai nomor internalnya. JEJAK menyimpan tabel padanan, seperti nomor resi yang menyatukan kurir dan gudang.</p>
          <div className="mt-4 space-y-2">
            {[
              ['DPKP', 'DPKP-2026-1183', 'truk'],
              ['DSDABM', 'RP-KNR-0912', 'air'],
              ['CC112', '112-261208-5521', 'telepon'],
            ].map(([pd, id, ikon], i) => (
              <div key={pd} className="anim-geser flex items-center gap-3" style={{ animationDelay: `${300 + i * 150}ms` }}>
                <span className="flex w-[180px] items-center gap-2 rounded-lg bg-g1 px-3 py-2 text-[13px]">
                  <Ikon nama={ikon as NamaIkon} ukuran={14} />
                  <span className="tabular truncate">{id}</span>
                </span>
                <Ikon nama="tukar" ukuran={16} className="text-muted" />
                <span className="tabular rounded-lg bg-ink px-3 py-2 text-[13px] font-semibold text-white">SBY-20261208-0047</span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[12px] text-muted">
            Contoh nomor internal adalah ilustrasi. <Link to="/registri" className="font-semibold text-ink underline">Lihat Registri Kunci</Link>
          </p>
        </div>
        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-line">
          <h2 className="text-[18px] font-bold">Yang dibagikan hanya sedikit</h2>
          <ul className="mt-3 space-y-2.5 text-[14px]">
            {[
              ['selesai', 'Nomor kejadian, waktu, dan status langkah'],
              ['selesai', 'Lokasi dalam bentuk sel peta (±0,1 km²)'],
              ['tutup', 'Bukan seluruh database dinas'],
              ['perisai', 'NIK warga tidak pernah dikirim mentah: hanya sandi (hash) untuk mendeteksi bantuan ganda'],
            ].map(([ikon, t]) => (
              <li key={t} className="flex gap-2">
                <Ikon nama={ikon as NamaIkon} ukuran={17} className={ikon === 'tutup' ? 'text-accent' : 'text-[#1F6B3E]'} />
                <span>{t}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <button
        onClick={() => {
          navigasi('/');
          setTimeout(() => mulaiSimulasi('GENANGAN'), 400);
        }}
        className="mt-8 flex w-full items-center justify-between rounded-2xl bg-accent px-6 py-5 text-left text-white shadow-lg transition hover:brightness-110"
      >
        <span>
          <span className="block text-[18px] font-bold">Lihat satu kejadian berjalan dari awal sampai selesai</span>
          <span className="text-[14px] text-white/80">Simulasi ±30 detik di peta dispatch: laporan 112 masuk, lencana truk berkedip saat unit menuju lokasi, air surut, bantuan tercatat.</span>
        </span>
        <Ikon nama="putar" ukuran={26} />
      </button>
    </div>
  );
}

function KotakSvg({ x, y, k, warna }: { x: number; y: number; k: Kotak; warna: string }) {
  return (
    <g>
      <rect x={x} y={y} width={260} height={64} rx={12} fill="#fff" stroke="#e2e2e2" />
      <rect x={x} y={y} width={5} height={64} rx={2} fill={warna} />
      <text x={x + 20} y={y + 28} className="fill-ink text-[15px] font-bold">{k.judul}</text>
      <text x={x + 20} y={y + 48} className="text-[12px]" fill={k.otomatis ? '#1F6B3E' : '#6b6b6b'}>{k.sub}</text>
    </g>
  );
}

function CaraMasuk({ no, ikon, judul, isi, contoh, aksen = false, tautan }: { no: number; ikon: NamaIkon; judul: string; isi: string; contoh: string; aksen?: boolean; tautan?: { ke: string; label: string } }) {
  return (
    <div className={`anim-masuk flex flex-col rounded-2xl p-5 shadow-sm ring-1 ${aksen ? 'bg-[#f1f8f3] ring-[#cfe6d7]' : 'bg-white ring-line'}`} style={{ animationDelay: `${200 + no * 80}ms` }}>
      <div className="flex items-center gap-3">
        <span className={`flex h-10 w-10 items-center justify-center rounded-xl text-white ${aksen ? 'bg-[#1F8A4C]' : 'bg-ink'}`}>
          <Ikon nama={ikon} ukuran={19} />
        </span>
        <span className="text-[12px] font-semibold uppercase tracking-wider text-muted">Cara {no}</span>
      </div>
      <h3 className="mt-3 text-[16px] font-bold">{judul}</h3>
      <p className="mt-1 text-[14px] leading-snug text-g5">{isi}</p>
      <p className="mt-auto pt-3 text-[12px] font-semibold text-muted">{contoh}</p>
      {tautan && (
        <Link to={tautan.ke} className="mt-2 inline-flex items-center gap-1 text-[13px] font-semibold text-ink hover:underline">
          {tautan.label} <Ikon nama="panah" ukuran={13} />
        </Link>
      )}
    </div>
  );
}
