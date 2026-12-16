import { Fragment, useEffect, useState } from 'react';
import { api, fmt, fmtFecha } from '../../lib/api';
import { useAuth } from '../../lib/AuthContext';

const periodoActual = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;

export default function LibroMayor() {
  const { empresaId } = useAuth();
  const [periodo, setPeriodo] = useState(periodoActual);
  const [cuentas, setCuentas] = useState([]);
  const [abierta, setAbierta] = useState(null);

  function cargar() {
    if (!empresaId) { setCuentas([]); return; }
    const qs = new URLSearchParams({ empresa_id: empresaId, ...(periodo ? { periodo } : {}) });
    api(`/api/reportes/libro-mayor?${qs}`).then((d) => setCuentas(d.cuentas));
  }
  useEffect(cargar, [empresaId, periodo]);

  if (!empresaId) {
    return <div className="card rounded-xl p-8 text-center text-muted">Selecciona una empresa activa arriba para ver su libro mayor.</div>;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="card rounded-xl p-4 flex items-center gap-3">
        <label className="text-xs uppercase tracking-wide text-muted">Periodo</label>
        <input type="month" value={periodo} onChange={(e) => setPeriodo(e.target.value)}
          className="rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
        <button onClick={() => setPeriodo('')} className="text-xs text-muted underline">Ver todos los periodos</button>
      </div>

      <div className="card rounded-xl p-4">
        <h3 className="text-sm font-semibold text-ink mb-3">Libro Mayor por cuenta</h3>
        <div className="overflow-hidden rounded-lg border border-line">
          <table className="w-full text-sm">
            <thead className="bg-bg">
              <tr className="text-left text-xs uppercase tracking-wide text-muted">
                <th className="px-3 py-2">Código</th>
                <th className="px-3 py-2">Cuenta</th>
                <th className="px-3 py-2 text-right">Debe</th>
                <th className="px-3 py-2 text-right">Haber</th>
                <th className="px-3 py-2 text-right">Saldo</th>
              </tr>
            </thead>
            <tbody>
              {cuentas.map((c) => (
                <Fragment key={c.codigo}>
                  <tr className="border-t border-line cursor-pointer hover:bg-bg"
                    onClick={() => setAbierta(abierta === c.codigo ? null : c.codigo)}>
                    <td className="px-3 py-2 tnum font-semibold">{c.codigo}</td>
                    <td className="px-3 py-2">{c.nombre}</td>
                    <td className="px-3 py-2 text-right tnum">${fmt(c.total_debe)}</td>
                    <td className="px-3 py-2 text-right tnum">${fmt(c.total_haber)}</td>
                    <td className="px-3 py-2 text-right tnum font-semibold">${fmt(c.total_debe - c.total_haber)}</td>
                  </tr>
                  {abierta === c.codigo && (
                    <tr className="border-t border-line bg-bg/60">
                      <td colSpan={5} className="px-3 py-2">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="text-left text-muted">
                              <th className="pr-3 py-1">Fecha</th><th className="pr-3 py-1">Glosa</th>
                              <th className="pr-3 py-1 text-right">Debe</th><th className="pr-3 py-1 text-right">Haber</th>
                            </tr>
                          </thead>
                          <tbody>
                            {c.movimientos.map((m, i) => (
                              <tr key={i} className="border-t border-line/60">
                                <td className="pr-3 py-1 tnum">{fmtFecha(m.fecha)}</td>
                                <td className="pr-3 py-1">{m.glosa}</td>
                                <td className="pr-3 py-1 text-right tnum">{m.debe ? `$${fmt(m.debe)}` : ''}</td>
                                <td className="pr-3 py-1 text-right tnum">{m.haber ? `$${fmt(m.haber)}` : ''}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
              {!cuentas.length && <tr><td colSpan={5} className="px-3 py-4 text-center text-muted">Sin movimientos en este periodo.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
