// Módulo Remuneraciones — empleados y liquidaciones de sueldo. Schema
// "remuneraciones". Aislado por empresa_id.
//
// La liquidación sigue siendo una SIMPLIFICACIÓN (no reemplaza un sistema de
// remuneraciones certificado): cubre gratificación legal, cotización AFP +
// su comisión variable, salud, seguro de cesantía e impuesto único de
// segunda categoría con la tabla y los topes vigentes al momento en que se
// escribió este módulo (diciembre 2026, fuentes: sii.cl y
// spensiones.cl/hacecuentas.com). La tabla de impuesto único cambia cada
// mes (se reajusta por UTM) y las comisiones de AFP cambian cuando cada
// AFP las fija — ambas deben revisarse y actualizarse periódicamente abajo.
const express = require('express');
const db = require('../db');
const { esRutValido } = require('../rut');
const S = 'remuneraciones';

const PARAMETROS = {
  ingresoMinimoMensual: 553553, // Ley 21.751, desde 01-01-2026
  tasaAfpObligatoria: 0.10,
  tasaSaludMinima: 0.07, // Fonasa / mínimo legal Isapre
  cesantiaIndefinidoTrabajador: 0.006,
  cesantiaIndefinidoEmpleador: 0.024,
  cesantiaPlazoFijoEmpleador: 0.03,
  topeImponibleUF: 90, // tope AFP y salud
  topeCesantiaUF: 135.2,
  valorUfReferencial: 39000, // referencial: actualizar con el valor UF del día (sii.cl / mindicador.cl)
  topeGratificacionAnualEnIMM: 4.75, // Art. 50 Código del Trabajo
  // Comisión variable mensual de cada AFP sobre la renta imponible, ADEMÁS
  // del 10% obligatorio. Son valores referenciales de 2025-2026 — cada AFP
  // puede cambiarlos; conviene verificar antes de usarlos para pagos reales.
  comisionAfpPct: {
    capital: 1.44, cuprum: 1.44, habitat: 1.27, modelo: 0.58, planvital: 0.69, provida: 1.45, uno: 0.49,
  },
  // Tabla de Impuesto Único de Segunda Categoría, tramo MENSUAL, diciembre
  // 2026 (sii.cl/valores_y_fechas/impuesto_2da_categoria/impuesto2026.htm).
  // Se reajusta todos los meses — hay que traer la tabla del mes que
  // corresponda si se usa esto más allá de diciembre de 2026.
  tablaImpuestoUnicoMensual: [
    { hasta: 982827, factor: 0, rebaja: 0 },
    { hasta: 2184060, factor: 0.04, rebaja: 39313.08 },
    { hasta: 3640100, factor: 0.08, rebaja: 126675.48 },
    { hasta: 5096140, factor: 0.135, rebaja: 326880.98 },
    { hasta: 6552180, factor: 0.23, rebaja: 811014.28 },
    { hasta: 8736240, factor: 0.304, rebaja: 1295875.60 },
    { hasta: 22568620, factor: 0.35, rebaja: 1697742.64 },
    { hasta: Infinity, factor: 0.4, rebaja: 2826173.64 },
  ],
};

function round2(n) { return Math.round((Number(n) + Number.EPSILON) * 100) / 100; }

function calcularImpuestoUnico(rentaLiquidaImponible) {
  const tramo = PARAMETROS.tablaImpuestoUnicoMensual.find((t) => rentaLiquidaImponible <= t.hasta);
  if (!tramo || tramo.factor === 0) return 0;
  return Math.max(0, round2(rentaLiquidaImponible * tramo.factor - tramo.rebaja));
}

