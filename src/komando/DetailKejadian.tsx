// Laci kanan: tiket kejadian + rekomendasi pengerahan (siapa, lewat mana, berapa lama, bawa apa).

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { infoJenis } from '../config/jenis';
import { NAMA_PD } from '../config/params';
import type { RingkasKejadian } from '../hooks/useData';
import { formatJarak, jarakM } from '../lib/geo';
import { formatUmur, jamWIB } from '../lib/waktu';
import { useJejak, useToast } from '../store/useJejak';
import { INFO_UNIT, KERAWANAN, RUMAH_POMPA, UNIT, WARNA_PD, indeksRisiko, kelPerKode, sarprasDisarankan } from './data';
import { LABEL_HUJAN, hujanKedepan, type DataCuaca } from './cuaca';
import { rekomendasikan, type HasilPeran, type Kandidat } from './rekomendasi';
import { NAMA_SUMBER, formatDurasi } from './rute';
import { LABEL_STATUS, sisaETA, tugasAktif, useKomando } from './useKomando';
import type { GarisRute } from './PetaKomando';
import { Chip, Kaca, Label, Titik, Tombol } from './ui';

const WARNA_SLA = { MERAH: '#f43f5e', KUNING: '#f59e0b', NORMAL: '#38bdf8', BELUM_MULAI: '#94a3b8' } as const;

