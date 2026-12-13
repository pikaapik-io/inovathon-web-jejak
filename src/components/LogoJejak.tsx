// Ikon JEJAK (sama dengan public/favicon.svg).
export default function LogoJejak({ ukuran = 40, className = '' }: { ukuran?: number; className?: string }) {
  return (
    <svg viewBox="0 0 32 32" width={ukuran} height={ukuran} role="img" aria-label="JEJAK" className={`shrink-0 ${className}`}>
      <rect width="32" height="32" rx="7" fill="#111111" />
      <path d="M19 7v12.5a5 5 0 0 1-9.6 2" fill="none" stroke="#ffffff" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="24.5" cy="24.5" r="3" fill="#C8102E" />
    </svg>
  );
}
