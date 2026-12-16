import { useState } from 'react';
import TesoreriaDashboard from './TesoreriaDashboard';
import Cuentas from './Cuentas';
import Movimientos from './Movimientos';
import Proyeccion from './Proyeccion';
import CobrosPagos from './CobrosPagos';
import Programados from './Programados';

const TABS = [
  { key: 'panel', label: 'Panel', Comp: TesoreriaDashboard },
  { key: 'proyeccion', label: 'Proyección de caja', Comp: Proyeccion },
  { key: 'cobros', label: 'Cobros y pagos', Comp: CobrosPagos },
  { key: 'programados', label: 'Programados', Comp: Programados },
  { key: 'cuentas', label: 'Cuentas', Comp: Cuentas },
  { key: 'movimientos', label: 'Movimientos', Comp: Movimientos },
];

export default function TesoreriaModule() {
  const [tab, setTab] = useState('panel');
  const Activo = TABS.find((t) => t.key === tab)?.Comp || TesoreriaDashboard;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-1 border-b border-line overflow-x-auto">
        {TABS.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`px-4 py-2.5 text-sm font-medium whitespace-nowrap transition border-b-2 -mb-px ${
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
