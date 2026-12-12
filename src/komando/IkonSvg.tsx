import { isiIkon, viewBoxIkon } from './ikon';

/** Ikon dari set yang dipilih di ikon.ts (isi SVG statis dari pustaka ikon). */
export default function IkonSvg({ nama, ukuran = 20, className = '' }: { nama: string; ukuran?: number; className?: string }) {
  return (
    <svg
      width={ukuran}
      height={ukuran}
      viewBox={viewBoxIkon()}
      fill="currentColor"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
      dangerouslySetInnerHTML={{ __html: isiIkon(nama) }}
    />
  );
}
