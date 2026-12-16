// Proyección de flujo de caja (Tesorería) — 13 semanas por defecto.
//
// Todo sale de datos reales del ERP, nada se inventa:
//   · Saldo inicial: saldo de las cuentas de Tesorería HOY (los movimientos
//     con fecha futura no se cuentan en el saldo: entran a la proyección).
//   · Cobros: facturas de venta confirmadas con saldo pendiente, al
//     vencimiento (fecha + días de crédito). Las vencidas entran en la
//     primera semana, marcadas como "vencida".
//   · Pagos a proveedores: facturas de compra confirmadas con saldo
//     pendiente, al vencimiento (condición de pago del proveedor o el
//     plazo por defecto de la empresa).
//   · Remuneraciones: líquido a pagar el último día de cada mes; leyes
//     sociales (Previred) el día 13 del mes siguiente.
//   · F29 el día 20 del mes siguiente: IVA débito − IVA crédito del mes
//     (si es positivo) + impuesto único retenido a los trabajadores.
//   · Movimientos programados: arriendos, servicios, cuotas de crédito,
//     etc., únicos o recurrentes (semanal, quincenal, mensual).
//
// Supuestos que se devuelven explícitos al frontend (lista `supuestos`):
// ver construirSupuestos() más abajo.

const db = require('../db');
const { calcularLiquidacion, PARAMETROS } = require('./remuneraciones');

const TASA_IVA = 0.19;

function round0(n) { return Math.round(Number(n) || 0); }

// ---------- Fechas como texto "YYYY-MM-DD" (sin husos horarios) ----------
function hoyChile() {
  // Fecha calendario en Chile, no la del servidor (Railway corre en UTC).
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
function toUTC(iso) { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); }
function fromUTC(ms) { return new Date(ms).toISOString().slice(0, 10); }
function addDias(iso, n) { return fromUTC(toUTC(iso) + n * 86400000); }
function diffDias(a, b) { return Math.round((toUTC(b) - toUTC(a)) / 86400000); }
function ultimoDiaMes(y, m) { return fromUTC(Date.UTC(y, m, 0)); } // m: 1-12
function fechaMes(y, m, dia) {
  const ult = Number(ultimoDiaMes(y, m).slice(8));
  return `${y}-${String(m).padStart(2, '0')}-${String(Math.min(dia, ult)).padStart(2, '0')}`;
}
function addMeses(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const total = y * 12 + (m - 1) + n;
  return fechaMes(Math.floor(total / 12), (total % 12) + 1, d);
}
function mesesEntre(desdeIso, hastaIso) {
  // Lista de [año, mes] desde el mes de `desde` hasta el mes de `hasta`, inclusive.
  const out = [];
  let [y, m] = desdeIso.split('-').map(Number);
  const [yh, mh] = hastaIso.split('-').map(Number);
  while (y < yh || (y === yh && m <= mh)) { out.push([y, m]); m++; if (m > 12) { m = 1; y++; } }
  return out;
}

// "30 días", "a 45 dias", "contado", "60" → número de días (o null si no se entiende)
function diasDesdeCondicion(texto) {
  if (texto == null) return null;
  const t = String(texto).toLowerCase();
  if (/contado|inmediat|anticip/.test(t)) return 0;
  const m = t.match(/(\d{1,3})/);
  return m ? Number(m[1]) : null;
}

// Ocurrencias de un movimiento programado entre `desde` y `hasta` (inclusive).
function ocurrencias(p, desde, hasta) {
  const fin = p.fecha_fin && p.fecha_fin < hasta ? p.fecha_fin : hasta;
  const out = [];
  if (p.frecuencia === 'unica') {
    if (p.fecha_inicio >= desde && p.fecha_inicio <= fin) out.push(p.fecha_inicio);
    return out;
  }
  if (p.frecuencia === 'mensual') {
    for (let i = 0; i < 600; i++) {
      const f = addMeses(p.fecha_inicio, i);
      if (f > fin) break;
      if (f >= desde) out.push(f);
    }
    return out;
  }
  const paso = p.frecuencia === 'semanal' ? 7 : 14; // quincenal = cada 14 días
  let f = p.fecha_inicio;
  if (f < desde) f = addDias(f, Math.ceil(diffDias(f, desde) / paso) * paso);
  for (; f <= fin; f = addDias(f, paso)) out.push(f);
  return out;
}

