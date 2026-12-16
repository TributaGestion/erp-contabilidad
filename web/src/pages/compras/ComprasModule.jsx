import { useState } from 'react';
import ComprasDashboard from './ComprasDashboard';
import FacturasCompra from './FacturasCompra';
import Produccion from './Produccion';
import ProveedoresCompras from './ProveedoresCompras';

const TABS = [
  { key: 'panel', label: 'Panel', Comp: ComprasDashboard },
  { key: 'facturas', label: 'Facturas de compra', Comp: FacturasCompra },
  { key: 'produccion', label: 'Producción', Comp: Produccion },
  { key: 'proveedores', label: 'Proveedores', Comp: ProveedoresCompras },
];

export default function ComprasModule() {
  const [tab, setTab] = useState('panel');
  const Activo = TABS.find((t) => t.key === tab)?.Comp || ComprasDashboard;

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
