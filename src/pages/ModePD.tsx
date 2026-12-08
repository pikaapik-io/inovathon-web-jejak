// Tampilan HP petugas lapangan. Satu peran = satu warna, satu ikon, dan hanya kejadian yang memang
// perlu tindakan peran itu. Tombol besar memakai kata kerja lapangan ("API PADAM", "TIBA"), bukan istilah sistem.
// Dalam penerapan, halaman ini hanya cadangan: bila aplikasi dinas sudah tersambung, status masuk otomatis.

import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Ikon from '../components/Ikon';
import { Toasts } from '../components/Layout';
import { LencanaLabel } from '../components/ui';
import { JENIS, URUTAN_JENIS, infoJenis, infoLangkah } from '../config/jenis';
import { NAMA_PD } from '../config/params';
import { INFO_PERAN, PERAN_HP, SISTEM_PD, peranDariKodeHP } from '../config/peran';
import { ASET } from '../data';
import { urutAktif, useRingkasanKejadian, useSekarang, type RingkasKejadian } from '../hooks/useData';
import { asetTerdekat, formatJarak } from '../lib/geo';
import { KATA_NADA, WARNA_NADA, faseKejadian, nadaKejadian, tahap } from '../lib/kalimat';
import { langkahBerikutnyaPD } from '../lib/sla';
import { formatUmur, isoWIB, jamDetikWIB } from '../lib/waktu';
import { useJejak, useToast } from '../store/useJejak';
import type { KodePD, Langkah } from '../types';

const LANGKAH_DENGAN_ASET: Langkah[] = ['BERANGKAT', 'TIBA', 'SEDOT'];

