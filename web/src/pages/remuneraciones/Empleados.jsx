import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { api, fmt, fmtFecha } from '../../lib/api';
import { useAuth } from '../../lib/AuthContext';

const AFPS = ['capital', 'cuprum', 'habitat', 'modelo', 'planvital', 'provida', 'uno'];

export default function Empleados() {
  const { empresaId } = useAuth();
  const [empleados, setEmpleados] = useState([]);
  const [form, setForm] = useState({ rut: '', nombre: '', cargo: '', sueldo_base: '', fecha_ingreso: '', afp: 'capital', tipo_contrato: 'indefinido' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  function cargar() {
    if (!empresaId) { setEmpleados([]); return; }
    api(`/api/remuneraciones/empleados?empresa_id=${empresaId}`).then((d) => setEmpleados(d.empleados));
  }
  useEffect(cargar, [empresaId]);

  async function crear(e) {
    e.preventDefault();
    setError(''); setSaving(true);
    try {
      await api('/api/remuneraciones/empleados', { method: 'POST', body: JSON.stringify({ ...form, empresa_id: empresaId, sueldo_base: Number(form.sueldo_base) }) });
      setForm({ rut: '', nombre: '', cargo: '', sueldo_base: '', fecha_ingreso: '', afp: 'capital', tipo_contrato: 'indefinido' });
      cargar();
    } catch (err) { setError(err.message); } finally { setSaving(false); }
  }

  if (!empresaId) {
    return <div className="card rounded-xl p-8 text-center text-muted">Selecciona una empresa activa arriba.</div>;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="card rounded-xl p-4">
        <h3 className="text-sm font-semibold text-ink mb-3">Empleados</h3>
        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full text-sm">
            <thead className="bg-bg">
              <tr className="text-left text-xs uppercase tracking-wide text-muted">
                <th className="px-3 py-2">RUT</th><th className="px-3 py-2">Nombre</th><th className="px-3 py-2">Cargo</th>
                <th className="px-3 py-2 text-right">Sueldo base</th><th className="px-3 py-2">AFP</th>
                <th className="px-3 py-2">Contrato</th><th className="px-3 py-2">Ingreso</th>
              </tr>
            </thead>
            <tbody>
              {empleados.map((e) => (
                <tr key={e.id} className="border-t border-line">
                  <td className="px-3 py-2 tnum">{e.rut}</td>
                  <td className="px-3 py-2">{e.nombre}</td>
                  <td className="px-3 py-2">{e.cargo || '—'}</td>
                  <td className="px-3 py-2 text-right tnum">${fmt(e.sueldo_base)}</td>
                  <td className="px-3 py-2 capitalize">{e.afp}</td>
                  <td className="px-3 py-2 capitalize">{e.tipo_contrato}</td>
                  <td className="px-3 py-2 tnum">{fmtFecha(e.fecha_ingreso)}</td>
                </tr>
              ))}
              {!empleados.length && <tr><td colSpan={7} className="px-3 py-4 text-center text-muted">Sin empleados todavía.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <form onSubmit={crear} className="card rounded-xl p-4 flex flex-col gap-3 max-w-2xl">
        <h3 className="text-sm font-semibold text-ink">Nuevo empleado</h3>
        {error && <div className="rounded-lg bg-crimson-soft border border-crimson/30 text-crimson text-xs px-3 py-2">{error}</div>}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">RUT</label>
            <input value={form.rut} onChange={(e) => setForm({ ...form, rut: e.target.value })} placeholder="12.345.678-9"
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Nombre</label>
            <input value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Cargo</label>
            <input value={form.cargo} onChange={(e) => setForm({ ...form, cargo: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Sueldo base</label>
            <input type="number" value={form.sueldo_base} onChange={(e) => setForm({ ...form, sueldo_base: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">AFP</label>
            <select value={form.afp} onChange={(e) => setForm({ ...form, afp: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand capitalize">
              {AFPS.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Tipo de contrato</label>
            <select value={form.tipo_contrato} onChange={(e) => setForm({ ...form, tipo_contrato: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand">
              <option value="indefinido">Indefinido</option>
              <option value="plazo_fijo">Plazo fijo</option>
            </select>
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-muted mb-1">Fecha de ingreso</label>
            <input type="date" value={form.fecha_ingreso} onChange={(e) => setForm({ ...form, fecha_ingreso: e.target.value })}
              className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
          </div>
        </div>
        <button disabled={saving} className="self-start inline-flex items-center gap-2 rounded-lg bg-accent text-white font-semibold px-4 py-2 text-sm hover:brightness-110 transition disabled:opacity-50">
          <Plus size={14} /> {saving ? 'Guardando…' : 'Crear empleado'}
        </button>
      </form>
    </div>
  );
}
