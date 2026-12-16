import { ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine, Legend } from 'recharts';
import { money, moneyCorto, fmtFecha } from '../lib/api';

// Gráfico de la proyección de caja: barras de ingresos/egresos por semana y
// línea del saldo proyectado al cierre de cada semana. Lo usan el Panel
// general y la pestaña Proyección de Tesorería.
function TooltipSemana({ active, payload }) {
  if (!active || !payload?.length) return null;
  const s = payload[0].payload;
  return (
    <div className="card rounded-lg px-3 py-2 text-xs min-w-[190px]">
      <div className="text-muted mb-1">Semana {s.semana} · {fmtFecha(s.inicio)} al {fmtFecha(s.fin)}</div>
      <div className="flex justify-between gap-4 tnum"><span className="text-muted">Ingresos</span><span className="text-[#166534] font-semibold">{money(s.ingresos)}</span></div>
      <div className="flex justify-between gap-4 tnum"><span className="text-muted">Egresos</span><span className="text-crimson font-semibold">{money(-s.egresos)}</span></div>
      <div className="flex justify-between gap-4 tnum border-t border-line mt-1 pt-1"><span className="text-muted">Saldo al cierre</span><span className={`font-bold ${s.saldo_final < 0 ? 'text-crimson' : 'text-ink'}`}>{money(s.saldo_final)}</span></div>
    </div>
  );
}

export default function FlujoCajaChart({ proyeccion, height = 260 }) {
  if (!proyeccion?.semanas_detalle?.length) return null;
  const data = proyeccion.semanas_detalle.map((s) => ({
    ...s,
    etiqueta: `S${s.semana}`,
    egresosNeg: -s.egresos,
  }));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 8 }} stackOffset="sign">
        <CartesianGrid stroke="#eef0f3" vertical={false} />
        <XAxis dataKey="etiqueta" tick={{ fill: '#5c6673', fontSize: 11 }} axisLine={false} tickLine={false} />
        <YAxis tickFormatter={moneyCorto} tick={{ fill: '#9aa3ad', fontSize: 11 }} axisLine={false} tickLine={false} width={64} />
        <Tooltip content={<TooltipSemana />} cursor={{ fill: 'rgba(14,42,71,0.04)' }} />
        <Legend wrapperStyle={{ fontSize: 12 }} iconSize={10} />
        <ReferenceLine y={0} stroke="#b23a3a" strokeDasharray="4 4" />
        <Bar dataKey="ingresos" name="Ingresos" fill="#15803D" radius={[4, 4, 0, 0]} stackId="flujo" maxBarSize={28} />
        <Bar dataKey="egresosNeg" name="Egresos" fill="#F59E0B" radius={[4, 4, 0, 0]} stackId="flujo" maxBarSize={28} />
        <Line type="monotone" dataKey="saldo_final" name="Saldo proyectado" stroke="#0E2A47" strokeWidth={2.5} dot={{ r: 3 }} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}
