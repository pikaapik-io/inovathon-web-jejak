import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import './index.css';
import App from './App';
import { aktifkanSinkronCC112 } from './store/useCC112';

aktifkanSinkronCC112();
// arsip rekap dimuat terpisah agar muatan awal tetap ringan
void import('./lib/arsip').then((m) => m.aktifkanArsip());

// Cache offline hanya di build produksi (dev server memakai HMR, jangan di-cache).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      /* tanpa service worker aplikasi tetap jalan, hanya tidak bisa dimuat ulang saat offline */
    });
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
