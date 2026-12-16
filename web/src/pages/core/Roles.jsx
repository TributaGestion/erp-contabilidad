import { useEffect, useState } from 'react';
import { Plus, Trash2, Save } from 'lucide-react';
import { api } from '../../lib/api';

const NOMBRE_MODULO = {
  core: 'Core',
  contabilidad: 'Contabilidad',
  abastecimiento: 'Abastecimiento',
  clientes: 'Clientes',
  proveedores: 'Proveedores',
  tesoreria: 'Tesorería',
  remuneraciones: 'Remuneraciones',
};

export default function Roles() {
  const [roles, setRoles] = useState([]);
  const [modulos, setModulos] = useState([]);
  const [nuevoRol, setNuevoRol] = useState('');
  const [dirty, setDirty] = useState({}); // { rolId: { modulo: {puede_ver,puede_editar} } }
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(null);

  function cargar() {
    api('/api/core/roles').then((d) => { setRoles(d.roles); setModulos(d.modulos); });
  }
  useEffect(cargar, []);

  function permisoActual(rol, modulo) {
    const sucio = dirty[rol.id]?.[modulo];
    if (sucio) return sucio;
    return rol.permisos.find((p) => p.modulo === modulo) || { puede_ver: false, puede_editar: false };
  }

  function marcar(rol, modulo, campo, valor) {
    const actual = permisoActual(rol, modulo);
    setDirty((d) => ({
      ...d,
      [rol.id]: { ...d[rol.id], [modulo]: { ...actual, [campo]: valor, ...(campo === 'puede_editar' && valor ? { puede_ver: true } : {}) } },
    }));
  }

  async function guardar(rol) {
    const cambios = dirty[rol.id];
    if (!cambios) return;
    const permisos = Object.entries(cambios).map(([modulo, v]) => ({ modulo, ...v }));
    await api(`/api/core/roles/${rol.id}/permisos`, { method: 'PUT', body: JSON.stringify({ permisos }) });
    setDirty((d) => { const c = { ...d }; delete c[rol.id]; return c; });
    setSaved(rol.id);
    setTimeout(() => setSaved(null), 1500);
    cargar();
  }

  async function crearRol(e) {
    e.preventDefault();
    setError('');
    try {
      await api('/api/core/roles', { method: 'POST', body: JSON.stringify({ nombre: nuevoRol }) });
      setNuevoRol('');
      cargar();
    } catch (err) { setError(err.message); }
  }

  async function borrarRol(rol) {
    setError('');
    try {
      await api(`/api/core/roles/${rol.id}`, { method: 'DELETE' });
      cargar();
    } catch (err) { setError(err.message); }
  }

  return (
    <div className="flex flex-col gap-4">
      {error && <div className="rounded-lg bg-crimson-soft border border-crimson/30 text-crimson text-xs px-3 py-2">{error}</div>}
      {roles.map((rol) => (
        <div key={rol.id} className="card rounded-xl p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-ink">{rol.nombre}{rol.es_sistema && <span className="badge badge-ok ml-2">rol del sistema</span>}</h3>
            <div className="flex items-center gap-2">
              {saved === rol.id && <span className="text-xs text-[#166534]">Guardado ✓</span>}
              {dirty[rol.id] && (
                <button onClick={() => guardar(rol)} className="inline-flex items-center gap-1 rounded-lg bg-accent text-white text-xs font-semibold px-3 py-1.5 hover:brightness-110 transition">
                  <Save size={12} /> Guardar
                </button>
              )}
              {!rol.es_sistema && (
                <button onClick={() => borrarRol(rol)} className="text-muted hover:text-crimson transition" title="Eliminar rol"><Trash2 size={15} /></button>
              )}
            </div>
          </div>
          <div className="overflow-hidden rounded-lg border border-line">
            <table className="w-full text-sm">
              <thead className="bg-bg">
                <tr className="text-left text-xs uppercase tracking-wide text-muted">
                  <th className="px-3 py-2">Módulo</th>
                  <th className="px-3 py-2 text-center">Puede ver</th>
                  <th className="px-3 py-2 text-center">Puede editar</th>
                </tr>
              </thead>
              <tbody>
                {modulos.map((m) => {
                  const p = permisoActual(rol, m);
                  return (
                    <tr key={m} className="border-t border-line">
                      <td className="px-3 py-2">{NOMBRE_MODULO[m] || m}</td>
                      <td className="px-3 py-2 text-center">
                        <input type="checkbox" checked={!!p.puede_ver} onChange={(e) => marcar(rol, m, 'puede_ver', e.target.checked)} />
                      </td>
                      <td className="px-3 py-2 text-center">
                        <input type="checkbox" checked={!!p.puede_editar} onChange={(e) => marcar(rol, m, 'puede_editar', e.target.checked)} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ))}

      <form onSubmit={crearRol} className="card rounded-xl p-4 flex items-end gap-3 max-w-md">
        <div className="flex-1">
          <label className="block text-xs uppercase tracking-wide text-muted mb-1">Nuevo rol</label>
          <input value={nuevoRol} onChange={(e) => setNuevoRol(e.target.value)} placeholder="ej. Auditor externo"
            className="w-full rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
        </div>
        <button className="inline-flex items-center gap-2 rounded-lg bg-accent text-white font-semibold px-4 py-2 text-sm hover:brightness-110 transition">
          <Plus size={14} /> Crear
        </button>
      </form>
      <p className="text-xs text-muted">
        El control hoy es por módulo completo (ver/editar), no por acción individual dentro de un módulo — ver nota
        de alcance en el panel de Core. Los permisos todavía no se hacen cumplir en el frontend ni en la API; esta
        pantalla define la matriz para cuando se conecte esa validación.
      </p>
    </div>
  );
}
