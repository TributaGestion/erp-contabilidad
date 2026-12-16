import { useEffect, useState } from 'react';
import { api, fmtFecha } from '../../lib/api';
import { useAuth } from '../../lib/AuthContext';

export default function Usuarios() {
  const { empresas } = useAuth();
  const [usuarios, setUsuarios] = useState([]);
  const [roles, setRoles] = useState([]);
  const [error, setError] = useState('');

  function cargar() {
    api('/api/core/usuarios').then((d) => setUsuarios(d.usuarios));
    api('/api/core/roles').then((d) => setRoles(d.roles));
  }
  useEffect(cargar, []);

  async function actualizar(id, patch) {
    setError('');
    try {
      await api(`/api/core/usuarios/${id}`, { method: 'PUT', body: JSON.stringify(patch) });
      cargar();
    } catch (err) { setError(err.message); }
  }

  return (
    <div className="card rounded-xl p-4">
      <h3 className="text-sm font-semibold text-ink mb-1">Usuarios del sistema</h3>
      <p className="text-xs text-muted mb-3">
        Asigna un rol (controla qué módulos puede ver/editar) y, opcionalmente, una empresa fija — útil para un
        usuario que sólo debe operar una de las empresas que administra Tributa Gestión. Dejar "Todas" si necesita
        moverse entre empresas (como hoy).
      </p>
      {error && <div className="rounded-lg bg-crimson-soft border border-crimson/30 text-crimson text-xs px-3 py-2 mb-3">{error}</div>}
      <div className="overflow-hidden rounded-lg border border-line">
        <table className="w-full text-sm">
          <thead className="bg-bg">
            <tr className="text-left text-xs uppercase tracking-wide text-muted">
              <th className="px-3 py-2">Usuario</th>
              <th className="px-3 py-2">Rol</th>
              <th className="px-3 py-2">Empresa asignada</th>
              <th className="px-3 py-2">Desde</th>
            </tr>
          </thead>
          <tbody>
            {usuarios.map((u) => (
              <tr key={u.id} className="border-t border-line">
                <td className="px-3 py-2">
                  <div className="text-ink font-medium">{u.nombre || u.email}</div>
                  <div className="text-xs text-muted">{u.email}</div>
                </td>
                <td className="px-3 py-2">
                  <select value={u.rol_id || ''} onChange={(e) => actualizar(u.id, { rol_id: e.target.value || null, empresa_id: u.empresa_id })}
                    className="rounded-lg bg-bg border border-line px-2 py-1 text-sm outline-none focus:border-brand">
                    <option value="">Sin rol</option>
                    {roles.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
                  </select>
                </td>
                <td className="px-3 py-2">
                  <select value={u.empresa_id || ''} onChange={(e) => actualizar(u.id, { rol_id: u.rol_id, empresa_id: e.target.value || null })}
                    className="rounded-lg bg-bg border border-line px-2 py-1 text-sm outline-none focus:border-brand">
                    <option value="">Todas</option>
                    {empresas.map((e) => <option key={e.id} value={e.id}>{e.razon_social}</option>)}
                  </select>
                </td>
                <td className="px-3 py-2 text-muted text-xs">{fmtFecha(u.created_at)}</td>
              </tr>
            ))}
            {!usuarios.length && <tr><td colSpan={4} className="px-3 py-4 text-center text-muted">Sin usuarios.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
