import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api } from './api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined = cargando, null = sin sesión
  const [empresas, setEmpresas] = useState([]);
  const [empresaId, setEmpresaId] = useState(() => localStorage.getItem('erp_empresa_activa') || '');

  const refreshEmpresas = useCallback(async () => {
    const { empresas: list } = await api('/api/empresas');
    setEmpresas(list);
    if (empresaId && !list.some((e) => String(e.id) === String(empresaId))) {
      setEmpresaId('');
      localStorage.removeItem('erp_empresa_activa');
    }
  }, [empresaId]);

  const checkSession = useCallback(async () => {
    const { user: u } = await api('/api/auth/me');
    setUser(u);
    if (u) await refreshEmpresas();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { checkSession(); }, [checkSession]);

  async function login(email, password) {
    await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
    await checkSession();
  }
  async function logout() {
    await api('/api/auth/logout', { method: 'POST' });
    setUser(null);
  }
  function selectEmpresa(id) {
    setEmpresaId(id);
    if (id) localStorage.setItem('erp_empresa_activa', id);
    else localStorage.removeItem('erp_empresa_activa');
  }

  return (
    <AuthContext.Provider value={{ user, empresas, empresaId, login, logout, selectEmpresa, refreshEmpresas }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de <AuthProvider>');
  return ctx;
}
