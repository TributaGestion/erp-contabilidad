import { useEffect, useState } from 'react';
import { Plus, Trash2, Star } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/AuthContext';

export default function Sucursales() {
  const { empresaId } = useAuth();
  const [sucursales, setSucursales] = useState([]);
  const [form, setForm] = useState({ nombre: '', direccion: '', comuna: '', es_principal: false });
  const [error, setError] = useState('');

  function cargar() {
    if (!empresaId) { setSucursales([]); return; }
    api(`/api/core/sucursales?empresa_id=${empresaId}`).then((d) => setSucursales(d.sucursales));
  }
  useEffect(cargar, [empresaId]);

  async function crear(e) {
    e.preventDefault();
    setError('');
    try {
      await api('/api/core/sucursales', { method: 'POST', body: JSON.stringify({ ...form, empresa_id: empresaId }) });
      setForm({ nombre: '', direccion: '', comuna: '', es_principal: false });
      cargar();
    } catch (err) { setError(err.message); }
  }

  async function borrar(id) {
    await api(`/api/core/sucursales/${id}`, { method: 'DELETE' });
    cargar();
  }

  if (!empresaId) {
    return <div className="card rounded-xl p-8 text-center text-muted">Selecciona una empresa activa arriba para ver sus sucursales.</div>;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="card rounded-xl p-4">
        <h3 className="text-sm font-semibold text-ink mb-3">Sucursales</h3>
        <div className="overflow-hidden rounded-lg border border-line">
          <table className="w-full text-sm">
            <thead className="bg-bg">
              <tr className="text-left text-xs uppercase tracking-wide text-muted">
                <th className="px-3 py-2">Nombre</th>
                <th className="px-3 py-2">Dirección</th>
                <th className="px-3 py-2">Comuna</th>
                <th className="px-3 py-2"></th>
                <th className="px-3 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {sucursales.map((s) => (
                <tr key={s.id} className="border-t border-line">
                  <td className="px-3 py-2">{s.nombre}</td>
                  <td className="px-3 py-2 text-muted">{s.direccion || '—'}</td>
                  <td className="px-3 py-2 text-muted">{s.comuna || '—'}</td>
                  <td className="px-3 py-2">{s.es_principal && <span className="badge badge-ok"><Star size={10} /> Principal</span>}</td>
                  <td className="px-3 py-2 text-right">
                    <button onClick={() => borrar(s.id)} className="text-muted hover:text-crimson transition" title="Eliminar"><Trash2 size={15} /></button>
                  </td>
                </tr>
              ))}
              {!sucursales.length && <tr><td colSpan={5} className="px-3 py-4 text-center text-muted">Sin sucursales registradas todavía.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <form onSubmit={crear} className="card rounded-xl p-4 flex flex-col gap-3 max-w-md">
        <h3 className="text-sm font-semibold text-ink">Nueva sucursal</h3>
        {error && <div className="rounded-lg bg-crimson-soft border border-crimson/30 text-crimson text-xs px-3 py-2">{error}</div>}
        <div>
          <label className="block text-xs uppercase tracking-wide text-muted mb-1">Nombre</label>
          <input value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })}
            className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Dirección</label>
            <input value={form.direccion} onChange={(e) => setForm({ ...form, direccion: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Comuna</label>
            <input value={form.comuna} onChange={(e) => setForm({ ...form, comuna: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" checked={form.es_principal} onChange={(e) => setForm({ ...form, es_principal: e.target.checked })} />
          Es la sucursal principal
        </label>
        <button className="self-start inline-flex items-center gap-2 rounded-lg bg-accent text-white font-semibold px-4 py-2 text-sm hover:brightness-110 transition">
          <Plus size={14} /> Crear sucursal
        </button>
      </form>
    </div>
  );
}
