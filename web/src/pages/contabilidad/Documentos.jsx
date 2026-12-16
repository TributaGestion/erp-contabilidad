import { useEffect, useState } from 'react';
import { Upload, Search } from 'lucide-react';
import { api, fmt, fmtFecha } from '../../lib/api';
import { useAuth } from '../../lib/AuthContext';

const periodoActual = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;

export default function Documentos() {
  const { empresaId } = useAuth();
  const [docs, setDocs] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [siiStatus, setSiiStatus] = useState(null);
  const [filtroEstado, setFiltroEstado] = useState('');
  const [periodo, setPeriodo] = useState(periodoActual);
  const [tipo, setTipo] = useState('compra');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [csvFile, setCsvFile] = useState(null);
  const [csvTipo, setCsvTipo] = useState('compra');

  function cargarDocs() {
    if (!empresaId) { setDocs([]); return; }
    const qs = new URLSearchParams({ empresa_id: empresaId, ...(filtroEstado ? { estado: filtroEstado } : {}) });
    api(`/api/documents?${qs}`).then((d) => setDocs(d.documents));
  }

  useEffect(() => { cargarDocs(); }, [empresaId, filtroEstado]);
  useEffect(() => {
    api('/api/accounts').then((d) => setAccounts(d.accounts));
    api('/api/sii/status').then(setSiiStatus).catch(() => setSiiStatus(null));
  }, []);

  async function consultarSii() {
    if (!empresaId) return;
    setError(''); setMsg(''); setBusy(true);
    try {
      const r = await api('/api/sii/consultar', { method: 'POST', body: JSON.stringify({ empresa_id: empresaId, periodo, tipo }) });
      setMsg(`${r.importados} documento(s) importados del SII${r.modo_demo ? ' (modo demo)' : ''}.`);
      cargarDocs();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  async function subirCsv(e) {
    e.preventDefault();
    if (!csvFile || !empresaId) return;
    setError(''); setMsg(''); setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', csvFile);
      fd.append('empresa_id', empresaId);
      fd.append('tipo', csvTipo);
      fd.append('periodo', periodo);
      const res = await fetch('/api/import/csv', { method: 'POST', body: fd, credentials: 'include' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al importar.');
      setMsg(`${data.importados} documento(s) importados desde CSV.`);
      setCsvFile(null);
      cargarDocs();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  async function clasificar(id, cuenta_id) {
    if (!cuenta_id) return;
    await api(`/api/documents/${id}/clasificar`, { method: 'PUT', body: JSON.stringify({ cuenta_id, recordar_regla: true }) });
    cargarDocs();
  }

  async function autoClasificar() {
    setBusy(true); setMsg(''); setError('');
    try {
      const r = await api('/api/documents/auto-clasificar', { method: 'POST', body: JSON.stringify({ empresa_id: empresaId }) });
      setMsg(`${r.clasificados} documento(s) auto-clasificados con reglas guardadas.`);
      cargarDocs();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  async function centralizarAhora() {
    setBusy(true); setMsg(''); setError('');
    try {
      const r = await api('/api/centralizar', { method: 'POST', body: JSON.stringify({ empresa_id: empresaId, periodo: periodo || undefined }) });
      setMsg(`Centralización completa: ${r.asientos_creados ?? r.centralizados ?? 0} asiento(s) generado(s).`);
      cargarDocs();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  if (!empresaId) {
    return <div className="card rounded-xl p-8 text-center text-muted">Selecciona una empresa activa arriba para ver sus documentos.</div>;
  }

  return (
    <div className="flex flex-col gap-4">
      {msg && <div className="rounded-lg bg-accent-soft border border-accent/30 text-[#166534] text-xs px-3 py-2">{msg}</div>}
      {error && <div className="rounded-lg bg-crimson-soft border border-crimson/30 text-crimson text-xs px-3 py-2">{error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="card rounded-xl p-4 flex flex-col gap-3">
          <h3 className="text-sm font-semibold text-ink">Consultar directamente al SII</h3>
          {siiStatus && (
            <p className="text-xs text-muted">
              Modo: <span className="font-semibold">{siiStatus.modo_demo ? 'demo' : 'real (BaseAPI)'}</span>
              {!siiStatus.modo_demo && !siiStatus.baseapi_key_configurada && (
                <span className="text-crimson"> — falta configurar BASEAPI_KEY en el servidor.</span>
              )}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <input type="month" value={periodo} onChange={(e) => setPeriodo(e.target.value)}
              className="rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
            <select value={tipo} onChange={(e) => setTipo(e.target.value)}
              className="rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand">
              <option value="compra">Compras (RCV)</option>
              <option value="venta">Ventas (RCV)</option>
              <option value="honorario">Honorarios (BHE)</option>
            </select>
            <button onClick={consultarSii} disabled={busy}
              className="inline-flex items-center gap-2 rounded-lg bg-brand text-white font-semibold px-4 py-2 text-sm hover:brightness-110 transition disabled:opacity-50">
              <Search size={14} /> Consultar
            </button>
          </div>
        </div>

        <form onSubmit={subirCsv} className="card rounded-xl p-4 flex flex-col gap-3">
          <h3 className="text-sm font-semibold text-ink">Importar CSV manual</h3>
          <div className="flex flex-wrap gap-2 items-center">
            <select value={csvTipo} onChange={(e) => setCsvTipo(e.target.value)}
              className="rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand">
              <option value="compra">Compras</option>
              <option value="venta">Ventas</option>
              <option value="honorario">Honorarios</option>
            </select>
            <input type="file" accept=".csv" onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
              className="text-sm text-muted" />
          </div>
          <button disabled={busy || !csvFile}
            className="self-start inline-flex items-center gap-2 rounded-lg bg-accent text-white font-semibold px-4 py-2 text-sm hover:brightness-110 transition disabled:opacity-50">
            <Upload size={14} /> Importar
          </button>
        </form>
      </div>

      <div className="card rounded-xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h3 className="text-sm font-semibold text-ink">Documentos</h3>
          <div className="flex gap-2">
            <select value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)}
              className="rounded-lg bg-bg border border-line px-3 py-2 text-xs outline-none focus:border-brand">
              <option value="">Todos los estados</option>
              <option value="pendiente">Pendientes</option>
              <option value="clasificado">Clasificados</option>
              <option value="centralizado">Centralizados</option>
            </select>
            <button onClick={autoClasificar} disabled={busy}
              className="rounded-lg border border-line px-3 py-2 text-xs font-medium hover:bg-bg transition disabled:opacity-50">
              Auto-clasificar por reglas
            </button>
            <button onClick={centralizarAhora} disabled={busy}
              className="rounded-lg bg-brand text-white px-3 py-2 text-xs font-semibold hover:brightness-110 transition disabled:opacity-50">
              Centralizar clasificados
            </button>
          </div>
        </div>
        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full text-sm">
            <thead className="bg-bg">
              <tr className="text-left text-xs uppercase tracking-wide text-muted">
                <th className="px-3 py-2">Fecha</th>
                <th className="px-3 py-2">Origen</th>
                <th className="px-3 py-2">Contraparte</th>
                <th className="px-3 py-2 text-right">Total</th>
                <th className="px-3 py-2">Cuenta</th>
                <th className="px-3 py-2">Estado</th>
              </tr>
            </thead>
            <tbody>
              {docs.map((d) => (
                <tr key={d.id} className="border-t border-line">
                  <td className="px-3 py-2 tnum">{fmtFecha(d.fecha)}</td>
                  <td className="px-3 py-2 capitalize">{d.origen}</td>
                  <td className="px-3 py-2">{d.razon_social_contraparte || d.rut_contraparte || '—'}</td>
                  <td className="px-3 py-2 text-right tnum">${fmt(d.monto_total)}</td>
                  <td className="px-3 py-2">
                    {d.estado === 'pendiente' ? (
                      <select defaultValue="" onChange={(e) => clasificar(d.id, e.target.value)}
                        className="rounded-lg bg-bg border border-line px-2 py-1 text-xs outline-none focus:border-brand">
                        <option value="">— elegir cuenta —</option>
                        {accounts.map((a) => <option key={a.id} value={a.id}>{a.codigo} · {a.nombre}</option>)}
                      </select>
                    ) : (d.cuenta_codigo ? `${d.cuenta_codigo} · ${d.cuenta_nombre}` : '—')}
                  </td>
                  <td className="px-3 py-2">
                    <span className={`badge ${d.estado === 'centralizado' ? 'badge-ok' : d.estado === 'clasificado' ? 'badge-warn' : ''}`}>{d.estado}</span>
                  </td>
                </tr>
              ))}
              {!docs.length && <tr><td colSpan={6} className="px-3 py-4 text-center text-muted">Sin documentos todavía.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
