import { useState } from 'react';
import ContabilidadDashboard from './ContabilidadDashboard';
import Documentos from './Documentos';
import LibroMayor from './LibroMayor';
import BalanceGeneral from './BalanceGeneral';

const TABS = [
  { key: 'panel', label: 'Panel', Comp: ContabilidadDashboard },
  { key: 'documentos', label: 'Documentos', Comp: Documentos },
  { key: 'libro-mayor', label: 'Libro Mayor', Comp: LibroMayor },
  { key: 'balance', label: 'Balance General', Comp: BalanceGeneral },
];

export default function ContabilidadModule() {
  const [tab, setTab] = useState('panel');
  const Activo = TABS.find((t) => t.key === tab)?.Comp || ContabilidadDashboard;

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
