import { useEffect, useState } from 'react';
import { api, fmt } from '../../lib/api';
import { useAuth } from '../../lib/AuthContext';
import KpiCard from '../../components/KpiCard';

export default function ComprasDashboard() {
  const { empresaId } = useAuth();
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!empresaId) { setData(null); return; }
    api(`/api/abastecimiento/compras/kpis?empresa_id=${empresaId}`).then(setData).catch(() => setData(null));
  }, [empresaId]);

  if (!empresaId) {
    return <div className="card rounded-xl p-8 text-center text-muted">Selecciona una empresa activa arriba para ver sus compras.</div>;
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-xl font-bold text-ink">Panel — Compras y Abastecimiento</h2>
        <p className="text-muted text-sm mt-1">Gasto del mes, cuentas por pagar, documentos pendientes y proveedores principales.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard label="Gasto del mes" accent="brand"
          value={data ? `$${fmt(data.gasto_del_mes)}` : '—'} sinDato={!data} />
        <KpiCard label="Cuentas por pagar" accent="amber"
          value={data ? `$${fmt(data.cuentas_por_pagar)}` : '—'} sinDato={!data} />
        <KpiCard label="Facturas sin confirmar" accent="celeste"
          value={data ? String(data.facturas_pendientes) : '—'} sinDato={!data} />
        <KpiCard label="Órdenes de producción pendientes" accent="accent"
          value={data ? String(data.ordenes_pendientes) : '—'} sinDato={!data} />
      </div>

      <div className="card rounded-xl p-4">
        <h3 className="text-sm font-semibold text-ink mb-3">Top proveedores (por compras confirmadas)</h3>
        {data?.top_proveedores?.length ? (
          <div className="overflow-hidden rounded-lg border border-line">
            <table className="w-full text-sm">
              <thead className="bg-bg">
                <tr className="text-left text-xs uppercase tracking-wide text-muted">
                  <th className="px-3 py-2">RUT</th>
                  <th className="px-3 py-2">Proveedor</th>
                  <th className="px-3 py-2 text-right">Total comprado</th>
                </tr>
              </thead>
              <tbody>
                {data.top_proveedores.map((p, i) => (
                  <tr key={i} className="border-t border-line">
                    <td className="px-3 py-2 tnum">{p.rut || '—'}</td>
                    <td className="px-3 py-2">{p.nombre}</td>
                    <td className="px-3 py-2 text-right tnum">${fmt(p.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="text-muted text-sm">Sin facturas confirmadas todavía.</p>}
      </div>

      <p className="text-xs text-muted">
        "Cuentas por pagar" es el saldo real de la cuenta contable 2-100 (Proveedores por Pagar), calculado desde los
        asientos de Contabilidad — pero hoy sólo crece: ninguna acción en Tesorería genera todavía el asiento inverso
        al pagar a un proveedor, así que este número no baja automáticamente cuando se paga una factura.
      </p>
    </div>
  );
}
