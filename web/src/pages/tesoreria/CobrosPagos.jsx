import { Fragment, useEffect, useState } from 'react';
import { api, money, fmtFecha } from '../../lib/api';
import { useAuth } from '../../lib/AuthContext';

const inputCls = 'w-full rounded-lg bg-surface border border-line px-2 py-1.5 text-sm outline-none focus:border-brand';

function TablaDocs({ titulo, docs, hoy, cuentas, onRegistrar, verbo }) {
  const [abierto, setAbierto] = useState(null);
  const [form, setForm] = useState({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  function abrir(d) {
    setAbierto(d.id); setError('');
    setForm({ cuenta_id: cuentas[0]?.id || '', fecha: hoy, monto: d.pendiente });
  }
  async function guardar(d) {
    if (!form.cuenta_id) { setError('Crea una cuenta en la pestaña Cuentas primero.'); return; }
    setSaving(true); setError('');
    try {
      await onRegistrar(d, form);
      setAbierto(null);
    } catch (e) { setError(e.message); } finally { setSaving(false); }
  }

  const total = docs.reduce((a, d) => a + d.pendiente, 0);
  return (
    <div className="card rounded-xl p-4">
      <div className="flex items-baseline justify-between mb-3">
        <h3 className="text-sm font-semibold text-ink">{titulo}</h3>
        <span className="text-xs text-muted">Total pendiente: <span className="tnum font-semibold text-ink">{money(total)}</span></span>
      </div>
      <div className="overflow-x-auto rounded-lg border border-line">
        <table className="w-full text-sm">
          <thead className="bg-bg">
            <tr className="text-left text-xs uppercase tracking-wide text-muted">
              <th className="px-3 py-2">Factura</th><th className="px-3 py-2">Contraparte</th><th className="px-3 py-2">Emisión</th>
              <th className="px-3 py-2">Vence</th><th className="px-3 py-2 text-right">Total</th><th className="px-3 py-2 text-right">Pendiente</th><th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {docs.map((d) => (
              <Fragment key={d.id}>
                <tr className="border-t border-line">
                  <td className="px-3 py-2 tnum">{d.folio || `#${d.id}`}</td>
                  <td className="px-3 py-2">{d.nombre}</td>
                  <td className="px-3 py-2 tnum">{fmtFecha(d.fecha)}</td>
                  <td className="px-3 py-2 tnum whitespace-nowrap">
                    {fmtFecha(d.vencimiento)} {d.vencimiento < hoy && <span className="badge badge-bad ml-1">vencida</span>}
                  </td>
                  <td className="px-3 py-2 text-right tnum">{money(d.total)}</td>
                  <td className="px-3 py-2 text-right tnum font-semibold">{money(d.pendiente)}</td>
                  <td className="px-3 py-2 text-right">
                    <button onClick={() => (abierto === d.id ? setAbierto(null) : abrir(d))}
                      className="rounded-lg border border-line px-2.5 py-1 text-xs font-semibold hover:bg-bg whitespace-nowrap">
                      Registrar {verbo}
                    </button>
                  </td>
                </tr>
                {abierto === d.id && (
                  <tr className="bg-bg">
                    <td colSpan={7} className="px-3 py-3">
                      <div className="flex flex-wrap items-end gap-3">
                        <div className="min-w-[180px]">
                          <label className="block text-[11px] uppercase tracking-wide text-muted mb-1">Cuenta</label>
                          <select value={form.cuenta_id} onChange={(e) => setForm({ ...form, cuenta_id: e.target.value })} className={inputCls}>
                            {cuentas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] uppercase tracking-wide text-muted mb-1">Fecha</label>
                          <input type="date" value={form.fecha} onChange={(e) => setForm({ ...form, fecha: e.target.value })} className={inputCls} />
                        </div>
                        <div>
                          <label className="block text-[11px] uppercase tracking-wide text-muted mb-1">Monto</label>
                          <input type="number" value={form.monto} onChange={(e) => setForm({ ...form, monto: e.target.value })} className={`${inputCls} w-36`} />
                        </div>
                        <button disabled={saving} onClick={() => guardar(d)}
                          className="rounded-lg bg-accent text-white font-semibold px-4 py-1.5 text-sm hover:brightness-110 disabled:opacity-50">
                          {saving ? 'Guardando…' : 'Confirmar'}
                        </button>
                        {error && <span className="text-crimson text-xs">{error}</span>}
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
            {!docs.length && <tr><td colSpan={7} className="px-3 py-4 text-center text-muted">No hay facturas pendientes.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function CobrosPagos() {
  const { empresaId } = useAuth();
  const [data, setData] = useState(null);
  const [cuentas, setCuentas] = useState([]);
  const [ok, setOk] = useState('');

  function cargar() {
    if (!empresaId) { setData(null); return; }
    api(`/api/tesoreria/documentos-pendientes?empresa_id=${empresaId}`).then(setData);
  }
  useEffect(() => {
    cargar();
    if (empresaId) api(`/api/tesoreria/cuentas?empresa_id=${empresaId}`).then((d) => setCuentas(d.cuentas));
  }, [empresaId]);

  async function registrar(docTipo, d, form) {
    const r = await api('/api/tesoreria/cobros-pagos', {
      method: 'POST',
      body: JSON.stringify({ doc_tipo: docTipo, doc_id: d.id, cuenta_id: Number(form.cuenta_id), fecha: form.fecha, monto: Number(form.monto) }),
    });
    setOk(`${docTipo === 'venta' ? 'Cobro' : 'Pago'} de ${money(form.monto)} registrado (factura ${d.folio || d.id}). Saldo pendiente: ${money(r.pendiente_restante)}.`);
    cargar();
  }

  if (!empresaId) {
    return <div className="card rounded-xl p-8 text-center text-muted">Selecciona una empresa activa arriba.</div>;
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-xl font-bold text-ink">Cobros y pagos</h2>
        <p className="text-muted text-sm mt-1">
          Facturas confirmadas con saldo pendiente. Al registrar un cobro o pago se crea el movimiento en Tesorería y el
          asiento contable (Banco o Caja contra Clientes por Cobrar o Proveedores por Pagar), y la proyección de caja se actualiza.
        </p>
      </div>
      {ok && <div className="rounded-lg bg-accent-soft border border-accent/30 text-[#166534] text-xs px-3 py-2">{ok}</div>}
      {data && (
        <>
          <TablaDocs titulo="Por cobrar (facturas de venta)" docs={data.por_cobrar} hoy={data.hoy} cuentas={cuentas} verbo="cobro"
            onRegistrar={(d, f) => registrar('venta', d, f)} />
          <TablaDocs titulo="Por pagar (facturas de compra)" docs={data.por_pagar} hoy={data.hoy} cuentas={cuentas} verbo="pago"
            onRegistrar={(d, f) => registrar('compra', d, f)} />
          <p className="text-xs text-muted">
            Las facturas de compra nacionales se pagan con IVA incluido (neto × 1,19); en las importaciones el IVA se paga en
            Aduana, así que al proveedor se le paga el neto.
          </p>
        </>
      )}
    </div>
  );
}
