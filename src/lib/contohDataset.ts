// Dataset SINTETIS berlabel CONTOH untuk menguji aturan Gerbang Mutu sebelum CSV asli BPBD tersedia.
// Strukturnya meniru format Satu Data (bulan × jenis kejadian), tetapi angkanya karangan dan
// sengaja dibuat berbeda dari dataset BPBD 2026 agar tidak tertukar saat demo.

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

function acak(benih: number) {
  let a = benih;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const KATEGORI_CONTOH: [string, number][] = [
  ['Genangan', 14],
  ['Kebakaran Rumah', 22],
  ['Kebakaran Lahan', 9],
  ['Pohon Tumbang', 11],
  ['Angin Kencang', 6],
  ['Bangunan Roboh', 4],
  ['Orang Tenggelam', 3],
  ['Darurat Medis', 40],
  ['Evakuasi Hewan', 8],
  ['Tanah Longsor', 2],
];

export interface ContohSintetis {
  nama: string;
  csv: string;
  /** Cacat yang sengaja disisipkan, untuk uji otomatis. */
  sisipan: {
    bulan_nol: string;
    baris_nol: number;
    baris_kode_salah: number;
    baris_spasi: number;
    baris_taksonomi_baru: number;
    baris_negatif: number;
    baris_duplikat: number;
    total_baris: number;
    total_sel_grid: number;
    sel_kosong_grid: number;
  };
}

/** 9 bulan terakhir sebelum bulan unggah (WIB), 10 jenis kejadian, dengan cacat sisipan. */
export function buatContohSintetis(tanggalUnggah: number): ContohSintetis {
  const rng = acak(20261208);
  const wib = new Date(tanggalUnggah + 7 * 3600_000);
  const periode: { th: number; bl: number }[] = [];
  for (let i = 9; i >= 1; i--) {
    const d = new Date(Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth() - i, 1));
    periode.push({ th: d.getUTCFullYear(), bl: d.getUTCMonth() + 1 });
  }
  const header = 'kode_provinsi,nama_provinsi,kode_kabupaten_kota,nama_kabupaten_kota,bulan,tahun,jenis_kejadian,jumlah_kejadian,satuan';
  const baris: string[][] = [];
  const terakhir = periode.length - 1;
  let kosongGrid = 0;
  periode.forEach((p, i) => {
    for (const [jenis, dasar] of KATEGORI_CONTOH) {
      if (jenis === 'Tanah Longsor' && i !== 1 && i !== 4) {
        kosongGrid++;
        continue;
      }
      if (jenis === 'Evakuasi Hewan' && (i === 2 || i === 3)) {
        kosongGrid++;
        continue;
      }
      let label = jenis;
      if (jenis === 'Angin Kencang' && i >= terakhir - 2) label = 'Angin Puting Beliung';
      if (jenis === 'Genangan' && (i === 5 || i === 6)) label = 'Genangan ';
      if (jenis === 'Kebakaran Rumah' && i === 3) label = 'Kebakaran  Rumah';
      let nilai = Math.max(1, Math.round(dasar * (0.6 + rng() * 0.8)));
      if (i === terakhir) nilai = 0;
      if (jenis === 'Orang Tenggelam' && i === 2) nilai = -1;
      const kodeProv = jenis === 'Genangan' && i === 1 ? '28' : '35';
      baris.push([kodeProv, 'JAWA TIMUR', '3578', 'KOTA SURABAYA', BULAN[p.bl - 1], String(p.th), label, String(nilai), 'Kejadian']);
    }
  });
  // satu baris duplikat persis
  const idxDup = baris.findIndex((b) => b[6] === 'Darurat Medis');
  baris.splice(idxDup + 1, 0, [...baris[idxDup]]);

  const kategoriGrid = KATEGORI_CONTOH.length + 1; // + "Angin Puting Beliung"
  // "Angin Kencang" kosong 3 bulan terakhir, "Angin Puting Beliung" kosong 6 bulan pertama
  kosongGrid += 3 + (periode.length - 3);

  const csv = [header, ...baris.map((b) => b.map((v) => (/[",]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(','))].join('\n');
  const jumlahDiBulanTerakhir = baris.filter((b) => b[4] === BULAN[periode[terakhir].bl - 1] && b[5] === String(periode[terakhir].th)).length;
  return {
    nama: 'Contoh sintetis: kejadian per jenis (BUKAN data BPBD)',
    csv,
    sisipan: {
      bulan_nol: `${BULAN[periode[terakhir].bl - 1]} ${periode[terakhir].th}`,
      baris_nol: jumlahDiBulanTerakhir,
      baris_kode_salah: 1,
      baris_spasi: 3,
      baris_taksonomi_baru: 3,
      baris_negatif: 1,
      baris_duplikat: 1,
      total_baris: baris.length,
      total_sel_grid: periode.length * kategoriGrid,
      sel_kosong_grid: kosongGrid,
    },
  };
}
