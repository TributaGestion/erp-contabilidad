import { useEffect, useState } from 'react';
import { Play } from 'lucide-react';
import { api, fmt } from '../../lib/api';
import { useAuth } from '../../lib/AuthContext';

const periodoActual = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;

export default function Liquidaciones() {
  const { empresaId } = useAuth();
  const [liquidaciones, setLiquidaciones] = useState([]);
  const [empleados, setEmpleados] = useState([]);
  const [empleadoId, setEmpleadoId] = useState('');
  const [periodo, setPeriodo] = useState(periodoActual);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  function cargar() {
    if (!empresaId) { setLiquidaciones([]); return; }
    api(`/api/remuneraciones/liquidaciones?empresa_id=${empresaId}`).then((d) => setLiquidaciones(d.liquidaciones));
  }
  useEffect(() => {
    cargar();
    if (empresaId) api(`/api/remuneraciones/empleados?empresa_id=${empresaId}`).then((d) => {
      setEmpleados(d.empleados);
      setEmpleadoId((prev) => prev || d.empleados[0]?.id || '');
    });
  }, [empresaId]);

  async function generar(e) {
    e.preventDefault();
    if (!empleadoId) { setError('Crea un empleado primero.'); return; }
    setError(''); setMsg(''); setBusy(true);
    try {
      await api('/api/remuneraciones/liquidaciones', { method: 'POST', body: JSON.stringify({ empleado_id: empleadoId, periodo }) });
      setMsg('Liquidación generada correctamente.');
      cargar();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  if (!empresaId) {
    return <div className="card rounded-xl p-8 text-center text-muted">Selecciona una empresa activa arriba.</div>;
  }

  return (
    <div className="flex flex-col gap-4">
      {msg && <div className="rounded-lg bg-accent-soft border border-accent/30 text-[#166534] text-xs px-3 py-2">{msg}</div>}

      <form onSubmit={generar} className="card rounded-xl p-4 flex flex-wrap items-end gap-3">
        {error && <div className="w-full rounded-lg bg-crimson-soft border border-crimson/30 text-crimson text-xs px-3 py-2">{error}</div>}
        <div>
          <label className="block text-xs uppercase tracking-wide text-muted mb-1">Empleado</label>
          <select value={empleadoId} onChange={(e) => setEmpleadoId(e.target.value)}
            className="rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand">
            {empleados.map((emp) => <option key={emp.id} value={emp.id}>{emp.nombre}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs uppercase tracking-wide text-muted mb-1">Periodo</label>
          <input type="month" value={periodo} onChange={(e) => setPeriodo(e.target.value)}
            className="rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
        </div>
        <button disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-brand text-white font-semibold px-4 py-2 text-sm hover:brightness-110 transition disabled:opacity-50">
          <Play size={14} /> {busy ? 'Generando…' : 'Generar liquidación'}
        </button>
      </form>

      <div className="card rounded-xl p-4">
        <h3 className="text-sm font-semibold text-ink mb-3">Liquidaciones generadas</h3>
        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full text-sm">
            <thead className="bg-bg">
              <tr className="text-left text-xs uppercase tracking-wide text-muted">
                <th className="px-3 py-2">Periodo</th><th className="px-3 py-2">Empleado</th>
                <th className="px-3 py-2 text-right">Sueldo base</th><th className="px-3 py-2 text-right">Gratificación</th>
                <th className="px-3 py-2 text-right">Previsión</th><th className="px-3 py-2 text-right">Salud</th>
                <th className="px-3 py-2 text-right">Impuesto único</th><th className="px-3 py-2 text-right">Líquido a pago</th>
              </tr>
            </thead>
            <tbody>
              {liquidaciones.map((l) => (
                <tr key={l.id} className="border-t border-line">
                  <td className="px-3 py-2 tnum">{l.periodo}</td>
                  <td className="px-3 py-2">{l.nombre}</td>
                  <td className="px-3 py-2 text-right tnum">${fmt(l.sueldo_base)}</td>
                  <td className="px-3 py-2 text-right tnum">${fmt(l.gratificacion)}</td>
                  <td className="px-3 py-2 text-right tnum">${fmt(Number(l.descuento_prevision) + Number(l.comision_afp))}</td>
                  <td className="px-3 py-2 text-right tnum">${fmt(l.descuento_salud)}</td>
                  <td className="px-3 py-2 text-right tnum">${fmt(l.impuesto_unico)}</td>
                  <td className="px-3 py-2 text-right tnum font-semibold">${fmt(l.liquido_a_pago)}</td>
                </tr>
              ))}
              {!liquidaciones.length && <tr><td colSpan={8} className="px-3 py-4 text-center text-muted">Sin liquidaciones todavía.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
