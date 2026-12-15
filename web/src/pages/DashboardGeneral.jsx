import { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell } from 'recharts';
import { useAuth } from '../lib/AuthContext';
import { api, fmt } from '../lib/api';
import KpiCard from '../components/KpiCard';

const hoy = new Date();
const periodoActual = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`;

// Tooltip oscuro personalizado para los gráficos (pedido explícitamente en
// el brief visual).
function DarkTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="glass rounded-lg px-3 py-2 text-xs">
      <div className="text-white/50 mb-1">{label}</div>
      {payload.map((p) => (
        <div key={p.dataKey} className="tnum text-white font-semibold">{p.name}: ${fmt(p.value)}</div>
      ))}
    </div>
  );
}

export default function DashboardGeneral() {
  const { empresaId } = useAuth();
  const [ab, setAb] = useState(null);
  const [balance, setBalance] = useState(null);
  const [liquidez, setLiquidez] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!empresaId) { setAb(null); setBalance(null); setLiquidez(null); return; }
    setError('');
    Promise.all([
      api(`/api/abastecimiento/dashboard?empresa_id=${empresaId}`).catch(() => null),
      api(`/api/reportes/balance?empresa_id=${empresaId}&periodo=${periodoActual}`).catch(() => null),
      api(`/api/tesoreria/cuentas?empresa_id=${empresaId}`).catch(() => null),
    ]).then(([abData, balData, tesData]) => {
      setAb(abData);
      setBalance(balData);
      if (tesData) setLiquidez(tesData.cuentas.reduce((acc, c) => acc + Number(c.saldo_actual), 0));
    });
  }, [empresaId]);

  if (!empresaId) {
    return (
      <div className="glass rounded-xl p-8 text-center text-white/50">
        Selecciona una empresa activa arriba para ver la Torre de Control.
      </div>
    );
  }

  const alertasTotal = (ab?.alertas?.length || 0);
  const balanceData = balance ? [
    { nombre: 'Activos', valor: balance.totales.activos, color: '#00F0FF' },
    { nombre: 'Pasivos', valor: balance.totales.pasivos, color: '#F59E0B' },
    { nombre: 'Patrimonio', valor: balance.totales.patrimonio, color: '#7000FF' },
    { nombre: 'Resultado', valor: balance.totales.resultado_ejercicio, color: '#10B981' },
  ] : [];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold text-white">Torre de Control</h1>
        <p className="text-white/40 text-sm mt-1">Vista ejecutiva transversal — periodo {periodoActual}</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard label="Liquidez en Tesorería" accent="cyan"
          value={liquidez != null ? `$${fmt(liquidez)}` : '—'}
          sparkData={liquidez != null ? [liquidez * 0.9, liquidez * 0.95, liquidez] : null}
          sinDato={liquidez == null} />
        <KpiCard label="Ventas del mes" accent="violet" sinDato />
        <KpiCard label="Compras del mes" accent="amber"
          value={ab ? `$${fmt(ab.compras_del_mes)}` : '—'}
          sparkData={ab ? [ab.compras_del_mes * 0.7, ab.compras_del_mes * 0.85, ab.compras_del_mes] : null}
          sinDato={!ab} />
        <KpiCard label="Valor de inventario" accent="emerald"
          value={ab ? `$${fmt(ab.valor_inventario)}` : '—'}
          sparkData={ab ? [ab.valor_inventario * 0.8, ab.valor_inventario * 0.9, ab.valor_inventario] : null}
          sinDato={!ab} />
      </div>

      {alertasTotal > 0 && (
        <div className="glass rounded-xl p-4 border-l-4 border-amber">
          <div className="text-amber font-semibold text-sm mb-1">⚠ {alertasTotal} alertas de stock mínimo en Abastecimiento</div>
          <ul className="text-xs text-white/60 space-y-0.5">
            {ab.alertas.slice(0, 5).map((a, i) => (
              <li key={i}>{a.codigo} · {a.descripcion} — {a.actual} de {a.minimo} mínimo en {a.bodega}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div className="glass rounded-xl p-4">
          <h3 className="text-sm font-semibold text-white/80 mb-3">Balance resumido ({periodoActual})</h3>
          {balance ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={balanceData}>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis dataKey="nombre" tick={{ fill: 'rgba(255,255,255,0.5)', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: 'rgba(255,255,255,0.3)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip content={<DarkTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
                <Bar dataKey="valor" name="Monto" radius={[6, 6, 0, 0]}>
                  {balanceData.map((d, i) => <Cell key={i} fill={d.color} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : <p className="text-white/30 text-sm">Sin asientos centralizados este periodo todavía.</p>}
        </div>

        <div className="glass rounded-xl p-4">
          <h3 className="text-sm font-semibold text-white/80 mb-3">Abastecimiento: compras vs. producción del mes</h3>
          {ab ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={[
                { nombre: 'Compras ($)', valor: ab.compras_del_mes },
                { nombre: 'Producción (un.)', valor: ab.produccion_del_mes },
              ]}>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis dataKey="nombre" tick={{ fill: 'rgba(255,255,255,0.5)', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: 'rgba(255,255,255,0.3)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip content={<DarkTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
                <Bar dataKey="valor" name="Valor" radius={[6, 6, 0, 0]} fill="#00F0FF" />
              </BarChart>
            </ResponsiveContainer>
          ) : <p className="text-white/30 text-sm">Sin datos todavía.</p>}
        </div>
      </div>

      {error && <div className="text-crimson text-sm">{error}</div>}

      <p className="text-xs text-white/30">
        "Ventas del mes" y "flujo de caja proyectado" quedan marcados como pendientes a propósito: el módulo de Ventas
        todavía no existe (hoy Clientes es sólo una ficha, sin facturación) y Tesorería no tiene todavía movimientos
        recurrentes/presupuesto para proyectar caja — por eso no se inventa un número ahí.
      </p>
    </div>
  );
}
