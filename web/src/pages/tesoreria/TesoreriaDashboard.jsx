import { useEffect, useState } from 'react';
import { api, fmt } from '../../lib/api';
import { useAuth } from '../../lib/AuthContext';
import KpiCard from '../../components/KpiCard';

export default function TesoreriaDashboard() {
  const { empresaId } = useAuth();
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!empresaId) { setData(null); return; }
    api(`/api/tesoreria/kpis?empresa_id=${empresaId}`).then(setData).catch(() => setData(null));
  }, [empresaId]);

  if (!empresaId) {
    return <div className="card rounded-xl p-8 text-center text-muted">Selecciona una empresa activa arriba para ver su tesorería.</div>;
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-xl font-bold text-ink">Panel — Tesorería</h2>
        <p className="text-muted text-sm mt-1">Liquidez total, movimientos del mes ({data?.periodo || '—'}) y cuentas con saldo negativo.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard label="Liquidez total" accent="brand"
          value={data ? `$${fmt(data.liquidez_total)}` : '—'} sinDato={!data} />
        <KpiCard label="Ingresos del mes" accent="accent"
          value={data ? `$${fmt(data.ingresos_del_mes)}` : '—'} sinDato={!data} />
        <KpiCard label="Egresos del mes" accent="amber"
          value={data ? `$${fmt(data.egresos_del_mes)}` : '—'} sinDato={!data} />
        <KpiCard label="Cuentas con saldo negativo" accent="celeste"
          value={data ? String(data.cuentas_con_saldo_negativo) : '—'} sinDato={!data} />
      </div>

      {data?.alertas?.length > 0 && (
        <div className="card rounded-xl p-4 border-l-4 border-crimson">
          <div className="text-crimson font-semibold text-sm mb-1">⚠ {data.alertas.length} cuenta(s) con saldo negativo</div>
          <ul className="text-xs text-muted space-y-0.5">
            {data.alertas.map((a, i) => <li key={i}>{a.nombre}: ${fmt(a.saldo)}</li>)}
          </ul>
        </div>
      )}

      <div className="card rounded-xl p-4">
        <h3 className="text-sm font-semibold text-ink mb-3">Cuentas</h3>
        {data?.cuentas?.length ? (
          <div className="overflow-hidden rounded-lg border border-line">
            <table className="w-full text-sm">
              <thead className="bg-bg">
                <tr className="text-left text-xs uppercase tracking-wide text-muted">
                  <th className="px-3 py-2">Cuenta</th><th className="px-3 py-2">Tipo</th><th className="px-3 py-2 text-right">Saldo actual</th>
                </tr>
              </thead>
              <tbody>
                {data.cuentas.map((c, i) => (
                  <tr key={i} className="border-t border-line">
                    <td className="px-3 py-2">{c.nombre}</td>
                    <td className="px-3 py-2 capitalize">{c.tipo}</td>
                    <td className={`px-3 py-2 text-right tnum font-semibold ${c.saldo_actual < 0 ? 'text-crimson' : ''}`}>${fmt(c.saldo_actual)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="text-muted text-sm">Sin cuentas todavía.</p>}
      </div>

      <p className="text-xs text-muted">
        No se muestra "flujo de caja proyectado" a propósito: todavía no existen movimientos recurrentes ni
        presupuesto configurados para proyectar — mostrar un número ahí sería inventarlo.
      </p>
    </div>
  );
}
