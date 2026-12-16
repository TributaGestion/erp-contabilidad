import { useEffect, useState } from 'react';
import { api, fmt } from '../../lib/api';
import { useAuth } from '../../lib/AuthContext';
import KpiCard from '../../components/KpiCard';

export default function VentasDashboard() {
  const { empresaId } = useAuth();
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!empresaId) { setData(null); return; }
    api(`/api/ventas/kpis?empresa_id=${empresaId}`).then(setData).catch(() => setData(null));
  }, [empresaId]);

  if (!empresaId) {
    return <div className="card rounded-xl p-8 text-center text-muted">Selecciona una empresa activa arriba para ver sus ventas.</div>;
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-xl font-bold text-ink">Panel — Ventas y Facturación</h2>
        <p className="text-muted text-sm mt-1">Ingresos del mes, ticket promedio, cuentas por cobrar y facturación pendiente.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard label="Ingresos del mes" accent="brand"
          value={data ? `$${fmt(data.ingresos_del_mes)}` : '—'} sinDato={!data} />
        <KpiCard label="Ticket promedio" accent="celeste"
          value={data?.ticket_promedio != null ? `$${fmt(data.ticket_promedio)}` : '—'}
          sinDato={!data || data.ticket_promedio == null} />
        <KpiCard label="Conversión de cotizaciones" accent="accent" sinDato />
        <KpiCard label="Cuentas por cobrar" accent="amber"
          value={data ? `$${fmt(data.cuentas_por_cobrar)}` : '—'} sinDato={!data} />
      </div>

      {data && data.facturas_pendientes > 0 && (
        <div className="card rounded-xl p-4 border-l-4 border-amber">
          <div className="text-[#92400e] font-semibold text-sm">⚠ {data.facturas_pendientes} factura(s) de venta sin confirmar — no mueven stock ni se contabilizan hasta confirmarlas.</div>
        </div>
      )}

      <div className="card rounded-xl p-4 text-sm text-muted">
        "Conversión de cotizaciones" queda marcado como módulo pendiente a propósito: el sistema todavía no tiene un
        flujo de cotizaciones (sólo facturación directa), así que no hay una tasa real que mostrar — se prefiere
        decir "pendiente" antes que inventar un número.
      </div>

      <p className="text-xs text-muted">
        "Cuentas por cobrar" es el saldo real de la cuenta contable 1-120 (Clientes por Cobrar), calculado desde los
        asientos de Contabilidad — con la misma limitación que "Cuentas por pagar" en Compras: hoy nada en Tesorería
        genera el asiento inverso al recibir el pago de un cliente, así que este número sólo crece.
      </p>
    </div>
  );
}
