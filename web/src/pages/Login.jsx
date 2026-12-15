import { useState } from 'react';
import { useAuth } from '../lib/AuthContext';
import logo from '../assets/logo-tributagestion.png';

export default function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError(''); setLoading(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-bg">
      <form onSubmit={onSubmit} className="card rounded-2xl p-8 w-[360px]">
        <img src={logo} alt="Tributa Gestión" className="h-14 w-auto mx-auto mb-4" />
        <p className="text-xs text-muted mb-6 tracking-wide uppercase text-center">ERP · Panel general</p>
        {error && <div className="mb-4 rounded-lg bg-crimson-soft border border-crimson/30 text-crimson text-sm px-3 py-2">{error}</div>}
        <label className="block text-xs uppercase tracking-wide text-muted mb-1">Email</label>
        <input value={email} onChange={(e) => setEmail(e.target.value)} type="email"
          className="w-full mb-4 rounded-lg bg-bg border border-line px-3 py-2 text-sm text-ink outline-none focus:border-brand" />
        <label className="block text-xs uppercase tracking-wide text-muted mb-1">Clave</label>
        <input value={password} onChange={(e) => setPassword(e.target.value)} type="password"
          className="w-full mb-6 rounded-lg bg-bg border border-line px-3 py-2 text-sm text-ink outline-none focus:border-brand" />
        <button disabled={loading} type="submit"
          className="w-full rounded-lg bg-accent text-white font-semibold py-2 text-sm hover:brightness-110 transition disabled:opacity-50">
          {loading ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
    </div>
  );
}
