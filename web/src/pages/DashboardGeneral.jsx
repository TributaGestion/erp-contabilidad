import { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell } from 'recharts';
import { useAuth } from '../lib/AuthContext';
import { api, fmt, money, fmtFecha } from '../lib/api';
import KpiCard from '../components/KpiCard';
import FlujoCajaChart from '../components/FlujoCajaChart';
import { Link } from 'react-router-dom';

const hoy = new Date();
const periodoActual = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`;

function LightTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="card rounded-lg px-3 py-2 text-xs">
      <div className="text-muted mb-1">{label}</div>
      {payload.map((p) => (
        <div key={p.dataKey} className="tnum text-ink font-semibold">{p.name}: ${fmt(p.value)}</div>
      ))}
    </div>
  );
}

export default function DashboardGeneral() {
  const { empresaId } = useAuth();
  const [ab, setAb] = useState(null);
  const [balance, setBalance] = useState(null);
  const [liquidez, setLiquidez] = useState(null);
  const [ventas, setVentas] = useState(null);
  const [proy, setProy] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!empresaId) { setAb(null); setBalance(null); setLiquidez(null); setVentas(null); setProy(null); return; }
    setError('');
    Promise.all([
      api(`/api/abastecimiento/dashboard?empresa_id=${empresaId}`).catch(() => null),
      api(`/api/reportes/balance?empresa_id=${empresaId}&periodo=${periodoActual}`).catch(() => null),
      api(`/api/tesoreria/cuentas?empresa_id=${empresaId}`).catch(() => null),
      api(`/api/ventas/kpis?empresa_id=${empresaId}`).catch(() => null),
      api(`/api/tesoreria/proyeccion?empresa_id=${empresaId}&semanas=13`).catch(() => null),
    ]).then(([abData, balData, tesData, ventasData, proyData]) => {
      setAb(abData);
      setBalance(balData);
      if (tesData) setLiquidez(tesData.cuentas.reduce((acc, c) => acc + Number(c.saldo_actual), 0));
      setVentas(ventasData);
      setProy(proyData);
    });
  }, [empresaId]);

  if (!empresaId) {
    return (
      <div className="card rounded-xl p-8 text-center text-muted">
        Selecciona una empresa activa arriba para ver el panel general.
      </div>
    );
  }

  const alertasTotal = (ab?.alertas?.length || 0);
  const balanceData = balance ? [
    { nombre: 'Activos', valor: balance.totales.activos, color: '#2E8FC6' },
    { nombre: 'Pasivos', valor: balance.totales.pasivos, color: '#F59E0B' },
    { nombre: 'Patrimonio', valor: balance.totales.patrimonio, color: '#0E2A47' },
    { nombre: 'Resultado', valor: balance.totales.resultado_ejercicio, color: '#15803D' },
  ] : [];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-extrabold text-ink">Panel general</h1>
        <p className="text-muted text-sm mt-1">Vista ejecutiva transversal — periodo {periodoActual}</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard label="Liquidez hoy" accent="celeste"
          value={proy ? money(proy.saldo_inicial) : (liquidez != null ? money(liquidez) : '—')}
          sparkData={proy ? [proy.saldo_inicial, ...proy.semanas_detalle.map((x) => x.saldo_final)] : null}
          sinDato={!proy && liquidez == null} />
        <KpiCard label="Ventas del mes" accent="brand"
          value={ventas ? money(ventas.ingresos_del_mes) : '—'}
          sinDato={!ventas} />
        <KpiCard label="Compras del mes" accent="amber"
          value={ab ? money(ab.compras_del_mes) : '—'}
          sinDato={!ab} />
        <KpiCard label="Valor de inventario" accent="accent"
          value={ab ? money(ab.valor_inventario) : '—'}
          sinDato={!ab} />
      </div>

      <div className="card rounded-xl p-4">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
          <div>
            <h3 className="text-sm font-semibold text-ink">Caja proyectada — próximas 13 semanas</h3>
            <p className="text-xs text-muted mt-0.5">Cobros y pagos pendientes, remuneraciones, leyes sociales, F29 y movimientos programados de Tesorería.</p>
          </div>
          {proy && (
            <div className="flex gap-5 text-xs">
              <div><div className="text-muted">Saldo al {fmtFecha(proy.hasta)}</div><div className={`tnum text-base font-bold ${proy.saldo_final < 0 ? 'text-crimson' : 'text-ink'}`}>{money(proy.saldo_final)}</div></div>
              <div><div className="text-muted">Saldo mínimo</div><div className={`tnum text-base font-bold ${proy.saldo_minimo < 0 ? 'text-crimson' : 'text-ink'}`}>{money(proy.saldo_minimo)}</div></div>
            </div>
          )}
        </div>
        {proy?.primera_semana_negativa && (
          <div className="rounded-lg bg-crimson-soft border border-crimson/30 text-crimson text-xs px-3 py-2 mb-3">
            ⚠ La caja queda en negativo en la semana {proy.primera_semana_negativa.semana} ({fmtFecha(proy.primera_semana_negativa.inicio)} al {fmtFecha(proy.primera_semana_negativa.fin)}): {money(proy.primera_semana_negativa.saldo)}.
          </div>
        )}
        {proy ? <FlujoCajaChart proyeccion={proy} height={250} /> : <p className="text-muted text-sm">Sin datos de Tesorería todavía.</p>}
        <div className="text-xs text-muted mt-2">
          Detalle semana a semana, cobros, pagos y movimientos programados en <Link to="/tesoreria" className="text-celeste font-semibold hover:underline">Tesorería → Proyección de caja</Link>.
        </div>
      </div>

      {alertasTotal > 0 && (
        <div className="card rounded-xl p-4 border-l-4 border-amber">
          <div className="text-[#92400e] font-semibold text-sm mb-1">⚠ {alertasTotal} alertas de stock mínimo en Abastecimiento</div>
          <ul className="text-xs text-muted space-y-0.5">
            {ab.alertas.slice(0, 5).map((a, i) => (
              <li key={i}>{a.codigo} · {a.descripcion} — {a.actual} de {a.minimo} mínimo en {a.bodega}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div className="card rounded-xl p-4">
          <h3 className="text-sm font-semibold text-ink mb-3">Balance resumido ({periodoActual})</h3>
          {balance ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={balanceData}>
                <CartesianGrid stroke="#eef0f3" vertical={false} />
                <XAxis dataKey="nombre" tick={{ fill: '#5c6673', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#9aa3ad', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip content={<LightTooltip />} cursor={{ fill: 'rgba(14,42,71,0.04)' }} />
                <Bar dataKey="valor" name="Monto" radius={[6, 6, 0, 0]}>
                  {balanceData.map((d, i) => <Cell key={i} fill={d.color} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : <p className="text-muted text-sm">Sin asientos centralizados este periodo todavía.</p>}
        </div>

        <div className="card rounded-xl p-4">
          <h3 className="text-sm font-semibold text-ink mb-3">Abastecimiento: compras vs. producción del mes</h3>
          {ab ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={[
                { nombre: 'Compras ($)', valor: ab.compras_del_mes },
                { nombre: 'Producción (un.)', valor: ab.produccion_del_mes },
              ]}>
                <CartesianGrid stroke="#eef0f3" vertical={false} />
                <XAxis dataKey="nombre" tick={{ fill: '#5c6673', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#9aa3ad', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip content={<LightTooltip />} cursor={{ fill: 'rgba(14,42,71,0.04)' }} />
                <Bar dataKey="valor" name="Valor" radius={[6, 6, 0, 0]} fill="#2E8FC6" />
              </BarChart>
            </ResponsiveContainer>
          ) : <p className="text-muted text-sm">Sin datos todavía.</p>}
        </div>
      </div>

      {error && <div className="text-crimson text-sm">{error}</div>}

      <p className="text-xs text-muted">
        "Ventas del mes" refleja las facturas de venta confirmadas. La caja proyectada parte del saldo real de las cuentas
        de Tesorería y suma solo flujos que existen en el sistema (facturas pendientes, nómina, F29 y programados).
      </p>
    </div>
  );
}
