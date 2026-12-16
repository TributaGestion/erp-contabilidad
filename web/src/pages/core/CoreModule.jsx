import { useState } from 'react';
import CoreDashboard from './CoreDashboard';
import Empresas from './Empresas';
import Sucursales from './Sucursales';
import Usuarios from './Usuarios';
import Roles from './Roles';
import ParametrosFiscales from './ParametrosFiscales';

const TABS = [
  { key: 'panel', label: 'Panel', Comp: CoreDashboard },
  { key: 'empresas', label: 'Empresas', Comp: Empresas },
  { key: 'sucursales', label: 'Sucursales', Comp: Sucursales },
  { key: 'usuarios', label: 'Usuarios', Comp: Usuarios },
  { key: 'roles', label: 'Roles y permisos', Comp: Roles },
  { key: 'fiscal', label: 'Parámetros fiscales', Comp: ParametrosFiscales },
];

export default function CoreModule() {
  const [tab, setTab] = useState('panel');
  const Activo = TABS.find((t) => t.key === tab)?.Comp || CoreDashboard;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-1 border-b border-line">
        {TABS.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`px-4 py-2.5 text-sm font-medium transition border-b-2 -mb-px ${
              tab === t.key ? 'border-accent text-ink' : 'border-transparent text-muted hover:text-ink'
            }`}>
            {t.label}
          </button>
        ))}
      </div>
      <Activo />
    </div>
  );
}