async function config(empresaId) {
  const { rows } = await db.query(`SELECT * FROM tesoreria.config WHERE empresa_id = $1`, [empresaId]);
  return rows[0] || { empresa_id: Number(empresaId), dias_cobro: 30, dias_pago: 30 };
}

// Facturas de venta y compra confirmadas con su saldo pendiente.
async function documentosPendientes(empresaId) {
  const cfg = await config(empresaId);

  const { rows: ventas } = await db.query(`
    SELECT v.id, v.folio, v.fecha, v.cliente_rut AS rut, v.cliente_nombre AS nombre, v.total,
           COALESCE((SELECT SUM(m.monto) FROM tesoreria.movimientos m
                     WHERE m.doc_tipo = 'venta' AND m.doc_id = v.id AND m.tipo = 'ingreso'), 0) AS pagado
    FROM ventas.sales_invoices v
    WHERE v.empresa_id = $1 AND v.estado = 'confirmada'
    ORDER BY v.fecha, v.id`, [empresaId]);

  // Las facturas de compra guardan el NETO por línea. Lo que se le paga al
  // proveedor nacional es neto + IVA. En una importación el IVA se paga en
  // Aduana (fuera de esta factura), así que al proveedor se le paga el neto.
  const { rows: compras } = await db.query(`
    SELECT pi.id, pi.folio, pi.fecha, pi.proveedor_rut AS rut, pi.proveedor_nombre AS nombre, pi.origen,
           COALESCE(SUM(pil.costo_total), 0) AS neto,
           pr.condicion_pago,
           COALESCE((SELECT SUM(m.monto) FROM tesoreria.movimientos m
                     WHERE m.doc_tipo = 'compra' AND m.doc_id = pi.id AND m.tipo = 'egreso'), 0) AS pagado
    FROM abastecimiento.purchase_invoices pi
    JOIN abastecimiento.purchase_invoice_lines pil ON pil.invoice_id = pi.id
    LEFT JOIN proveedores.proveedores pr ON pr.empresa_id = pi.empresa_id AND pr.rut = pi.proveedor_rut
    WHERE pi.empresa_id = $1 AND pi.estado = 'confirmada'
    GROUP BY pi.id, pr.condicion_pago
    ORDER BY pi.fecha, pi.id`, [empresaId]);

  const porCobrar = ventas.map((v) => {
    const total = Number(v.total);
    const pendiente = round0(total - Number(v.pagado));
    return { doc_tipo: 'venta', id: v.id, folio: v.folio, fecha: v.fecha, rut: v.rut, nombre: v.nombre, total, pagado: Number(v.pagado), pendiente, dias_credito: cfg.dias_cobro, vencimiento: addDias(v.fecha, cfg.dias_cobro) };
  }).filter((d) => d.pendiente > 0);

  const porPagar = compras.map((c) => {
    const neto = Number(c.neto);
    const iva = c.origen === 'importado' ? 0 : round0(neto * TASA_IVA);
    const total = round0(neto + iva);
    const dias = diasDesdeCondicion(c.condicion_pago) ?? cfg.dias_pago;
    const pendiente = round0(total - Number(c.pagado));
    return { doc_tipo: 'compra', id: c.id, folio: c.folio, fecha: c.fecha, rut: c.rut, nombre: c.nombre, origen: c.origen, neto, iva, total, pagado: Number(c.pagado), pendiente, dias_credito: dias, vencimiento: addDias(c.fecha, dias) };
  }).filter((d) => d.pendiente > 0);

  return { porCobrar, porPagar, config: cfg };
}

