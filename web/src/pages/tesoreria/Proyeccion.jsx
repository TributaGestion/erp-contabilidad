import { Fragment, useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, TriangleAlert } from 'lucide-react';
import { api, money, fmtFecha } from '../../lib/api';
import { useAuth } from '../../lib/AuthContext';
import KpiCard from '../../components/KpiCard';
import FlujoCajaChart from '../../components/FlujoCajaChart';

const FUENTES = {
  venta: { label: 'Cobro', cls: 'badge-ok' },
  compra: { label: 'Proveedor', cls: 'badge-warn' },
  remuneraciones: { label: 'Remuneraciones', cls: 'badge-warn' },
  f29: { label: 'F29', cls: 'badge-bad' },
  programado: { label: 'Programado', cls: 'badge-warn' },
  movimiento: { label: 'Registrado', cls: 'badge-warn' },
};

const inputCls = 'w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand';

export default function Proyeccion() {
  const { empresaId } = useAuth();
  const [semanas, setSemanas] = useState(13);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [abiertas, setAbiertas] = useState({});
  const [cfg, setCfg] = useState({ dias_cobro: 30, dias_pago: 30 });
  const [savingCfg, setSavingCfg] = useState(false);

  function cargar() {
    if (!empresaId) { setData(null); return; }
    setError('');
    api(`/api/tesoreria/proyeccion?empresa_id=${empresaId}&semanas=${semanas}`)
      .then((d) => { setData(d); setCfg({ dias_cobro: d.config.dias_cobro, dias_pago: d.config.dias_pago }); })
      .catch((e) => setError(e.message));
  }
  useEffect(cargar, [empresaId, semanas]);

  async function guardarCfg(e) {
    e.preventDefault();
    setSavingCfg(true); setError('');
    try {
      await api('/api/tesoreria/config', { method: 'PUT', body: JSON.stringify({ empresa_id: empresaId, dias_cobro: Number(cfg.dias_cobro), dias_pago: Number(cfg.dias_pago) }) });
      cargar();
    } catch (err) { setError(err.message); } finally { setSavingCfg(false); }
  }

  if (!empresaId) {
    return <div className="card rounded-xl p-8 text-center text-muted">Selecciona una empresa activa arriba para proyectar su caja.</div>;
  }

  const neg = data?.primera_semana_negativa;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-ink">Proyección de caja</h2>
          <p className="text-muted text-sm mt-1">
            {data ? <>Desde hoy ({fmtFecha(data.hoy)}) hasta el {fmtFecha(data.hasta)}, semana a semana.</> : 'Calculando…'}
          </p>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <span className="text-muted">Horizonte</span>
          <select value={semanas} onChange={(e) => setSemanas(Number(e.target.value))} className="rounded-lg bg-bg border border-line px-3 py-1.5 text-sm">
            <option value={4}>4 semanas</option>
            <option value={8}>8 semanas</option>
            <option value={13}>13 semanas</option>
            <option value={26}>26 semanas</option>
          </select>
        </div>
      </div>

      {error && <div className="rounded-lg bg-crimson-soft border border-crimson/30 text-crimson text-xs px-3 py-2">{error}</div>}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard label="Saldo hoy" accent="celeste" value={data ? money(data.saldo_inicial) : '—'} sinDato={!data} />
        <KpiCard label={`Saldo en ${semanas} semanas`} accent="brand" value={data ? money(data.saldo_final) : '—'} sinDato={!data}
          sparkData={data ? [data.saldo_inicial, ...data.semanas_detalle.map((s) => s.saldo_final)] : null} />
        <KpiCard label="Saldo mínimo proyectado" accent="amber" value={data ? money(data.saldo_minimo) : '—'} sinDato={!data} />
        <KpiCard label="Ingresos − egresos" accent="accent" value={data ? money(data.ingresos_proyectados - data.egresos_proyectados) : '—'} sinDato={!data} />
      </div>

      {neg && (
        <div className="card rounded-xl p-4 border-l-4 border-crimson flex gap-3 items-start">
          <TriangleAlert size={18} className="text-crimson shrink-0 mt-0.5" />
          <div className="text-sm">
            <div className="font-semibold text-crimson">La caja queda en negativo en la semana {neg.semana} ({fmtFecha(neg.inicio)} al {fmtFecha(neg.fin)})</div>
            <div className="text-muted text-xs mt-0.5">Saldo proyectado al cierre de esa semana: {money(neg.saldo)}. Revisa cobros pendientes, plazos con proveedores o financiamiento.</div>
          </div>
        </div>
      )}
      {data && (data.vencidos.por_cobrar > 0 || data.vencidos.por_pagar > 0) && (
        <div className="card rounded-xl p-4 border-l-4 border-amber text-sm">
          <div className="font-semibold text-[#92400e]">Facturas vencidas (se proyectan en la semana 1)</div>
          <div className="text-muted text-xs mt-0.5">Por cobrar: {money(data.vencidos.por_cobrar)} · Por pagar: {money(data.vencidos.por_pagar)}</div>
        </div>
      )}

      <div className="card rounded-xl p-4">
        <h3 className="text-sm font-semibold text-ink mb-3">Flujo semanal y saldo proyectado</h3>
        {data ? <FlujoCajaChart proyeccion={data} height={300} /> : <p className="text-muted text-sm">Calculando…</p>}
      </div>

      <div className="card rounded-xl p-4">
        <h3 className="text-sm font-semibold text-ink mb-3">Detalle por semana</h3>
        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full text-sm">
            <thead className="bg-bg">
              <tr className="text-left text-xs uppercase tracking-wide text-muted">
                <th className="px-3 py-2">Semana</th><th className="px-3 py-2 text-right">Saldo inicial</th>
                <th className="px-3 py-2 text-right">Ingresos</th><th className="px-3 py-2 text-right">Egresos</th>
                <th className="px-3 py-2 text-right">Saldo final</th>
              </tr>
            </thead>
            <tbody>
              {data?.semanas_detalle.map((s) => (
                <Fragment key={s.semana}>
                  <tr className={`border-t border-line ${s.detalle.length ? 'cursor-pointer hover:bg-bg' : ''}`}
                    onClick={() => s.detalle.length && setAbiertas({ ...abiertas, [s.semana]: !abiertas[s.semana] })}>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        {s.detalle.length ? (abiertas[s.semana] ? <ChevronDown size={14} /> : <ChevronRight size={14} />) : <span className="w-[14px]" />}
                        S{s.semana} · {fmtFecha(s.inicio)} al {fmtFecha(s.fin)}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right tnum">{money(s.saldo_inicial)}</td>
                    <td className="px-3 py-2 text-right tnum text-[#166534]">{s.ingresos ? money(s.ingresos) : '—'}</td>
                    <td className="px-3 py-2 text-right tnum text-crimson">{s.egresos ? money(-s.egresos) : '—'}</td>
                    <td className={`px-3 py-2 text-right tnum font-semibold ${s.saldo_final < 0 ? 'text-crimson' : ''}`}>{money(s.saldo_final)}</td>
                  </tr>
                  {abiertas[s.semana] && s.detalle.map((x, i) => (
                    <tr key={i} className="bg-bg/60 text-xs">
                      <td className="px-3 py-1.5 pl-9" colSpan={2}>
                        <span className="tnum text-muted mr-2">{fmtFecha(x.fecha)}</span>
                        <span className={`badge ${FUENTES[x.fuente]?.cls || 'badge-warn'} mr-2`}>{FUENTES[x.fuente]?.label || x.fuente}</span>
                        {x.concepto}
                        {x.vencida && <span className="badge badge-bad ml-2">vencida el {fmtFecha(x.vencimiento)}</span>}
                        {x.estimado && <span className="text-muted ml-2">(estimado)</span>}
                      </td>
                      <td className="px-3 py-1.5 text-right tnum text-[#166534]">{x.tipo === 'ingreso' ? money(x.monto) : ''}</td>
                      <td className="px-3 py-1.5 text-right tnum text-crimson">{x.tipo === 'egreso' ? money(-x.monto) : ''}</td>
                      <td />
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <form onSubmit={guardarCfg} className="card rounded-xl p-4 flex flex-col gap-3">
          <h3 className="text-sm font-semibold text-ink">Plazos por defecto</h3>
          <p className="text-xs text-muted">Se usan cuando el proveedor no tiene condición de pago en su ficha (ej. "30 días", "contado").</p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs uppercase tracking-wide text-muted mb-1">Días de cobro a clientes</label>
              <input type="number" min="0" max="365" value={cfg.dias_cobro} onChange={(e) => setCfg({ ...cfg, dias_cobro: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wide text-muted mb-1">Días de pago a proveedores</label>
              <input type="number" min="0" max="365" value={cfg.dias_pago} onChange={(e) => setCfg({ ...cfg, dias_pago: e.target.value })} className={inputCls} />
            </div>
          </div>
          <button disabled={savingCfg} className="self-start rounded-lg bg-accent text-white font-semibold px-4 py-2 text-sm hover:brightness-110 transition disabled:opacity-50">
            {savingCfg ? 'Guardando…' : 'Guardar plazos'}
          </button>
        </form>

        <div className="card rounded-xl p-4">
          <h3 className="text-sm font-semibold text-ink mb-2">Qué incluye esta proyección</h3>
          <ul className="text-xs text-muted space-y-1 list-disc pl-4">
            {data?.supuestos.map((s, i) => <li key={i}>{s}</li>)}
          </ul>
        </div>
      </div>
    </div>
  );
}