function calcularLiquidacion({ sueldoBase, afp, tipoContrato, saludPct, conGratificacion, otrosImponibles, otrosDescuentos }) {
  const uf = PARAMETROS.valorUfReferencial;
  const topeAfpSalud = PARAMETROS.topeImponibleUF * uf;
  const topeCesantia = PARAMETROS.topeCesantiaUF * uf;

  const gratificacion = conGratificacion
    ? Math.min(round2(sueldoBase * 0.25), round2((PARAMETROS.topeGratificacionAnualEnIMM * PARAMETROS.ingresoMinimoMensual) / 12))
    : 0;
  const totalImponible = round2(Number(sueldoBase) + gratificacion + Number(otrosImponibles || 0));

  const baseAfpSalud = Math.min(totalImponible, topeAfpSalud);
  const prevision = round2(baseAfpSalud * PARAMETROS.tasaAfpObligatoria);
  const comisionAfpPct = PARAMETROS.comisionAfpPct[afp] ?? PARAMETROS.comisionAfpPct.capital;
  const comisionAfp = round2(baseAfpSalud * (comisionAfpPct / 100));
  // saludPct puede venir como fracción (0.07) o como porcentaje (7): un valor
  // mayor que 1 se interpreta como porcentaje, para no descontar un 700%.
  let tasaSalud = Number(saludPct) || PARAMETROS.tasaSaludMinima;
  if (tasaSalud > 1) tasaSalud = tasaSalud / 100;
  if (tasaSalud < PARAMETROS.tasaSaludMinima) tasaSalud = PARAMETROS.tasaSaludMinima; // 7% es el mínimo legal
  const salud = round2(baseAfpSalud * tasaSalud);

  const baseCesantia = Math.min(totalImponible, topeCesantia);
  const cesantiaTrabajador = tipoContrato === 'indefinido' ? round2(baseCesantia * PARAMETROS.cesantiaIndefinidoTrabajador) : 0;

  const totalDescuentosPrevisionales = round2(prevision + comisionAfp + salud + cesantiaTrabajador);
  const rentaLiquidaImponible = round2(totalImponible - totalDescuentosPrevisionales);
  const impuestoUnico = calcularImpuestoUnico(rentaLiquidaImponible);

  const liquido = round2(totalImponible - totalDescuentosPrevisionales - impuestoUnico - Number(otrosDescuentos || 0));

  return { gratificacion, totalImponible, prevision, comisionAfp, salud, cesantiaTrabajador, impuestoUnico, liquido };
}

async function initSchema() {
  await db.query(`CREATE SCHEMA IF NOT EXISTS ${S}`);
  await db.query(`
    CREATE TABLE IF NOT EXISTS ${S}.empleados (
      id SERIAL PRIMARY KEY,
      rut TEXT NOT NULL,
      nombre TEXT NOT NULL,
      cargo TEXT,
      sueldo_base NUMERIC(18,2) NOT NULL DEFAULT 0,
      fecha_ingreso DATE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS ${S}.liquidaciones (
      id SERIAL PRIMARY KEY,
      empleado_id INTEGER NOT NULL REFERENCES ${S}.empleados(id) ON DELETE CASCADE,
      periodo TEXT NOT NULL,
      sueldo_base NUMERIC(18,2) NOT NULL,
      descuento_prevision NUMERIC(18,2) NOT NULL DEFAULT 0,
      descuento_salud NUMERIC(18,2) NOT NULL DEFAULT 0,
      otros_descuentos NUMERIC(18,2) NOT NULL DEFAULT 0,
      liquido_a_pago NUMERIC(18,2) NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE(empleado_id, periodo)
    );
  `);
  await db.query(`ALTER TABLE ${S}.empleados ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES contabilidad.empresas(id) ON DELETE CASCADE;`);
  await db.query(`ALTER TABLE ${S}.empleados ADD COLUMN IF NOT EXISTS afp TEXT NOT NULL DEFAULT 'capital';`);
  await db.query(`ALTER TABLE ${S}.empleados ADD COLUMN IF NOT EXISTS tipo_contrato TEXT NOT NULL DEFAULT 'indefinido';`);
  await db.query(`ALTER TABLE ${S}.empleados DROP CONSTRAINT IF EXISTS empleados_rut_key;`);
  await db.query(`CREATE UNIQUE INDEX IF NOT EXISTS uq_empleados_empresa_rut ON ${S}.empleados(empresa_id, rut);`);
  await db.query(`ALTER TABLE ${S}.liquidaciones ADD COLUMN IF NOT EXISTS gratificacion NUMERIC(18,2) NOT NULL DEFAULT 0;`);
  await db.query(`ALTER TABLE ${S}.liquidaciones ADD COLUMN IF NOT EXISTS comision_afp NUMERIC(18,2) NOT NULL DEFAULT 0;`);
  await db.query(`ALTER TABLE ${S}.liquidaciones ADD COLUMN IF NOT EXISTS descuento_cesantia NUMERIC(18,2) NOT NULL DEFAULT 0;`);
  await db.query(`ALTER TABLE ${S}.liquidaciones ADD COLUMN IF NOT EXISTS impuesto_unico NUMERIC(18,2) NOT NULL DEFAULT 0;`);
}

