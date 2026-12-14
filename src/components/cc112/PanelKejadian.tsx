// Panel kanan saat satu kejadian dipilih: unit tiap OPD, langkah demi langkah, kunci bersama, mutu tiket,
// dan sarana terdekat. Operator bisa menandai status dari laporan HT bila petugas tidak membuka HP.

import { useMemo, useState, type ReactNode } from 'react';
import { alatPerId } from '../../data/bpbd';
import { jamMenit } from '../../hooks/useSekarang';
import { FASILITAS, INFO_FASILITAS, type Fasilitas } from '../../lib/fasilitas';
import { formatJarak, jarakM } from '../../lib/geo';
import { jumlahBarang } from '../../lib/kirim';
import { DIMENSI, kataSkor, nilaiMutuTiket, URUT_DIMENSI, warnaSkor } from '../../lib/mutuTiket';
import { daftarAktivitas, KATA_NADA, kalimatStatus, nadaKejadian, WARNA_NADA } from '../../lib/nada';
import { responTime, statusLaporan, teksOpenTiket, teksPenanganan, tipeKejadian } from '../../lib/tiket112';
import { KELOMPOK } from '../../lib/triase';
import { aksiUnit, kataStatusUnit, langkahUnit, OPD, type StatusUnit, type UnitTugas } from '../../lib/unit';
import { sisaMenitUnit, type Kejadian } from '../../store/useCC112';
import Ikon, { type NamaIkon } from '../Ikon';
import TeksLaporan from './TeksLaporan';
import { ChipSkala, LabelData } from './umum';

function Bagian({ judul, ikon, label, children }: { judul: string; ikon: NamaIkon; label?: ReactNode; children: ReactNode }) {
  return (
    <section className="border-t border-slate-200 px-4 py-3.5">
      <h3 className="mb-2 flex items-center gap-1.5 text-[13px] font-bold text-slate-900">
        <Ikon nama={ikon} ukuran={15} className="text-slate-500" /> {judul}
        {label && <span className="ml-auto">{label}</span>}
      </h3>
      {children}
    </section>
  );
}

function BarisUnit({ u, sekarang, lokasi, terpilih, onPilih, onStatus }: { u: UnitTugas; sekarang: number; lokasi: boolean; terpilih: boolean; onPilih: () => void; onStatus: (s: StatusUnit) => void }) {
  const i = OPD[u.opd];
  const langkah = langkahUnit(u);
  const n = langkah.indexOf(u.status);
  const sisa = sisaMenitUnit(u, sekarang);
  const aksi = aksiUnit(u);
  return (
    <li className={`rounded-xl bg-white p-2.5 transition ${terpilih ? 'shadow-lg ring-2 ring-slate-900' : 'ring-1 ring-slate-200 hover:ring-slate-400'}`}>
      <button className="block w-full text-left disabled:cursor-default" disabled={!lokasi} aria-pressed={terpilih} title={lokasi ? (terpilih ? 'Tampilkan semua unit lagi' : 'Lihat pos dan jalurnya di peta') : undefined} onClick={onPilih}>
      <div className="flex items-start gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white" style={{ background: i.warna }}>
          <Ikon nama={i.ikon} ukuran={16} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-bold leading-tight text-slate-900">
            {u.nama}
            {u.pimpin && <span className="ml-1.5 whitespace-nowrap rounded bg-slate-900 px-1.5 py-px text-[10px] font-bold text-white">Memimpin</span>}
          </div>
          <div className="text-[12px] leading-snug text-slate-600">{u.tugas}</div>
        </div>
        {sisa !== null && (
          <div className="shrink-0 text-right leading-tight">
            <div className={`text-[16px] font-extrabold tabular ${sisa < 0 ? 'text-red-600' : 'text-slate-900'}`}>{sisa < 0 ? `+${Math.ceil(-sisa)}` : Math.max(1, Math.ceil(sisa))}</div>
            <div className="text-[10px] text-slate-500">{sisa < 0 ? 'mnt lewat' : 'mnt lagi'}</div>
          </div>
        )}
      </div>
      <div className="mt-2 flex gap-1">
        {langkah.slice(1).map((s, j) => (
          <span key={s} className={`h-1.5 flex-1 rounded-full transition-colors duration-500 ${j + 1 === n && u.status !== 'SELESAI' && u.status !== 'TIBA' ? 'denyut-lembut' : ''}`} style={{ background: j < n ? i.warna : '#E2E8F0' }} />
        ))}
      </div>
      </button>
      <div className="mt-1.5 flex items-center justify-between gap-2">
        <span className="min-w-0 text-[12px] font-semibold leading-tight text-slate-700">
          {kataStatusUnit(u)}
          {u.nomor_lokal && <span className="block truncate text-[11px] font-normal text-slate-500 tabular">{u.nomor_lokal}</span>}
        </span>
        {aksi && (
          <button className="tbl tbl-putih tbl-kecil" onClick={() => onStatus(aksi.ke)} title="Tandai dari laporan HT atau telepon unit">
            HT: {{ DIKIRIM: '', DITERIMA: 'sudah terima', BERANGKAT: u.jenis === 'DUKUNG' ? 'mulai kerja' : 'berangkat', TIBA: 'sudah tiba', SELESAI: 'selesai' }[aksi.ke]}
          </button>
        )}
      </div>
    </li>
  );
}

