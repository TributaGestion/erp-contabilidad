import { useState } from 'react';
import RemuneracionesDashboard from './RemuneracionesDashboard';
import Empleados from './Empleados';
import Liquidaciones from './Liquidaciones';

const TABS = [
  { key: 'panel', label: 'Panel', Comp: RemuneracionesDashboard },
  { key: 'empleados', label: 'Empleados', Comp: Empleados },
  { key: 'liquidaciones', label: 'Liquidaciones', Comp: Liquidaciones },
];

export default function RemuneracionesModule() {
  const [tab, setTab] = useState('panel');
  const Activo = TABS.find((t) => t.key === tab)?.Comp || RemuneracionesDashboard;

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
