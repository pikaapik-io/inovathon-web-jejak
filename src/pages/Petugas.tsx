// Tampilan HP petugas posko / dinas. Tiket dari CC112 muncul di sini; petugas menekan
// Terima → Berangkat → Tiba → Selesai, dan status langsung terlihat di layar operator.
// Tiap OPD punya status sendiri: damkar bisa sudah tiba sementara posko BPBD masih di jalan.
// Demo tanpa server: HP dan layar operator harus di browser yang sama (tab / jendela lain).

import { useEffect, useMemo, useRef, useState } from 'react';
import LogoJejak from '../components/LogoJejak';
import Ikon from '../components/Ikon';
import Peta3D from '../components/Peta3D';
import FormPenanganan from '../components/cc112/FormPenanganan';
import { ChipSkala, LabelData } from '../components/cc112/umum';
import { POSKO, poskoPerId } from '../data/bpbd';
import { FASILITAS } from '../lib/fasilitas';
import { jamMenit, useSekarang } from '../hooks/useSekarang';
import { kataLalin } from '../lib/kirim';
import { singkatJalan } from '../lib/rute';
import { KELOMPOK } from '../lib/triase';
import { aksiUnit, kataStatusUnit, langkahUnit, OPD, type KodeOPD } from '../lib/unit';
import { sisaMenitUnit, useCC112, type Kejadian } from '../store/useCC112';

const KUNCI_UNIT = 'jejak-hp-unit';

const DINAS: { id: Exclude<KodeOPD, 'BPBD' | 'MITRA'>; nama: string; ket: string }[] = [
  { id: 'DPKP', nama: 'Pemadam Kebakaran', ket: 'Pos damkar' },
  { id: 'DINKES', nama: 'Rumah sakit / PSC 119', ket: 'IGD bersiap' },
  { id: 'DSDABM', nama: 'DSDABM', ket: 'Saluran & rumah pompa' },
  { id: 'DINSOS', nama: 'Dinas Sosial', ket: 'Bantuan warga' },
];

const namaUnit = (id: string) => poskoPerId.get(id)?.nama.replace('Posko Terpadu ', 'Posko ') ?? DINAS.find((d) => d.id === id)?.nama ?? id;
const kodeOPD = (id: string): KodeOPD => DINAS.find((d) => d.id === id)?.id ?? 'BPBD';
const unitSah = (id: string | null) => (id && (poskoPerId.has(id) || DINAS.some((d) => d.id === id)) ? id : null);
const unitSaya = (k: Kejadian, id: string) => k.unit.find((u) => u.id === id);

function useBunyiTugasBaru(jumlahBaru: number) {
  const sebelum = useRef(jumlahBaru);
  useEffect(() => {
    if (jumlahBaru > sebelum.current) {
      navigator.vibrate?.([200, 100, 200]);
      try {
        const ac = new AudioContext();
        const o = ac.createOscillator();
        const g = ac.createGain();
        o.frequency.value = 880;
        g.gain.setValueAtTime(0.08, ac.currentTime);
        g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.5);
        o.connect(g).connect(ac.destination);
        o.start();
        o.stop(ac.currentTime + 0.5);
        setTimeout(() => void ac.close(), 700);
      } catch {
        /* tanpa suara pun tetap jalan */
      }
    }
    sebelum.current = jumlahBaru;
  }, [jumlahBaru]);
}

