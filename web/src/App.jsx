import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/AuthContext';
import Login from './pages/Login';
import Shell from './components/Shell/Shell';
import DashboardGeneral from './pages/DashboardGeneral';
import ModulePlaceholder from './pages/ModulePlaceholder';

function Gate() {
  const { user } = useAuth();
  if (user === undefined) {
    return <div className="min-h-screen flex items-center justify-center bg-bg-deep text-white/40 text-sm">Cargando…</div>;
  }
  if (!user) return <Login />;
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<DashboardGeneral />} />
        <Route path="core" element={<ModulePlaceholder nombre="Core y Configuración" />} />
        <Route path="inventario" element={<ModulePlaceholder nombre="Inventario y Logística" />} />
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

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Gate />
      </AuthProvider>
    </BrowserRouter>
  );
}
