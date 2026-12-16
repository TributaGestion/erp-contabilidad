import { useEffect, useState } from 'react';
import { api, fmt } from '../../lib/api';
import { useAuth } from '../../lib/AuthContext';
import KpiCard from '../../components/KpiCard';

export default function RemuneracionesDashboard() {
  const { empresaId } = useAuth();
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!empresaId) { setData(null); return; }
    api(`/api/remuneraciones/kpis?empresa_id=${empresaId}`).then(setData).catch(() => setData(null));
  }, [empresaId]);

  if (!empresaId) {
    return <div className="card rounded-xl p-8 text-center text-muted">Selecciona una empresa activa arriba para ver sus remuneraciones.</div>;
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-xl font-bold text-ink">Panel — Remuneraciones</h2>
        <p className="text-muted text-sm mt-1">Dotación, nómina base y liquidaciones generadas del periodo ({data?.periodo || '—'}).</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard label="Dotación" accent="brand"
          value={data ? String(data.dotacion) : '—'} sinDato={!data} />
        <KpiCard label="Nómina base (sueldos)" accent="celeste"
          value={data ? `$${fmt(data.nomina_base)}` : '—'} sinDato={!data} />
        <KpiCard label="Costo liquidaciones del mes" accent="amber"
          value={data ? `$${fmt(data.costo_liquidaciones_mes)}` : '—'} sinDato={!data} />
        <KpiCard label="Liquidaciones generadas" accent="accent"
          value={data ? String(data.liquidaciones_generadas_mes) : '—'} sinDato={!data} />
      </div>

      {data?.empleados_sin_liquidar?.length > 0 && (
        <div className="card rounded-xl p-4 border-l-4 border-amber">
          <div className="text-[#92400e] font-semibold text-sm mb-1">
            ⚠ {data.empleados_sin_liquidar.length} empleado(s) sin liquidación generada este periodo
          </div>
          <ul className="text-xs text-muted space-y-0.5">
            {data.empleados_sin_liquidar.map((e) => <li key={e.id}>{e.rut} · {e.nombre}</li>)}
          </ul>
        </div>
      )}

      <p className="text-xs text-muted">
        El cálculo de liquidaciones (gratificación, AFP + comisión, salud, cesantía e impuesto único) usa topes y
        tablas vigentes a diciembre de 2026 documentados en el backend — se reajustan mensualmente por UTM/UF y deben
        actualizarse periódicamente, no son un servicio en línea conectado al SII.
      </p>
    </div>
  );
}
