import { useState } from 'react';
import InventarioDashboard from './InventarioDashboard';
import Productos from './Productos';
import Bodegas from './Bodegas';
import Saldos from './Saldos';
import Kardex from './Kardex';

const TABS = [
  { key: 'panel', label: 'Panel', Comp: InventarioDashboard },
  { key: 'productos', label: 'Productos', Comp: Productos },
  { key: 'bodegas', label: 'Bodegas', Comp: Bodegas },
  { key: 'saldos', label: 'Saldos de stock', Comp: Saldos },
  { key: 'kardex', label: 'Kardex', Comp: Kardex },
];

export default function InventarioModule() {
  const [tab, setTab] = useState('panel');
  const Activo = TABS.find((t) => t.key === tab)?.Comp || InventarioDashboard;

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