export default function ModePD() {
  const { kode = '' } = useParams();
  const peran = peranDariKodeHP(kode);
  const info = peran ? INFO_PERAN[peran] : null;
  const pd = info?.hp?.pd;
  const sekarang = useSekarang(1000);
  const ringkasan = useRingkasanKejadian(sekarang);
  const catatLangkah = useJejak((s) => s.catatLangkah);
  const tampilkan = useToast((s) => s.tampilkan);
  const [petugas, setPetugas] = useState(() => info?.hp?.regu ?? '');
  const [ganti, setGanti] = useState(false);
  const [diketuk, setDiketuk] = useState<Record<string, { label: string; waktu: number }>>({});

  const asetPD = useMemo(() => ASET.filter((a) => a.pd_pemilik === pd && (a.jenis === 'ARMADA' || a.jenis === 'RUMAH_POMPA')), [pd]);
  const jenisDitangani = useMemo(() => (pd ? URUTAN_JENIS.filter((j) => JENIS[j].modePD[pd]?.length) : []), [pd]);

  // Hanya kejadian yang jenisnya melibatkan peran ini. Yang masih menunggu tindakan didahulukan.
  const { perlu, beres, lain } = useMemo(() => {
    const perlu: { r: RingkasKejadian; berikut: Langkah }[] = [];
    const beres: RingkasKejadian[] = [];
    let lain = 0;
    if (!pd) return { perlu, beres, lain };
    for (const r of urutAktif(ringkasan)) {
      if (!infoJenis(r.k.jenis).modePD[pd]?.length) {
        lain++;
        continue;
      }
      const berikut = langkahBerikutnyaPD(r.langkah, pd, r.k.jenis);
      if (berikut) perlu.push({ r, berikut });
      else beres.push(r);
    }
    return { perlu, beres, lain };
  }, [ringkasan, pd]);

  if (!info || !pd || !peran) {
    return (
      <div className="mx-auto max-w-[390px] p-6">
        <div className="text-[16px] font-bold">Peran tidak dikenal.</div>
        <PilihPeranHP />
      </div>
    );
  }
  const warna = info.warna;

  function ketuk(r: RingkasKejadian, langkah: Langkah) {
    const aset = LANGKAH_DENGAN_ASET.includes(langkah) ? asetTerdekat(r.k, asetPD, ['ARMADA', 'RUMAH_POMPA'], { maks: 1 })[0]?.aset : undefined;
    const li = infoLangkah(r.k.jenis, langkah);
    catatLangkah({
      event_id: r.k.event_id,
      langkah,
      pd: pd!,
      waktu: isoWIB(Date.now()),
      petugas: petugas.trim() || `Petugas ${NAMA_PD[pd!]}`,
      asset_id: aset?.asset_id,
      catatan: 'Dicatat dari HP petugas',
      kanal: 'FORMULIR',
    });
    setDiketuk((d) => ({ ...d, [r.k.event_id]: { label: li.label, waktu: Date.now() } }));
    tampilkan(`Tercatat: ${li.label} · ${infoJenis(r.k.jenis).label} ${r.kelurahan}. Langsung terlihat di peta BPBD.`);
  }

  return (
    <div className="min-h-screen" style={{ background: `linear-gradient(180deg, ${warna}14 0, #F7F7F5 360px)` }}>
      {/* ---------------- identitas peran */}
      <header className="sticky top-0 z-20 text-white shadow-lg" style={{ background: warna }}>
        <div className="mx-auto max-w-[390px] px-4 pb-4 pt-3">
          <div className="flex items-center justify-between text-[12px] text-white/80">
            <span className="font-extrabold tracking-[0.18em] text-white">JEJAK</span>
            <span className="tabular">{jamDetikWIB(sekarang)} WIB</span>
          </div>
          <div className="mt-3 flex items-center gap-3">
            <span key={peran} className="anim-letup flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white shadow-md" style={{ color: warna }}>
              <Ikon nama={info.ikon} ukuran={28} tebal={2.2} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-white/75">Anda masuk sebagai</div>
              <div className="truncate text-[21px] font-extrabold leading-tight">{info.judul}</div>
              <div className="truncate text-[13px] text-white/85">{info.instansi}</div>
            </div>
            <button
              onClick={() => setGanti(true)}
              className="flex shrink-0 flex-col items-center rounded-xl bg-white/15 px-2.5 py-1.5 text-[11px] font-semibold transition hover:bg-white/25 active:scale-95"
            >
              <Ikon nama="tukar" ukuran={16} />
              Ganti
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[390px] space-y-3 p-3">
        {/* ---------------- tugas peran ini */}
        <section className="anim-masuk rounded-2xl bg-white p-4 shadow-sm ring-1 ring-line">
          <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: warna }}>
            Tugas Anda di JEJAK
          </div>
          <p className="mt-1 text-[14px] leading-snug">{info.tugas}</p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {jenisDitangani.map((j) => (
              <span key={j} className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-semibold" style={{ background: `${warna}14`, color: warna }}>
                <Ikon nama={JENIS[j].ikon} ukuran={12} />
                {JENIS[j].label}
              </span>
            ))}
          </div>
          <p className="mt-2.5 flex gap-1.5 text-[12px] leading-snug text-[#1F6B3E]">
            <Ikon nama="selesai" ukuran={14} className="mt-[1px] shrink-0" />
            {info.tidakPerlu}
          </p>
        </section>

        <label className="block">
          <span className="label-isian">Nama petugas / regu</span>
          <input className="isian !py-2.5 text-[16px]" value={petugas} onChange={(e) => setPetugas(e.target.value)} />
        </label>

        {/* ---------------- perlu tindakan */}
        <div className="flex items-center justify-between pt-1">
          <h2 className="flex items-center gap-2 text-[15px] font-bold">
            {perlu.length > 0 && <span className="titik-denyut !h-2.5 !w-2.5" style={{ color: warna }} />}
            Perlu tindakan Anda · {perlu.length}
          </h2>
          <LencanaLabel label="CONTOH" />
        </div>
        {perlu.length === 0 && (
          <div className="anim-masuk rounded-2xl bg-white py-8 text-center text-[14px] text-muted ring-1 ring-line">
            <Ikon nama="selesai" ukuran={28} className="mx-auto mb-1 text-[#1F8A4C]" />
            Tidak ada yang menunggu Anda saat ini.
          </div>
        )}
        {perlu.map(({ r, berikut }, i) => (
          <KartuTugas
            key={r.k.event_id}
            r={r}
            berikut={berikut}
            pd={pd}
            warna={warna}
            sekarang={sekarang}
            tunda={i * 50}
            jarak={asetPD.length ? (asetTerdekat(r.k, asetPD, ['ARMADA', 'RUMAH_POMPA'], { maks: 1 })[0] ?? null) : null}
            baruDiketuk={diketuk[r.k.event_id] && sekarang - diketuk[r.k.event_id].waktu < 2600 ? diketuk[r.k.event_id] : null}
            onKetuk={() => ketuk(r, berikut)}
          />
        ))}

        {/* ---------------- sudah tercatat */}
        {beres.length > 0 && (
          <>
            <h2 className="pt-2 text-[13px] font-semibold text-muted">Bagian Anda sudah tercatat · {beres.length}</h2>
            {beres.map((r) => {
              const ji = infoJenis(r.k.jenis);
              const baru = diketuk[r.k.event_id] && sekarang - diketuk[r.k.event_id].waktu < 2600;
              return (
                <div key={r.k.event_id} className={`flex items-center gap-3 rounded-xl bg-white/70 px-3 py-2.5 text-[13px] ring-1 ring-line ${baru ? 'anim-letup' : ''}`}>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#1F8A4C] text-white">
                    <Ikon nama="selesai" ukuran={16} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">
                      {ji.label} · {r.kelurahan}
                    </span>
                    <span className="block truncate text-[12px] text-muted">
                      Menunggu {r.terakhir ? `${tahap(r.terakhir.langkah, r.k.jenis).label.toLowerCase()} (${NAMA_PD[r.terakhir.pd]})` : 'dinas lain'} · ditutup BPBD
                    </span>
                  </span>
                </div>
              );
            })}
          </>
        )}

        <p className="px-1 pb-8 pt-3 text-center text-[12px] leading-snug text-muted">
          {lain > 0 && `${lain} kejadian lain sedang ditangani dinas lain dan tidak ditampilkan di sini. `}
          Bila {SISTEM_PD[pd] === 'Pusdalops BPBD' ? 'aplikasi tim lapangan' : SISTEM_PD[pd]} sudah tersambung ke JEJAK, status masuk otomatis dan halaman ini tidak perlu dipakai.
        </p>
      </main>

      {/* ---------------- lembar ganti peran */}
      {ganti && (
        <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/40" onClick={() => setGanti(false)}>
          <div className="anim-masuk w-full max-w-[390px] rounded-t-3xl bg-white p-4 pb-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto mb-3 h-1 w-10 rounded bg-g2" />
            <div className="text-[16px] font-bold">Lihat sebagai petugas lain</div>
            <p className="mb-3 text-[12px] text-muted">Di lapangan, setiap petugas hanya melihat perannya sendiri. Pilihan ini untuk peragaan.</p>
            <PilihPeranHP aktif={peran} onPilih={() => setGanti(false)} />
            <Link to="/masuk" className="mt-3 block text-center text-[13px] font-semibold text-muted underline">
              Kembali ke pilihan semua peran
            </Link>
          </div>
        </div>
      )}
      <Toasts />
    </div>
  );
}

