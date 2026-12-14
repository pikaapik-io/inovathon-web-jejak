// Kejadian contoh saat demo pertama dibuka, agar layar, aktivitas, dan HP petugas langsung terisi.
// Termasuk satu kebakaran yang ditangani beberapa OPD sekaligus. Semua = DATA CONTOH.

import type { Skala } from '../config/kebutuhan';
import { GAZETTEER } from '../data';
import { hitungSibuk, useCC112 } from '../store/useCC112';
import { eventIdTerpakai } from './arsip';
import { buatEventId, buatKejadian } from './kirim';
import { acakBerbenih, buatPanggilanContoh, lokasiDariTitik, samarkanNomor, type PanggilanContoh } from './panggilan';
import { hitungRekomendasi } from './rekomendasi';
import type { Graf } from './rute';
import { nomorLaporan, uraianOtomatis } from './tiket112';
import { nilaiTriase, type KelompokJenis } from './triase';
import { langkahUnit, susunUnit, type KodeOPD, type StatusUnit } from './unit';

interface Rencana {
  kelompok: KelompokJenis;
  target: Skala;
  menitLalu: number;
  /** status tiap OPD sekarang; `lain` untuk OPD yang tidak disebut */
  status: Partial<Record<KodeOPD, StatusUnit>> & { lain: StatusUnit };
}

// urut dari yang paling lama
const RENCANA: Rencana[] = [
  { kelompok: 'KECELAKAAN', target: 'SEDANG', menitLalu: 64, status: { lain: 'SELESAI' } },
  { kelompok: 'POHON_TUMBANG', target: 'SEDANG', menitLalu: 27, status: { BPBD: 'BERANGKAT', lain: 'DITERIMA' } },
  { kelompok: 'KEBAKARAN', target: 'SEDANG', menitLalu: 13, status: { DPKP: 'TIBA', BPBD: 'BERANGKAT', lain: 'DITERIMA' } },
  { kelompok: 'DARURAT_MEDIS', target: 'SEDANG', menitLalu: 4, status: { BPBD: 'BERANGKAT', lain: 'DITERIMA' } },
  { kelompok: 'BANJIR', target: 'RINGAN', menitLalu: 1, status: { lain: 'DIKIRIM' } },
];

/** Data contoh yang sudah basi (mis. demo dibuka lagi besoknya) diganti baru; tiket buatan pengguna tidak disentuh. */
export function contohSudahBasi(sekarang: number): boolean {
  const { kejadian } = useCC112.getState();
  return kejadian.length > 0 && kejadian.every((k) => k.sumber === 'CONTOH_AWAL' && sekarang - k.waktu_kirim > 90 * 60_000);
}

export function isiContohAwal(g: Graf) {
  const acak = acakBerbenih(Math.floor(Date.now() / 60000) % 100000);
  const kini = Date.now();
  const dipakai: [number, number][] = [];
  for (const r of RENCANA) {
    // lokasi contoh dibuat berjauhan (> 2,5 km) agar tersebar di peta
    let p: PanggilanContoh | null = null;
    for (let coba = 0; coba < 20; coba++) {
      const c = buatPanggilanContoh(GAZETTEER, acak, { kelompok: r.kelompok, target: r.target });
      if (c && dipakai.every(([la, ln]) => Math.hypot(la - c.lat, (ln - c.lng) * 0.99) > 0.023)) {
        p = c;
        break;
      }
    }
    if (!p) continue;
    const lokasi = lokasiDariTitik(p.lat, p.lng, p.tempat.nama);
    if (!lokasi) continue;
    dipakai.push([p.lat, p.lng]);
    const triase = nilaiTriase(p.kelompok, p.jawaban, lokasi.kelurahan_code);
    const ada = useCC112.getState().kejadian;
    const h = hitungRekomendasi(g, {
      jenis: triase.jenis,
      skala: triase.skala,
      lat: lokasi.lat,
      lng: lokasi.lng,
      kelurahan_code: lokasi.kelurahan_code,
      waktu: kini - r.menitLalu * 60_000,
      sibuk: hitungSibuk(ada),
    });
    const o = h.opsi.find((x) => x.disarankan) ?? h.opsi[0];
    if (!o) continue;
    const unit = susunUnit(h, o, triase, triase.skala).filter((u) => u.bawaan || (r.kelompok === 'KEBAKARAN' && u.opd === 'DINKES'));
    // cukup lama agar unit yang "sudah tiba" memang sempat menempuh rutenya
    const tempuh = Math.max(0, ...unit.filter((u) => ['TIBA', 'SELESAI'].includes(r.status[u.opd] ?? r.status.lain)).map((u) => u.menit ?? 0));
    const t0 = kini - Math.max(r.menitLalu, tempuh && tempuh + 3) * 60_000;
    const k = buatKejadian({
      id: nomorLaporan(t0, ada.map((x) => x.id)),
      event_id: buatEventId(t0, eventIdTerpakai()),
      waktu_masuk: t0 - 70_000,
      waktu_kirim: t0,
      pelapor: { nama: `${p.sapaan} ${p.nama}`, telepon: samarkanNomor(p.telepon) },
      call_taker: 'Operator Contoh_BPBD',
      uraian: uraianOtomatis(triase, p.ucapan.kejadian),
      alamat: p.ucapan.lokasi.replace(/^Di /, '').replace(/\.$/, ''),
      patokan: '',
      lokasi,
      triase,
      jawaban: p.jawaban,
      skala: triase.skala,
      alasan_ubah: '',
      hasil: h,
      opsi: o,
      alasan_pilih: '',
      unit,
      ucapan: p.ucapan.kejadian,
      sumber: 'CONTOH_AWAL',
    });
    const st = useCC112.getState();
    st.tambahKejadian(k);
    st.catatPanggilan({ waktu: t0 - 70_000, durasi_detik: 70, hasil: 'DIKIRIM', kejadian_id: k.id });
    unit.forEach((u, i) => {
      const tuju = r.status[u.opd] ?? r.status.lain;
      const langkah = langkahUnit(u);
      const jeda: Record<StatusUnit, number> = {
        DIKIRIM: 0,
        DITERIMA: 35_000 + i * 12_000,
        BERANGKAT: 95_000 + i * 15_000,
        TIBA: 95_000 + i * 15_000 + (u.menit ?? 0) * 60_000,
        SELESAI: (r.menitLalu - 12 + i) * 60_000,
      };
      for (const s of langkah.slice(1, langkah.indexOf(tuju) + 1)) useCC112.getState().ubahStatusUnit(k.id, u.id, s, Math.min(kini - 5000, t0 + jeda[s]));
    });
  }
}
