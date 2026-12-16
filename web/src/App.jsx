import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/AuthContext';
import Login from './pages/Login';
import Shell from './components/Shell/Shell';
import DashboardGeneral from './pages/DashboardGeneral';
import ModulePlaceholder from './pages/ModulePlaceholder';
import CoreModule from './pages/core/CoreModule';
import InventarioModule from './pages/inventario/InventarioModule';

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
        <Route path="compras" element={<ModulePlaceholder nombre="Compras y Abastecimiento" />} />
        <Route path="ventas" element={<ModulePlaceholder nombre="Ventas y Facturación" />} />
        <Route path="tesoreria" element={<ModulePlaceholder nombre="Tesorería" />} />
        <Route path="contabilidad" element={<ModulePlaceholder nombre="Contabilidad y Finanzas" />} />
        <Route path="remuneraciones" element={<ModulePlaceholder nombre="Remuneraciones" />} />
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
