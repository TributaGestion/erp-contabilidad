import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/AuthContext';

export default function ProveedoresCompras() {
  const { empresaId } = useAuth();
  const [proveedores, setProveedores] = useState([]);
  const [form, setForm] = useState({ rut: '', razon_social: '', email: '', telefono: '', condicion_pago: '' });
  const [error, setError] = useState('');

  function cargar() {
    if (!empresaId) { setProveedores([]); return; }
    api(`/api/proveedores?empresa_id=${empresaId}`).then((d) => setProveedores(d.proveedores));
  }
  useEffect(cargar, [empresaId]);

  async function crear(e) {
    e.preventDefault();
    setError('');
    try {
      await api('/api/proveedores', { method: 'POST', body: JSON.stringify({ ...form, empresa_id: empresaId }) });
      setForm({ rut: '', razon_social: '', email: '', telefono: '', condicion_pago: '' });
      cargar();
    } catch (err) { setError(err.message); }
  }

  if (!empresaId) {
    return <div className="card rounded-xl p-8 text-center text-muted">Selecciona una empresa activa arriba para ver sus proveedores.</div>;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="card rounded-xl p-4">
        <h3 className="text-sm font-semibold text-ink mb-1">Proveedores</h3>
        <p className="text-xs text-muted mb-3">Se crean aquí, o automáticamente al confirmar una factura de compra con RUT de proveedor.</p>
        <div className="overflow-hidden rounded-lg border border-line">
          <table className="w-full text-sm">
            <thead className="bg-bg">
              <tr className="text-left text-xs uppercase tracking-wide text-muted">
                <th className="px-3 py-2">RUT</th>
                <th className="px-3 py-2">Razón social</th>
                <th className="px-3 py-2">Contacto</th>
                <th className="px-3 py-2">Condición de pago</th>
              </tr>
            </thead>
            <tbody>
              {proveedores.map((p) => (
                <tr key={p.id} className="border-t border-line">
                  <td className="px-3 py-2 tnum">{p.rut}</td>
                  <td className="px-3 py-2">{p.razon_social}</td>
                  <td className="px-3 py-2 text-muted">{p.email || p.telefono || '—'}</td>
                  <td className="px-3 py-2 text-muted">{p.condicion_pago || '—'}</td>
                </tr>
              ))}
              {!proveedores.length && <tr><td colSpan={4} className="px-3 py-4 text-center text-muted">Sin proveedores todavía.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <form onSubmit={crear} className="card rounded-xl p-4 flex flex-col gap-3 max-w-xl">
        <h3 className="text-sm font-semibold text-ink">Nuevo proveedor</h3>
        {error && <div className="rounded-lg bg-crimson-soft border border-crimson/30 text-crimson text-xs px-3 py-2">{error}</div>}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">RUT</label>
            <input value={form.rut} onChange={(e) => setForm({ ...form, rut: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Razón social</label>
            <input value={form.razon_social} onChange={(e) => setForm({ ...form, razon_social: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Email</label>
            <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Teléfono</label>
            <input value={form.telefono} onChange={(e) => setForm({ ...form, telefono: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
          </div>
          <div className="col-span-2">
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Condición de pago</label>
            <input value={form.condicion_pago} onChange={(e) => setForm({ ...form, condicion_pago: e.target.value })}
              placeholder="ej. 30 días" className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
          </div>
        </div>
        <button className="self-start inline-flex items-center gap-2 rounded-lg bg-accent text-white font-semibold px-4 py-2 text-sm hover:brightness-110 transition">
          <Plus size={14} /> Crear proveedor
        </button>
      </form>
    </div>
  );
}
