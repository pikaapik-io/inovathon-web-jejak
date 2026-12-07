import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';

// Kerangka proyek JEJAK. Fitur P0 dikembangkan di cabang feat/alur-inti.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <main className="p-8">
      <h1 className="text-2xl font-bold">JEJAK Surabaya</h1>
      <p className="text-muted">Kerangka proyek: Vite + React 18 + TypeScript + Tailwind.</p>
    </main>
  </StrictMode>,
);
