import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/AuthContext';

export default function Bodegas() {
  const { empresaId } = useAuth();
  const [bodegas, setBodegas] = useState([]);
  const [nombre, setNombre] = useState('');
  const [error, setError] = useState('');

  function cargar() {
    if (!empresaId) { setBodegas([]); return; }
    api(`/api/abastecimiento/bodegas?empresa_id=${empresaId}`).then((d) => setBodegas(d.bodegas));
  }
  useEffect(cargar, [empresaId]);

  async function crear(e) {
    e.preventDefault();
    setError('');
    try {
      await api('/api/abastecimiento/bodegas', { method: 'POST', body: JSON.stringify({ nombre, empresa_id: empresaId }) });
      setNombre('');
      cargar();
    } catch (err) { setError(err.message); }
  }

  if (!empresaId) {
    return <div className="card rounded-xl p-8 text-center text-muted">Selecciona una empresa activa arriba para ver sus bodegas.</div>;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="card rounded-xl p-4">
        <h3 className="text-sm font-semibold text-ink mb-3">Bodegas</h3>
        <div className="overflow-hidden rounded-lg border border-line">
          <table className="w-full text-sm">
            <thead className="bg-bg">
              <tr className="text-left text-xs uppercase tracking-wide text-muted"><th className="px-3 py-2">Nombre</th></tr>
            </thead>
            <tbody>
              {bodegas.map((b) => <tr key={b.id} className="border-t border-line"><td className="px-3 py-2">{b.nombre}</td></tr>)}
              {!bodegas.length && <tr><td className="px-3 py-4 text-center text-muted">Sin bodegas todavía.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <form onSubmit={crear} className="card rounded-xl p-4 flex items-end gap-3 max-w-md">
        {error && <div className="w-full rounded-lg bg-crimson-soft border border-crimson/30 text-crimson text-xs px-3 py-2">{error}</div>}
        <div className="flex-1">
          <label className="block text-xs uppercase tracking-wide text-muted mb-1">Nueva bodega</label>
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="ej. Bodega Central"
            className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
        </div>
        <button className="inline-flex items-center gap-2 rounded-lg bg-accent text-white font-semibold px-4 py-2 text-sm hover:brightness-110 transition">
          <Plus size={14} /> Crear
        </button>
      </form>
    </div>
  );
}
