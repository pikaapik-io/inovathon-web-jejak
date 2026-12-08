import { infoJenis, infoLangkah, langkahJenis } from '../config/jenis';
import { NAMA_PD, PARAMS } from '../config/params';
import { asetPerId } from '../data';
import { PERINGKAT_STATUS, type HasilSLA } from '../lib/sla';
import { formatMenit, jamWIB, menitAntara } from '../lib/waktu';
import type { JenisKejadian, Langkah, LangkahJejak } from '../types';
import { ChipPD } from './ui';

const NAMA_LANGKAH: Record<Langkah, string> = {
  LAPOR: 'Lapor',
  BERANGKAT: 'Berangkat',
  TIBA: 'Tiba',
  SEDOT: 'Sedot',
  SURUT: 'Surut',
  BANTUAN: 'Bantuan',
  SELESAI: 'Selesai',
};
/** Nama langkah; dengan jenis kejadian memakai istilah jenis itu (mis. SURUT pada kebakaran = "Api padam"). */
export const namaLangkah = (l: Langkah, jenis?: JenisKejadian) => (jenis ? infoLangkah(jenis, l).label : NAMA_LANGKAH[l]);

type Baris =
  | { tipe: 'ada'; e: LangkahJejak }
  | { tipe: 'tunggu'; langkah: Langkah; opsional: boolean };

/** Status SLA yang "menunggu" langkah ini (mis. SURUT ditunggu ukuran Surut). */
function statusTunggu(l: Langkah, sla: HasilSLA[]) {
  const terkait = sla.filter((s) => s.ke === l && !s.selesai && s.status !== 'BELUM_MULAI');
  return terkait.sort((a, b) => PERINGKAT_STATUS[b.status] - PERINGKAT_STATUS[a.status])[0]?.status;
}

export default function Linimasa({
  langkah,
  sla,
  ringkas = false,
  tidakUrut,
  jenis,
}: {
  langkah: LangkahJejak[];
  sla: HasilSLA[];
  ringkas?: boolean;
  tidakUrut?: Set<string>;
  jenis?: JenisKejadian;
}) {
  const baris: Baris[] = [];
  const urutan = jenis ? langkahJenis(jenis) : PARAMS.URUTAN_LANGKAH;
  const opsional = jenis ? infoJenis(jenis).opsional : PARAMS.LANGKAH_OPSIONAL;
  for (const l of urutan) {
    const ada = langkah.filter((s) => s.langkah === l).sort((a, b) => Date.parse(a.waktu) - Date.parse(b.waktu));
    if (ada.length) baris.push(...ada.map((e) => ({ tipe: 'ada' as const, e })));
    else baris.push({ tipe: 'tunggu', langkah: l, opsional: opsional.includes(l) });
  }

  // Versi ringkas (dasbor): langkah tercatat + satu langkah wajib berikutnya yang ditunggu.
  let tampil = baris;
  if (ringkas) {
    const tungguWajib = baris.find((b) => b.tipe === 'tunggu' && !b.opsional);
    tampil = baris.filter((b) => b.tipe === 'ada' || b === tungguWajib);
  }

  let sebelumnya: LangkahJejak | null = null;
  return (
    <ol className="relative">
      {tampil.map((b, i) => {
        const garis = i < tampil.length - 1 && <span className="absolute left-[5px] top-4 h-[calc(100%-4px)] w-px bg-line" />;
        if (b.tipe === 'ada') {
          const durasi = sebelumnya ? menitAntara(sebelumnya.waktu, b.e.waktu) : null;
          sebelumnya = b.e;
          const aset = b.e.asset_id ? asetPerId.get(b.e.asset_id) : undefined;
          const salahUrut = tidakUrut?.has(b.e.id);
          return (
            <li key={b.e.id} className="relative pb-3 pl-6">
              {garis}
              <span className={`absolute left-0 top-1.5 h-[11px] w-[11px] rounded-full ${salahUrut ? 'bg-warn' : 'bg-ink'}`} />
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="tabular font-semibold">{jamWIB(b.e.waktu)}</span>
                <span className="font-semibold">{namaLangkah(b.e.langkah, jenis)}</span>
                <ChipPD pd={b.e.pd} />
                {durasi !== null && (
                  <span className="tabular text-[12px] text-muted">{durasi >= 0 ? `+${formatMenit(durasi)}` : `${formatMenit(-durasi)} lebih awal`}</span>
                )}
                {salahUrut && (
                  <span className="rounded border border-warn bg-warn-soft px-1.5 text-[11px] font-semibold text-[#7a5600]">tidak urut</span>
                )}
              </div>
              {!ringkas && (
                <div className="mt-0.5 text-[12px] text-muted">
                  {b.e.petugas}
                  {aset && ` · ${aset.nama} (${aset.asset_id})`}
                  {` · kanal ${b.e.kanal}`}
                  {b.e.catatan && ` · ${b.e.catatan}`}
                </div>
              )}
            </li>
          );
        }
        const st = statusTunggu(b.langkah, sla);
        const warna = st === 'MERAH' ? 'text-accent' : st === 'KUNING' ? 'text-[#8a6200]' : 'text-muted';
        return (
          <li key={`t-${b.langkah}`} className="relative pb-3 pl-6">
            {garis}
            <span
              className={`absolute left-0 top-1.5 h-[11px] w-[11px] rounded-full border-2 bg-white ${
                st === 'MERAH' ? 'border-accent' : st === 'KUNING' ? 'border-warn' : 'border-g3'
              }`}
            />
            <div className={`flex flex-wrap items-center gap-x-2 ${warna}`}>
              <span className="tabular">—</span>
              <span className="font-semibold">{namaLangkah(b.langkah, jenis)}</span>
              <span className="text-[12px]">
                {b.opsional ? 'opsional · ' : ''}menunggu {(jenis ? infoLangkah(jenis, b.langkah).pd : PARAMS.PD_LANGKAH[b.langkah]).map((p) => NAMA_PD[p]).join('/')}
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
