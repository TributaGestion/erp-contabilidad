import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/AuthContext';

export default function Empresas() {
  const { refreshEmpresas } = useAuth();
  const [empresas, setEmpresas] = useState([]);
  const [form, setForm] = useState({ rut: '', razon_social: '' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  function cargar() {
    api('/api/empresas').then((d) => setEmpresas(d.empresas));
  }
  useEffect(cargar, []);

  async function crear(e) {
    e.preventDefault();
    setError(''); setSaving(true);
    try {
      await api('/api/empresas', { method: 'POST', body: JSON.stringify(form) });
      setForm({ rut: '', razon_social: '' });
      cargar();
      await refreshEmpresas();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="card rounded-xl p-4">
        <h3 className="text-sm font-semibold text-ink mb-3">Empresas administradas</h3>
        <div className="tbl-wrap overflow-hidden rounded-lg border border-line">
          <table className="w-full text-sm">
            <thead className="bg-bg">
              <tr className="text-left text-xs uppercase tracking-wide text-muted">
                <th className="px-3 py-2">RUT</th>
                <th className="px-3 py-2">Razón social</th>
                <th className="px-3 py-2">Clave tributaria</th>
              </tr>
            </thead>
            <tbody>
              {empresas.map((e) => (
                <tr key={e.id} className="border-t border-line">
                  <td className="px-3 py-2 tnum">{e.rut}</td>
                  <td className="px-3 py-2">{e.razon_social}</td>
                  <td className="px-3 py-2">
                    <span className={`badge ${e.tiene_clave ? 'badge-ok' : 'badge-warn'}`}>{e.tiene_clave ? 'Configurada' : 'Falta configurar'}</span>
                  </td>
                </tr>
              ))}
              {!empresas.length && <tr><td colSpan={3} className="px-3 py-4 text-center text-muted">Sin empresas todavía.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <form onSubmit={crear} className="card rounded-xl p-4 flex flex-col gap-3 max-w-md">
        <h3 className="text-sm font-semibold text-ink">Nueva empresa</h3>
        {error && <div className="rounded-lg bg-crimson-soft border border-crimson/30 text-crimson text-xs px-3 py-2">{error}</div>}
        <div>
          <label className="block text-xs uppercase tracking-wide text-muted mb-1">RUT</label>
          <input value={form.rut} onChange={(e) => setForm({ ...form, rut: e.target.value })}
            placeholder="76.123.456-7" className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
        </div>
        <div>
          <label className="block text-xs uppercase tracking-wide text-muted mb-1">Razón social</label>
          <input value={form.razon_social} onChange={(e) => setForm({ ...form, razon_social: e.target.value })}
            className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
        </div>
        <button disabled={saving} className="self-start inline-flex items-center gap-2 rounded-lg bg-accent text-white font-semibold px-4 py-2 text-sm hover:brightness-110 transition disabled:opacity-50">
          <Plus size={14} /> {saving ? 'Guardando…' : 'Crear empresa'}
        </button>
      </form>
    </div>
  );
}