async function saldoHoy(empresaId, hoy) {
  const { rows } = await db.query(`
    SELECT COALESCE(SUM(c.saldo_inicial), 0) +
           COALESCE((SELECT SUM(CASE WHEN m.tipo = 'ingreso' THEN m.monto ELSE -m.monto END)
                     FROM tesoreria.movimientos m JOIN tesoreria.cuentas c2 ON c2.id = m.cuenta_id
                     WHERE c2.empresa_id = $1 AND m.fecha <= $2), 0) AS saldo
    FROM tesoreria.cuentas c WHERE c.empresa_id = $1`, [empresaId, hoy]);
  return Number(rows[0].saldo);
}

// Remuneraciones por mes: líquido, leyes sociales (trabajador + empleador) e
// impuesto único. Si el mes ya tiene liquidaciones generadas se usan esas;
// si no, se estima con el cálculo del módulo Remuneraciones.
async function remuneracionesPorMes(empresaId, meses) {
  const { rows: empleados } = await db.query(`SELECT * FROM remuneraciones.empleados WHERE empresa_id = $1`, [empresaId]);
  if (!empleados.length) return {};
  const uf = PARAMETROS.valorUfReferencial;
  const topeCes = PARAMETROS.topeCesantiaUF * uf;
  const out = {};
  for (const [y, m] of meses) {
    const periodo = `${y}-${String(m).padStart(2, '0')}`;
    const { rows: liqs } = await db.query(
      `SELECT l.* FROM remuneraciones.liquidaciones l JOIN remuneraciones.empleados e ON e.id = l.empleado_id
       WHERE e.empresa_id = $1 AND l.periodo = $2`, [empresaId, periodo]);
    let liquido = 0, leyes = 0, impuesto = 0;
    const finDelMes = ultimoDiaMes(y, m);
    const vigentes = empleados.filter((e) => !e.fecha_ingreso || e.fecha_ingreso <= finDelMes);
    if (!vigentes.length) continue;
    for (const e of vigentes) {
      const l = liqs.find((x) => x.empleado_id === e.id);
      const calc = calcularLiquidacion({ sueldoBase: Number(e.sueldo_base), afp: e.afp, tipoContrato: e.tipo_contrato, conGratificacion: true });
      const imponible = l ? Number(l.sueldo_base) + Number(l.gratificacion) : calc.totalImponible;
      const tasaCesEmp = e.tipo_contrato === 'indefinido' ? PARAMETROS.cesantiaIndefinidoEmpleador : PARAMETROS.cesantiaPlazoFijoEmpleador;
      const cesEmpleador = Math.min(imponible, topeCes) * tasaCesEmp;
      if (l) {
        liquido += Number(l.liquido_a_pago);
        leyes += Number(l.descuento_prevision) + Number(l.comision_afp) + Number(l.descuento_salud) + Number(l.descuento_cesantia) + cesEmpleador;
        impuesto += Number(l.impuesto_unico);
      } else {
        liquido += calc.liquido;
        leyes += calc.prevision + calc.comisionAfp + calc.salud + calc.cesantiaTrabajador + cesEmpleador;
        impuesto += calc.impuestoUnico;
      }
    }
    out[periodo] = { liquido: round0(liquido), leyes: round0(leyes), impuesto: round0(impuesto), estimado: liqs.length < vigentes.length };
  }
  return out;
}

// IVA débito y crédito de cada mes, desde las facturas confirmadas del ERP.
async function ivaPorMes(empresaId, meses) {
  const out = {};
  for (const [y, m] of meses) {
    const desde = `${y}-${String(m).padStart(2, '0')}-01`;
    const hasta = ultimoDiaMes(y, m);
    const { rows: [deb] } = await db.query(
      `SELECT COALESCE(SUM(iva), 0) AS iva FROM ventas.sales_invoices WHERE empresa_id = $1 AND estado = 'confirmada' AND fecha BETWEEN $2 AND $3`,
      [empresaId, desde, hasta]);
    const { rows: [cre] } = await db.query(
      `SELECT COALESCE(SUM(pil.costo_total), 0) AS neto FROM abastecimiento.purchase_invoices pi
       JOIN abastecimiento.purchase_invoice_lines pil ON pil.invoice_id = pi.id
       WHERE pi.empresa_id = $1 AND pi.estado = 'confirmada' AND pi.origen <> 'importado' AND pi.fecha BETWEEN $2 AND $3`,
      [empresaId, desde, hasta]);
    out[`${y}-${String(m).padStart(2, '0')}`] = { debito: round0(deb.iva), credito: round0(Number(cre.neto) * TASA_IVA) };
  }
  return out;
}

