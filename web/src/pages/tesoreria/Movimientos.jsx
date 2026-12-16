import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api, fmt, fmtFecha } from '../../lib/api';
import { useAuth } from '../../lib/AuthContext';

export default function Movimientos() {
  const { empresaId } = useAuth();
  const [movimientos, setMovimientos] = useState([]);
  const [cuentas, setCuentas] = useState([]);
  const [form, setForm] = useState({ cuenta_id: '', fecha: new Date().toISOString().slice(0, 10), tipo: 'ingreso', monto: '', glosa: '' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  function cargar() {
    if (!empresaId) { setMovimientos([]); return; }
    api(`/api/tesoreria/movimientos?empresa_id=${empresaId}`).then((d) => setMovimientos(d.movimientos));
  }
  useEffect(() => {
    cargar();
    if (empresaId) api(`/api/tesoreria/cuentas?empresa_id=${empresaId}`).then((d) => {
      setCuentas(d.cuentas);
      setForm((f) => ({ ...f, cuenta_id: f.cuenta_id || d.cuentas[0]?.id || '' }));
    });
  }, [empresaId]);

  async function crear(e) {
    e.preventDefault();
    if (!form.cuenta_id) { setError('Crea una cuenta primero en la pestaña Cuentas.'); return; }
    setError(''); setSaving(true);
    try {
      await api('/api/tesoreria/movimientos', { method: 'POST', body: JSON.stringify({ ...form, monto: Number(form.monto) }) });
      setForm({ ...form, monto: '', glosa: '' });
      cargar();
    } catch (err) { setError(err.message); } finally { setSaving(false); }
  }

  async function eliminar(m) {
    const extra = m.doc_tipo ? ' Es un cobro/pago de factura: también se eliminará su asiento contable y la factura volverá a quedar pendiente.' : '';
    if (!window.confirm(`¿Eliminar el movimiento "${m.glosa || m.tipo}" por $${fmt(m.monto)}?${extra}`)) return;
    try { await api(`/api/tesoreria/movimientos/${m.id}`, { method: 'DELETE' }); cargar(); } catch (err) { setError(err.message); }
  }

  if (!empresaId) {
    return <div className="card rounded-xl p-8 text-center text-muted">Selecciona una empresa activa arriba.</div>;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="card rounded-xl p-4">
        <h3 className="text-sm font-semibold text-ink mb-3">Movimientos</h3>
        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full text-sm">
            <thead className="bg-bg">
              <tr className="text-left text-xs uppercase tracking-wide text-muted">
                <th className="px-3 py-2">Fecha</th><th className="px-3 py-2">Cuenta</th><th className="px-3 py-2">Tipo</th>
                <th className="px-3 py-2 text-right">Monto</th><th className="px-3 py-2">Glosa</th><th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {movimientos.map((m) => (
                <tr key={m.id} className="border-t border-line">
                  <td className="px-3 py-2 tnum">{fmtFecha(m.fecha)}</td>
                  <td className="px-3 py-2">{m.cuenta_nombre}</td>
                  <td className="px-3 py-2">
                    <span className={`badge ${m.tipo === 'ingreso' ? 'badge-ok' : 'badge-bad'}`}>{m.tipo}</span>
                  </td>
                  <td className="px-3 py-2 text-right tnum">${fmt(m.monto)}</td>
                  <td className="px-3 py-2 text-muted">{m.glosa || '—'}{m.doc_tipo && <span className="badge badge-ok ml-2">{m.doc_tipo === 'venta' ? 'cobro factura' : 'pago factura'}</span>}</td>
                  <td className="px-3 py-2 text-right">
                    <button onClick={() => eliminar(m)} title="Eliminar" className="text-muted hover:text-crimson"><Trash2 size={15} /></button>
                  </td>
                </tr>
              ))}
              {!movimientos.length && <tr><td colSpan={6} className="px-3 py-4 text-center text-muted">Sin movimientos todavía.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <form onSubmit={crear} className="card rounded-xl p-4 flex flex-col gap-3 max-w-lg">
        <h3 className="text-sm font-semibold text-ink">Nuevo movimiento</h3>
        {error && <div className="rounded-lg bg-crimson-soft border border-crimson/30 text-crimson text-xs px-3 py-2">{error}</div>}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Cuenta</label>
            <select value={form.cuenta_id} onChange={(e) => setForm({ ...form, cuenta_id: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand">
              {cuentas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Tipo</label>
            <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand">
              <option value="ingreso">Ingreso</option>
              <option value="egreso">Egreso</option>
            </select>
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Fecha</label>
            <input type="date" value={form.fecha} onChange={(e) => setForm({ ...form, fecha: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Monto</label>
            <input type="number" value={form.monto} onChange={(e) => setForm({ ...form, monto: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
          </div>
          <div className="col-span-2">
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Glosa</label>
            <input value={form.glosa} onChange={(e) => setForm({ ...form, glosa: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
          </div>
        </div>
        <button disabled={saving} className="self-start inline-flex items-center gap-2 rounded-lg bg-accent text-white font-semibold px-4 py-2 text-sm hover:brightness-110 transition disabled:opacity-50">
          <Plus size={14} /> {saving ? 'Guardando…' : 'Registrar movimiento'}
        </button>
      </form>

      <p className="text-xs text-muted">
        Para cobrar una factura de venta o pagar una de compra usa la pestaña "Cobros y pagos": ahí el movimiento queda
        vinculado a la factura y genera su asiento contable. Aquí se registran los demás movimientos (gastos menores,
        aportes, comisiones bancarias, etc.). Los movimientos con fecha futura entran en la proyección de caja.
      </p>
    </div>
  );
}