function router() {
  const r = express.Router();

  r.get('/parametros', (req, res) => res.json({ parametros: PARAMETROS }));

  r.get('/empleados', async (req, res) => {
    const { empresa_id } = req.query;
    if (!empresa_id) return res.status(400).json({ error: 'Falta empresa_id. Selecciona una empresa primero.' });
    const { rows } = await db.query(`SELECT * FROM ${S}.empleados WHERE empresa_id = $1 ORDER BY nombre`, [empresa_id]);
    res.json({ empleados: rows });
  });

  r.post('/empleados', async (req, res) => {
    try {
      const { empresa_id, rut, nombre, cargo, sueldo_base, fecha_ingreso, afp, tipo_contrato } = req.body || {};
      if (!empresa_id) return res.status(400).json({ error: 'Falta empresa_id.' });
      if (!rut || !nombre) return res.status(400).json({ error: 'Falta rut o nombre.' });
      if (!esRutValido(rut)) return res.status(400).json({ error: `El RUT ${rut} no es válido (el dígito verificador no corresponde).` });
      const { rows } = await db.query(
        `INSERT INTO ${S}.empleados (empresa_id, rut, nombre, cargo, sueldo_base, fecha_ingreso, afp, tipo_contrato)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
        [empresa_id, rut, nombre, cargo || null, sueldo_base || 0, fecha_ingreso || null, afp || 'capital', tipo_contrato || 'indefinido']
      );
      res.status(201).json({ empleado: rows[0] });
    } catch (err) {
      if (err.code === '23505') return res.status(409).json({ error: 'Ya existe un empleado con ese RUT en esta empresa.' });
      res.status(500).json({ error: err.message });
    }
  });

  r.get('/liquidaciones', async (req, res) => {
    const { empleado_id, periodo, empresa_id } = req.query;
    const clauses = []; const params = [];
    if (empleado_id) { params.push(empleado_id); clauses.push(`l.empleado_id = $${params.length}`); }
    if (periodo) { params.push(periodo); clauses.push(`l.periodo = $${params.length}`); }
    if (empresa_id) { params.push(empresa_id); clauses.push(`e.empresa_id = $${params.length}`); }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const { rows } = await db.query(
      `SELECT l.*, e.nombre, e.rut FROM ${S}.liquidaciones l JOIN ${S}.empleados e ON e.id = l.empleado_id ${where} ORDER BY periodo DESC`,
      params
    );
    res.json({ liquidaciones: rows });
  });

  // Genera la liquidación del periodo para un empleado. Las deducciones se
  // calculan solas (gratificación, AFP + comisión, salud, cesantía e
  // impuesto único) a partir del sueldo base, AFP y tipo de contrato del
  // empleado; se pueden pasar overrides puntuales si hace falta.
  r.post('/liquidaciones', async (req, res) => {
    try {
      const { empleado_id, periodo, descuento_salud_pct, otros_descuentos, otros_imponibles, con_gratificacion } = req.body || {};
      if (!empleado_id || !periodo) return res.status(400).json({ error: 'Falta empleado_id o periodo.' });
      const { rows: empRows } = await db.query(`SELECT * FROM ${S}.empleados WHERE id = $1`, [empleado_id]);
      const empleado = empRows[0];
      if (!empleado) return res.status(404).json({ error: 'Empleado no encontrado.' });

      const calc = calcularLiquidacion({
        sueldoBase: Number(empleado.sueldo_base),
        afp: empleado.afp,
        tipoContrato: empleado.tipo_contrato,
        saludPct: descuento_salud_pct,
        conGratificacion: con_gratificacion !== false,
        otrosImponibles: otros_imponibles || 0,
        otrosDescuentos: otros_descuentos || 0,
      });

      const { rows } = await db.query(
        `INSERT INTO ${S}.liquidaciones
           (empleado_id, periodo, sueldo_base, gratificacion, descuento_prevision, comision_afp, descuento_salud, descuento_cesantia, impuesto_unico, otros_descuentos, liquido_a_pago)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         ON CONFLICT (empleado_id, periodo) DO UPDATE SET
           sueldo_base = EXCLUDED.sueldo_base, gratificacion = EXCLUDED.gratificacion,
           descuento_prevision = EXCLUDED.descuento_prevision, comision_afp = EXCLUDED.comision_afp,
           descuento_salud = EXCLUDED.descuento_salud, descuento_cesantia = EXCLUDED.descuento_cesantia,
           impuesto_unico = EXCLUDED.impuesto_unico, otros_descuentos = EXCLUDED.otros_descuentos,
           liquido_a_pago = EXCLUDED.liquido_a_pago
         RETURNING *`,
        [empleado_id, periodo, empleado.sueldo_base, calc.gratificacion, calc.prevision, calc.comisionAfp, calc.salud, calc.cesantiaTrabajador, calc.impuestoUnico, round2(otros_descuentos || 0), calc.liquido]
      );
      res.status(201).json({ liquidacion: rows[0] });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Panel ejecutivo: dotación, nómina base, costo de liquidaciones generadas
  // este periodo, y empleados a quienes todavía no se les genera la
  // liquidación del mes — calculado de empleados/liquidaciones reales.
  r.get('/kpis', async (req, res) => {
    const { empresa_id } = req.query;
    if (!empresa_id) return res.status(400).json({ error: 'Falta empresa_id.' });
    const periodoActual = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;

    const { rows: empleados } = await db.query(`SELECT * FROM ${S}.empleados WHERE empresa_id = $1 ORDER BY nombre`, [empresa_id]);
    const dotacion = empleados.length;
    const nomina_base = round2(empleados.reduce((a, e) => a + Number(e.sueldo_base), 0));

    const { rows: liqMes } = await db.query(
      `SELECT l.* FROM ${S}.liquidaciones l JOIN ${S}.empleados e ON e.id = l.empleado_id WHERE e.empresa_id = $1 AND l.periodo = $2`,
      [empresa_id, periodoActual]
    );
    const costo_liquidaciones_mes = round2(liqMes.reduce((a, l) => a + Number(l.liquido_a_pago), 0));
    const idsConLiquidacion = new Set(liqMes.map((l) => l.empleado_id));
    const empleados_sin_liquidar = empleados.filter((e) => !idsConLiquidacion.has(e.id)).map((e) => ({ id: e.id, nombre: e.nombre, rut: e.rut }));

    res.json({
      periodo: periodoActual,
      dotacion,
      nomina_base,
      costo_liquidaciones_mes,
      liquidaciones_generadas_mes: liqMes.length,
      empleados_sin_liquidar,
    });
  });

  return r;
}

module.exports = { initSchema, router, calcularLiquidacion, PARAMETROS };
