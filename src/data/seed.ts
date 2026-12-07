// Data demo berlabel CONTOH. Semua waktu dihitung mundur dari `sekarang` agar SLA terlihat hidup.
// Lokasi diambil dari gazetteer (tidak ada koordinat baru di sini).

import { ASET, GAZETTEER, namaEntri } from '.';
import { PARAMS } from '../config/params';
import { asetTerdekat, jarakM, selH3 } from '../lib/geo';
import { isoWIB, tanggalKunci } from '../lib/waktu';
import type {
  EntriGazetteer, HasilGeocode, Kejadian, KodePD, Langkah, LangkahJejak, Laporan, PadananID, SumberLaporan,
} from '../types';

interface Spot {
  nama: string;
  segmen?: number;
  dekat?: string;
  cadangan: string; // nama kelurahan bila jalan tidak ada di gazetteer pengganti
}

function cariEntri(s: Spot): EntriGazetteer {
  const jalan = GAZETTEER.filter((e) => e.jenis === 'JALAN' && e.nama === s.nama);
  if (jalan.length) {
    if (s.dekat) {
      const acuan = GAZETTEER.find((e) => e.nama === s.dekat);
      if (acuan) return [...jalan].sort((a, b) => jarakM(a, acuan) - jarakM(b, acuan))[0];
    }
    if (s.segmen) {
      const seg = jalan.find((e) => e.segmen?.startsWith(`${s.segmen}/`));
      if (seg) return seg;
    }
    return jalan[0];
  }
  return GAZETTEER.find((e) => e.jenis === 'KELURAHAN' && e.nama === s.cadangan) ?? GAZETTEER[0];
}

function hasilSeed(e: EntriGazetteer): HasilGeocode {
  const keyakinan = PARAMS.BOBOT_JENIS[e.jenis];
  return {
    lat: e.lat,
    lng: e.lng,
    h3_cell: selH3(e.lat, e.lng),
    kelurahan_code: e.kelurahan_code,
    kelurahan_nama: e.kelurahan_nama,
    kecamatan_nama: e.kecamatan_nama,
    cocok_dengan: namaEntri(e),
    jenis_cocok: e.jenis,
    keyakinan,
    pita: keyakinan >= PARAMS.PITA.TINGGI ? 'TINGGI' : keyakinan >= PARAMS.PITA.SEDANG ? 'SEDANG' : 'RENDAH',
    kandidat: [],
    metode: 'SEED',
  };
}

