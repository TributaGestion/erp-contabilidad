import Sparkline from './Sparkline';

const ACCENTS = {
  brand: { text: 'text-brand', hex: '#0E2A47' },
  accent: { text: 'text-accent', hex: '#15803D' },
  celeste: { text: 'text-celeste', hex: '#2E8FC6' },
  amber: { text: 'text-amber', hex: '#F59E0B' },
};

// variacionPct: positivo => verde + flecha arriba, negativo => rojo + abajo.
// `sinDato`: cuando el backend todavía no tiene esta métrica (p.ej. no
// existe módulo de Ventas todavía) — se muestra honestamente como "—",
// nunca se inventa un número.
export default function KpiCard({ label, value, variacionPct, sparkData, accent = 'brand', sinDato = false }) {
  const a = ACCENTS[accent] || ACCENTS.brand;
  const subiendo = typeof variacionPct === 'number' && variacionPct >= 0;
  return (
    <div className="card rounded-xl p-4 flex flex-col gap-2">
      <div className="text-[11px] uppercase tracking-wider text-muted font-semibold">{label}</div>
      <div className={`tnum text-2xl font-bold ${sinDato ? 'text-muted/50' : 'text-ink'}`}>
        {sinDato ? '—' : value}
      </div>
      <div className="flex items-end justify-between gap-2">
        {!sinDato && typeof variacionPct === 'number' ? (
          <span className={`tnum text-xs font-semibold ${subiendo ? 'text-[#166534]' : 'text-crimson'}`}>
            {subiendo ? '▲' : '▼'} {Math.abs(variacionPct).toFixed(1)}%
          </span>
        ) : <span className="text-xs text-muted/70">{sinDato ? 'módulo pendiente' : ''}</span>}
        <div className="flex-1 max-w-[110px]">
          {!sinDato && <Sparkline data={sparkData} color={a.hex} />}
        </div>
      </div>
    </div>
  );
}
