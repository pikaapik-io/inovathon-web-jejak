import { useEffect, useRef, useState } from 'react';

/** Angka yang "berhitung" halus ke nilai baru setiap kali berubah. */
export default function AngkaHidup({ nilai, format = (n) => String(Math.round(n)), durasi = 700 }: { nilai: number; format?: (n: number) => string; durasi?: number }) {
  const [tampil, setTampil] = useState(0);
  const dari = useRef(0);
  useEffect(() => {
    const awal = performance.now();
    const asal = dari.current;
    let id = 0;
    const langkah = (t: number) => {
      const p = Math.min(1, (t - awal) / durasi);
      const e = 1 - Math.pow(1 - p, 3);
      const v = asal + (nilai - asal) * e;
      setTampil(v);
      if (p < 1) id = requestAnimationFrame(langkah);
      else dari.current = nilai;
    };
    id = requestAnimationFrame(langkah);
    return () => {
      cancelAnimationFrame(id);
      dari.current = nilai;
    };
  }, [nilai, durasi]);
  return <span className="tabular">{format(tampil)}</span>;
}
