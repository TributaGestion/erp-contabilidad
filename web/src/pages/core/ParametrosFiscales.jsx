import { useEffect, useState } from 'react';
import { api, fmtFecha } from '../../lib/api';
import { useAuth } from '../../lib/AuthContext';

const hoy = new Date().toISOString().slice(0, 10);

export default function ParametrosFiscales() {
  const { empresaId } = useAuth();
  const [vigente, setVigente] = useState(null);
  const [historial, setHistorial] = useState([]);
  const [form, setForm] = useState({ vigente_desde: hoy, tasa_iva: 19, tasa_retencion_honorarios: 14.5, regimen_tributario: '' });
  const [error, setError] = useState('');

  function cargar() {
    if (!empresaId) { setVigente(null); setHistorial([]); return; }
    api(`/api/core/parametros-fiscales?empresa_id=${empresaId}`).then((d) => { setVigente(d.vigente); setHistorial(d.historial); });
  }
  useEffect(cargar, [empresaId]);

  async function guardar(e) {
    e.preventDefault();
    setError('');
    try {
      await api('/api/core/parametros-fiscales', { method: 'POST', body: JSON.stringify({ ...form, empresa_id: empresaId }) });
      cargar();
    } catch (err) { setError(err.message); }
  }

  if (!empresaId) {
    return <div className="card rounded-xl p-8 text-center text-muted">Selecciona una empresa activa arriba para ver sus parámetros fiscales.</div>;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="card rounded-xl p-4">
        <h3 className="text-sm font-semibold text-ink mb-3">Parámetros vigentes</h3>
        {vigente ? (
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-lg bg-bg border border-line p-3">
              <div className="text-xs uppercase text-muted font-semibold">Tasa IVA</div>
              <div className="tnum text-lg font-bold text-ink mt-1">{Number(vigente.tasa_iva)}%</div>
            </div>
            <div className="rounded-lg bg-bg border border-line p-3">
              <div className="text-xs uppercase text-muted font-semibold">Retención honorarios</div>
              <div className="tnum text-lg font-bold text-ink mt-1">{Number(vigente.tasa_retencion_honorarios)}%</div>
            </div>
            <div className="rounded-lg bg-bg border border-line p-3">
              <div className="text-xs uppercase text-muted font-semibold">Régimen tributario</div>
              <div className="text-sm font-semibold text-ink mt-1">{vigente.regimen_tributario || '—'}</div>
            </div>
          </div>
        ) : <p className="text-muted text-sm">Esta empresa todavía no tiene parámetros fiscales definidos acá. Esto es informativo por ahora: el motor de centralización (Contabilidad) no lee todavía esta tabla — calcula el IVA y la retención a partir de los montos que ya vienen en cada documento importado del SII, no de una tasa configurada aquí.</p>}
      </div>

      <div className="card rounded-xl p-4">
        <h3 className="text-sm font-semibold text-ink mb-3">Historial</h3>
        <div className="overflow-hidden rounded-lg border border-line">
          <table className="w-full text-sm">
            <thead className="bg-bg">
              <tr className="text-left text-xs uppercase tracking-wide text-muted">
                <th className="px-3 py-2">Vigente desde</th>
                <th className="px-3 py-2">IVA</th>
                <th className="px-3 py-2">Retención honorarios</th>
                <th className="px-3 py-2">Régimen</th>
              </tr>
            </thead>
            <tbody>
              {historial.map((p) => (
                <tr key={p.id} className="border-t border-line">
                  <td className="px-3 py-2 tnum">{fmtFecha(p.vigente_desde)}</td>
                  <td className="px-3 py-2 tnum">{Number(p.tasa_iva)}%</td>
                  <td className="px-3 py-2 tnum">{Number(p.tasa_retencion_honorarios)}%</td>
                  <td className="px-3 py-2">{p.regimen_tributario || '—'}</td>
                </tr>
              ))}
              {!historial.length && <tr><td colSpan={4} className="px-3 py-4 text-center text-muted">Sin historial todavía.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <form onSubmit={guardar} className="card rounded-xl p-4 flex flex-col gap-3 max-w-lg">
        <h3 className="text-sm font-semibold text-ink">Definir nuevo valor vigente</h3>
        <p className="text-xs text-muted -mt-2">
          No reemplaza el historial: agrega una fila nueva vigente desde la fecha indicada, para no perder el valor
          que regía en periodos pasados (ej. si el IVA cambia, los asientos ya centralizados del periodo anterior
          siguen leyendo la tasa que correspondía entonces).
        </p>
        {error && <div className="rounded-lg bg-crimson-soft border border-crimson/30 text-crimson text-xs px-3 py-2">{error}</div>}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Vigente desde</label>
            <input type="date" value={form.vigente_desde} onChange={(e) => setForm({ ...form, vigente_desde: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Régimen tributario</label>
            <input value={form.regimen_tributario} onChange={(e) => setForm({ ...form, regimen_tributario: e.target.value })}
              placeholder="ej. Régimen Pro Pyme" className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Tasa IVA (%)</label>
            <input type="number" step="0.01" value={form.tasa_iva} onChange={(e) => setForm({ ...form, tasa_iva: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Retención honorarios (%)</label>
            <input type="number" step="0.01" value={form.tasa_retencion_honorarios} onChange={(e) => setForm({ ...form, tasa_retencion_honorarios: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
          </div>
        </div>
        <button className="self-start rounded-lg bg-accent text-white font-semibold px-4 py-2 text-sm hover:brightness-110 transition">Guardar</button>
      </form>
    </div>
  );
}
