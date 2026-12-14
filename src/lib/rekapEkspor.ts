// Ekspor rekap bulanan: Excel (.xlsx) dan laporan siap cetak / simpan PDF.

import { CC112 } from '../data/bpbd';
import { KATA_STATUS } from '../store/useCC112';
import { KATA_SUMBER, namaBulan, type BarisArsip, type Ringkasan } from './arsip';
import { KELOMPOK } from './triase';
import { buatXlsx, unduhBerkas, type Sel } from './xlsx';

const OFFSET_WIB = 7 * 3600_000;
const p2 = (n: number) => String(n).padStart(2, '0');
export const waktuWIB = (t?: number) => {
  if (t === undefined) return '';
  const d = new Date(t + OFFSET_WIB);
  return `${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`;
};
const koma = (x: number | null, d = 1) => (x === null ? '–' : x.toFixed(d).replace('.', ','));
const persen = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

export function unduhExcel(bulan: string, baris: BarisArsip[], r: Ringkasan) {
  const std = CC112.standar_respons_menit;
  const ringkasan: Sel[][] = [
    [`Rekap Command Center 112 Surabaya, ${namaBulan(bulan)}`],
    [`Dibuat ${waktuWIB(Date.now())} WIB dari JEJAK. Baris bertanda "Contoh" adalah data peragaan, bukan kejadian asli.`],
    [],
    ['Ringkasan', 'Nilai'],
    ['Jumlah kejadian', r.total],
    ['Selesai', r.selesai],
    ['Masih berjalan', r.berjalan],
    ['Rata-rata waktu tiba (menit)', r.rataTiba === null ? '' : Math.round(r.rataTiba * 10) / 10],
    [`Tiba ≤ ${std} menit`, r.sesuaiStandar],
    [`Tiba > ${std} menit`, r.terlambat],
    [`Persen sesuai standar ${std} menit (%)`, r.denganTiba ? persen(r.sesuaiStandar, r.denganTiba) : ''],
    ['Rata-rata mutu data tiket (0–100)', r.rataMutu === null ? '' : Math.round(r.rataMutu)],
    ['Ringan / Sedang / Besar', `${r.perSkala.RINGAN} / ${r.perSkala.SEDANG} / ${r.perSkala.BESAR}`],
    [],
    ['Jenis kejadian', 'Jumlah', 'Rata-rata tiba (menit)'],
    ...r.perJenis.map((j) => [j.label, j.jumlah, j.rata_tiba === null ? '' : Math.round(j.rata_tiba * 10) / 10]),
    [],
    ['Kecamatan', 'Jumlah'],
    ...r.perKecamatan.map((k) => [k.nama, k.jumlah]),
    [],
    ['Dinas dikerahkan', 'Jumlah tiket'],
    ...r.perOPD.map((o) => [o.nama, o.jumlah]),
  ];
  const tebal = ringkasan.map((row, i) => (i === 0 || ['Ringkasan', 'Jenis kejadian', 'Kecamatan', 'Dinas dikerahkan'].includes(String(row[0])) ? i : -1)).filter((i) => i >= 0);
  const tiket: Sel[][] = [
    ['No Laporan 112', 'ID bersama', 'Telepon masuk', 'Open ticket', 'Tim tiba', 'Selesai', 'Respon time (menit)', 'Jenis', 'Tingkat', 'Kelurahan', 'Kecamatan', 'Lokasi', 'Dinas', 'Unit', 'Personel', 'Status', 'Mutu data', 'Sumber'],
    ...baris.map((b) => [
      b.id,
      b.event_id,
      waktuWIB(b.waktu_masuk),
      waktuWIB(b.waktu_kirim),
      waktuWIB(b.waktu_tiba),
      waktuWIB(b.waktu_selesai),
      b.menit_tiba ?? '',
      KELOMPOK[b.kelompok].label,
      b.skala[0] + b.skala.slice(1).toLowerCase(),
      b.kelurahan,
      b.kecamatan,
      b.alamat,
      b.opd.join(', '),
      b.unit.join(', '),
      b.personel,
      KATA_STATUS[b.status],
      b.mutu ?? '',
      b.sumber.startsWith('CONTOH') ? `Contoh (${KATA_SUMBER[b.sumber]})` : KATA_SUMBER[b.sumber],
    ]),
  ];
  const isi = buatXlsx([
    { nama: 'Ringkasan', baris: ringkasan, lebar: [40, 14, 22], tebal },
    { nama: 'Daftar tiket', baris: tiket, lebar: [20, 20, 17, 17, 17, 17, 12, 22, 9, 20, 18, 34, 22, 40, 9, 18, 10, 26], tebal: [0] },
  ]);
  unduhBerkas(isi, `Rekap-CC112-${bulan}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Laporan 1–2 halaman: dibuka di dialog cetak, lalu pilih "Simpan sebagai PDF". */
export function cetakPDF(bulan: string, baris: BarisArsip[], r: Ringkasan) {
  const std = CC112.standar_respons_menit;
  const adaContoh = baris.some((b) => b.sumber.startsWith('CONTOH'));
  const maks = Math.max(1, ...r.perHari);
  const batang = r.perHari
    .map((n, i) => `<div class="b"><i style="height:${Math.round((n / maks) * 100)}%"></i><span>${i + 1}</span></div>`)
    .join('');
  const tabel = (judul: string, kepala: string[], isi: (string | number)[][]) =>
    `<h3>${judul}</h3><table><thead><tr>${kepala.map((k) => `<th>${k}</th>`).join('')}</tr></thead><tbody>${isi
      .map((r) => `<tr>${r.map((c, i) => `<td${i ? ' class="n"' : ''}>${esc(String(c))}</td>`).join('')}</tr>`)
      .join('')}</tbody></table>`;
  const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Rekap-CC112-${bulan}</title><style>
@page{size:A4;margin:14mm}
*{box-sizing:border-box}body{font-family:Inter,Segoe UI,Arial,sans-serif;color:#0f172a;font-size:11px;margin:0}
h1{font-size:19px;margin:0}h2{font-size:12px;font-weight:600;color:#475569;margin:2px 0 0}
h3{font-size:12px;margin:14px 0 6px;border-bottom:1px solid #e2e8f0;padding-bottom:3px}
.kop{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #0f172a;padding-bottom:8px}
.kop small{color:#64748b}
.kartu{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin-top:12px}
.kartu div{border:1px solid #e2e8f0;border-radius:8px;padding:7px 9px}.kartu b{display:block;font-size:18px}.kartu span{color:#64748b;font-size:10px}
.dua{display:grid;grid-template-columns:1fr 1fr;gap:16px}
table{width:100%;border-collapse:collapse;font-size:11px}th,td{text-align:left;padding:3px 5px;border-bottom:1px solid #f1f5f9}th{background:#f8fafc;font-size:10px;color:#475569}td.n{text-align:right;font-variant-numeric:tabular-nums}
.grafik{display:flex;align-items:flex-end;gap:2px;height:70px;margin-top:4px}.b{flex:1;height:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center}
.b i{display:block;width:100%;background:#1e40af;border-radius:2px 2px 0 0;min-height:1px}.b span{font-size:7px;color:#94a3b8}
.catatan{margin-top:8px;padding:6px 8px;background:#fef9c3;border-radius:6px;font-size:10px}
.ttd{margin-top:28px;display:flex;justify-content:flex-end}.ttd div{width:220px;text-align:center}.ttd p{margin:0 0 54px}
</style></head><body>
<div class="kop"><div><h1>Rekap Bulanan Command Center 112</h1><h2>BPBD Kota Surabaya · ${namaBulan(bulan)}</h2></div><small>Dibuat ${waktuWIB(Date.now())} WIB · JEJAK</small></div>
${adaContoh ? '<div class="catatan">Sebagian atau seluruh baris adalah <b>data contoh</b> untuk peragaan, bukan kejadian asli.</div>' : ''}
<div class="kartu">
<div><b>${r.total}</b><span>kejadian</span></div>
<div><b>${r.selesai}</b><span>selesai ditangani</span></div>
<div><b>${koma(r.rataTiba)} mnt</b><span>rata-rata tiba (standar ${std})</span></div>
<div><b>${r.denganTiba ? persen(r.sesuaiStandar, r.denganTiba) : 0}%</b><span>tiba ≤ ${std} menit</span></div>
<div><b>${r.rataMutu === null ? '–' : Math.round(r.rataMutu)}</b><span>mutu data tiket</span></div>
</div>
<h3>Kejadian per hari</h3><div class="grafik">${batang}</div>
<div class="dua"><div>${tabel('Per jenis kejadian', ['Jenis', 'Jumlah', 'Rata tiba'], r.perJenis.map((j) => [j.label, j.jumlah, j.rata_tiba === null ? '–' : `${koma(j.rata_tiba)} mnt`]))}
${tabel('Dinas yang dikerahkan', ['Dinas', 'Tiket'], r.perOPD.map((o) => [o.nama, o.jumlah]))}</div>
<div>${tabel('10 kecamatan terbanyak', ['Kecamatan', 'Jumlah'], r.perKecamatan.slice(0, 10).map((k) => [k.nama, k.jumlah]))}
${tabel('Tingkat bahaya', ['Tingkat', 'Jumlah'], [['Ringan', r.perSkala.RINGAN], ['Sedang', r.perSkala.SEDANG], ['Besar', r.perSkala.BESAR]])}</div></div>
<div class="ttd"><div><p>Surabaya, ${waktuWIB(Date.now()).slice(0, 10)}<br>Mengetahui,</p>(.................................)</div></div>
</body></html>`;
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(f);
  const doc = f.contentDocument!;
  doc.open();
  doc.write(html);
  doc.close();
  setTimeout(() => {
    f.contentWindow?.focus();
    f.contentWindow?.print();
    setTimeout(() => f.remove(), 60_000);
  }, 300);
}
