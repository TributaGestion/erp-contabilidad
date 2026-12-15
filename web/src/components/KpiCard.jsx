import Sparkline from './Sparkline';

const ACCENTS = {
  cyan: { text: 'text-cyan', ring: 'glow-cyan', hex: '#00F0FF' },
  violet: { text: 'text-violet', ring: 'glow-violet', hex: '#7000FF' },
  emerald: { text: 'text-emerald', ring: '', hex: '#10B981' },
  amber: { text: 'text-amber', ring: '', hex: '#F59E0B' },
};

// variacionPct: positivo => verde + flecha arriba, negativo => rojo + abajo.
// `sinDato`: cuando el backend todavía no tiene esta métrica (p.ej. no
// existe módulo de Ventas todavía) — se muestra honestamente como "—",
// nunca se inventa un número.
export default function KpiCard({ label, value, variacionPct, sparkData, accent = 'cyan', sinDato = false }) {
  const a = ACCENTS[accent] || ACCENTS.cyan;
  const subiendo = typeof variacionPct === 'number' && variacionPct >= 0;
  return (
    <div className={`glass rounded-xl p-4 flex flex-col gap-2 ${a.ring}`}>
      <div className="text-[11px] uppercase tracking-wider text-white/50 font-semibold">{label}</div>
      <div className={`tnum text-2xl font-bold font-display ${sinDato ? 'text-white/30' : 'text-white'}`}>
        {sinDato ? '—' : value}
      </div>
      <div className="flex items-end justify-between gap-2">
        {!sinDato && typeof variacionPct === 'number' ? (
          <span className={`tnum text-xs font-semibold ${subiendo ? 'text-emerald' : 'text-crimson'}`}>
            {subiendo ? '▲' : '▼'} {Math.abs(variacionPct).toFixed(1)}%
          </span>
        ) : <span className="text-xs text-white/30">{sinDato ? 'módulo pendiente' : ''}</span>}
        <div className="flex-1 max-w-[110px]">
          {!sinDato && <Sparkline data={sparkData} color={a.hex} />}
        </div>
      </div>
    </div>
  );
}
