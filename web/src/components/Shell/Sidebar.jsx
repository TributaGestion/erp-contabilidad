import { NavLink } from 'react-router-dom';
import { LayoutDashboard, Settings, Boxes, ShoppingCart, Users, Landmark, Calculator, Wallet, ChevronsLeft, ChevronsRight } from 'lucide-react';
import logo from '../../assets/logo-tributagestion.png';

const ITEMS = [
  { to: '/', label: 'Panel general', icon: LayoutDashboard, end: true },
  { to: '/core', label: 'Core y Configuración', icon: Settings },
  { to: '/inventario', label: 'Inventario y Logística', icon: Boxes },
  { to: '/compras', label: 'Compras y Abastecimiento', icon: ShoppingCart },
  { to: '/ventas', label: 'Ventas y Facturación', icon: Users },
  { to: '/tesoreria', label: 'Tesorería', icon: Landmark },
  { to: '/contabilidad', label: 'Contabilidad y Finanzas', icon: Calculator },
  { to: '/remuneraciones', label: 'Remuneraciones', icon: Wallet },
];

export default function Sidebar({ collapsed, onToggle }) {
  return (
    <aside className={`bg-brand flex flex-col shrink-0 transition-all duration-200 ${collapsed ? 'w-[64px]' : 'w-[220px]'}`}>
      <div className="flex items-center justify-between px-3 h-16 border-b border-white/10">
        {!collapsed && (
          <img src={logo} alt="Tributa Gestión" className="h-9 w-auto bg-white rounded px-1.5 py-1" />
        )}
        <button onClick={onToggle} className="text-white/50 hover:text-white transition shrink-0">
          {collapsed ? <ChevronsRight size={18} /> : <ChevronsLeft size={18} />}
        </button>
      </div>
      <nav className="flex-1 py-3 flex flex-col gap-1 px-2 overflow-y-auto">
        {ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
                isActive ? 'bg-white/10 text-white border-l-2 border-accent font-semibold' : 'text-white/65 hover:text-white hover:bg-white/5 border-l-2 border-transparent'
              }`
            }>
            <Icon size={18} className="shrink-0" />
            {!collapsed && <span className="truncate">{label}</span>}
          </NavLink>
        ))}
      </nav>
      {!collapsed && (
        <div className="px-3 py-3 border-t border-white/10 text-[11px] text-white/55 leading-tight">
          Daniel Márquez<br />Tributa Gestión
        </div>
      )}
    </aside>
  );
}
