import { NavLink } from 'react-router-dom';
import { LayoutDashboard, Settings, Boxes, ShoppingCart, Users, Landmark, Calculator, Wallet, ChevronsLeft, ChevronsRight } from 'lucide-react';

const ITEMS = [
  { to: '/', label: 'Torre de Control', icon: LayoutDashboard, end: true },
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
    <aside className={`glass flex flex-col shrink-0 transition-all duration-200 ${collapsed ? 'w-[64px]' : 'w-[240px]'}`}>
      <div className="flex items-center justify-between px-4 h-16 border-b border-white/10">
        {!collapsed && <span className="font-display font-extrabold text-white text-sm leading-tight">Tributa<br /><span className="text-white/40 font-medium text-[10px] tracking-widest">GESTIÓN · ERP</span></span>}
        <button onClick={onToggle} className="text-white/40 hover:text-cyan transition">
          {collapsed ? <ChevronsRight size={18} /> : <ChevronsLeft size={18} />}
        </button>
      </div>
      <nav className="flex-1 py-3 flex flex-col gap-1 px-2">
        {ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
                isActive ? 'bg-cyan/10 text-cyan border border-cyan/30' : 'text-white/60 hover:text-white hover:bg-white/5 border border-transparent'
              }`
            }>
            <Icon size={18} className="shrink-0" />
            {!collapsed && <span className="truncate">{label}</span>}
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}
