import { useEffect, useState } from 'react';
import { ShieldCheck, Activity, Receipt, Plug } from 'lucide-react';
import { api, fmtFecha } from '../../lib/api';
import { useAuth } from '../../lib/AuthContext';
import KpiCard from '../../components/KpiCard';

const SII_LABEL = { demo: 'Modo demo', conectado: 'Conectado (BaseAPI)', sin_configurar: 'Sin configurar' };

export default function CoreDashboard() {
  const { empresaId } = useAuth();
  const [data, setData] = useState(null);

  useEffect(() => {
    api(`/api/core/dashboard${empresaId ? `?empresa_id=${empresaId}` : ''}`).then(setData).catch(() => setData(null));
  }, [empresaId]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-xl font-bold text-ink">Panel — Core y Configuración</h2>
        <p className="text-muted text-sm mt-1">Usuarios, auditoría, configuración fiscal y salud de integraciones.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard label="Usuarios activos" accent="brand"
          value={data ? String(data.usuarios_activos) : '—'} sinDato={!data} />
        <KpiCard label="Eventos de auditoría (7 días)" accent="celeste"
          value={data ? String(data.auditoria_7d) : '—'} sinDato={!data} />
        <KpiCard label="Config. fiscal vigente" accent="accent"
          value={data?.config_fiscal ? `IVA ${Number(data.config_fiscal.tasa_iva)}%` : 'Sin definir'}
          sinDato={!data} />
        <KpiCard label="Salud de integraciones" accent="amber"
          value={data ? (SII_LABEL[data.salud_integraciones.sii_modo] || data.salud_integraciones.sii_modo) : '—'}
          sinDato={!data} />
      </div>

      {!empresaId && (
        <div className="card rounded-xl p-4 text-sm text-muted">
          Selecciona una empresa activa arriba para ver su configuración fiscal vigente — el resto de este panel
          (usuarios y auditoría) es transversal a todas las empresas que administras.
        </div>
      )}

      <div className="card rounded-xl p-4">
        <h3 className="text-sm font-semibold text-ink mb-3 flex items-center gap-2"><Activity size={16} className="text-celeste" /> Actividad reciente</h3>
        {data?.ultimos_eventos?.length ? (
          <ul className="text-sm divide-y divide-line">
            {data.ultimos_eventos.map((e, i) => (
              <li key={i} className="py-2 flex items-center justify-between gap-3">
                <span className="text-ink">{e.accion} · {e.modulo || '—'}{e.entidad ? ` / ${e.entidad}` : ''}</span>
                <span className="text-xs text-muted">{e.email} · {fmtFecha(e.created_at)}</span>
              </li>
            ))}
          </ul>
        ) : <p className="text-muted text-sm">Sin actividad registrada todavía — se empieza a llenar con cada guardado en el ERP.</p>}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="card rounded-xl p-4 flex gap-3 items-start">
          <ShieldCheck size={20} className="text-accent shrink-0 mt-0.5" />
          <div>
            <h4 className="text-sm font-semibold text-ink">RBAC por módulo</h4>
            <p className="text-xs text-muted mt-1">Los roles Administrador, Contador y Operador vienen predefinidos (pestaña "Roles y permisos") y controlan quién ve/edita cada módulo. Hoy el control es a nivel de módulo completo, no por acción individual.</p>
          </div>
        </div>
        <div className="card rounded-xl p-4 flex gap-3 items-start">
          <Plug size={20} className="text-celeste shrink-0 mt-0.5" />
          <div>
            <h4 className="text-sm font-semibold text-ink">Integraciones</h4>
            <p className="text-xs text-muted mt-1">
              La única integración real hoy es la consulta al SII (RCV/Honorarios vía BaseAPI o modo demo).
              Estado actual: <strong>{data ? (SII_LABEL[data.salud_integraciones.sii_modo] || data.salud_integraciones.sii_modo) : '—'}</strong>.
            </p>
          </div>
        </div>
      </div>

      <div className="card rounded-xl p-4 flex gap-3 items-start">
        <Receipt size={20} className="text-amber shrink-0 mt-0.5" />
        <p className="text-xs text-muted">
          Este panel y los submódulos de abajo (Empresas, Sucursales, Usuarios, Roles y permisos, Parámetros fiscales)
          corresponden a la Fase 3 del esquema de Core diseñado junto con la Fase 1 — se aplicó ya a la base de datos
          (schema <code className="text-ink">core</code>), convive sin romper nada de lo existente.
        </p>
      </div>
    </div>
  );
}