async function proyectar(empresaId, { semanas = 13, hoy = hoyChile() } = {}) {
  semanas = Math.min(Math.max(Number(semanas) || 13, 1), 52);
  const hasta = addDias(hoy, semanas * 7 - 1);
  const items = [];
  const push = (fecha, tipo, concepto, monto, fuente, extra = {}) => {
    const m = round0(monto);
    if (m > 0) items.push({ fecha, tipo, concepto, monto: m, fuente, ...extra });
  };

  const saldoInicial = await saldoHoy(empresaId, hoy);
  const { porCobrar, porPagar, config: cfg } = await documentosPendientes(empresaId);

  for (const d of porCobrar) {
    const vencida = d.vencimiento < hoy;
    push(vencida ? hoy : d.vencimiento, 'ingreso', `Cobro factura ${d.folio || d.id} · ${d.nombre}`, d.pendiente, 'venta', { vencida, vencimiento: d.vencimiento });
  }
  for (const d of porPagar) {
    const vencida = d.vencimiento < hoy;
    push(vencida ? hoy : d.vencimiento, 'egreso', `Pago factura ${d.folio || d.id} · ${d.nombre}`, d.pendiente, 'compra', { vencida, vencimiento: d.vencimiento });
  }

  // Movimientos ya registrados con fecha futura.
  const { rows: futuros } = await db.query(
    `SELECT m.* FROM tesoreria.movimientos m JOIN tesoreria.cuentas c ON c.id = m.cuenta_id
     WHERE c.empresa_id = $1 AND m.fecha > $2 AND m.fecha <= $3`, [empresaId, hoy, hasta]);
  for (const m of futuros) push(m.fecha, m.tipo, m.glosa || 'Movimiento registrado', m.monto, 'movimiento');

  // Remuneraciones, leyes sociales y F29 (se miran desde el mes anterior,
  // porque el F29/Previred de ese mes se paga dentro del horizonte).
  const meses = mesesEntre(addMeses(hoy, -1), hasta);
  const remu = await remuneracionesPorMes(empresaId, meses);
  const iva = await ivaPorMes(empresaId, meses);
  for (const [y, m] of meses) {
    const periodo = `${y}-${String(m).padStart(2, '0')}`;
    const [ys, ms] = m === 12 ? [y + 1, 1] : [y, m + 1];
    const r = remu[periodo];
    const finMes = ultimoDiaMes(y, m);
    if (r && finMes >= hoy && finMes <= hasta) push(finMes, 'egreso', `Remuneraciones ${periodo} (líquido)`, r.liquido, 'remuneraciones', { estimado: r.estimado });
    const dia13 = fechaMes(ys, ms, 13);
    if (r && dia13 >= hoy && dia13 <= hasta) push(dia13, 'egreso', `Leyes sociales ${periodo} (Previred)`, r.leyes, 'remuneraciones', { estimado: r.estimado });
    const dia20 = fechaMes(ys, ms, 20);
    if (dia20 >= hoy && dia20 <= hasta) {
      const i = iva[periodo] || { debito: 0, credito: 0 };
      const ivaNeto = Math.max(0, i.debito - i.credito);
      const imp = r ? r.impuesto : 0;
      push(dia20, 'egreso', `F29 ${periodo} (IVA $${ivaNeto.toLocaleString('es-CL')} + impuesto único $${imp.toLocaleString('es-CL')})`, ivaNeto + imp, 'f29');
    }
  }

  const { rows: programados } = await db.query(`SELECT * FROM tesoreria.programados WHERE empresa_id = $1 AND activo`, [empresaId]);
  for (const p of programados) {
    for (const f of ocurrencias(p, hoy, hasta)) push(f, p.tipo, p.concepto, p.monto, 'programado', { categoria: p.categoria });
  }

  items.sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.tipo === 'ingreso' ? -1 : 1));

  // Agrupar por semana (semana 1 = hoy + 6 días).
  let saldo = saldoInicial;
  const tabla = [];
  for (let i = 0; i < semanas; i++) {
    const inicio = addDias(hoy, i * 7);
    const fin = addDias(hoy, i * 7 + 6);
    const det = items.filter((x) => x.fecha >= inicio && x.fecha <= fin);
    const ingresos = det.filter((x) => x.tipo === 'ingreso').reduce((a, x) => a + x.monto, 0);
    const egresos = det.filter((x) => x.tipo === 'egreso').reduce((a, x) => a + x.monto, 0);
    const saldoIni = saldo;
    saldo = saldo + ingresos - egresos;
    tabla.push({ semana: i + 1, inicio, fin, saldo_inicial: saldoIni, ingresos, egresos, neto: ingresos - egresos, saldo_final: saldo, detalle: det });
  }

  const minimo = tabla.reduce((a, s) => (s.saldo_final < a.saldo_final ? s : a), tabla[0]);
  const primeraNegativa = tabla.find((s) => s.saldo_final < 0) || null;
  const totalPorFuente = {};
  for (const x of items) {
    const k = `${x.fuente}:${x.tipo}`;
    totalPorFuente[k] = (totalPorFuente[k] || 0) + x.monto;
  }

  return {
    hoy, hasta, semanas,
    saldo_inicial: saldoInicial,
    saldo_final: saldo,
    ingresos_proyectados: tabla.reduce((a, s) => a + s.ingresos, 0),
    egresos_proyectados: tabla.reduce((a, s) => a + s.egresos, 0),
    saldo_minimo: minimo ? minimo.saldo_final : saldoInicial,
    semana_saldo_minimo: minimo ? { semana: minimo.semana, inicio: minimo.inicio, fin: minimo.fin } : null,
    primera_semana_negativa: primeraNegativa ? { semana: primeraNegativa.semana, inicio: primeraNegativa.inicio, fin: primeraNegativa.fin, saldo: primeraNegativa.saldo_final } : null,
    vencidos: { por_cobrar: items.filter((x) => x.vencida && x.tipo === 'ingreso').reduce((a, x) => a + x.monto, 0), por_pagar: items.filter((x) => x.vencida && x.tipo === 'egreso').reduce((a, x) => a + x.monto, 0) },
    total_por_fuente: totalPorFuente,
    semanas_detalle: tabla,
    config: cfg,
    supuestos: [
      `Cobros a clientes: ${cfg.dias_cobro} días desde la fecha de la factura (configurable).`,
      `Pagos a proveedores: según la condición de pago del proveedor; si no tiene, ${cfg.dias_pago} días.`,
      'Facturas vencidas no pagadas se proyectan en la semana 1.',
      'Compras nacionales se pagan con IVA incluido; en importaciones el IVA se paga en Aduana (no incluido).',
      'Remuneraciones: líquido el último día del mes; leyes sociales (AFP, salud, cesantía trabajador y empleador) el día 13 del mes siguiente. Sin liquidación generada, se estima con el sueldo base de cada empleado. No incluye SIS ni mutual de seguridad.',
      'F29 el día 20 del mes siguiente: IVA débito − crédito de las facturas del ERP + impuesto único. No incluye PPM ni otros impuestos.',
      'Movimientos programados según su frecuencia; movimientos de Tesorería ya registrados con fecha futura se incluyen en su fecha.',
    ],
  };
}

module.exports = { proyectar, documentosPendientes, config, saldoHoy, hoyChile, ocurrencias, diasDesdeCondicion, addDias, addMeses };
