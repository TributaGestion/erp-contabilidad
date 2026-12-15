import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';

// Buscador rápido (Ctrl+K). Por ahora navega entre módulos — es un punto de
// extensión honesto: todavía no hay un endpoint de búsqueda global en el
// backend (buscar un cliente, una factura, etc. por texto), así que no se
// finge esa función. Se amplía cuando ese endpoint exista.
const DESTINOS = [
  { label: 'Panel general', to: '/' },
  { label: 'Core y Configuración', to: '/core' },
  { label: 'Inventario y Logística', to: '/inventario' },
  { label: 'Compras y Abastecimiento', to: '/compras' },
  { label: 'Ventas y Facturación', to: '/ventas' },
  { label: 'Tesorería', to: '/tesoreria' },
  { label: 'Contabilidad y Finanzas', to: '/contabilidad' },
  { label: 'Remuneraciones', to: '/remuneraciones' },
];

export default function CommandPalette({ open, onClose }) {
  const [q, setQ] = useState('');
  const navigate = useNavigate();
  const results = useMemo(
    () => DESTINOS.filter((d) => d.label.toLowerCase().includes(q.toLowerCase())),
    [q]
  );

  useEffect(() => { if (!open) setQ(''); }, [open]);
  useEffect(() => {
    function onKey(e) { if (e.key === 'Escape') onClose(); }
    if (open) window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-24 bg-black/40" onClick={onClose}>
      <div className="card w-[480px] rounded-xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 px-4 py-3 border-b border-line">
          <Search size={16} className="text-muted" />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)}
            placeholder="Ir a un módulo… (Esc para cerrar)"
            className="bg-transparent outline-none text-sm text-ink flex-1" />
          <kbd className="text-[10px] text-muted border border-line rounded px-1.5 py-0.5">Ctrl K</kbd>
        </div>
        <div className="max-h-72 overflow-y-auto">
          {results.map((r) => (
            <button key={r.to} onClick={() => { navigate(r.to); onClose(); }}
              className="w-full text-left px-4 py-2.5 text-sm text-ink hover:bg-brand-soft transition">
              {r.label}
            </button>
          ))}
          {!results.length && <div className="px-4 py-3 text-sm text-muted">Sin resultados.</div>}
        </div>
      </div>
    </div>
  );
}
