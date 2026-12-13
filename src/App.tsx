import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import Analisis from './pages/Analisis';
import BukuJejak from './pages/BukuJejak';
import BukuJejakIndeks from './pages/BukuJejakIndeks';
import CaraKerja from './pages/CaraKerja';
import Dasbor from './pages/Dasbor';
import GerbangMutu from './pages/GerbangMutu';
import Lapor from './pages/Lapor';
import Masuk from './pages/Masuk';
import PusatKeputusan from './pages/PusatKeputusan';
import ModePD from './pages/ModePD';
import Registri from './pages/Registri';
import SiagaPrabencana from './pages/SiagaPrabencana';
import Validasi from './pages/Validasi';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Dasbor />} />
          <Route path="/keputusan" element={<PusatKeputusan />} />
          <Route path="/siaga" element={<SiagaPrabencana />} />
          <Route path="/lapor" element={<Lapor />} />
          <Route path="/jejak" element={<BukuJejakIndeks />} />
          <Route path="/jejak/:eventId" element={<BukuJejak />} />
          <Route path="/mutu" element={<GerbangMutu />} />
          <Route path="/registri" element={<Registri />} />
          <Route path="/analisis" element={<Analisis />} />
          <Route path="/cara-kerja" element={<CaraKerja />} />
          <Route path="/validasi" element={<Validasi />} />
        </Route>
        <Route path="/masuk" element={<Masuk />} />
        <Route path="/pd/:kode" element={<ModePD />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
