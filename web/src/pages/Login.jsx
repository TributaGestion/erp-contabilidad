import { useState } from 'react';
import { useAuth } from '../lib/AuthContext';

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
    <div className="min-h-screen flex items-center justify-center bg-bg-deep relative overflow-hidden">
      <div className="absolute inset-0 pointer-events-none" style={{
        background: 'radial-gradient(circle at 20% 20%, rgb(0 240 255 / 0.08), transparent 40%), radial-gradient(circle at 80% 80%, rgb(112 0 255 / 0.1), transparent 40%)',
      }} />
      <form onSubmit={onSubmit} className="glass relative rounded-2xl p-8 w-[360px]">
        <h1 className="font-display font-extrabold text-xl text-white mb-1">Tributa Gestión</h1>
        <p className="text-xs text-white/50 mb-6 tracking-wide uppercase">ERP · Torre de Control</p>
        {error && <div className="mb-4 rounded-lg bg-crimson/10 border border-crimson/30 text-crimson text-sm px-3 py-2">{error}</div>}
        <label className="block text-xs uppercase tracking-wide text-white/50 mb-1">Email</label>
        <input value={email} onChange={(e) => setEmail(e.target.value)} type="email"
          className="w-full mb-4 rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm text-white outline-none focus:border-cyan/60 focus:glow-cyan" />
        <label className="block text-xs uppercase tracking-wide text-white/50 mb-1">Clave</label>
        <input value={password} onChange={(e) => setPassword(e.target.value)} type="password"
          className="w-full mb-6 rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm text-white outline-none focus:border-cyan/60 focus:glow-cyan" />
        <button disabled={loading} type="submit"
          className="w-full rounded-lg bg-cyan text-black font-semibold py-2 text-sm hover:brightness-110 transition disabled:opacity-50">
          {loading ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
    </div>
  );
}