const TERDEKAT: Fasilitas['jenis'][] = ['damkar', 'faskes', 'pompa', 'pantau'];

export default function PanelKejadian({
  k,
  semua,
  sekarang,
  onTutup,
  onStatus,
  onSorot,
  diPeta,
  onHapusPeta,
  onTampilPeta,
  onSelesaiSemua,
  unitPilih,
  onPilihUnit,
}: {
  k: Kejadian;
  semua: Kejadian[];
  sekarang: number;
  onTutup: () => void;
  onStatus: (unitId: string, s: StatusUnit) => void;
  onSorot: (id: string) => void;
  /** pin kejadian ini sedang tampil di peta */
  diPeta: boolean;
  onHapusPeta: () => void;
  onTampilPeta: () => void;
  onSelesaiSemua: () => void;
  /** unit yang sedang difokuskan di peta */
  unitPilih: string | null;
  onPilihUnit: (id: string | null) => void;
}) {
  const [yakin, setYakin] = useState(false);
  const info = KELOMPOK[k.kelompok];
  const nada = nadaKejadian(k, sekarang);
  const menit = Math.floor(sekarang / 10_000);
  const mutu = useMemo(() => nilaiMutuTiket(k, semua, menit * 10_000), [k, semua, menit]);
  const kronologi = daftarAktivitas([k]).reverse();
  const dekat = useMemo(
    () =>
      TERDEKAT.map((j) => {
        const f = FASILITAS.filter((x) => x.jenis === j && (j !== 'faskes' || x.buka24))
          .map((x) => ({ f: x, m: jarakM(x, k.lokasi) }))
          .sort((a, b) => a.m - b.m)[0];
        return f;
      }),
    [k.lokasi],
  );
  const alatUtama = k.alat.slice(0, 4).map((a) => `${a.alat_id} ${jumlahBarang(alatPerId.get(a.alat_id)?.nama ?? '', a.jumlah)}`);

  return (
    <>
      <header className="px-4 pb-3 pt-3.5 text-white" style={{ background: WARNA_NADA[nada] }}>
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/20">
            <Ikon nama={info.ikon} ukuran={21} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[12px] font-semibold opacity-90">{KATA_NADA[nada]}</div>
            <h2 className="text-[17px] font-extrabold leading-tight">{info.label}</h2>
            <div className="text-[13px] leading-snug opacity-95">{k.alamat}</div>
          </div>
          <button onClick={onTutup} aria-label="Tutup rincian kejadian" className="-mr-1 rounded-full p-1.5 hover:bg-white/20">
            <Ikon nama="tutup" ukuran={18} />
          </button>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="space-y-2 px-4 py-3">
          <div className="flex items-center gap-2">
            <ChipSkala skala={k.skala} />
            {k.nyawa && <span className="rounded bg-red-600 px-1.5 text-[11px] font-bold leading-[18px] text-white">Nyawa terancam</span>}
            <LabelData jenis="CONTOH" className="ml-auto" />
          </div>
          <p className="text-[14px] font-semibold leading-snug text-slate-900">{kalimatStatus(k, sekarang)}.</p>
          {k.status === 'SELESAI' && (
            <div className="muncul rounded-xl bg-white p-3 ring-1 ring-slate-200">
              <button className={`tbl w-full ${diPeta ? 'bg-slate-900 text-white hover:bg-slate-700' : 'text-slate-800 ring-1 ring-slate-300 hover:bg-slate-100'}`} onClick={diPeta ? onHapusPeta : onTampilPeta}>
                <Ikon nama={diPeta ? 'tutup' : 'pin'} ukuran={16} /> {diPeta ? 'Hapus dari peta' : 'Tampilkan lagi di peta'}
              </button>
              <p className="mt-1.5 text-[12px] leading-snug text-slate-600">Catatannya tetap tersimpan di daftar Selesai untuk laporan.</p>
            </div>
          )}
        </div>

        <Bagian judul="Open ticket" ikon="dokumen">
          <dl className="mb-2 text-[12px]">
            {[
              ['No Laporan', k.id],
              ['Tipe kejadian', tipeKejadian(k)],
              ['Kejadian', k.uraian || '-'],
              ['Catatan lokasi', k.patokan || '-'],
              ['Pelapor', `${k.pelapor.nama}${k.pelapor.peran ? ` (${k.pelapor.peran})` : ''}, ${k.pelapor.telepon}`],
              ['Call taker', k.call_taker || '-'],
              ['Status laporan', statusLaporan(k)],
            ].map(([a, b]) => (
              <div key={a} className="grid grid-cols-[100px_1fr] gap-2 border-b border-slate-100 py-1.5">
                <dt className="text-slate-600">{a}</dt>
                <dd className="font-semibold leading-snug text-slate-900 [overflow-wrap:anywhere]">{b}</dd>
              </div>
            ))}
          </dl>
          <TeksLaporan judul="Teks open ticket" buat={(samar) => teksOpenTiket(k, samar)} />
        </Bagian>

        {(k.waktu_status.TIBA || k.penanganan) && (
          <Bagian judul="Laporan penanganan" ikon="centang">
            <p className="mb-2 text-[12px] leading-snug text-slate-600">
              Respon time <b className="text-slate-900">{responTime(k) ?? '-'} menit</b> sejak open ticket.{' '}
              {k.penanganan ? `Diisi ${k.penanganan.oleh} pukul ${jamMenit(k.penanganan.waktu)}.` : 'Petugas belum mengisi kronologi dan catatan di HP.'}
            </p>
            <TeksLaporan judul="Teks laporan penanganan" buat={(samar) => teksPenanganan(k, samar)} />
          </Bagian>
        )}

        <Bagian judul={`Unit dikerahkan (${k.unit.length})`} ikon="truk">
          <p className="mb-2 text-[12px] leading-snug text-slate-600">
            {unitPilih ? (
              <button className="font-bold text-blue-700 hover:underline" onClick={() => onPilihUnit(null)}>
                Tampilkan semua unit lagi
              </button>
            ) : (
              'Klik satu unit untuk melihat pos dan jalurnya saja di peta.'
            )}
          </p>
          <ul className="space-y-2">
            {k.unit.map((u) => (
              <BarisUnit key={u.id} u={u} sekarang={sekarang} lokasi={!!u.asal} terpilih={unitPilih === u.id} onPilih={() => onPilihUnit(unitPilih === u.id ? null : u.id)} onStatus={(s) => onStatus(u.id, s)} />
            ))}
          </ul>
          {k.status === 'TIBA' &&
            (yakin ? (
              <div className="muncul mt-2 rounded-xl bg-white p-3 ring-1 ring-slate-300">
                <p className="text-[13px] leading-snug text-slate-800">Semua unit akan ditandai selesai, termasuk yang belum lapor. Lanjutkan?</p>
                <div className="mt-2 flex gap-2">
                  <button className="tbl flex-1 bg-green-700 text-white hover:bg-green-800" onClick={() => { setYakin(false); onSelesaiSemua(); }}>
                    Ya, selesai
                  </button>
                  <button className="tbl flex-1 text-slate-800 ring-1 ring-slate-300 hover:bg-slate-100" onClick={() => setYakin(false)}>
                    Batal
                  </button>
                </div>
              </div>
            ) : (
              <button className="tbl mt-2 w-full text-slate-800 ring-1 ring-slate-300 hover:bg-white" onClick={() => setYakin(true)}>
                <Ikon nama="selesai" ukuran={16} /> Penanganan sudah selesai
              </button>
            ))}
        </Bagian>

        <Bagian judul="Langkah demi langkah" ikon="jam">
          <ol className="relative space-y-2.5 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-px before:bg-slate-300">
            {[
              { kunci: 'masuk', waktu: k.waktu_masuk, warna: '#0f172a', teks: k.ews ? `Alarm ${k.ews.id} mulai berbunyi` : `Telepon dari ${k.pelapor.nama} diterima` },
              { kunci: 'kirim', waktu: k.waktu_kirim, warna: '#0f172a', teks: `Tiket dikirim ke ${k.unit.length} unit` },
              ...kronologi.map((a) => ({ kunci: a.kunci, waktu: a.waktu, warna: OPD[a.unit.opd].warna, teks: `${a.unit.nama} ${a.teks}` })),
            ].map((b) => (
              <li key={b.kunci} className="muncul relative flex gap-2.5 text-[12px] leading-snug">
                <span className="z-[1] mt-[3px] h-[11px] w-[11px] shrink-0 rounded-full border-2 border-white ring-1 ring-slate-300" style={{ background: b.warna }} />
                <span className="w-[34px] shrink-0 text-slate-500 tabular">{jamMenit(b.waktu)}</span>
                <span className="text-slate-800">{b.teks}</span>
              </li>
            ))}
          </ol>
        </Bagian>

        <Bagian judul="Kunci bersama" ikon="tautan">
          <div className="rounded-xl bg-slate-900 px-3 py-2 text-white">
            <div className="text-[11px] text-slate-300">Satu ID kejadian untuk semua dinas</div>
            <div className="text-[16px] font-extrabold tabular">{k.event_id}</div>
          </div>
          <dl className="mt-2 text-[12px]">
            {[
              ['No Laporan 112', k.id],
              ...k.unit.filter((u) => u.opd !== 'MITRA').map((u) => [u.nama, u.nomor_lokal ?? 'menunggu diterima']),
              ['Kode kelurahan', k.lokasi.kelurahan_code],
              ['Kode aset posko', k.unit.filter((u) => u.posko_id).map((u) => u.posko_id).join(', ') || '-'],
              ...(alatUtama.length ? [['Kode alat dibawa', alatUtama.join(', ')]] : []),
            ].map(([a, b]) => (
              <div key={a} className="grid grid-cols-[120px_1fr] gap-2 border-b border-slate-100 py-1.5">
                <dt className="text-slate-600">{a}</dt>
                <dd className={`font-semibold tabular ${b === 'menunggu diterima' ? 'text-slate-400' : 'text-slate-900'}`}>{b}</dd>
              </div>
            ))}
          </dl>
        </Bagian>

        <Bagian judul="Mutu tiket" ikon="dokumen" label={<LabelData jenis="ASUMSI" />}>
          <div className="flex items-center gap-3">
            <div className="text-[30px] font-extrabold leading-none tabular" style={{ color: warnaSkor(mutu.skor) }}>
              {mutu.skor}
            </div>
            <div className="text-[12px] leading-snug text-slate-600">
              <b className="text-slate-900">{kataSkor(mutu.skor)}</b>
              <br />
              dari 100, dinilai otomatis
            </div>
          </div>
          <div className="mt-2 space-y-1.5">
            {URUT_DIMENSI.map((d) => (
              <div key={d} title={DIMENSI[d].ket} className="grid grid-cols-[110px_1fr_32px] items-center gap-2 text-[12px]">
                <span className="text-slate-600">{DIMENSI[d].nama}</span>
                <span className="h-1.5 overflow-hidden rounded-full bg-slate-200">
                  <span className="block h-full rounded-full transition-[width] duration-700" style={{ width: `${mutu.dimensi[d] * 100}%`, background: warnaSkor(mutu.dimensi[d] * 100) }} />
                </span>
                <span className="text-right font-semibold tabular">{Math.round(mutu.dimensi[d] * 100)}</span>
              </div>
            ))}
          </div>
          {mutu.temuan.length > 0 && (
            <ul className="mt-2.5 space-y-1 text-[12px] leading-snug text-slate-700">
              {mutu.temuan.map((t) => (
                <li key={t.pesan} className="flex gap-1.5">
                  <Ikon nama="awas" ukuran={13} className="mt-0.5 text-amber-700" /> {t.pesan}
                </li>
              ))}
            </ul>
          )}
        </Bagian>

        <Bagian judul="Sarana terdekat" ikon="pin">
          <ul>
            {dekat.map(
              (d) =>
                d && (
                  <li key={d.f.id}>
                    <button onClick={() => onSorot(d.f.id)} className="flex w-full items-center gap-2.5 rounded-lg px-1 py-1.5 text-left hover:bg-slate-100">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-white" style={{ background: INFO_FASILITAS[d.f.jenis].warna }}>
                        <Ikon nama={INFO_FASILITAS[d.f.jenis].ikon} ukuran={13} />
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-slate-800">{d.f.nama}</span>
                      <span className="shrink-0 text-[12px] text-slate-500 tabular">{formatJarak(d.m)}</span>
                    </button>
                  </li>
                ),
            )}
          </ul>
        </Bagian>
      </div>
    </>
  );
}
