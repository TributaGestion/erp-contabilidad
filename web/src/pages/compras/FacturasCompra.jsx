import { useEffect, useState } from 'react';
import { Plus, Trash2, CheckCircle2 } from 'lucide-react';
import { api, fmt, fmtFecha } from '../../lib/api';
import { useAuth } from '../../lib/AuthContext';

const hoy = new Date().toISOString().slice(0, 10);
const vacia = () => ({ proveedor_rut: '', proveedor_nombre: '', tipo_doc: 'Factura electrónica', folio: '', fecha: hoy, bodega_id: '', origen: 'nacional', lines: [{ product_id: '', cantidad: '', costo_unitario: '' }] });

export default function FacturasCompra() {
  const { empresaId } = useAuth();
  const [invoices, setInvoices] = useState([]);
  const [productos, setProductos] = useState([]);
  const [bodegas, setBodegas] = useState([]);
  const [form, setForm] = useState(vacia());
  const [error, setError] = useState('');
  const [confirmando, setConfirmando] = useState(null);

  function cargar() {
    if (!empresaId) { setInvoices([]); return; }
    api(`/api/abastecimiento/purchase-invoices?empresa_id=${empresaId}`).then((d) => setInvoices(d.invoices));
    api(`/api/abastecimiento/products?empresa_id=${empresaId}`).then((d) => {
      setProductos(d.products);
      setForm((f) => ({ ...f, lines: f.lines.map((l) => ({ ...l, product_id: l.product_id || d.products[0]?.id || '' })) }));
    });
    api(`/api/abastecimiento/bodegas?empresa_id=${empresaId}`).then((d) => {
      setBodegas(d.bodegas);
      setForm((f) => ({ ...f, bodega_id: f.bodega_id || d.bodegas[0]?.id || '' }));
    });
  }
  useEffect(cargar, [empresaId]);

  function actualizarLinea(i, patch) {
    setForm((f) => ({ ...f, lines: f.lines.map((l, idx) => (idx === i ? { ...l, ...patch } : l)) }));
  }
  function agregarLinea() {
    setForm((f) => ({ ...f, lines: [...f.lines, { product_id: productos[0]?.id || '', cantidad: '', costo_unitario: '' }] }));
  }
  function quitarLinea(i) {
    setForm((f) => ({ ...f, lines: f.lines.filter((_, idx) => idx !== i) }));
  }

  async function crear(e) {
    e.preventDefault();
    setError('');
    try {
      const lines = form.lines.filter((l) => l.product_id && l.cantidad).map((l) => ({ ...l, cantidad: Number(l.cantidad), costo_unitario: Number(l.costo_unitario || 0) }));
      if (!lines.length) throw new Error('Agrega al menos una línea con producto y cantidad.');
      await api('/api/abastecimiento/purchase-invoices', { method: 'POST', body: JSON.stringify({ ...form, empresa_id: empresaId, lines }) });
      setForm({ ...vacia(), bodega_id: form.bodega_id, lines: [{ product_id: productos[0]?.id || '', cantidad: '', costo_unitario: '' }] });
      cargar();
    } catch (err) { setError(err.message); }
  }

  async function confirmar(id) {
    setConfirmando(id); setError('');
    try {
      await api(`/api/abastecimiento/purchase-invoices/${id}/confirmar`, { method: 'POST' });
      cargar();
    } catch (err) { setError(err.message); } finally { setConfirmando(null); }
  }

  if (!empresaId) {
    return <div className="card rounded-xl p-8 text-center text-muted">Selecciona una empresa activa arriba para ver sus facturas de compra.</div>;
  }

  return (
    <div className="flex flex-col gap-4">
      {error && <div className="rounded-lg bg-crimson-soft border border-crimson/30 text-crimson text-sm px-3 py-2">{error}</div>}

      <div className="card rounded-xl p-4">
        <h3 className="text-sm font-semibold text-ink mb-3">Facturas de compra</h3>
        <div className="overflow-hidden rounded-lg border border-line">
          <table className="w-full text-sm">
            <thead className="bg-bg">
              <tr className="text-left text-xs uppercase tracking-wide text-muted">
                <th className="px-3 py-2">Fecha</th>
                <th className="px-3 py-2">Proveedor</th>
                <th className="px-3 py-2">Documento</th>
                <th className="px-3 py-2">Origen</th>
                <th className="px-3 py-2">Estado</th>
                <th className="px-3 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((inv) => (
                <tr key={inv.id} className="border-t border-line">
                  <td className="px-3 py-2 tnum">{fmtFecha(inv.fecha)}</td>
                  <td className="px-3 py-2">{inv.proveedor_nombre}</td>
                  <td className="px-3 py-2 text-muted">{inv.tipo_doc} {inv.folio ? `· ${inv.folio}` : ''}</td>
                  <td className="px-3 py-2"><span className={`badge ${inv.origen === 'importado' ? 'badge-warn' : 'badge-ok'}`}>{inv.origen}</span></td>
                  <td className="px-3 py-2"><span className={`badge ${inv.estado === 'confirmada' ? 'badge-ok' : 'badge-warn'}`}>{inv.estado}</span></td>
                  <td className="px-3 py-2 text-right">
                    {inv.estado === 'borrador' && (
                      <button onClick={() => confirmar(inv.id)} disabled={confirmando === inv.id}
                        className="inline-flex items-center gap-1 text-accent hover:brightness-110 text-xs font-semibold disabled:opacity-50">
                        <CheckCircle2 size={14} /> {confirmando === inv.id ? 'Confirmando…' : 'Confirmar'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {!invoices.length && <tr><td colSpan={6} className="px-3 py-4 text-center text-muted">Sin facturas todavía.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <form onSubmit={crear} className="card rounded-xl p-4 flex flex-col gap-3">
        <h3 className="text-sm font-semibold text-ink">Nueva factura de compra</h3>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">RUT proveedor</label>
            <input value={form.proveedor_rut} onChange={(e) => setForm({ ...form, proveedor_rut: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Nombre proveedor</label>
            <input value={form.proveedor_nombre} onChange={(e) => setForm({ ...form, proveedor_nombre: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Folio</label>
            <input value={form.folio} onChange={(e) => setForm({ ...form, folio: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Fecha</label>
            <input type="date" value={form.fecha} onChange={(e) => setForm({ ...form, fecha: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Bodega destino</label>
            <select value={form.bodega_id} onChange={(e) => setForm({ ...form, bodega_id: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand">
              {bodegas.map((b) => <option key={b.id} value={b.id}>{b.nombre}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Origen</label>
            <select value={form.origen} onChange={(e) => setForm({ ...form, origen: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand">
              <option value="nacional">Nacional</option>
              <option value="importado">Importado</option>
            </select>
          </div>
        </div>

        <label className="block text-xs uppercase tracking-wide text-muted mt-1">Líneas</label>
        <div className="flex flex-col gap-2">
          {form.lines.map((l, i) => (
            <div key={i} className="grid grid-cols-[1fr_120px_140px_32px] gap-2 items-center">
              <select value={l.product_id} onChange={(e) => actualizarLinea(i, { product_id: e.target.value })}
                className="rounded-lg bg-bg border border-line px-2 py-1.5 text-sm outline-none focus:border-brand">
                {productos.map((p) => <option key={p.id} value={p.id}>{p.codigo} · {p.descripcion}</option>)}
              </select>
              <input type="number" placeholder="Cantidad" value={l.cantidad} onChange={(e) => actualizarLinea(i, { cantidad: e.target.value })}
                className="rounded-lg bg-bg border border-line px-2 py-1.5 text-sm outline-none focus:border-brand" />
              <input type="number" placeholder="Costo unitario" value={l.costo_unitario} onChange={(e) => actualizarLinea(i, { costo_unitario: e.target.value })}
                className="rounded-lg bg-bg border border-line px-2 py-1.5 text-sm outline-none focus:border-brand" />
              <button type="button" onClick={() => quitarLinea(i)} className="text-muted hover:text-crimson transition"><Trash2 size={15} /></button>
            </div>
          ))}
        </div>
        <button type="button" onClick={agregarLinea} className="self-start text-xs text-brand hover:underline">+ Agregar línea</button>

        <div className="text-sm text-muted">
          Total estimado: <span className="tnum text-ink font-semibold">${fmt(form.lines.reduce((a, l) => a + (Number(l.cantidad) || 0) * (Number(l.costo_unitario) || 0), 0))}</span>
        </div>

        <button className="self-start inline-flex items-center gap-2 rounded-lg bg-accent text-white font-semibold px-4 py-2 text-sm hover:brightness-110 transition">
          <Plus size={14} /> Guardar factura (borrador)
        </button>
      </form>
    </div>
  );
}
