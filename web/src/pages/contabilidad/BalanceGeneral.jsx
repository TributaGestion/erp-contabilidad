import { useEffect, useState } from 'react';
import { api, fmt } from '../../lib/api';
import { useAuth } from '../../lib/AuthContext';

const periodoActual = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;

function Bloque({ titulo, items, total }) {
  return (
    <div className="card rounded-xl p-4">
      <h3 className="text-sm font-semibold text-ink mb-3">{titulo}</h3>
      <table className="w-full text-sm">
        <tbody>
          {items.map((i) => (
            <tr key={i.codigo} className="border-t border-line">
              <td className="px-2 py-1.5 tnum text-muted">{i.codigo}</td>
              <td className="px-2 py-1.5">{i.nombre}</td>
              <td className="px-2 py-1.5 text-right tnum">${fmt(i.saldo)}</td>
            </tr>
          ))}
          {!items.length && <tr><td colSpan={3} className="px-2 py-3 text-center text-muted">Sin movimientos.</td></tr>}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-ink/20 font-semibold">
            <td className="px-2 py-2" colSpan={2}>Total</td>
            <td className="px-2 py-2 text-right tnum">${fmt(total)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export default function BalanceGeneral() {
  const { empresaId } = useAuth();
  const [periodo, setPeriodo] = useState(periodoActual);
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!empresaId) { setData(null); return; }
    const qs = new URLSearchParams({ empresa_id: empresaId, ...(periodo ? { periodo } : {}) });
    api(`/api/reportes/balance?${qs}`).then(setData).catch(() => setData(null));
  }, [empresaId, periodo]);

  if (!empresaId) {
    return <div className="card rounded-xl p-8 text-center text-muted">Selecciona una empresa activa arriba para ver su balance.</div>;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="card rounded-xl p-4 flex items-center gap-3">
        <label className="text-xs uppercase tracking-wide text-muted">Periodo</label>
        <input type="month" value={periodo} onChange={(e) => setPeriodo(e.target.value)}
          className="rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
        <button onClick={() => setPeriodo('')} className="text-xs text-muted underline">Ver todos los periodos</button>
        {data && (
          <span className={`badge ${data.cuadra ? 'badge-ok' : 'badge-bad'} ml-auto`}>
            {data.cuadra ? 'Balance cuadrado' : 'Balance no cuadra'}
          </span>
        )}
      </div>

      {data ? (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Bloque titulo="Activos" items={data.activos} total={data.totales.activos} />
            <Bloque titulo="Pasivos" items={data.pasivos} total={data.totales.pasivos} />
            <Bloque titulo="Patrimonio" items={data.patrimonio} total={data.totales.patrimonio} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Bloque titulo="Estado de Resultados — Ingresos" items={data.ingresos} total={data.totales.ingresos} />
            <Bloque titulo="Estado de Resultados — Gastos" items={data.gastos} total={data.totales.gastos} />
          </div>

          <div className="card rounded-xl p-4 flex items-center justify-between">
            <span className="text-sm font-semibold text-ink">Resultado del ejercicio</span>
            <span className={`tnum text-xl font-bold ${data.totales.resultado_ejercicio >= 0 ? 'text-[#166534]' : 'text-crimson'}`}>
              ${fmt(data.totales.resultado_ejercicio)}
            </span>
          </div>
        </>
      ) : <div className="card rounded-xl p-8 text-center text-muted">Sin datos para este periodo.</div>}
    </div>
  );
}