function KartuTugas({
  r,
  berikut,
  pd,
  warna,
  sekarang,
  tunda,
  jarak,
  baruDiketuk,
  onKetuk,
}: {
  r: RingkasKejadian;
  berikut: Langkah;
  pd: KodePD;
  warna: string;
  sekarang: number;
  tunda: number;
  jarak: ReturnType<typeof asetTerdekat>[number] | null;
  baruDiketuk: { label: string; waktu: number } | null;
  onKetuk: () => void;
}) {
  const ji = infoJenis(r.k.jenis);
  const li = infoLangkah(r.k.jenis, berikut);
  const nada = nadaKejadian(r);
  const urutanPD = ji.modePD[pd] ?? [];
  const menuju = faseKejadian(r) === 'PERJALANAN' && r.langkah.some((s) => s.pd === pd && s.langkah === 'BERANGKAT');
  return (
    <article
      className="anim-masuk overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-line"
      style={{ animationDelay: `${tunda}ms`, boxShadow: nada === 'MERAH' ? `0 0 0 2px ${WARNA_NADA.MERAH}` : undefined }}
    >
      <div className="flex items-center justify-between gap-2 px-4 pt-3">
        <span className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wide" style={{ color: warna }}>
          <span className="flex h-6 w-6 items-center justify-center rounded-full text-white" style={{ background: warna }}>
            <Ikon nama={ji.ikon} ukuran={13} />
          </span>
          {ji.label}
        </span>
        <span className="rounded-full px-2 text-[11px] font-bold leading-[18px] text-white" style={{ background: WARNA_NADA[nada] }}>
          {KATA_NADA[nada]}
        </span>
      </div>
      <div className="px-4 pt-1.5">
        <div className="text-[18px] font-extrabold leading-tight">{r.kelurahan}</div>
        <div className="text-[13px] text-muted">
          Kec. {r.kecamatan} · lapor <span className="tabular font-semibold text-ink">{formatUmur(sekarang - Date.parse(r.k.waktu_lapor))}</span> lalu
        </div>
        {jarak && (
          <div className="mt-0.5 text-[12px] text-muted">
            {formatJarak(jarak.jarak_m)} dari {jarak.aset.nama}
          </div>
        )}
        {menuju && (
          <div className="mt-2 flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13px] font-semibold" style={{ background: `${warna}12`, color: warna }}>
            <Ikon nama="truk" ukuran={15} className="anim-kedip" />
            Anda tercatat sedang menuju lokasi
          </div>
        )}
      </div>

      <div className="px-4 pb-3 pt-3">
        {baruDiketuk ? (
          <div className="anim-letup flex h-16 w-full items-center justify-center gap-2 rounded-xl bg-[#1F8A4C] text-[17px] font-bold text-white">
            <Ikon nama="selesai" ukuran={22} />
            {baruDiketuk.label} tercatat
          </div>
        ) : (
          <button
            onClick={onKetuk}
            className="group flex h-16 w-full items-center justify-center gap-2.5 rounded-xl text-[19px] font-extrabold tracking-wide text-white shadow-md transition hover:brightness-110 active:scale-[0.97]"
            style={{ background: warna }}
          >
            <Ikon nama={li.ikon} ukuran={22} className="transition group-hover:scale-110" />
            {li.pendek}
          </button>
        )}
        <div className="mt-1.5 text-center text-[12px] text-muted">{baruDiketuk ? 'Terkirim ke peta BPBD dan semua dinas.' : li.petunjuk ?? `Tekan saat ${li.label.toLowerCase()}`}</div>
      </div>

      {/* langkah bagian peran ini */}
      <div className="flex items-center gap-1 border-t border-line bg-paper/60 px-4 py-2">
        {urutanPD.map((l, i) => {
          const ada = r.langkah.some((s) => s.pd === pd && s.langkah === l);
          const sekarangIni = l === berikut;
          return (
            <span key={l} className="flex min-w-0 items-center gap-1">
              {i > 0 && <span className="h-px w-2 bg-g2" />}
              <span
                className={`flex items-center gap-1 truncate rounded-full px-2 py-0.5 text-[11px] font-semibold ${ada ? 'text-white' : sekarangIni ? 'ring-1' : 'text-muted'}`}
                style={ada ? { background: warna } : sekarangIni ? { color: warna, boxShadow: `inset 0 0 0 1px ${warna}` } : undefined}
              >
                {ada && <Ikon nama="selesai" ukuran={10} />}
                {infoLangkah(r.k.jenis, l).pendek.toLowerCase()}
              </span>
            </span>
          );
        })}
      </div>
    </article>
  );
}

