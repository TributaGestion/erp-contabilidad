import { useEffect, useState } from 'react';
import { api, fmt } from '../../lib/api';
import { useAuth } from '../../lib/AuthContext';

const ORIGEN_BADGE = { nacional: 'badge-ok', importado: 'badge-warn', producido: 'badge-ok' };

export default function Saldos() {
  const { empresaId } = useAuth();
  const [saldos, setSaldos] = useState([]);

  useEffect(() => {
    if (!empresaId) { setSaldos([]); return; }
    api(`/api/abastecimiento/reportes/saldos?empresa_id=${empresaId}`).then((d) => setSaldos(d.saldos));
  }, [empresaId]);

  if (!empresaId) {
    return <div className="card rounded-xl p-8 text-center text-muted">Selecciona una empresa activa arriba para ver sus saldos.</div>;
  }

  const total = saldos.reduce((a, s) => a + Number(s.saldo_total), 0);

  return (
    <div className="card rounded-xl p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-ink">Saldos de stock</h3>
        <div className="text-sm text-muted">Total: <span className="tnum text-ink font-semibold">${fmt(total)}</span></div>
      </div>
      <div className="overflow-hidden rounded-lg border border-line">
        <table className="w-full text-sm">
          <thead className="bg-bg">
            <tr className="text-left text-xs uppercase tracking-wide text-muted">
              <th className="px-3 py-2">Código</th>
              <th className="px-3 py-2">Descripción</th>
              <th className="px-3 py-2">Origen</th>
              <th className="px-3 py-2">Bodega</th>
              <th className="px-3 py-2 text-right">Cantidad</th>
              <th className="px-3 py-2 text-right">Costo prom.</th>
              <th className="px-3 py-2 text-right">Valor total</th>
            </tr>
          </thead>
          <tbody>
            {saldos.map((s, i) => (
              <tr key={i} className="border-t border-line">
                <td className="px-3 py-2 tnum">{s.codigo}</td>
                <td className="px-3 py-2">{s.descripcion}</td>
                <td className="px-3 py-2"><span className={`badge ${ORIGEN_BADGE[s.origen] || 'badge-ok'}`}>{s.origen}</span></td>
                <td className="px-3 py-2 text-muted">{s.bodega}</td>
                <td className="px-3 py-2 text-right tnum">{fmt(s.saldo_cantidad)}</td>
                <td className="px-3 py-2 text-right tnum">${fmt(s.saldo_costo_unitario)}</td>
                <td className="px-3 py-2 text-right tnum">${fmt(s.saldo_total)}</td>
              </tr>
            ))}
            {!saldos.length && <tr><td colSpan={7} className="px-3 py-4 text-center text-muted">Sin saldos todavía.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