export default function Petugas() {
  const [unit, setUnit] = useState<string | null>(() => unitSah(localStorage.getItem(KUNCI_UNIT)));
  const [buka, setBuka] = useState<string | null>(null);
  const sekarang = useSekarang(1000);
  const kejadian = useCC112((s) => s.kejadian);

  const tugas = useMemo(() => (unit ? kejadian.filter((k) => unitSaya(k, unit)) : []), [kejadian, unit]);
  const aktif = tugas.filter((k) => unitSaya(k, unit!)!.status !== 'SELESAI');
  const selesai = tugas.filter((k) => unitSaya(k, unit!)!.status === 'SELESAI').slice(0, 5);
  const baru = aktif.filter((k) => !unitSaya(k, unit!)!.dibaca).length;
  useBunyiTugasBaru(baru);

  const pilihUnit = (id: string | null) => {
    if (id) localStorage.setItem(KUNCI_UNIT, id);
    else localStorage.removeItem(KUNCI_UNIT);
    setUnit(id);
    setBuka(null);
  };

  const k = buka ? kejadian.find((x) => x.id === buka) ?? null : null;

  return (
    <div className="flex min-h-full items-start justify-center bg-slate-200 sm:py-6">
      <div className="relative flex h-[100dvh] w-full max-w-[420px] flex-col overflow-hidden bg-[#F3F5F8] sm:h-[min(820px,calc(100dvh-3rem))] sm:rounded-[36px] sm:border-[10px] sm:border-slate-900 sm:shadow-2xl">
        {!unit ? (
          <PilihUnit onPilih={pilihUnit} />
        ) : k ? (
          <Rincian k={k} unit={unit} sekarang={sekarang} onKembali={() => setBuka(null)} />
        ) : (
          <>
            <header className="flex items-center gap-3 bg-slate-900 px-4 pb-4 pt-5 text-white">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl" style={{ background: OPD[kodeOPD(unit)].warna }}>
                <Ikon nama={OPD[kodeOPD(unit)].ikon} ukuran={22} />
              </span>
              <div className="min-w-0 flex-1 leading-tight">
                <div className="text-[12px] text-slate-300">Masuk sebagai</div>
                <div className="truncate text-[17px] font-extrabold">{namaUnit(unit)}</div>
              </div>
              <button className="rounded-xl bg-white/10 px-3 py-1.5 text-[12px] font-semibold" onClick={() => pilihUnit(null)}>
                Ganti
              </button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
              <div className="mb-2 flex items-center justify-between">
                <h1 className="text-[16px] font-extrabold text-slate-900">Tugas aktif ({aktif.length})</h1>
                <span className="text-[12px] text-slate-500">{jamMenit(sekarang)} WIB</span>
              </div>
              {aktif.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white/70 p-6 text-center">
                  <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                    <Ikon nama="centang" ukuran={22} />
                  </div>
                  <div className="text-[15px] font-semibold text-slate-700">Belum ada tugas</div>
                  <div className="mt-1 text-[13px] text-slate-500">Tiket dari CC112 akan muncul di sini dengan bunyi dan getar.</div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {aktif.map((x) => (
                    <KartuTugas key={x.id} k={x} unit={unit} sekarang={sekarang} onBuka={() => setBuka(x.id)} />
                  ))}
                </div>
              )}
              {selesai.length > 0 && (
                <>
                  <h2 className="mb-2 mt-5 text-[14px] font-bold text-slate-600">Selesai</h2>
                  <div className="space-y-1.5">
                    {selesai.map((x) => (
                      <div key={x.id} className="flex items-center gap-2.5 rounded-xl bg-white px-3 py-2 text-[13px] text-slate-600">
                        <Ikon nama={KELOMPOK[x.kelompok].ikon} ukuran={15} />
                        <span className="min-w-0 flex-1 truncate">
                          {KELOMPOK[x.kelompok].label} · {x.lokasi.kelurahan_nama}
                        </span>
                        <span>{jamMenit(x.waktu_kirim)}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}
              <p className="mt-6 text-center text-[11px] leading-snug text-slate-400">
                Demo: HP ini dan layar operator harus dibuka di browser yang sama. Semua tiket = data contoh.
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function PilihUnit({ onPilih }: { onPilih: (id: string) => void }) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-7">
      <LogoJejak ukuran={48} className="mb-1" />
      <h1 className="mt-3 text-[22px] font-extrabold leading-tight text-slate-900">Tampilan HP petugas</h1>
      <p className="mt-1 text-[14px] text-slate-600">Pilih posko atau dinas Anda. Tiket dari CC112 akan masuk ke HP ini.</p>
      <h2 className="mb-2 mt-5 text-[14px] font-bold text-slate-700">Posko Terpadu BPBD</h2>
      <div className="grid grid-cols-2 gap-2">
        {POSKO.map((p) => (
          <button key={p.id} onClick={() => onPilih(p.id)} className="rounded-2xl border border-slate-200 bg-white p-3 text-left active:scale-[0.98]">
            <div className="text-[14px] font-bold leading-tight text-slate-900">{p.nama.replace('Posko Terpadu ', '')}</div>
            <div className="mt-0.5 text-[12px] text-slate-500">{p.personel} personel</div>
          </button>
        ))}
      </div>
      <h2 className="mb-2 mt-5 text-[14px] font-bold text-slate-700">Dinas lain</h2>
      <div className="space-y-2">
        {DINAS.map((d) => (
          <button key={d.id} onClick={() => onPilih(d.id)} className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3 py-2.5 text-left active:scale-[0.99]">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl text-white" style={{ background: OPD[d.id].warna }}>
              <Ikon nama={OPD[d.id].ikon} ukuran={18} />
            </span>
            <span className="flex-1 text-[14px] font-bold text-slate-900">{d.nama}</span>
            <span className="text-[12px] text-slate-500">{d.ket}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function KartuTugas({ k, unit, sekarang, onBuka }: { k: Kejadian; unit: string; sekarang: number; onBuka: () => void }) {
  const info = KELOMPOK[k.kelompok];
  const saya = unitSaya(k, unit)!;
  const baru = !saya.dibaca;
  const sisa = sisaMenitUnit(saya, sekarang);
  return (
    <button onClick={onBuka} className={`w-full rounded-2xl bg-white p-3.5 text-left shadow-sm ring-1 active:scale-[0.99] ${baru ? 'ring-2 ring-red-500' : 'ring-slate-200'}`}>
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-600 text-white">
          <Ikon nama={info.ikon} ukuran={22} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            {baru && <span className="denyut-lembut rounded bg-red-600 px-1.5 text-[11px] font-bold text-white">Baru</span>}
            <span className="truncate text-[15px] font-bold text-slate-900">{info.label}</span>
          </div>
          <div className="truncate text-[13px] text-slate-600">{k.alamat}</div>
          <div className="mt-1 flex items-center gap-1.5">
            <ChipSkala skala={k.skala} />
            <span className="text-[12px] font-semibold text-slate-500">
              {kataStatusUnit(saya)}
              {sisa !== null && sisa > 0 && ` · ±${Math.ceil(sisa)} mnt`}
            </span>
          </div>
        </div>
        <Ikon nama="kanan" ukuran={18} className="mt-3 text-slate-400" />
      </div>
      <div className="mt-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[12px] text-slate-600">Tugas Anda: {saya.tugas}</div>
    </button>
  );
}

function Rincian({ k, unit, sekarang, onKembali }: { k: Kejadian; unit: string; sekarang: number; onKembali: () => void }) {
  const info = KELOMPOK[k.kelompok];
  const u = unitSaya(k, unit)!;
  const opd = OPD[u.opd];
  const lain = k.unit.filter((x) => x.id !== unit);
  const aksi = aksiUnit(u);
  const posko = poskoPerId.get(unit);
  const sisa = sisaMenitUnit(u, sekarang);
  const langkah = langkahUnit(u).slice(1);
  const iLangkah = langkah.indexOf(u.status);

  // membuka tiket = sudah dibaca
  useEffect(() => {
    if (!u.dibaca) useCC112.getState().tandaiDibaca(k.id, unit);
  }, [k.id, unit]); // eslint-disable-line react-hooks/exhaustive-deps

  const garis = u.garis ?? [];
  const tempatAsal = !posko && u.asal ? FASILITAS.find((f) => f.lat === u.asal!.lat && f.lng === u.asal!.lng) : undefined;
  const jenisAsal = tempatAsal && tempatAsal.jenis !== 'posko' && tempatAsal.jenis !== 'pantau' ? tempatAsal.jenis : null;
  const batas: [number, number][] | undefined = garis.length > 1 ? [[k.lokasi.lat, k.lokasi.lng], ...garis] : u.asal ? [[k.lokasi.lat, k.lokasi.lng], [u.asal.lat, u.asal.lng]] : undefined;
  const navigasi = `https://www.google.com/maps/dir/?api=1&destination=${k.lokasi.lat.toFixed(6)},${k.lokasi.lng.toFixed(6)}${u.asal ? `&origin=${u.asal.lat.toFixed(6)},${u.asal.lng.toFixed(6)}` : ''}&travelmode=driving`;

  return (
    <>
      <div className="relative h-[230px] shrink-0">
        <Peta3D
          className="absolute inset-0"
          graf={null}
          jamLalin={0}
          lalin={false}
          tigaD
          kontrol={false}
          posko={posko ? [{ id: posko.id, lat: posko.lat, lng: posko.lng, nama: posko.nama, siap: posko.personel, total: posko.personel, keadaan: 'terpilih', warna: opd.warna }] : []}
          mitra={tempatAsal && jenisAsal ? [{ id: tempatAsal.id, lat: tempatAsal.lat, lng: tempatAsal.lng, jenis: jenisAsal, nama: tempatAsal.nama }] : []}
          titik={{ lat: k.lokasi.lat, lng: k.lokasi.lng, ikon: info.ikon }}
          rute={garis.length > 1 ? [{ id: `hp:${k.id}`, titik: garis, warna: opd.warna, tebal: 5 }] : []}
          kamera={{ kunci: `hp:${k.id}`, batas, pusat: [k.lokasi.lat, k.lokasi.lng], zoom: 15.5, pitch: 45, padding: 50 }}
        />
        <button onClick={onKembali} className="absolute left-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-md">
          <Ikon nama="kiri" ukuran={20} />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-3.5">
        <div className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-600 text-white">
            <Ikon nama={info.ikon} ukuran={18} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[17px] font-extrabold leading-tight text-slate-900">{info.label}</div>
            <div className="text-[12px] text-slate-500">
              Masuk {jamMenit(k.waktu_kirim)} · {k.event_id}
            </div>
          </div>
          <ChipSkala skala={k.skala} besar />
        </div>
        {k.nyawa && (
          <div className="mt-2 flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-2 text-[13px] font-bold text-white">
            <Ikon nama="awas" ukuran={15} /> Nyawa terancam: {k.alasan_skala.slice(0, 2).join(', ')}
          </div>
        )}

        <div className="mt-3 rounded-2xl bg-white p-3.5 ring-1 ring-slate-200">
          <div className="text-[12px] font-semibold text-slate-500">Lokasi</div>
          <div className="text-[15px] font-bold leading-snug text-slate-900">{k.alamat}</div>
          <div className="text-[13px] text-slate-600">
            Kel. {k.lokasi.kelurahan_nama}, Kec. {k.lokasi.kecamatan_nama}
          </div>
          {k.patokan && <div className="mt-1 text-[13px] text-slate-700">Patokan: {k.patokan}</div>}
          <a href={navigasi} target="_blank" rel="noreferrer" className="tbl tbl-biru mt-2.5 w-full">
            <Ikon nama="navigasi" ukuran={16} /> Buka navigasi (Google Maps)
          </a>
        </div>

        {u.jenis === 'LAPANGAN' && u.waktu_status.TIBA && <FormPenanganan k={k} oleh={u.nama} />}

        <div className="mt-2.5 rounded-2xl bg-white p-3.5 ring-1 ring-slate-200">
          <div className="flex items-center justify-between text-[12px] font-semibold text-slate-500">
            Tugas Anda {u.pimpin && <span className="rounded bg-slate-900 px-1.5 text-[11px] leading-[18px] text-white">Memimpin di lapangan</span>}
          </div>
          <div className="text-[15px] font-semibold text-slate-900">{u.tugas}</div>
          {u.jenis === 'LAPANGAN' && u.menit !== undefined && (
            <div className="mt-1.5 text-[13px] text-slate-600">
              Lewat {(u.lewat ?? []).map(singkatJalan).join(' → ') || 'jalan kampung'} ·{' '}
              <span style={{ color: kataLalin(u.porsi_ramai ?? 0).warna }} className="font-semibold">
                {kataLalin(u.porsi_ramai ?? 0).kata}
              </span>{' '}
              · ±{Math.round(u.menit)} menit <LabelData jenis="ASUMSI" />
            </div>
          )}
          {u.peran === 'UTAMA' && k.bawa.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {k.bawa.map((b) => (
                <span key={b} className="rounded-lg bg-slate-100 px-2 py-0.5 text-[12px] text-slate-700">
                  {b}
                </span>
              ))}
            </div>
          )}
        </div>

        {lain.length > 0 && (
          <div className="mt-2.5 rounded-2xl bg-white p-3.5 ring-1 ring-slate-200">
            <div className="text-[12px] font-semibold text-slate-500">Dinas lain di kejadian ini</div>
            <ul className="mt-1.5 space-y-2">
              {lain.map((x) => {
                const m = sisaMenitUnit(x, sekarang);
                return (
                  <li key={x.id} className="flex items-center gap-2.5">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white" style={{ background: OPD[x.opd].warna }}>
                      <Ikon nama={OPD[x.opd].ikon} ukuran={14} />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-slate-900">{x.nama}</span>
                    <span className="shrink-0 text-[12px] text-slate-600">
                      {kataStatusUnit(x)}
                      {m !== null && m > 0 && `, ${Math.ceil(m)} mnt lagi`}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <div className="mt-2.5 rounded-2xl bg-white p-3.5 ring-1 ring-slate-200">
          <div className="text-[12px] font-semibold text-slate-500">Laporan penelepon</div>
          {k.uraian && <p className="mt-0.5 text-[15px] font-semibold leading-snug text-slate-900">{k.uraian}</p>}
          <ul className="mt-1 space-y-0.5 text-[13px] text-slate-700">
            {Object.entries(k.jawaban).map(([q, p]) => {
              const tanya = KELOMPOK[k.kelompok].pertanyaan.find((x) => x.id === q);
              const jawab = tanya?.pilihan.find((x) => x.id === p);
              return tanya && jawab ? (
                <li key={q}>
                  {tanya.judul} <b className="font-semibold">{jawab.label}</b>
                </li>
              ) : null;
            })}
          </ul>
          <div className="mt-1.5 text-[12px] text-slate-500">
            Pelapor: {k.pelapor.nama}
            {k.pelapor.peran && ` (${k.pelapor.peran})`} · {k.pelapor.telepon}
          </div>
          <div className="mt-1 text-[12px] text-slate-500">
            No Laporan 112: {k.id}
            <br />
            Nomor {opd.singkat}: {u.nomor_lokal ?? 'dibuat saat tugas diterima'}
          </div>
        </div>
      </div>

      <div className="shrink-0 border-t border-slate-200 bg-white px-4 py-3">
        <div className="mb-2 flex gap-1">
          {langkah.map((s, i) => (
            <span key={s} className="h-1.5 flex-1 rounded-full transition-colors duration-500" style={{ background: i <= iLangkah ? opd.warna : '#E2E8F0' }} />
          ))}
        </div>
        <div className="mb-2 text-center text-[13px] font-semibold text-slate-600">
          Status Anda: {kataStatusUnit(u)}
          {sisa !== null && (sisa > 0 ? ` · tiba ±${Math.ceil(sisa)} menit lagi` : ' · melewati perkiraan')}
        </div>
        {aksi ? (
          <button className={`tbl tbl-besar w-full text-white ${aksi.warna}`} onClick={() => useCC112.getState().ubahStatusUnit(k.id, u.id, aksi.ke)}>
            {aksi.label}
          </button>
        ) : (
          <div className="text-center text-[14px] font-semibold text-emerald-700">Tugas selesai. Terima kasih.</div>
        )}
      </div>
    </>
  );
}
