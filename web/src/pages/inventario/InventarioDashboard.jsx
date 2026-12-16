import { useEffect, useState } from 'react';
import { api, fmt } from '../../lib/api';
import { useAuth } from '../../lib/AuthContext';
import KpiCard from '../../components/KpiCard';

export default function InventarioDashboard() {
  const { empresaId } = useAuth();
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!empresaId) { setData(null); return; }
    api(`/api/abastecimiento/inventario/kpis?empresa_id=${empresaId}`).then(setData).catch(() => setData(null));
  }, [empresaId]);

  if (!empresaId) {
    return <div className="card rounded-xl p-8 text-center text-muted">Selecciona una empresa activa arriba para ver su inventario.</div>;
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-xl font-bold text-ink">Panel — Inventario y Logística</h2>
        <p className="text-muted text-sm mt-1">Valorización, rotación y stock mínimo del inventario.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard label="Valor de inventario" accent="brand"
          value={data ? `$${fmt(data.valor_inventario)}` : '—'} sinDato={!data} />
        <KpiCard label="Rotación mensual" accent="celeste"
          value={data?.rotacion_mensual != null ? `${data.rotacion_mensual}×` : '—'}
          sinDato={!data || data.rotacion_mensual == null} />
        <KpiCard label="Productos con stock" accent="accent"
          value={data ? String(data.productos_con_stock) : '—'} sinDato={!data} />
        <KpiCard label="Alertas de stock mínimo" accent="amber"
          value={data ? String(data.alertas.length) : '—'} sinDato={!data} />
      </div>

      {data?.alertas?.length > 0 && (
        <div className="card rounded-xl p-4 border-l-4 border-amber">
          <div className="text-[#92400e] font-semibold text-sm mb-2">⚠ Productos bajo stock mínimo</div>
          <ul className="text-sm text-ink space-y-1">
            {data.alertas.map((a, i) => (
              <li key={i}>{a.codigo} · {a.descripcion} — actual {a.actual}, mínimo {a.minimo} ({a.bodega})</li>
            ))}
          </ul>
        </div>
      )}

      <div className="card rounded-xl p-4">
        <h3 className="text-sm font-semibold text-ink mb-3">Top 5 productos por valor en bodega</h3>
        {data?.top_productos?.length ? (
          <div className="overflow-hidden rounded-lg border border-line">
            <table className="w-full text-sm">
              <thead className="bg-bg">
                <tr className="text-left text-xs uppercase tracking-wide text-muted">
                  <th className="px-3 py-2">Código</th>
                  <th className="px-3 py-2">Descripción</th>
                  <th className="px-3 py-2">Origen</th>
                  <th className="px-3 py-2">Bodega</th>
                  <th className="px-3 py-2 text-right">Cantidad</th>
                  <th className="px-3 py-2 text-right">Valor</th>
                </tr>
              </thead>
              <tbody>
                {data.top_productos.map((p, i) => (
                  <tr key={i} className="border-t border-line">
                    <td className="px-3 py-2 tnum">{p.codigo}</td>
                    <td className="px-3 py-2">{p.descripcion}</td>
                    <td className="px-3 py-2"><span className={`badge ${p.origen === 'importado' ? 'badge-warn' : p.origen === 'producido' ? 'badge-ok' : 'badge-ok'}`}>{p.origen}</span></td>
                    <td className="px-3 py-2 text-muted">{p.bodega}</td>
                    <td className="px-3 py-2 text-right tnum">{fmt(p.cantidad)}</td>
                    <td className="px-3 py-2 text-right tnum">${fmt(p.valor)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="text-muted text-sm">Sin stock valorizado todavía.</p>}
      </div>

      <p className="text-xs text-muted">
        "Rotación mensual" es un proxy (salidas del mes a costo ÷ valor actual de inventario), no una métrica contable
        certificada — todavía no existe un módulo de Ventas que entregue el costo de venta real para calcularla con
        precisión.
      </p>
    </div>
  );
}
