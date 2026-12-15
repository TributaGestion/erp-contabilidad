import { useEffect, useState } from 'react';
import { Search, Bell, LogOut } from 'lucide-react';
import { useAuth } from '../../lib/AuthContext';
import CommandPalette from './CommandPalette';

export default function Topbar() {
  const { user, empresas, empresaId, selectEmpresa, logout } = useAuth();
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    function onKey(e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen(true);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <header className="h-16 bg-surface border-b border-line flex items-center gap-4 px-5 shrink-0">
      <button onClick={() => setPaletteOpen(true)}
        className="flex items-center gap-2 text-muted hover:text-ink border border-line rounded-lg px-3 py-1.5 text-sm transition bg-bg">
        <Search size={14} />
        <span className="hidden sm:inline">Buscar…</span>
        <kbd className="text-[10px] border border-line rounded px-1 py-0.5 ml-2 bg-surface">Ctrl K</kbd>
      </button>

      <select value={empresaId} onChange={(e) => selectEmpresa(e.target.value)}
        className="border border-line rounded-lg text-sm text-ink px-3 py-1.5 outline-none focus:border-brand bg-surface">
        <option value="">Selecciona una empresa…</option>
        {empresas.map((e) => <option key={e.id} value={e.id}>{e.razon_social} ({e.rut})</option>)}
      </select>

      <div className="flex-1" />

      <button className="text-muted hover:text-brand transition relative" title="Notificaciones (próximamente)">
        <Bell size={18} />
      </button>
      <span className="text-xs text-muted">{user?.email}</span>
      <button onClick={logout} className="text-muted hover:text-crimson transition" title="Cerrar sesión">
        <LogOut size={16} />
      </button>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </header>
  );
}
