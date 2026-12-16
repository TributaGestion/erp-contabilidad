import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api, money, fmtFecha } from '../../lib/api';
import { useAuth } from '../../lib/AuthContext';

const inputCls = 'w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand';
const FREC = { unica: 'Única', semanal: 'Semanal', quincenal: 'Cada 14 días', mensual: 'Mensual' };
const CATEGORIAS = ['Arriendo', 'Servicios básicos', 'Crédito / leasing', 'Honorarios', 'Impuestos', 'Seguros', 'Marketing', 'Aporte de socios', 'Otros'];
const vacio = () => ({ tipo: 'egreso', concepto: '', categoria: 'Arriendo', monto: '', fecha_inicio: new Date().toISOString().slice(0, 10), frecuencia: 'mensual', fecha_fin: '' });

export default function Programados() {
  const { empresaId } = useAuth();
  const [lista, setLista] = useState([]);
  const [form, setForm] = useState(vacio());
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  function cargar() {
    if (!empresaId) { setLista([]); return; }
    api(`/api/tesoreria/programados?empresa_id=${empresaId}`).then((d) => setLista(d.programados));
  }
  useEffect(cargar, [empresaId]);

  async function crear(e) {
    e.preventDefault();
    setSaving(true); setError('');
    try {
      await api('/api/tesoreria/programados', {
        method: 'POST',
        body: JSON.stringify({ ...form, empresa_id: empresaId, monto: Number(form.monto), fecha_fin: form.fecha_fin || null }),
      });
      setForm(vacio());
      cargar();
    } catch (err) { setError(err.message); } finally { setSaving(false); }
  }
  async function alternar(p) {
    await api(`/api/tesoreria/programados/${p.id}/activo`, { method: 'PUT', body: JSON.stringify({ activo: !p.activo }) });
    cargar();
  }
  async function eliminar(p) {
    if (!window.confirm(`¿Eliminar "${p.concepto}"? Dejará de considerarse en la proyección.`)) return;
    await api(`/api/tesoreria/programados/${p.id}`, { method: 'DELETE' });
    cargar();
  }

  if (!empresaId) {
    return <div className="card rounded-xl p-8 text-center text-muted">Selecciona una empresa activa arriba.</div>;
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-xl font-bold text-ink">Movimientos programados</h2>
        <p className="text-muted text-sm mt-1">
          Ingresos y egresos que se repiten o que ya sabes que vienen (arriendo, servicios, cuotas de crédito, aportes).
          Alimentan la proyección de caja; no mueven saldos hasta que registres el movimiento real.
        </p>
      </div>

      <div className="card rounded-xl p-4">
        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full text-sm">
            <thead className="bg-bg">
              <tr className="text-left text-xs uppercase tracking-wide text-muted">
                <th className="px-3 py-2">Concepto</th><th className="px-3 py-2">Tipo</th><th className="px-3 py-2">Frecuencia</th>
                <th className="px-3 py-2">Desde</th><th className="px-3 py-2">Hasta</th><th className="px-3 py-2 text-right">Monto</th>
                <th className="px-3 py-2">Estado</th><th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {lista.map((p) => (
                <tr key={p.id} className={`border-t border-line ${p.activo ? '' : 'opacity-50'}`}>
                  <td className="px-3 py-2">{p.concepto}{p.categoria && <span className="text-muted text-xs"> · {p.categoria}</span>}</td>
                  <td className="px-3 py-2"><span className={`badge ${p.tipo === 'ingreso' ? 'badge-ok' : 'badge-bad'}`}>{p.tipo}</span></td>
                  <td className="px-3 py-2">{FREC[p.frecuencia]}</td>
                  <td className="px-3 py-2 tnum">{fmtFecha(p.fecha_inicio)}</td>
                  <td className="px-3 py-2 tnum">{p.frecuencia === 'unica' ? '—' : (p.fecha_fin ? fmtFecha(p.fecha_fin) : 'sin término')}</td>
                  <td className="px-3 py-2 text-right tnum">{money(p.monto)}</td>
                  <td className="px-3 py-2">
                    <button onClick={() => alternar(p)} className="text-xs font-semibold underline-offset-2 hover:underline">
                      {p.activo ? 'Activo' : 'Pausado'}
                    </button>
                  </td>
                  <td className="px-3 py-2 text-right">
                    <button onClick={() => eliminar(p)} title="Eliminar" className="text-muted hover:text-crimson"><Trash2 size={15} /></button>
                  </td>
                </tr>
              ))}
              {!lista.length && <tr><td colSpan={8} className="px-3 py-4 text-center text-muted">Sin movimientos programados todavía.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <form onSubmit={crear} className="card rounded-xl p-4 flex flex-col gap-3 max-w-2xl">
        <h3 className="text-sm font-semibold text-ink">Nuevo movimiento programado</h3>
        {error && <div className="rounded-lg bg-crimson-soft border border-crimson/30 text-crimson text-xs px-3 py-2">{error}</div>}
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          <div className="col-span-2 md:col-span-3">
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Concepto</label>
            <input required value={form.concepto} onChange={(e) => setForm({ ...form, concepto: e.target.value })} placeholder="Ej. Arriendo local Gran Avenida" className={inputCls} />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Tipo</label>
            <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })} className={inputCls}>
              <option value="egreso">Egreso</option><option value="ingreso">Ingreso</option>
            </select>
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Categoría</label>
            <select value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })} className={inputCls}>
              {CATEGORIAS.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Monto</label>
            <input required type="number" min="1" value={form.monto} onChange={(e) => setForm({ ...form, monto: e.target.value })} className={inputCls} />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Frecuencia</label>
            <select value={form.frecuencia} onChange={(e) => setForm({ ...form, frecuencia: e.target.value })} className={inputCls}>
              {Object.entries(FREC).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">{form.frecuencia === 'unica' ? 'Fecha' : 'Primera fecha'}</label>
            <input required type="date" value={form.fecha_inicio} onChange={(e) => setForm({ ...form, fecha_inicio: e.target.value })} className={inputCls} />
          </div>
          {form.frecuencia !== 'unica' && (
            <div>
              <label className="block text-xs uppercase tracking-wide text-muted mb-1">Hasta (opcional)</label>
              <input type="date" value={form.fecha_fin} onChange={(e) => setForm({ ...form, fecha_fin: e.target.value })} className={inputCls} />
            </div>
          )}
        </div>
        <button disabled={saving} className="self-start inline-flex items-center gap-2 rounded-lg bg-accent text-white font-semibold px-4 py-2 text-sm hover:brightness-110 transition disabled:opacity-50">
          <Plus size={14} /> {saving ? 'Guardando…' : 'Agregar'}
        </button>
      </form>
    </div>
  );
}
