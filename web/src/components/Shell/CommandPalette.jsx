import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';

// Buscador rápido (Ctrl+K). Por ahora navega entre módulos — es un punto de
// extensión honesto: todavía no hay un endpoint de búsqueda global en el
// backend (buscar un cliente, una factura, etc. por texto), así que no se
// finge esa función. Se amplía cuando ese endpoint exista.
const DESTINOS = [
  { label: 'Torre de Control', to: '/' },
  { label: 'Core y Configuración', to: '/core' },
  { label: 'Inventario y Logística', to: '/inventario' },
  { label: 'Compras y Abastecimiento', to: '/compras' },
  { label: 'Ventas y Facturación', to: '/ventas' },
  { label: 'Tesorería', to: '/tesoreria' },
  { label: 'Contabilidad y Finanzas', to: '/contabilidad' },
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
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-24 bg-black/60" onClick={onClose}>
      <div className="glass w-[480px] rounded-xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 px-4 py-3 border-b border-white/10">
          <Search size={16} className="text-white/40" />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)}
            placeholder="Ir a un módulo… (Esc para cerrar)"
            className="bg-transparent outline-none text-sm text-white flex-1" />
          <kbd className="text-[10px] text-white/30 border border-white/10 rounded px-1.5 py-0.5">Ctrl K</kbd>
        </div>
        <div className="max-h-72 overflow-y-auto">
          {results.map((r) => (
            <button key={r.to} onClick={() => { navigate(r.to); onClose(); }}
              className="w-full text-left px-4 py-2.5 text-sm text-white/80 hover:bg-white/5 hover:text-cyan transition">
              {r.label}
            </button>
          ))}
          {!results.length && <div className="px-4 py-3 text-sm text-white/30">Sin resultados.</div>}
        </div>
      </div>
    </div>
  );
}
