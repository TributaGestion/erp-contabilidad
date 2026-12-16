// Mismo backend de siempre (Express + Postgres, schema-por-módulo) — este
// helper es el equivalente de la función api() que tenía public/index.html,
// sólo que ahora vive en el frontend React. credentials:'include' es
// necesario porque la sesión es una cookie httpOnly, y en dev el front
// corre en otro puerto (Vite 5173 -> proxy -> Express 3000).
export async function api(path, opts = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    ...opts,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
  return data;
}

export function fmt(n) {
  return Number(n || 0).toLocaleString('es-CL', { maximumFractionDigits: 0 });
}

// Igual que en la app clásica: las columnas DATE vuelven como texto
// "YYYY-MM-DD" (ver fix de huso horario en src/db.js del backend) — nunca
// pasar esto por new Date() para mostrarlo, o un navegador en horario de
// Chile lo corre un día hacia atrás.
export function fmtFecha(iso) {
  if (!iso) return '—';
  const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return iso;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

// Monto en pesos con signo correcto: -444616 → "−$444.616" (no "$-444.616").
export function money(n) {
  const v = Math.round(Number(n || 0));
  return `${v < 0 ? '−' : ''}$${Math.abs(v).toLocaleString('es-CL')}`;
}

// Eje Y compacto para gráficos: 1.250.000 → "$1,3M", 250.000 → "$250k".
export function moneyCorto(n) {
  const v = Number(n || 0);
  const a = Math.abs(v);
  const s = v < 0 ? '−' : '';
  if (a >= 1e6) return `${s}$${(a / 1e6).toLocaleString('es-CL', { maximumFractionDigits: 1 })}M`;
  if (a >= 1e3) return `${s}$${Math.round(a / 1e3).toLocaleString('es-CL')}k`;
  return `${s}$${Math.round(a)}`;
}
