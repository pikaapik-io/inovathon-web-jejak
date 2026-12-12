interface ImportMetaEnv {
  /** API key TomTom (rute + lalu lintas langsung). Isi di .env lokal dan Environment Variables Vercel; jangan di-commit. */
  readonly VITE_TOMTOM_KEY?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
