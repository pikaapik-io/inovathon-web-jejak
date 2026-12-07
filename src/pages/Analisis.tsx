import { Kartu, LencanaLabel } from '../components/ui';

export default function Analisis() {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 rounded-lg border border-dashed border-ink bg-card px-4 py-3">
        <LencanaLabel label="ILUSTRASI" />
        <p className="text-[13px]">
          Halaman P2: hasil notebook analitik (Karya 2) ditampilkan statis. Gambar memakai data dummy dari proposal, bukan kondisi sebenarnya.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Kartu judul="M5 · Peta Risiko Hidup" label="ILUSTRASI">
          <img src="/analisis/peta-risiko-hidup.png" alt="Ilustrasi peta risiko hidup: KRB sebagai titik awal, kejadian nyata menggeser risiko per sel" className="w-full rounded" />
          <p className="mt-2 text-[13px] text-muted">
            KRB 2024–2028 menjadi titik awal, lalu setiap kejadian nyata menggeser tingkat risiko sel H3 tempatnya terjadi (model Poisson–Gamma per sel).
          </p>
        </Kartu>
        <Kartu judul="M6 · Analisis Pos Pantau" label="ILUSTRASI">
          <img src="/analisis/pos-pantau.png" alt="Ilustrasi perbandingan cakupan pos pantau saat ini dan posisi optimal dengan jumlah pos yang sama" className="w-full rounded" />
          <p className="mt-2 text-[13px] text-muted">
            Posisi saat ini vs optimal untuk jumlah pos yang sama (Maximal Covering Location Problem). Persentase = porsi kejadian historis yang terjangkau.
          </p>
        </Kartu>
      </div>
      <p className="text-center text-[14px] font-semibold">Angka nyata menunggu data kejadian ber-lokasi dan koordinat pos dari BPBD.</p>
    </div>
  );
}
