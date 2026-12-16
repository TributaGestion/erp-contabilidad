import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { api, fmt } from '../../lib/api';
import { useAuth } from '../../lib/AuthContext';

export default function Cuentas() {
  const { empresaId } = useAuth();
  const [cuentas, setCuentas] = useState([]);
  const [form, setForm] = useState({ nombre: '', tipo: 'banco', banco: '', numero_cuenta: '', saldo_inicial: 0 });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  function cargar() {
    if (!empresaId) { setCuentas([]); return; }
    api(`/api/tesoreria/cuentas?empresa_id=${empresaId}`).then((d) => setCuentas(d.cuentas));
  }
  useEffect(cargar, [empresaId]);

  async function crear(e) {
    e.preventDefault();
    setError(''); setSaving(true);
    try {
      await api('/api/tesoreria/cuentas', { method: 'POST', body: JSON.stringify({ ...form, empresa_id: empresaId }) });
      setForm({ nombre: '', tipo: 'banco', banco: '', numero_cuenta: '', saldo_inicial: 0 });
      cargar();
    } catch (err) { setError(err.message); } finally { setSaving(false); }
  }

  if (!empresaId) {
    return <div className="card rounded-xl p-8 text-center text-muted">Selecciona una empresa activa arriba.</div>;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="card rounded-xl p-4">
        <h3 className="text-sm font-semibold text-ink mb-3">Cuentas bancarias y caja</h3>
        <div className="overflow-hidden rounded-lg border border-line">
          <table className="w-full text-sm">
            <thead className="bg-bg">
              <tr className="text-left text-xs uppercase tracking-wide text-muted">
                <th className="px-3 py-2">Nombre</th><th className="px-3 py-2">Tipo</th><th className="px-3 py-2">Banco</th>
                <th className="px-3 py-2">N° cuenta</th><th className="px-3 py-2 text-right">Saldo inicial</th>
              </tr>
            </thead>
            <tbody>
              {cuentas.map((c) => (
                <tr key={c.id} className="border-t border-line">
                  <td className="px-3 py-2">{c.nombre}</td>
                  <td className="px-3 py-2 capitalize">{c.tipo}</td>
                  <td className="px-3 py-2">{c.banco || '—'}</td>
                  <td className="px-3 py-2 tnum">{c.numero_cuenta || '—'}</td>
                  <td className="px-3 py-2 text-right tnum">${fmt(c.saldo_inicial)}</td>
                </tr>
              ))}
              {!cuentas.length && <tr><td colSpan={5} className="px-3 py-4 text-center text-muted">Sin cuentas todavía.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <form onSubmit={crear} className="card rounded-xl p-4 flex flex-col gap-3 max-w-lg">
        <h3 className="text-sm font-semibold text-ink">Nueva cuenta</h3>
        {error && <div className="rounded-lg bg-crimson-soft border border-crimson/30 text-crimson text-xs px-3 py-2">{error}</div>}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Nombre</label>
            <input value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Tipo</label>
            <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand">
              <option value="banco">Banco</option>
              <option value="caja">Caja</option>
            </select>
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Banco</label>
            <input value={form.banco} onChange={(e) => setForm({ ...form, banco: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">N° de cuenta</label>
            <input value={form.numero_cuenta} onChange={(e) => setForm({ ...form, numero_cuenta: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Saldo inicial</label>
            <input type="number" value={form.saldo_inicial} onChange={(e) => setForm({ ...form, saldo_inicial: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
          </div>
        </div>
        <button disabled={saving} className="self-start inline-flex items-center gap-2 rounded-lg bg-accent text-white font-semibold px-4 py-2 text-sm hover:brightness-110 transition disabled:opacity-50">
          <Plus size={14} /> {saving ? 'Guardando…' : 'Crear cuenta'}
        </button>
      </form>
    </div>
  );
}
