import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';

// Tiap halaman dimuat sendiri-sendiri: Mutu Data dan Kunci Bersama tidak perlu mengunduh mesin peta.
const LayarCC112 = lazy(() => import('./pages/CC112'));
const Petugas = lazy(() => import('./pages/Petugas'));
const MutuData = lazy(() => import('./pages/MutuData'));
const KunciBersama = lazy(() => import('./pages/KunciBersama'));
const Analitik = lazy(() => import('./pages/Analitik'));
const Rekap = lazy(() => import('./pages/Rekap'));

const Memuat = () => (
  <div className="flex h-full items-center justify-center text-[15px] text-slate-600">
    <span className="memuat-titik">Memuat</span>
  </div>
);

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<Memuat />}>
        <Routes>
          <Route path="/" element={<LayarCC112 />} />
          <Route path="/petugas" element={<Petugas />} />
          <Route path="/mutu" element={<MutuData />} />
          <Route path="/kunci" element={<KunciBersama />} />
          <Route path="/analitik" element={<Analitik />} />
          <Route path="/rekap" element={<Rekap />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
