import { useEffect, useState } from 'react';
import { api, fmt } from '../../lib/api';
import { useAuth } from '../../lib/AuthContext';
import KpiCard from '../../components/KpiCard';

export default function ContabilidadDashboard() {
  const { empresaId } = useAuth();
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!empresaId) { setData(null); return; }
    api(`/api/reportes/kpis?empresa_id=${empresaId}`).then(setData).catch(() => setData(null));
  }, [empresaId]);

  if (!empresaId) {
    return <div className="card rounded-xl p-8 text-center text-muted">Selecciona una empresa activa arriba para ver su contabilidad.</div>;
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-xl font-bold text-ink">Panel — Contabilidad y Finanzas</h2>
        <p className="text-muted text-sm mt-1">
          Documentos por clasificar/centralizar, asientos del mes ({data?.periodo || '—'}) y si el balance cuadra.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard label="Documentos sin clasificar" accent="amber"
          value={data ? String(data.documentos_pendientes) : '—'} sinDato={!data} />
        <KpiCard label="Clasificados por centralizar" accent="celeste"
          value={data ? String(data.documentos_por_centralizar) : '—'} sinDato={!data} />
        <KpiCard label="Asientos del mes" accent="brand"
          value={data ? String(data.asientos_del_mes) : '—'} sinDato={!data} />
        <KpiCard label="Resultado del ejercicio (mes)" accent="accent"
          value={data ? `$${fmt(data.resultado_ejercicio_mes)}` : '—'} sinDato={!data} />
      </div>

      {data && (
        <div className={`card rounded-xl p-4 border-l-4 ${data.balance_cuadra ? 'border-accent' : 'border-crimson'}`}>
          <div className={`font-semibold text-sm ${data.balance_cuadra ? 'text-[#166534]' : 'text-crimson'}`}>
            {data.balance_cuadra
              ? '✓ El balance del mes cuadra (Activos = Pasivos + Patrimonio).'
              : '⚠ El balance del mes no cuadra todavía — revisa Libro Mayor / Balance General.'}
          </div>
        </div>
      )}

      {data && data.documentos_pendientes > 0 && (
        <div className="card rounded-xl p-4 border-l-4 border-amber">
          <div className="text-[#92400e] font-semibold text-sm">
            ⚠ Hay {data.documentos_pendientes} documento(s) importados del SII sin clasificar todavía en la pestaña "Documentos".
          </div>
        </div>
      )}

      <p className="text-xs text-muted">
        Estos KPIs salen directamente de las tablas documents/journal_entries/journal_lines ya existentes — no hay
        datos nuevos que inventar aquí, es el módulo más maduro del sistema (es donde partió el ERP).
      </p>
    </div>
  );
}
