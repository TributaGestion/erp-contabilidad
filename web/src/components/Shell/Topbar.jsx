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
    <header className="h-16 glass flex items-center gap-4 px-5 shrink-0">
      <button onClick={() => setPaletteOpen(true)}
        className="flex items-center gap-2 text-white/40 hover:text-white/70 border border-white/10 rounded-lg px-3 py-1.5 text-sm transition">
        <Search size={14} />
        <span className="hidden sm:inline">Buscar…</span>
        <kbd className="text-[10px] border border-white/10 rounded px-1 py-0.5 ml-2">Ctrl K</kbd>
      </button>

      <select value={empresaId} onChange={(e) => selectEmpresa(e.target.value)}
        className="bg-white/5 border border-white/10 rounded-lg text-sm text-white px-3 py-1.5 outline-none focus:border-cyan/60">
        <option value="">Selecciona una empresa…</option>
        {empresas.map((e) => <option key={e.id} value={e.id}>{e.razon_social} ({e.rut})</option>)}
      </select>

      <div className="flex-1" />

      <button className="text-white/40 hover:text-cyan transition relative" title="Notificaciones (próximamente)">
        <Bell size={18} />
      </button>
      <span className="text-xs text-white/40">{user?.email}</span>
      <button onClick={logout} className="text-white/40 hover:text-crimson transition" title="Cerrar sesión">
        <LogOut size={16} />
      </button>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </header>
  );
}
