import { useEffect, useState } from 'react';
import { api, fmt, fmtFecha } from '../../lib/api';
import { useAuth } from '../../lib/AuthContext';

export default function Kardex() {
  const { empresaId } = useAuth();
  const [productos, setProductos] = useState([]);
  const [bodegas, setBodegas] = useState([]);
  const [productId, setProductId] = useState('');
  const [bodegaId, setBodegaId] = useState('');
  const [movimientos, setMovimientos] = useState([]);

  useEffect(() => {
    if (!empresaId) return;
    api(`/api/abastecimiento/products?empresa_id=${empresaId}`).then((d) => setProductos(d.products));
    api(`/api/abastecimiento/bodegas?empresa_id=${empresaId}`).then((d) => setBodegas(d.bodegas));
  }, [empresaId]);

  useEffect(() => {
    if (!productId) { setMovimientos([]); return; }
    const qs = new URLSearchParams({ product_id: productId, ...(bodegaId ? { bodega_id: bodegaId } : {}) });
    api(`/api/abastecimiento/reportes/kardex?${qs}`).then((d) => setMovimientos(d.movimientos));
  }, [productId, bodegaId]);

  if (!empresaId) {
    return <div className="card rounded-xl p-8 text-center text-muted">Selecciona una empresa activa arriba para ver el kardex.</div>;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="card rounded-xl p-4">
        <div className="grid grid-cols-2 gap-3 max-w-xl">
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Producto</label>
            <select value={productId} onChange={(e) => setProductId(e.target.value)}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand">
              <option value="">Selecciona un producto…</option>
              {productos.map((p) => <option key={p.id} value={p.id}>{p.codigo} · {p.descripcion}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Bodega</label>
            <select value={bodegaId} onChange={(e) => setBodegaId(e.target.value)}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand">
              <option value="">Todas</option>
              {bodegas.map((b) => <option key={b.id} value={b.id}>{b.nombre}</option>)}
            </select>
          </div>
        </div>
      </div>

      {productId && (
        <div className="card rounded-xl p-4">
          <h3 className="text-sm font-semibold text-ink mb-3">Tarjeta de producto (kardex)</h3>
          <div className="overflow-x-auto rounded-lg border border-line">
            <table className="w-full text-sm" style={{ tableLayout: 'fixed' }}>
              <thead className="bg-bg">
                <tr className="text-left text-xs uppercase tracking-wide text-muted">
                  <th className="px-2 py-2 w-20">Fecha</th>
                  <th className="px-2 py-2">Documento</th>
                  <th className="px-2 py-2 text-right bg-accent-soft">Entrada</th>
                  <th className="px-2 py-2 text-right bg-crimson-soft">Salida</th>
                  <th className="px-2 py-2 text-right bg-brand-soft">Saldo cant.</th>
                  <th className="px-2 py-2 text-right bg-brand-soft">Saldo PMP</th>
                  <th className="px-2 py-2 text-right bg-brand-soft">Saldo total</th>
                </tr>
              </thead>
              <tbody>
                {movimientos.map((m) => (
                  <tr key={m.id} className="border-t border-line">
                    <td className="px-2 py-2 tnum">{fmtFecha(m.fecha)}</td>
                    <td className="px-2 py-2 text-muted truncate">{m.documento || '—'}</td>
                    <td className="px-2 py-2 text-right tnum">{m.tipo === 'entrada' ? fmt(m.cantidad) : '—'}</td>
                    <td className="px-2 py-2 text-right tnum">{m.tipo === 'salida' ? fmt(m.cantidad) : '—'}</td>
                    <td className="px-2 py-2 text-right tnum font-semibold bg-brand-soft/40">{fmt(m.saldo_cantidad)}</td>
                    <td className="px-2 py-2 text-right tnum bg-brand-soft/40">${fmt(m.saldo_costo_unitario)}</td>
                    <td className="px-2 py-2 text-right tnum bg-brand-soft/40">${fmt(m.saldo_total)}</td>
                  </tr>
                ))}
                {!movimientos.length && <tr><td colSpan={7} className="px-2 py-4 text-center text-muted">Sin movimientos para este producto/bodega.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
