import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/AuthContext';

const ORIGEN_BADGE = { nacional: 'badge-ok', importado: 'badge-warn', producido: 'badge-ok' };

export default function Productos() {
  const { empresaId } = useAuth();
  const [productos, setProductos] = useState([]);
  const [form, setForm] = useState({ codigo: '', descripcion: '', marca: '', categoria: '', unidad_medida: 'un.', origen: 'nacional' });
  const [error, setError] = useState('');

  function cargar() {
    if (!empresaId) { setProductos([]); return; }
    api(`/api/abastecimiento/products?empresa_id=${empresaId}`).then((d) => setProductos(d.products));
  }
  useEffect(cargar, [empresaId]);

  async function crear(e) {
    e.preventDefault();
    setError('');
    try {
      await api('/api/abastecimiento/products', { method: 'POST', body: JSON.stringify({ ...form, empresa_id: empresaId }) });
      setForm({ codigo: '', descripcion: '', marca: '', categoria: '', unidad_medida: 'un.', origen: 'nacional' });
      cargar();
    } catch (err) { setError(err.message); }
  }

  if (!empresaId) {
    return <div className="card rounded-xl p-8 text-center text-muted">Selecciona una empresa activa arriba para ver sus productos.</div>;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="card rounded-xl p-4">
        <h3 className="text-sm font-semibold text-ink mb-3">Productos</h3>
        <div className="overflow-hidden rounded-lg border border-line">
          <table className="w-full text-sm">
            <thead className="bg-bg">
              <tr className="text-left text-xs uppercase tracking-wide text-muted">
                <th className="px-3 py-2">Código</th>
                <th className="px-3 py-2">Descripción</th>
                <th className="px-3 py-2">Marca</th>
                <th className="px-3 py-2">Categoría</th>
                <th className="px-3 py-2">Unidad</th>
                <th className="px-3 py-2">Origen</th>
              </tr>
            </thead>
            <tbody>
              {productos.map((p) => (
                <tr key={p.id} className="border-t border-line">
                  <td className="px-3 py-2 tnum">{p.codigo}</td>
                  <td className="px-3 py-2">{p.descripcion}</td>
                  <td className="px-3 py-2 text-muted">{p.marca || '—'}</td>
                  <td className="px-3 py-2 text-muted">{p.categoria || '—'}</td>
                  <td className="px-3 py-2 text-muted">{p.unidad_medida}</td>
                  <td className="px-3 py-2"><span className={`badge ${ORIGEN_BADGE[p.origen] || 'badge-ok'}`}>{p.origen}</span></td>
                </tr>
              ))}
              {!productos.length && <tr><td colSpan={6} className="px-3 py-4 text-center text-muted">Sin productos todavía.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <form onSubmit={crear} className="card rounded-xl p-4 flex flex-col gap-3 max-w-xl">
        <h3 className="text-sm font-semibold text-ink">Nuevo producto</h3>
        {error && <div className="rounded-lg bg-crimson-soft border border-crimson/30 text-crimson text-xs px-3 py-2">{error}</div>}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Código</label>
            <input value={form.codigo} onChange={(e) => setForm({ ...form, codigo: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Descripción</label>
            <input value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Marca</label>
            <input value={form.marca} onChange={(e) => setForm({ ...form, marca: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Categoría</label>
            <input value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Unidad de medida</label>
            <input value={form.unidad_medida} onChange={(e) => setForm({ ...form, unidad_medida: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Origen</label>
            <select value={form.origen} onChange={(e) => setForm({ ...form, origen: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand">
              <option value="nacional">Nacional</option>
              <option value="importado">Importado</option>
              <option value="producido">Producido</option>
            </select>
          </div>
        </div>
        <button className="self-start inline-flex items-center gap-2 rounded-lg bg-accent text-white font-semibold px-4 py-2 text-sm hover:brightness-110 transition">
          <Plus size={14} /> Crear producto
        </button>
      </form>
    </div>
  );
}
