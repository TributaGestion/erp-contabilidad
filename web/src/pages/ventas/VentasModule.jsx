import { useState } from 'react';
import VentasDashboard from './VentasDashboard';
import FacturasVenta from './FacturasVenta';
import ClientesVentas from './ClientesVentas';

const TABS = [
  { key: 'panel', label: 'Panel', Comp: VentasDashboard },
  { key: 'facturas', label: 'Facturas de venta', Comp: FacturasVenta },
  { key: 'clientes', label: 'Clientes', Comp: ClientesVentas },
];

export default function VentasModule() {
  const [tab, setTab] = useState('panel');
  const Activo = TABS.find((t) => t.key === tab)?.Comp || VentasDashboard;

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