function acak(benih: number) {
  let a = benih;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type LangkahSpek = [Langkah, KodePD, number, string, string?];

interface SpekAktif {
  no: number;
  umur: number;
  spot: Spot;
  sumber: SumberLaporan;
  teks: string;
  tinggi?: number;
  noLaporan: number;
  langkah: LangkahSpek[];
}

/** Lima kejadian aktif sesuai tabel seed di brief. */
const AKTIF: SpekAktif[] = [
  {
    no: 39, umur: 250, noLaporan: 61,
    spot: { nama: 'Jalan Kenjeran', segmen: 2, cadangan: 'Rangkah' },
    sumber: 'CC112', teks: 'Genangan setinggi betis di Jl. Kenjeran depan pertokoan', tinggi: 35,
    langkah: [
      ['BERANGKAT', 'BPBD', 8, 'Unit reaksi cepat BPBD 01', 'AST-BPBD-UNT01'],
      ['TIBA', 'BPBD', 20, 'Unit reaksi cepat BPBD 01', 'AST-BPBD-UNT01'],
      ['SEDOT', 'DPKP', 35, 'Regu 2', 'AST-DPKP-TRK02'],
      ['SURUT', 'DSDABM', 202, 'Petugas rumah pompa'],
    ],
  },
  {
    no: 42, umur: 95, noLaporan: 66,
    spot: { nama: 'Jalan Ngagel', segmen: 2, cadangan: 'Ngagel' },
    sumber: 'CC112', teks: 'Air masuk rumah warga di Jl. Ngagel, sekitar 40 cm', tinggi: 40,
    langkah: [
      ['BERANGKAT', 'BPBD', 6, 'Unit reaksi cepat BPBD 02', 'AST-BPBD-UNT02'],
      ['TIBA', 'BPBD', 19, 'Unit reaksi cepat BPBD 02', 'AST-BPBD-UNT02'],
      ['SEDOT', 'DPKP', 28, 'Regu 3', 'AST-DPKP-TRK01'],
    ],
  },
  {
    no: 45, umur: 24, noLaporan: 71,
    spot: { nama: 'Jalan Mayjen Sungkono', segmen: 2, cadangan: 'Pakis' },
    sumber: 'WARGA_WA', teks: 'Jl Mayjen Sungkono tergenang, lajur kiri tidak bisa dilewati',
    langkah: [['BERANGKAT', 'DPKP', 9, 'Regu 1', 'AST-DPKP-TRK04']],
  },
  {
    no: 47, umur: 25, noLaporan: 70,
    spot: { nama: 'Jalan Kapas Krampung', cadangan: 'Ploso' },
    sumber: 'CC112', teks: 'Banjir di Jl Kapas Krampung, motor banyak yang mogok',
    langkah: [],
  },
  {
    no: 48, umur: 8, noLaporan: 74,
    spot: { nama: 'Jalan Arief Rahman Hakim', segmen: 2, cadangan: 'Keputih' },
    sumber: 'MEDSOS', teks: 'Genangan di Jl Arief Rahman Hakim dekat kampus',
    langkah: [],
  },
];

/** 30 kejadian riwayat 90 hari, terkumpul di 7 sel (bobot = jumlah kejadian). */
const RIWAYAT: [Spot, number][] = [
  [{ nama: 'Jalan Raya Darmo', segmen: 1, cadangan: 'Darmo' }, 7],
  [{ nama: 'Jalan Kertajaya', cadangan: 'Airlangga' }, 6],
  [{ nama: 'Jalan Ahmad Yani', dekat: 'Royal Plaza', cadangan: 'Jagir' }, 5],
  [{ nama: 'Jalan Kenjeran', segmen: 2, cadangan: 'Rangkah' }, 4],
  [{ nama: 'Jalan Kapas Krampung', cadangan: 'Ploso' }, 3],
  [{ nama: 'Jalan Arief Rahman Hakim', segmen: 2, cadangan: 'Keputih' }, 3],
  [{ nama: 'Jalan Mayjen Sungkono', segmen: 2, cadangan: 'Pakis' }, 2],
];

export interface DataSeed {
  laporan: Laporan[];
  kejadian: Kejadian[];
  langkah: LangkahJejak[];
  padanan: PadananID[];
}

const petugasLapor = (pd: KodePD) => (pd === 'CC112' ? 'Operator CC112' : 'Operator Pusdalops');

export function buatSeed(sekarang: number): DataSeed {
  const laporan: Laporan[] = [];
  const kejadian: Kejadian[] = [];
  const langkah: LangkahJejak[] = [];
  let nomor = 0;
  const idLangkah = () => `LJ-SEED-${String(++nomor).padStart(4, '0')}`;

  function tambahKejadian(
    event_id: string,
    lap_id: string,
    e: EntriGazetteer,
    tLapor: number,
    sumber: SumberLaporan,
    teks: string,
    tinggi: number | undefined,
    spek: LangkahSpek[],
  ) {
    const hasil = hasilSeed(e);
    const pdLapor: KodePD = sumber === 'CC112' ? 'CC112' : 'BPBD';
    const lapor: LangkahJejak = {
      id: idLangkah(), event_id, langkah: 'LAPOR', pd: pdLapor, waktu: isoWIB(tLapor),
      petugas: petugasLapor(pdLapor), kanal: 'FORMULIR', label_data: 'CONTOH',
    };
    const rinci: LangkahJejak[] = spek.map(([l, pd, menit, petugas, asset_id]) => ({
      id: idLangkah(), event_id, langkah: l, pd, waktu: isoWIB(tLapor + menit * 60_000), petugas,
      asset_id, kanal: pd === 'DPKP' ? 'WEBHOOK' : 'FORMULIR', label_data: 'CONTOH',
    }));
    const semua = [lapor, ...rinci];
    langkah.push(...semua);
    laporan.push({
      id: lap_id, sumber, teks_alamat: teks, deskripsi: '', tinggi_genangan_cm: tinggi,
      waktu_lapor: isoWIB(tLapor), hasil_geocode: hasil, event_id, label_data: 'CONTOH',
    });
    kejadian.push({
      event_id,
      jenis: (tinggi ?? 0) >= 50 ? 'BANJIR' : 'GENANGAN',
      status: semua.some((s) => s.langkah === 'SELESAI') ? 'SELESAI' : semua.some((s) => s.langkah === 'SURUT') ? 'SURUT' : 'AKTIF',
      h3_cell: hasil.h3_cell, lat: e.lat, lng: e.lng, kelurahan_code: e.kelurahan_code,
      waktu_lapor: isoWIB(tLapor), laporan_ids: [lap_id],
      aset_terdekat: asetTerdekat(e, ASET, ['RUMAH_POMPA'], { radius_m: PARAMS.RADIUS_ASET_M, maks: PARAMS.ASET_TERDEKAT_MAKS }).map(
        (x) => x.aset.asset_id,
      ),
      label_data: 'CONTOH',
    });
  }

  // --- riwayat 90 hari
  const rng = acak(4242);
  const pakai = new Map<string, number>();
  let i = 0;
  for (const [spot, jumlah] of RIWAYAT) {
    const e = cariEntri(spot);
    for (let k = 0; k < jumlah; k++, i++) {
      const hari = 2 + Math.floor(rng() * 87);
      const jam = 13 + Math.floor(rng() * 8);
      const tengahMalamWIB = Math.floor((sekarang + 7 * 3600_000) / 86400_000) * 86400_000 - 7 * 3600_000;
      const tLapor = tengahMalamWIB - hari * 86400_000 + jam * 3600_000 + Math.floor(rng() * 60) * 60_000;
      const tgl = tanggalKunci(tLapor);
      const n = (pakai.get(tgl) ?? Math.floor(rng() * 12)) + 1 + Math.floor(rng() * 3);
      pakai.set(tgl, n);
      const event_id = `SBY-${tgl}-${String(n).padStart(4, '0')}`;
      const lap_id = `LAP-${tgl}-${String(n * 2).padStart(4, '0')}`;
      const berangkat = 4 + Math.floor(rng() * 10);
      const tiba = berangkat + 8 + Math.floor(rng() * 12);
      const surut = 70 + Math.floor(rng() * 160);
      const pdBerangkat: KodePD = rng() < 0.6 ? 'BPBD' : 'DPKP';
      const unit = pdBerangkat === 'BPBD' ? `AST-BPBD-UNT0${1 + (i % 3)}` : `AST-DPKP-TRK0${1 + (i % 4)}`;
      const spek: LangkahSpek[] = [
        ['BERANGKAT', pdBerangkat, berangkat, pdBerangkat === 'BPBD' ? 'Unit reaksi cepat' : 'Regu sedot', unit],
        ['TIBA', pdBerangkat, tiba, pdBerangkat === 'BPBD' ? 'Unit reaksi cepat' : 'Regu sedot', unit],
      ];
      if (rng() < 0.7) spek.push(['SEDOT', 'DPKP', tiba + 5 + Math.floor(rng() * 15), 'Regu sedot', `AST-DPKP-TRK0${1 + (i % 4)}`]);
      spek.push(['SURUT', 'DSDABM', surut, 'Petugas rumah pompa']);
      if (rng() < 0.2) spek.push(['BANTUAN', 'DINSOS', 60 + Math.floor(rng() * 90), 'Tim Dinsos']);
      spek.push(['SELESAI', 'BPBD', surut + 15 + Math.floor(rng() * 40), 'Operator Pusdalops']);
      tambahKejadian(event_id, lap_id, e, tLapor, rng() < 0.6 ? 'CC112' : 'WARGA_WA', `Genangan di ${namaEntri(e)}`, undefined, spek);
    }
  }

  // --- lima kejadian aktif hari ini
  for (const a of AKTIF) {
    const tLapor = sekarang - a.umur * 60_000;
    const tgl = tanggalKunci(tLapor);
    tambahKejadian(
      `SBY-${tgl}-${String(a.no).padStart(4, '0')}`,
      `LAP-${tgl}-${String(a.noLaporan).padStart(4, '0')}`,
      cariEntri(a.spot),
      tLapor,
      a.sumber,
      a.teks,
      a.tinggi,
      a.langkah,
    );
  }

  // --- padanan ID: DPKP dan DSDABM sudah dipetakan, Dinsos belum (brief)
  const id = (no: number) => kejadian.find((k) => k.event_id.endsWith(`-${String(no).padStart(4, '0')}`))?.event_id ?? '';
  const tKejadian = (no: number) => Date.parse(kejadian.find((k) => k.event_id === id(no))?.waktu_lapor ?? isoWIB(sekarang));
  const rpDarmoKali = ASET.find((a) => a.nama === 'Rumah Pompa Darmo Kali') ?? ASET.find((a) => a.jenis === 'RUMAH_POMPA');
  const padanan: PadananID[] = [
    { id: 'PD-SEED-01', pd: 'DPKP', id_internal: 'DPKP-SDT-2026-1176', jenis_kunci: 'EVENT', kunci_bersama: id(39), dipetakan_oleh: 'Admin DPKP', waktu: isoWIB(tKejadian(39) + 40 * 60_000), metode: 'MANUAL' },
    { id: 'PD-SEED-02', pd: 'DSDABM', id_internal: 'DSDABM-OPS-2026-0412', jenis_kunci: 'EVENT', kunci_bersama: id(39), dipetakan_oleh: 'Admin DSDABM', waktu: isoWIB(tKejadian(39) + 205 * 60_000), metode: 'MANUAL' },
    { id: 'PD-SEED-03', pd: 'DPKP', id_internal: 'DPKP-SDT-2026-1182', jenis_kunci: 'EVENT', kunci_bersama: id(42), dipetakan_oleh: 'Admin DPKP', waktu: isoWIB(tKejadian(42) + 30 * 60_000), metode: 'OTOMATIS' },
    ...(rpDarmoKali
      ? [{ id: 'PD-SEED-04', pd: 'DSDABM' as KodePD, id_internal: 'RP-DK-01', jenis_kunci: 'ASET' as const, kunci_bersama: rpDarmoKali.asset_id, dipetakan_oleh: 'Admin DSDABM', waktu: isoWIB(sekarang - 3 * 86400_000), metode: 'MANUAL' as const }]
      : []),
  ];

  return { laporan, kejadian, langkah, padanan };
}