/** Kartu pilihan peran HP: tiap peran dengan warna, ikon, dan satu kalimat tugasnya. */
function PilihPeranHP({ aktif, onPilih }: { aktif?: string; onPilih?: () => void }) {
  const navigasi = useNavigate();
  return (
    <div className="space-y-2">
      {PERAN_HP.map((p) => {
        const i = INFO_PERAN[p];
        const ini = p === aktif;
        return (
          <button
            key={p}
            onClick={() => {
              onPilih?.();
              navigasi(`/pd/${i.hp!.kode}`);
            }}
            className={`flex w-full items-center gap-3 rounded-2xl p-3 text-left transition active:scale-[0.98] ${ini ? 'ring-2' : 'ring-1 ring-line hover:bg-paper'}`}
            style={ini ? { boxShadow: `inset 0 0 0 2px ${i.warna}`, background: `${i.warna}0D` } : undefined}
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: i.warna }}>
              <Ikon nama={i.ikon} ukuran={22} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-bold leading-tight">{i.judul}</span>
              <span className="block truncate text-[12px] text-muted">{i.instansi}</span>
            </span>
            {ini ? (
              <span className="shrink-0 text-[11px] font-semibold" style={{ color: i.warna }}>
                sedang dipakai
              </span>
            ) : (
              <Ikon nama="panah" ukuran={16} className="shrink-0 text-muted" />
            )}
          </button>
        );
      })}
    </div>
  );
}
