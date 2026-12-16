import { useEffect, useState } from 'react';
import { Plus, CheckCircle2 } from 'lucide-react';
import { api, fmt, fmtFecha } from '../../lib/api';
import { useAuth } from '../../lib/AuthContext';

const hoy = new Date().toISOString().slice(0, 10);
const vacia = () => ({ product_id: '', numero_orden: '', fecha: hoy, bodega_id: '', cantidad: '', mano_obra_directa: '' });

export default function Produccion() {
  const { empresaId } = useAuth();
  const [orders, setOrders] = useState([]);
  const [productosProducidos, setProductosProducidos] = useState([]);
  const [bodegas, setBodegas] = useState([]);
  const [form, setForm] = useState(vacia());
  const [lineas, setLineas] = useState([]); // prellenadas desde la receta
  const [error, setError] = useState('');
  const [confirmando, setConfirmando] = useState(null);

  function cargar() {
    if (!empresaId) { setOrders([]); return; }
    api(`/api/abastecimiento/production-orders?empresa_id=${empresaId}`).then((d) => setOrders(d.orders));
    api(`/api/abastecimiento/products?empresa_id=${empresaId}`).then((d) => setProductosProducidos(d.products.filter((p) => p.origen === 'producido')));
    api(`/api/abastecimiento/bodegas?empresa_id=${empresaId}`).then((d) => {
      setBodegas(d.bodegas);
      setForm((f) => ({ ...f, bodega_id: f.bodega_id || d.bodegas[0]?.id || '' }));
    });
  }
  useEffect(cargar, [empresaId]);

  // Al elegir el producto y la cantidad, prellena las líneas desde la
  // receta (BOM) × cantidad, igual que en la app clásica — con el costo
  // unitario vigente de cada materia prima sólo informativo.
  async function prellenar(productId, cantidad) {
    if (!productId || !cantidad || !form.bodega_id) { setLineas([]); return; }
    const { recipe, lines: recetaLineas } = await api(`/api/abastecimiento/recipes/${productId}`);
    if (!recipe) { setLineas([]); return; }
    setForm((f) => ({ ...f, mano_obra_directa: round2(Number(recipe.mano_obra_directa_unitaria) * Number(cantidad)) }));
    const conCosto = await Promise.all(recetaLineas.map(async (l) => {
      let costoVigente = 0;
      try {
        const r = await api(`/api/abastecimiento/stock/costo-vigente?product_id=${l.materia_prima_id}&bodega_id=${form.bodega_id}`);
        costoVigente = Number(r.costo_unitario || 0);
      } catch { /* sin stock todavía: queda en 0 */ }
      const cantidadNecesaria = round4(Number(l.cantidad_por_unidad) * Number(cantidad));
      return { materia_prima_id: l.materia_prima_id, codigo: l.codigo, descripcion: l.descripcion, unidad_medida: l.unidad_medida, cantidad: cantidadNecesaria, costo_unitario: costoVigente };
    }));
    setLineas(conCosto);
  }
  function round2(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }
  function round4(n) { return Math.round((n + Number.EPSILON) * 10000) / 10000; }

  async function crear(e) {
    e.preventDefault();
    setError('');
    try {
      if (!lineas.length) throw new Error('Este producto no tiene receta definida, o falta elegir producto/cantidad/bodega — no hay líneas que descontar.');
      await api('/api/abastecimiento/production-orders', {
        method: 'POST',
        body: JSON.stringify({ ...form, empresa_id: empresaId, lines: lineas.map((l) => ({ materia_prima_id: l.materia_prima_id, cantidad: l.cantidad, costo_unitario: l.costo_unitario })) }),
      });
      setForm({ ...vacia(), bodega_id: form.bodega_id });
      setLineas([]);
      cargar();
    } catch (err) { setError(err.message); }
  }

  async function confirmar(id) {
    setConfirmando(id); setError('');
    try {
      await api(`/api/abastecimiento/production-orders/${id}/confirmar`, { method: 'POST' });
      cargar();
    } catch (err) { setError(err.message); } finally { setConfirmando(null); }
  }

  if (!empresaId) {
    return <div className="card rounded-xl p-8 text-center text-muted">Selecciona una empresa activa arriba para ver producción.</div>;
  }

  const subtotalMP = lineas.reduce((a, l) => a + l.cantidad * l.costo_unitario, 0);
  const costoTotal = subtotalMP + (Number(form.mano_obra_directa) || 0);

  return (
    <div className="flex flex-col gap-4">
      {error && <div className="rounded-lg bg-crimson-soft border border-crimson/30 text-crimson text-sm px-3 py-2">{error}</div>}

      <div className="card rounded-xl p-4">
        <h3 className="text-sm font-semibold text-ink mb-3">Órdenes de producción</h3>
        <div className="overflow-hidden rounded-lg border border-line">
          <table className="w-full text-sm">
            <thead className="bg-bg">
              <tr className="text-left text-xs uppercase tracking-wide text-muted">
                <th className="px-3 py-2">N° orden</th>
                <th className="px-3 py-2">Fecha</th>
                <th className="px-3 py-2 text-right">Cantidad</th>
                <th className="px-3 py-2 text-right">Costo unit. resultante</th>
                <th className="px-3 py-2">Estado</th>
                <th className="px-3 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id} className="border-t border-line">
                  <td className="px-3 py-2 tnum">{o.numero_orden}</td>
                  <td className="px-3 py-2 tnum">{fmtFecha(o.fecha)}</td>
                  <td className="px-3 py-2 text-right tnum">{fmt(o.cantidad)}</td>
                  <td className="px-3 py-2 text-right tnum">{o.costo_unitario_resultante ? `$${fmt(o.costo_unitario_resultante)}` : '—'}</td>
                  <td className="px-3 py-2"><span className={`badge ${o.estado === 'confirmada' ? 'badge-ok' : 'badge-warn'}`}>{o.estado}</span></td>
                  <td className="px-3 py-2 text-right">
                    {o.estado === 'borrador' && (
                      <button onClick={() => confirmar(o.id)} disabled={confirmando === o.id}
                        className="inline-flex items-center gap-1 text-accent hover:brightness-110 text-xs font-semibold disabled:opacity-50">
                        <CheckCircle2 size={14} /> {confirmando === o.id ? 'Confirmando…' : 'Confirmar'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {!orders.length && <tr><td colSpan={6} className="px-3 py-4 text-center text-muted">Sin órdenes todavía.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <form onSubmit={crear} className="card rounded-xl p-4 flex flex-col gap-3">
        <h3 className="text-sm font-semibold text-ink">Nueva orden de producción</h3>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Producto terminado</label>
            <select value={form.product_id} onChange={(e) => { setForm({ ...form, product_id: e.target.value }); prellenar(e.target.value, form.cantidad); }}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand">
              <option value="">Selecciona…</option>
              {productosProducidos.map((p) => <option key={p.id} value={p.id}>{p.codigo} · {p.descripcion}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">N° de orden</label>
            <input value={form.numero_orden} onChange={(e) => setForm({ ...form, numero_orden: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Fecha</label>
            <input type="date" value={form.fecha} onChange={(e) => setForm({ ...form, fecha: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Bodega destino</label>
            <select value={form.bodega_id} onChange={(e) => { setForm({ ...form, bodega_id: e.target.value }); prellenar(form.product_id, form.cantidad); }}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand">
              {bodegas.map((b) => <option key={b.id} value={b.id}>{b.nombre}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Cantidad a producir</label>
            <input type="number" value={form.cantidad} onChange={(e) => { setForm({ ...form, cantidad: e.target.value }); prellenar(form.product_id, e.target.value); }}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Mano de obra directa</label>
            <input type="number" value={form.mano_obra_directa} onChange={(e) => setForm({ ...form, mano_obra_directa: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
          </div>
        </div>

        {lineas.length > 0 && (
          <>
            <label className="block text-xs uppercase tracking-wide text-muted mt-1">Materias primas consumidas — prellenado desde la receta</label>
            <div className="overflow-hidden rounded-lg border border-line">
              <table className="w-full text-sm">
                <thead className="bg-bg">
                  <tr className="text-left text-xs uppercase tracking-wide text-muted">
                    <th className="px-3 py-2">Producto</th>
                    <th className="px-3 py-2 text-right">Cantidad</th>
                    <th className="px-3 py-2 text-right">Costo unit. vigente</th>
                    <th className="px-3 py-2 text-right">Costo total</th>
                  </tr>
                </thead>
                <tbody>
                  {lineas.map((l, i) => (
                    <tr key={i} className="border-t border-line">
                      <td className="px-3 py-2">{l.codigo} · {l.descripcion}</td>
                      <td className="px-3 py-2 text-right tnum">{fmt(l.cantidad)} {l.unidad_medida}</td>
                      <td className="px-3 py-2 text-right tnum text-muted">${fmt(l.costo_unitario)}</td>
                      <td className="px-3 py-2 text-right tnum">${fmt(l.cantidad * l.costo_unitario)}</td>
                    </tr>
                  ))}
                  <tr className="border-t border-line font-semibold">
                    <td className="px-3 py-2" colSpan={3}>Subtotal materias primas + mano de obra</td>
                    <td className="px-3 py-2 text-right tnum">${fmt(costoTotal)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </>
        )}
        {form.product_id && !lineas.length && (
          <p className="text-xs rounded-lg px-3 py-2" style={{ color: '#92400e', background: 'var(--color-amber-soft)' }}>
            Este producto no tiene una receta (BOM) definida todavía, o falta elegir cantidad/bodega — sin receta no hay qué descontar al confirmar.
          </p>
        )}

        <button className="self-start inline-flex items-center gap-2 rounded-lg bg-accent text-white font-semibold px-4 py-2 text-sm hover:brightness-110 transition">
          <Plus size={14} /> Guardar orden (borrador)
        </button>
      </form>
    </div>
  );
}