export default function DetailKejadian({
  r,
  sekarang,
  cuaca,
  semuaAktif,
  onTutup,
  onUsulan,
  onTerbang,
}: {
  r: RingkasKejadian;
  sekarang: number;
  cuaca: DataCuaca | null;
  semuaAktif: RingkasKejadian[];
  onTutup: () => void;
  onUsulan: (g: GarisRute[]) => void;
  onTerbang: (lat: number, lng: number, zoom?: number) => void;
}) {
  const k = r.k;
  const info = infoJenis(k.jenis);
  const laporan = useJejak((s) => s.laporan).filter((l) => l.event_id === k.event_id);
  const tinggi = Math.max(0, ...laporan.map((l) => l.tinggi_genangan_cm ?? 0));
  const { tugas, perawatan, percepat, kerahkan, tandaiTiba, selesaikan } = useKomando();
  const tampilkan = useToast((s) => s.tampilkan);
  const [hasil, setHasil] = useState<HasilPeran[] | null>(null);
  const [memuat, setMemuat] = useState(false);
  const [sorot, setSorot] = useState<string | null>(null);
  const [ulang, setUlang] = useState(0);

  const diKejadian = useMemo(
    () => UNIT.map((u) => ({ u, t: tugasAktif(u.id, tugas) })).filter((x) => x.t?.event_id === k.event_id),
    [tugas, k.event_id],
  );
  const kunciTugas = tugas.filter((t) => t.status !== 'SELESAI').map((t) => `${t.unit_id}:${t.status}`).join();

  // genangan aktif lain yang perlu dihindari rute
  const hindari = useMemo(
    () =>
      semuaAktif
        .filter((x) => x.k.event_id !== k.event_id && (x.k.jenis === 'GENANGAN' || x.k.jenis === 'BANJIR') && jarakM(x.k, k) < 6000)
        .map((x) => ({ lat: x.k.lat, lng: x.k.lng })),
    [semuaAktif.length, k.event_id], // eslint-disable-line react-hooks/exhaustive-deps
  );

  useEffect(() => {
    if (k.status === 'SELESAI') return;
    const ac = new AbortController();
    setMemuat(true);
    rekomendasikan({ lat: k.lat, lng: k.lng, jenis: k.jenis, event_id: k.event_id }, tinggi, { tugas, perawatan, sekarang: Date.now(), percepat }, hindari, ac.signal)
      .then((h) => setHasil(h))
      .catch(() => undefined)
      .finally(() => setMemuat(false));
    return () => ac.abort();
  }, [k.event_id, kunciTugas, ulang]); // eslint-disable-line react-hooks/exhaustive-deps

  // tampilkan rute usulan di peta
  useEffect(() => {
    if (!hasil) return onUsulan([]);
    const g: GarisRute[] = hasil.flatMap((h) =>
      [...h.terpilih, ...(sorot ? h.alternatif.filter((a) => a.unit.id === sorot) : [])].map((c) => ({
        id: `usulan-${c.unit.id}`,
        garis: c.rute.garis,
        warna: sorot && sorot !== c.unit.id ? '#475569' : INFO_UNIT[c.unit.jenis].warna,
        usulan: true,
      })),
    );
    onUsulan(g);
  }, [hasil, sorot]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => onUsulan([]), []); // eslint-disable-line react-hooks/exhaustive-deps

  const semuaTerpilih = hasil?.flatMap((h) => h.terpilih.map((c) => ({ c, h }))) ?? [];

  function kirim(c: Kandidat, peran: string) {
    kerahkan(c.unit, { lat: k.lat, lng: k.lng, nama: k.event_id }, c.rute, { event_id: k.event_id, peran });
    tampilkan(`${c.unit.nama} dikerahkan, tiba ±${formatDurasi(c.rute.detik)}`);
  }
  function kirimSemua(hanyaWajib: boolean) {
    const daftar = semuaTerpilih.filter((x) => !hanyaWajib || x.h.peran.wajib);
    daftar.forEach(({ c, h }) => kerahkan(c.unit, { lat: k.lat, lng: k.lng, nama: k.event_id }, c.rute, { event_id: k.event_id, peran: h.peran.kode }));
    tampilkan(`${daftar.length} unit dikerahkan ke ${k.event_id}`);
  }

  const kel = kelPerKode.get(k.kelurahan_code);
  const hujan = kel ? hujanKedepan(cuaca, kel.kecamatan_kode, sekarang) : null;
  const pompaDekat = useMemo(() => RUMAH_POMPA.map((p) => ({ p, d: jarakM(p, k) })).sort((a, b) => a.d - b.d).slice(0, 3), [k.event_id]); // eslint-disable-line react-hooks/exhaustive-deps
  const sarpras = sarprasDisarankan(k.jenis).filter((s) => s.total > 0);
  const umurMs = sekarang - new Date(k.waktu_lapor).getTime();
  const warnaSLA = WARNA_SLA[r.ringkas.status];
  const lap = laporan[0];

  const pesan = useMemo(() => {
    const baris = [
      `*[TIKET 112] ${k.event_id}*`,
      `Jenis   : ${info.label}${tinggi ? ` (±${tinggi} cm)` : ''}`,
      `Lokasi  : ${lap?.teks_alamat ?? r.kelurahan}, Kel. ${r.kelurahan}, Kec. ${r.kecamatan}`,
      `Titik   : https://maps.google.com/?q=${k.lat.toFixed(6)},${k.lng.toFixed(6)}`,
      `Lapor   : ${jamWIB(k.waktu_lapor)} WIB · ${laporan.length} laporan`,
      '',
      '*Instruksi pengerahan:*',
      ...[...diKejadian.map(({ u, t }) => `- ${u.nama} (${NAMA_PD[u.pd]}): ${LABEL_STATUS[t!.status === 'MENUJU' ? 'MENUJU' : t!.status === 'DI_LOKASI' ? 'DI_LOKASI' : 'KEMBALI'].teks.toLowerCase()}`),
        ...semuaTerpilih.map(
          ({ c, h }) =>
            `- ${c.unit.nama} (${NAMA_PD[c.unit.pd]}) → ${h.peran.label}. ETA ${formatDurasi(c.rute.detik)}, ${formatJarak(c.rute.meter)}. Rute: https://www.google.com/maps/dir/?api=1&origin=${c.dari.lat.toFixed(5)},${c.dari.lng.toFixed(5)}&destination=${k.lat.toFixed(5)},${k.lng.toFixed(5)}&travelmode=driving`,
        )],
      ...(sarpras.length ? ['', `*Bawa:* ${sarpras.map((s) => s.kata).join(', ')}`] : []),
      '',
      'Laporkan BERANGKAT / TIBA / SELESAI ke CC112.',
    ];
    return baris.join('\n');
  }, [hasil, diKejadian.length]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Kaca className="anim-laci flex h-full w-[440px] flex-col overflow-hidden">
      {/* --------------------------------------------- kepala tiket */}
      <div className="border-b border-white/10 p-4" style={{ background: `linear-gradient(135deg, ${warnaSLA}22, transparent 60%)` }}>
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <Chip warna={warnaSLA}>
                <Titik warna={warnaSLA} denyut={r.ringkas.status === 'MERAH'} />
                {r.ringkas.status === 'MERAH' ? 'Lewat SLA' : r.ringkas.status === 'KUNING' ? 'Mendekati SLA' : k.status === 'SELESAI' ? 'Selesai' : 'Dalam SLA'}
              </Chip>
              <Chip warna="#e2e8f0">{info.label}</Chip>
              {tinggi > 0 && <Chip warna="#38bdf8">±{tinggi} cm</Chip>}
              <Label label={k.label_data} />
            </div>
            <div className="mt-1.5 judul-tiket tabular text-[22px] font-semibold text-white">{k.event_id}</div>
            <div className="text-[13px] text-slate-300">
              {lap?.teks_alamat ? `${lap.teks_alamat}, ` : ''}Kel. {r.kelurahan}, Kec. {r.kecamatan}
            </div>
            <div className="mt-1 text-[12px] text-slate-400">
              Dilaporkan {jamWIB(k.waktu_lapor)} WIB ({formatUmur(umurMs)} lalu), {laporan.length} laporan masuk
              {r.ringkas.kritis ? `. Tahap kritis: ${r.ringkas.kritis.label.toLowerCase()}` : ''}
            </div>
          </div>
          <button onClick={onTutup} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white" title="Tutup detail" aria-label="Tutup detail">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <Tombol jenis="biasa" onClick={() => onTerbang(k.lat, k.lng, 16)}>
            Pusatkan peta
          </Tombol>
          <Tombol
            jenis="biasa"
            onClick={() => {
              void navigator.clipboard?.writeText(pesan);
              tampilkan('Pesan instruksi disalin. Tempel ke grup WA / bacakan lewat HT.');
            }}
          >
            Salin pesan WA/HT
          </Tombol>
          <Link to={`/jejak/${k.event_id}`} className="inline-flex items-center rounded-lg px-3 py-1.5 text-[13px] font-semibold text-slate-300 hover:bg-white/10">
            Buka Buku Jejak
          </Link>
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        {lap?.deskripsi && <p className="rounded-lg bg-white/5 px-3 py-2 text-[13px] italic leading-snug text-slate-300">“{lap.deskripsi}”</p>}

        {/* --------------------------------------------- unit di lapangan */}
        {diKejadian.length > 0 && (
          <section>
            <h3 className="mb-2 text-slate-100">Unit untuk kejadian ini ({diKejadian.length})</h3>
            <div className="space-y-1.5">
              {diKejadian.map(({ u, t }) => {
                const s = LABEL_STATUS[t!.status === 'MENUJU' ? 'MENUJU' : t!.status === 'DI_LOKASI' ? 'DI_LOKASI' : 'KEMBALI'];
                const sisa = sisaETA(t!, sekarang, percepat);
                return (
                  <div key={u.id} className="flex items-center gap-2 rounded-xl bg-white/5 px-3 py-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[12px] font-black text-slate-950" style={{ background: INFO_UNIT[u.jenis].warna }}>
                      {INFO_UNIT[u.jenis].ikon}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-semibold text-white">{u.nama}</div>
                      <div className="text-[12px]" style={{ color: s.warna }}>
                        {s.teks}
                        {t!.status === 'MENUJU' ? `, tiba ±${formatDurasi(sisa)}` : ''}
                        {t!.status === 'DI_LOKASI' && t!.tiba ? ` sejak ${jamWIB(t!.tiba)}` : ''}
                      </div>
                    </div>
                    {t!.status === 'MENUJU' && (
                      <Tombol jenis="hantu" onClick={() => tandaiTiba(t!.id)} title="Tandai tiba (laporan HT)">
                        Tiba
                      </Tombol>
                    )}
                    {t!.status === 'DI_LOKASI' && (
                      <Tombol jenis="hantu" onClick={() => selesaikan(t!.id)} title="Unit selesai, kembali ke markas">
                        Selesai
                      </Tombol>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* --------------------------------------------- rekomendasi */}
        {k.status !== 'SELESAI' && (
          <section>
            <div className="mb-2 flex items-center gap-2">
              <h3 className="flex-1 text-cyan-300">Rekomendasi pengerahan</h3>
              <button onClick={() => setUlang((x) => x + 1)} className="text-[12px] font-semibold text-slate-400 hover:text-white">
                {memuat ? 'menghitung…' : 'hitung ulang'}
              </button>
            </div>
            {!hasil && <div className="h-24 animate-pulse rounded-xl bg-white/5" />}
            {hasil && (
              <div className="space-y-2.5">
                {hasil.map((h) => (
                  <div key={h.peran.kode} className="rounded-xl border border-white/10 bg-white/[.03] p-2.5">
                    <div className="mb-1.5 flex items-center gap-1.5">
                      <span className="text-[13px] font-semibold text-white">{h.peran.label}</span>
                      {h.peran.wajib ? <Chip warna="#f43f5e">wajib</Chip> : <Chip warna="#94a3b8">opsional</Chip>}
                      {h.peran.jumlah > 1 && <Chip warna="#e2e8f0">{h.peran.jumlah} unit</Chip>}
                      <span className="ml-auto text-[12px] text-slate-500">{h.sibuk > 0 ? `${h.sibuk} sejenis sibuk` : ''}</span>
                    </div>
                    <p className="mb-2 text-[12px] leading-snug text-slate-400">{h.peran.alasan}</p>
                    {h.sudah.map(({ unit }) => (
                      <div key={unit.id} className="mb-1 flex items-center gap-2 rounded-lg bg-emerald-400/10 px-2 py-1.5 text-[12px] text-emerald-300">
                        ✓ {unit.nama} sudah dikerahkan
                      </div>
                    ))}
                    {h.terpilih.map((c) => (
                      <KartuKandidat key={c.unit.id} c={c} utama onKirim={() => kirim(c, h.peran.kode)} onSorot={setSorot} />
                    ))}
                    {h.terpilih.length === 0 && h.sudah.length < h.peran.jumlah && (
                      <div className="rounded-lg bg-rose-500/10 px-2 py-1.5 text-[12px] text-rose-300">Tidak ada unit siap. Minta bantuan PD lain / tunggu unit kembali.</div>
                    )}
                    {h.alternatif.length > 0 && (
                      <details className="mt-1">
                        <summary className="cursor-pointer text-[12px] font-semibold text-slate-500 hover:text-slate-300">{h.alternatif.length} alternatif</summary>
                        <div className="mt-1 space-y-1">
                          {h.alternatif.map((c) => (
                            <KartuKandidat key={c.unit.id} c={c} onKirim={() => kirim(c, h.peran.kode)} onSorot={setSorot} />
                          ))}
                        </div>
                      </details>
                    )}
                  </div>
                ))}
                {semuaTerpilih.length > 0 && (
                  <div className="flex gap-2">
                    <Tombol jenis="utama" className="flex-1 py-2" onClick={() => kirimSemua(false)}>
                      Kerahkan semua ({semuaTerpilih.length} unit)
                    </Tombol>
                    {semuaTerpilih.some((x) => !x.h.peran.wajib) && (
                      <Tombol jenis="biasa" onClick={() => kirimSemua(true)}>
                        Wajib saja
                      </Tombol>
                    )}
                  </div>
                )}
                <p className="text-[12px] leading-snug text-slate-500">
                  Waktu tempuh: {NAMA_SUMBER[semuaTerpilih[0]?.c.rute.sumber ?? 'PERKIRAAN']}. Kendaraan darurat dihitung hanya terkena sebagian macet (ASUMSI). Rute
                  menghindari genangan aktif lain di sekitar.
                </p>
              </div>
            )}
          </section>
        )}

        {/* --------------------------------------------- sarpras */}
        {sarpras.length > 0 && (
          <section>
            <h3 className="mb-2 flex items-center gap-2 text-slate-100">
              Sarpras disarankan dibawa <Label label="AKTUAL" />
            </h3>
            <div className="grid grid-cols-2 gap-1.5">
              {sarpras.map((s) => (
                <div key={s.kata} className="rounded-lg bg-white/5 px-2.5 py-1.5" title={s.alat.map((a) => `${a.nama} ${a.merk}: ${a.jumlah} ${a.satuan}, ${a.kondisi}`).join('\n')}>
                  <div className="truncate text-[12px] font-semibold text-slate-100">{s.kata}</div>
                  <div className="text-[12px] text-slate-400">stok BPBD: {s.total} {s.alat[0]?.satuan.toLowerCase()}</div>
                </div>
              ))}
            </div>
            <p className="mt-1 text-[12px] text-slate-500">Stok dari Daftar Peralatan Darlog BPBD. Lokasi simpan per posko belum ada di data.</p>
          </section>
        )}

        {/* --------------------------------------------- kondisi sekitar */}
        <section className="grid grid-cols-2 gap-2 text-[12px]">
          <div className="rounded-xl bg-white/5 p-2.5">
            <div className="text-[13px] font-semibold text-slate-200">Cuaca 6 jam</div>
            <div className="mt-0.5 font-semibold text-slate-100">{hujan ? LABEL_HUJAN[hujan.level] : '—'}</div>
            <div className="text-[12px] text-slate-400">{hujan?.mulai ? `mulai ±${jamWIB(hujan.mulai)} WIB` : 'Kec. ' + r.kecamatan}</div>
          </div>
          <div className="rounded-xl bg-white/5 p-2.5">
            <div className="text-[13px] font-semibold text-slate-200">Kerawanan genangan</div>
            <div className="mt-0.5 font-semibold text-slate-100">{Math.round((KERAWANAN.get(k.kelurahan_code) ?? 0) * 100)}/100</div>
            <div className="text-[12px] text-slate-400">indeks risiko banjir {indeksRisiko('banjir', k.kelurahan_code).toFixed(2)}</div>
          </div>
          <div className="col-span-2 rounded-xl bg-white/5 p-2.5">
            <div className="text-[13px] font-semibold text-slate-200">Rumah pompa terdekat</div>
            {pompaDekat.map(({ p, d }) => (
              <button key={p.id} onClick={() => onTerbang(p.lat, p.lng, 17)} className="flex w-full justify-between py-0.5 text-left hover:text-cyan-300">
                <span className="truncate text-slate-200">{p.nama}</span>
                <span className="tabular shrink-0 text-slate-400">{formatJarak(d)}</span>
              </button>
            ))}
          </div>
        </section>
      </div>
    </Kaca>
  );
}

function KartuKandidat({ c, utama, onKirim, onSorot }: { c: Kandidat; utama?: boolean; onKirim: () => void; onSorot: (id: string | null) => void }) {
  const info = INFO_UNIT[c.unit.jenis];
  return (
    <div
      onMouseEnter={() => onSorot(c.unit.id)}
      onMouseLeave={() => onSorot(null)}
      className={`flex items-center gap-2.5 rounded-lg px-2 py-1.5 transition ${utama ? 'bg-white/[.06] ring-1 ring-white/10' : 'hover:bg-white/5'}`}
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[13px] font-black text-slate-950" style={{ background: info.warna }}>
        {info.ikon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-[13px] font-semibold text-white">{c.unit.nama}</span>
          <span className="shrink-0 text-[12px] font-bold" style={{ color: WARNA_PD[c.unit.pd] }}>
            {NAMA_PD[c.unit.pd]}
          </span>
        </div>
        <div className="truncate text-[12px] text-slate-400">
          {formatJarak(c.rute.meter)}, {c.unit.personel} orang, {c.unit.kapasitas}
        </div>
        {c.alasan.length > 0 && <div className="truncate text-[12px] text-amber-300/90">{c.alasan.join('; ')}</div>}
      </div>
      <div className="shrink-0 text-right">
        <div className="tabular text-[15px] font-bold leading-none text-white">{Math.max(1, Math.round(c.rute.detik / 60))}</div>
        <div className="text-[12px] text-slate-500">menit</div>
      </div>
      <Tombol jenis={utama ? 'utama' : 'biasa'} className="!px-2.5" onClick={onKirim}>
        Kirim
      </Tombol>
    </div>
  );
}

