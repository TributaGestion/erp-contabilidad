import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/AuthContext';
import Login from './pages/Login';
import Shell from './components/Shell/Shell';
import DashboardGeneral from './pages/DashboardGeneral';
import ModulePlaceholder from './pages/ModulePlaceholder';
import CoreModule from './pages/core/CoreModule';
import InventarioModule from './pages/inventario/InventarioModule';
import ComprasModule from './pages/compras/ComprasModule';
import VentasModule from './pages/ventas/VentasModule';
import ContabilidadModule from './pages/contabilidad/ContabilidadModule';
import TesoreriaModule from './pages/tesoreria/TesoreriaModule';
import RemuneracionesModule from './pages/remuneraciones/RemuneracionesModule';

function Gate() {
  const { user } = useAuth();
  if (user === undefined) {
    return <div className="min-h-screen flex items-center justify-center bg-bg text-muted text-sm">Cargando…</div>;
  }
  if (!user) return <Login />;
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<DashboardGeneral />} />
        <Route path="core" element={<CoreModule />} />
        <Route path="inventario" element={<InventarioModule />} />
        <Route path="compras" element={<ComprasModule />} />
        <Route path="ventas" element={<VentasModule />} />
        <Route path="tesoreria" element={<TesoreriaModule />} />
        <Route path="contabilidad" element={<ContabilidadModule />} />
        <Route path="remuneraciones" element={<RemuneracionesModule />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

// basename: en producción esta app vive en /nuevo (junto a la app clásica
// en /, ver src/server.js); en desarrollo (Vite en su propio puerto) no hay
// prefijo, así que se usa solo cuando el build real corre bajo ese path.
const basename = import.meta.env.PROD ? '/nuevo' : '/';

export default function App() {
  return (
    <BrowserRouter basename={basename}>
      <AuthProvider>
        <Gate />
      </AuthProvider>
    </BrowserRouter>
  );
}
