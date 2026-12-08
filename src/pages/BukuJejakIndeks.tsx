import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Ikon from '../components/Ikon';
import { namaLangkah } from '../components/Linimasa';
import { ChipSLA, ChipStatusKejadian, Kartu } from '../components/ui';
import { infoJenis } from '../config/jenis';
import { NAMA_PD } from '../config/params';
import { urutAktif, useRingkasanKejadian, useSekarang } from '../hooks/useData';
import { formatUmur, tanggalJamWIB } from '../lib/waktu';

export default function BukuJejakIndeks() {
  const sekarang = useSekarang(1000);
  const ringkasan = useRingkasanKejadian(sekarang);
  const [semua, setSemua] = useState(false);
  const [cari, setCari] = useState('');

  const daftar = useMemo(() => {
    const aktif = urutAktif(ringkasan);
    const selesai = ringkasan
      .filter((r) => r.k.status === 'SELESAI')
      .sort((a, b) => Date.parse(b.k.waktu_lapor) - Date.parse(a.k.waktu_lapor));
    const q = cari.trim().toLowerCase();
    return (semua ? [...aktif, ...selesai] : aktif).filter(
      (r) => !q || r.k.event_id.toLowerCase().includes(q) || r.kelurahan.toLowerCase().includes(q),
    );
  }, [ringkasan, semua, cari]);

  return (
    <Kartu
      judul={`Buku Jejak · ${semua ? 'semua kejadian' : 'kejadian belum selesai'} (${daftar.length})`}
      label="CONTOH"
      aksi={
        <div className="flex items-center gap-2">
          <input className="isian !w-56 !py-1" placeholder="cari event_id / kelurahan" value={cari} onChange={(e) => setCari(e.target.value)} />
          <label className="flex items-center gap-1 text-[12px]">
            <input type="checkbox" checked={semua} onChange={(e) => setSemua(e.target.checked)} /> tampilkan yang selesai
          </label>
        </div>
      }
      isiClass="overflow-auto"
    >
      <table className="tabel">
        <thead>
          <tr>
            <th>event_id</th>
            <th>Status</th>
            <th>Jenis</th>
            <th>Kelurahan</th>
            <th>Waktu lapor</th>
            <th>Umur</th>
            <th>Langkah terakhir</th>
            <th>SLA paling kritis</th>
            <th>Laporan</th>
          </tr>
        </thead>
        <tbody>
          {daftar.map((r) => (
            <tr key={r.k.event_id} className="hover:bg-paper">
              <td>
                <Link to={`/jejak/${r.k.event_id}`} className="tabular font-semibold underline decoration-line underline-offset-2 hover:decoration-ink">
                  {r.k.event_id}
                </Link>
              </td>
              <td>
                <ChipStatusKejadian status={r.k.status} />
              </td>
              <td>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <Ikon nama={infoJenis(r.k.jenis).ikon} ukuran={14} />
                  {infoJenis(r.k.jenis).label}
                </span>
              </td>
              <td>
                {r.kelurahan}
                <div className="text-[12px] text-muted">{r.kecamatan}</div>
              </td>
              <td className="tabular">{tanggalJamWIB(r.k.waktu_lapor)}</td>
              <td className="tabular">{r.k.status === 'SELESAI' ? '—' : formatUmur(sekarang - Date.parse(r.k.waktu_lapor))}</td>
              <td>{r.terakhir ? `${namaLangkah(r.terakhir.langkah, r.k.jenis)} · ${NAMA_PD[r.terakhir.pd]}` : '—'}</td>
              <td>{r.k.status === 'SELESAI' ? <span className="text-muted">selesai</span> : <ChipSLA status={r.ringkas.status} label={r.ringkas.kritis?.label} menit={r.ringkas.kritis?.durasi_menit} />}</td>
              <td className="tabular">{r.k.laporan_ids.length}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Kartu>
  );
}
